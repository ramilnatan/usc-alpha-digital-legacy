-- ============================================================================
-- USC ALPHA — CERTIFICATE LIFECYCLE, REINSTATEMENT, AND CORRECTIONS
-- V6 APPLIED — preserves V5 identity and request/issuance rules
--
-- Core policy:
--   * One Master Member -> one permanent certificate row -> one Certificate ID.
--   * Reprinting does not create a new record, ID, or issuance date.
--   * Admin 1 may revoke and may reinstate a certificate after reviewing a
--     reversal/administrative mistake. Reinstatement restores the same record.
--   * Every issuance, revocation, reinstatement, and correction is retained in
--     an append-only lifecycle event history.
--   * Admin 1 may create a corrected document revision from the current official
--     Master Member record. Earlier document revisions remain immutable.
--   * Member ID, Certificate ID, original issued_at, original issuer, and the
--     original issuance snapshot remain immutable.
--   * Admin 2 keeps the V5 operational permissions (review/reject/issue) but
--     cannot revoke, reinstate, or correct an issued certificate.
--   * Public verification reveals current VALID/REVOKED state and the current
--     public-safe document snapshot; it never reveals internal reasons/history.
--   * Members can reprint only while the current certificate status is ISSUED.
--
-- V6 is additive. It does not delete or replace V5 request/certificate records.
-- The migration backfills an ISSUED event (and a REVOKED event where applicable)
-- for any certificate records already present before adding live event triggers.
-- ============================================================================

BEGIN;

-- --------------------------------------------------------------------------
-- 0. Preconditions: V5 must be present; V6 must not have been partially added.
-- --------------------------------------------------------------------------

DO $migration_guard$
BEGIN
    IF pg_catalog.to_regclass('public.certificates') IS NULL
       OR pg_catalog.to_regclass('public.certificate_requests') IS NULL
       OR pg_catalog.to_regprocedure('public.revoke_certificate(text, text)') IS NULL
       OR pg_catalog.to_regprocedure('public.verify_certificate(text)') IS NULL THEN
        RAISE EXCEPTION
            'Certificate V6 halted: expected V5 certificate tables and RPC functions were not found.';
    END IF;

    IF pg_catalog.to_regclass('public.certificate_lifecycle_events') IS NOT NULL
       OR pg_catalog.to_regclass('public.certificate_document_revisions') IS NOT NULL
       OR EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'certificates'
              AND column_name = 'current_document_revision'
       ) THEN
        RAISE EXCEPTION
            'Certificate V6 halted: one or more V6 objects already exist. Inspect the schema before retrying.';
    END IF;
END;
$migration_guard$;

-- --------------------------------------------------------------------------
-- 1. Keep one certificate row, but point it at the current document revision.
--    Revision 1 is the original issuance snapshot stored directly on certificates.
-- --------------------------------------------------------------------------

ALTER TABLE public.certificates
    ADD COLUMN current_document_revision integer NOT NULL DEFAULT 1,
    ADD CONSTRAINT certificates_current_document_revision_check
        CHECK (current_document_revision >= 1);

COMMENT ON COLUMN public.certificates.current_document_revision IS
    'Current printable document revision. Starts at 1; Admin 1 may advance it only through the guarded correction RPC. The permanent Certificate ID and original issued_at do not change.';

COMMENT ON COLUMN public.certificates.certificate_status IS
    'Current certificate state: ISSUED or REVOKED. Admin 1 may reinstate a revoked record after a documented reversal; every lifecycle event remains in certificate_lifecycle_events.';

COMMENT ON COLUMN public.certificates.revoked_at IS
    'Timestamp of the current active revocation episode. Cleared only by the guarded Admin 1 reinstatement RPC; historical revocations remain in certificate_lifecycle_events.';

COMMENT ON COLUMN public.certificates.revoked_by_master_member_id IS
    'Admin 1 identity for the current active revocation episode. Cleared on authorized reinstatement; prior actors remain in certificate_lifecycle_events.';

COMMENT ON COLUMN public.certificates.revocation_reason IS
    'Internal reason for the current active revocation episode. Cleared on authorized reinstatement; prior reasons remain in the admin-only lifecycle event history.';

-- --------------------------------------------------------------------------
-- 2. Append-only event history for the full certificate lifecycle.
-- --------------------------------------------------------------------------

CREATE TABLE public.certificate_lifecycle_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
    certificate_row_id uuid NOT NULL
        REFERENCES public.certificates(id) ON DELETE RESTRICT,
    event_type text NOT NULL,
    occurred_at timestamptz NOT NULL,
    actor_master_member_id uuid NOT NULL
        REFERENCES public.master_members(id) ON DELETE RESTRICT,
    reason text,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    CONSTRAINT certificate_lifecycle_events_type_check
        CHECK (event_type IN ('ISSUED', 'REVOKED', 'REINSTATED', 'CORRECTED')),
    CONSTRAINT certificate_lifecycle_events_reason_check
        CHECK (
            (event_type = 'ISSUED' AND reason IS NULL)
            OR
            (event_type IN ('REVOKED', 'REINSTATED', 'CORRECTED')
                AND reason IS NOT NULL
                AND length(btrim(reason)) BETWEEN 1 AND 1000)
        ),
    CONSTRAINT certificate_lifecycle_events_details_object_check
        CHECK (jsonb_typeof(details) = 'object')
);

CREATE UNIQUE INDEX certificate_lifecycle_one_issuance_per_certificate
    ON public.certificate_lifecycle_events(certificate_row_id)
    WHERE event_type = 'ISSUED';

CREATE INDEX certificate_lifecycle_history_idx
    ON public.certificate_lifecycle_events(certificate_row_id, event_number);

ALTER TABLE public.certificate_lifecycle_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.certificate_lifecycle_events
    FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON TABLE public.certificate_lifecycle_events IS
    'Append-only official certificate event history: ISSUED, REVOKED, REINSTATED, and CORRECTED. Direct browser access is closed; authorized reads use an admin-checked RPC.';

-- Backfill the V5 state before append-only/actor triggers are installed.
-- This preserves existing issuance/revocation state without changing certificates.
INSERT INTO public.certificate_lifecycle_events (
    certificate_row_id,
    event_type,
    occurred_at,
    actor_master_member_id,
    reason,
    details
)
SELECT
    c.id,
    'ISSUED',
    c.issued_at,
    c.issued_by_master_member_id,
    NULL,
    pg_catalog.jsonb_build_object(
        'document_revision', 1,
        'source', 'V5_BACKFILL'
    )
FROM public.certificates AS c;

INSERT INTO public.certificate_lifecycle_events (
    certificate_row_id,
    event_type,
    occurred_at,
    actor_master_member_id,
    reason,
    details
)
SELECT
    c.id,
    'REVOKED',
    c.revoked_at,
    c.revoked_by_master_member_id,
    c.revocation_reason,
    pg_catalog.jsonb_build_object('source', 'V5_BACKFILL')
FROM public.certificates AS c
WHERE c.certificate_status = 'REVOKED';

-- --------------------------------------------------------------------------
-- 3. Immutable corrected-document snapshots (revision 2 and later).
--    Revision 1 remains in public.certificates and is never overwritten.
-- --------------------------------------------------------------------------

CREATE TABLE public.certificate_document_revisions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    certificate_row_id uuid NOT NULL
        REFERENCES public.certificates(id) ON DELETE RESTRICT,
    revision_number integer NOT NULL,
    member_name_snapshot text NOT NULL,
    membership_type_snapshot text NOT NULL,
    membership_month_snapshot smallint NOT NULL,
    membership_year_snapshot smallint NOT NULL,
    created_at timestamptz NOT NULL,
    created_by_master_member_id uuid NOT NULL
        REFERENCES public.master_members(id) ON DELETE RESTRICT,
    correction_reason text NOT NULL,
    CONSTRAINT certificate_document_revisions_number_check
        CHECK (revision_number >= 2),
    CONSTRAINT certificate_document_revisions_name_check
        CHECK (length(btrim(member_name_snapshot)) > 0),
    CONSTRAINT certificate_document_revisions_type_check
        CHECK (membership_type_snapshot IN (
            'FOUNDER_ORGANIZER', 'PIONEER', 'SURVIVE', 'WELCOME', 'HONORARY'
        )),
    CONSTRAINT certificate_document_revisions_month_check
        CHECK (membership_month_snapshot BETWEEN 1 AND 12),
    CONSTRAINT certificate_document_revisions_year_check
        CHECK (membership_year_snapshot >= 1),
    CONSTRAINT certificate_document_revisions_reason_check
        CHECK (length(btrim(correction_reason)) BETWEEN 1 AND 1000),
    CONSTRAINT certificate_document_revisions_unique_number
        UNIQUE (certificate_row_id, revision_number)
);

CREATE INDEX certificate_document_revisions_history_idx
    ON public.certificate_document_revisions(certificate_row_id, revision_number);

ALTER TABLE public.certificate_document_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.certificate_document_revisions
    FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON TABLE public.certificate_document_revisions IS
    'Append-only corrected certificate document snapshots. Revision 1 remains on certificates; revisions 2+ are immutable and use the same permanent Certificate ID and original issue date.';

-- --------------------------------------------------------------------------
-- 4. Append-only and actor authorization guards for lifecycle/revision tables.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prevent_certificate_lifecycle_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actual_actor_master_member_id uuid;
BEGIN
    IF TG_OP <> 'INSERT' THEN
        RAISE EXCEPTION 'Certificate lifecycle events are append-only and cannot be changed or deleted.'
            USING ERRCODE = '55000';
    END IF;

    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'An authenticated administrator action is required for certificate lifecycle events.'
            USING ERRCODE = '42501';
    END IF;

    SELECT maa.master_member_id
      INTO v_actual_actor_master_member_id
    FROM public.member_auth_accounts AS maa
    WHERE maa.auth_user_id = auth.uid();

    IF v_actual_actor_master_member_id IS NULL
       OR NEW.actor_master_member_id IS DISTINCT FROM v_actual_actor_master_member_id THEN
        RAISE EXCEPTION 'The lifecycle event actor must match the authenticated linked member.'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.event_type = 'ISSUED' THEN
        IF NOT (
            public.is_current_user_admin_1()
            OR public.is_current_user_admin_2()
        ) THEN
            RAISE EXCEPTION 'Only Admin 1 or Admin 2 may record certificate issuance.'
                USING ERRCODE = '42501';
        END IF;
    ELSIF NOT public.is_current_user_admin_1() THEN
        RAISE EXCEPTION 'Only Admin 1 may revoke, reinstate, or correct an official certificate.'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$function$;

ALTER FUNCTION public.prevent_certificate_lifecycle_event_mutation() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.prevent_certificate_lifecycle_event_mutation()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER trg_certificate_lifecycle_events_append_only
    BEFORE INSERT OR UPDATE OR DELETE ON public.certificate_lifecycle_events
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_certificate_lifecycle_event_mutation();

CREATE OR REPLACE FUNCTION public.prevent_certificate_document_revision_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actual_actor_master_member_id uuid;
BEGIN
    IF TG_OP <> 'INSERT' THEN
        RAISE EXCEPTION 'Corrected certificate document revisions are append-only and cannot be changed or deleted.'
            USING ERRCODE = '55000';
    END IF;

    IF auth.uid() IS NULL OR NOT public.is_current_user_admin_1() THEN
        RAISE EXCEPTION 'Only an active Admin 1 may create a corrected certificate document revision.'
            USING ERRCODE = '42501';
    END IF;

    SELECT maa.master_member_id
      INTO v_actual_actor_master_member_id
    FROM public.member_auth_accounts AS maa
    WHERE maa.auth_user_id = auth.uid();

    IF v_actual_actor_master_member_id IS NULL
       OR NEW.created_by_master_member_id IS DISTINCT FROM v_actual_actor_master_member_id THEN
        RAISE EXCEPTION 'The correction actor must match the authenticated Admin 1 identity.'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$function$;

ALTER FUNCTION public.prevent_certificate_document_revision_mutation() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.prevent_certificate_document_revision_mutation()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER trg_certificate_document_revisions_append_only
    BEFORE INSERT OR UPDATE OR DELETE ON public.certificate_document_revisions
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_certificate_document_revision_mutation();

-- --------------------------------------------------------------------------
-- 5. Extend the V5 certificate-row guard.
--    Original identity/snapshot remains immutable. Status reversal and revision
--    pointer changes are allowed only when matching authorized event records
--    have already been written in the same transaction.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prevent_certificate_issued_identity_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
    v_authenticated_admin_master_member_id uuid;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF auth.uid() IS NULL
           OR NOT (
                public.is_current_user_admin_1()
                OR public.is_current_user_admin_2()
           ) THEN
            RAISE EXCEPTION 'Only an active Admin 1 or Admin 2 may issue a certificate.'
                USING ERRCODE = '42501';
        END IF;

        SELECT maa.master_member_id
          INTO v_authenticated_admin_master_member_id
        FROM public.member_auth_accounts AS maa
        WHERE maa.auth_user_id = auth.uid();

        IF v_authenticated_admin_master_member_id IS NULL
           OR NEW.issued_by_master_member_id IS DISTINCT FROM v_authenticated_admin_master_member_id THEN
            RAISE EXCEPTION 'The certificate issuer must match the authenticated administrator identity.'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.certificate_status IS DISTINCT FROM 'ISSUED'
           OR NEW.revoked_at IS NOT NULL
           OR NEW.revoked_by_master_member_id IS NOT NULL
           OR NEW.revocation_reason IS NOT NULL
           OR NEW.current_document_revision IS DISTINCT FROM 1 THEN
            RAISE EXCEPTION 'A certificate must be created in ISSUED state at document revision 1.'
                USING ERRCODE = '55000';
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Permanent certificate records cannot be deleted.'
            USING ERRCODE = '55000';
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.master_member_id IS DISTINCT FROM OLD.master_member_id
       OR NEW.certificate_id IS DISTINCT FROM OLD.certificate_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.issued_at IS DISTINCT FROM OLD.issued_at
       OR NEW.issued_by_master_member_id IS DISTINCT FROM OLD.issued_by_master_member_id
       OR NEW.member_id_snapshot IS DISTINCT FROM OLD.member_id_snapshot
       OR NEW.member_name_snapshot IS DISTINCT FROM OLD.member_name_snapshot
       OR NEW.membership_type_snapshot IS DISTINCT FROM OLD.membership_type_snapshot
       OR NEW.membership_month_snapshot IS DISTINCT FROM OLD.membership_month_snapshot
       OR NEW.membership_year_snapshot IS DISTINCT FROM OLD.membership_year_snapshot THEN
        RAISE EXCEPTION 'Permanent certificate identity and original issuance details are immutable.'
            USING ERRCODE = '55000';
    END IF;

    IF NEW.current_document_revision IS DISTINCT FROM OLD.current_document_revision THEN
        IF OLD.certificate_status IS DISTINCT FROM 'ISSUED'
           OR NEW.certificate_status IS DISTINCT FROM 'ISSUED'
           OR NEW.current_document_revision <> OLD.current_document_revision + 1
           OR auth.uid() IS NULL
           OR NOT public.is_current_user_admin_1() THEN
            RAISE EXCEPTION 'Only Admin 1 may advance the document revision of an issued certificate by exactly one.'
                USING ERRCODE = '42501';
        END IF;

        SELECT maa.master_member_id
          INTO v_authenticated_admin_master_member_id
        FROM public.member_auth_accounts AS maa
        WHERE maa.auth_user_id = auth.uid();

        IF v_authenticated_admin_master_member_id IS NULL
           OR NOT EXISTS (
                SELECT 1
                FROM public.certificate_lifecycle_events AS e
                JOIN public.certificate_document_revisions AS r
                  ON r.certificate_row_id = e.certificate_row_id
                 AND r.id = NULLIF(e.details ->> 'revision_id', '')::uuid
                WHERE e.certificate_row_id = OLD.id
                  AND e.event_type = 'CORRECTED'
                  AND e.occurred_at = NEW.updated_at
                  AND e.actor_master_member_id = v_authenticated_admin_master_member_id
                  AND e.details ->> 'document_revision' = NEW.current_document_revision::text
                  AND r.revision_number = NEW.current_document_revision
                  AND r.created_at = e.occurred_at
                  AND r.created_by_master_member_id = v_authenticated_admin_master_member_id
           ) THEN
            RAISE EXCEPTION 'A matching immutable correction revision and lifecycle event are required.'
                USING ERRCODE = '55000';
        END IF;
    END IF;

    IF OLD.certificate_status = 'REVOKED' THEN
        IF NEW.certificate_status = 'ISSUED' THEN
            IF auth.uid() IS NULL OR NOT public.is_current_user_admin_1() THEN
                RAISE EXCEPTION 'Only an active Admin 1 may reinstate a revoked certificate.'
                    USING ERRCODE = '42501';
            END IF;

            SELECT maa.master_member_id
              INTO v_authenticated_admin_master_member_id
            FROM public.member_auth_accounts AS maa
            WHERE maa.auth_user_id = auth.uid();

            IF v_authenticated_admin_master_member_id IS NULL
               OR NEW.revoked_at IS NOT NULL
               OR NEW.revoked_by_master_member_id IS NOT NULL
               OR NEW.revocation_reason IS NOT NULL
               OR NEW.current_document_revision IS DISTINCT FROM OLD.current_document_revision
               OR NOT EXISTS (
                    SELECT 1
                    FROM public.certificate_lifecycle_events AS e
                    JOIN public.certificate_lifecycle_events AS prior_revoke
                      ON prior_revoke.id = NULLIF(e.details ->> 'prior_revocation_event_id', '')::uuid
                    WHERE e.certificate_row_id = OLD.id
                      AND e.event_type = 'REINSTATED'
                      AND e.occurred_at = NEW.updated_at
                      AND e.actor_master_member_id = v_authenticated_admin_master_member_id
                      AND prior_revoke.certificate_row_id = OLD.id
                      AND prior_revoke.event_type = 'REVOKED'
                      AND prior_revoke.occurred_at = OLD.revoked_at
                      AND prior_revoke.actor_master_member_id = OLD.revoked_by_master_member_id
                      AND prior_revoke.reason = OLD.revocation_reason
               ) THEN
                RAISE EXCEPTION 'A matching Admin 1 reinstatement event for the current revocation is required.'
                    USING ERRCODE = '55000';
            END IF;
        ELSIF NEW.certificate_status = 'REVOKED' THEN
            IF NEW.revoked_at IS DISTINCT FROM OLD.revoked_at
               OR NEW.revoked_by_master_member_id IS DISTINCT FROM OLD.revoked_by_master_member_id
               OR NEW.revocation_reason IS DISTINCT FROM OLD.revocation_reason
               OR NEW.current_document_revision IS DISTINCT FROM OLD.current_document_revision THEN
                RAISE EXCEPTION 'A currently revoked certificate and its active revocation details cannot be edited.'
                    USING ERRCODE = '55000';
            END IF;
        ELSE
            RAISE EXCEPTION 'Invalid certificate status transition.'
                USING ERRCODE = '55000';
        END IF;

    ELSIF OLD.certificate_status = 'ISSUED' THEN
        IF NEW.certificate_status = 'ISSUED' THEN
            IF NEW.revoked_at IS DISTINCT FROM OLD.revoked_at
               OR NEW.revoked_by_master_member_id IS DISTINCT FROM OLD.revoked_by_master_member_id
               OR NEW.revocation_reason IS DISTINCT FROM OLD.revocation_reason THEN
                RAISE EXCEPTION 'Revocation details may only be set during the ISSUED-to-REVOKED transition.'
                    USING ERRCODE = '55000';
            END IF;
        ELSIF NEW.certificate_status = 'REVOKED' THEN
            IF auth.uid() IS NULL OR NOT public.is_current_user_admin_1() THEN
                RAISE EXCEPTION 'Only an active Admin 1 may perform the ISSUED-to-REVOKED transition.'
                    USING ERRCODE = '42501';
            END IF;

            SELECT maa.master_member_id
              INTO v_authenticated_admin_master_member_id
            FROM public.member_auth_accounts AS maa
            WHERE maa.auth_user_id = auth.uid();

            IF v_authenticated_admin_master_member_id IS NULL
               OR NEW.revoked_by_master_member_id IS DISTINCT FROM v_authenticated_admin_master_member_id THEN
                RAISE EXCEPTION 'The revoking administrator identity must match the authenticated Admin 1.'
                    USING ERRCODE = '42501';
            END IF;

            IF NEW.revoked_at IS NULL
               OR NEW.revoked_at < OLD.issued_at
               OR NEW.revoked_by_master_member_id IS NULL
               OR NEW.revocation_reason IS NULL
               OR length(btrim(NEW.revocation_reason)) NOT BETWEEN 1 AND 1000
               OR NEW.current_document_revision IS DISTINCT FROM OLD.current_document_revision THEN
                RAISE EXCEPTION 'Revocation requires a valid timestamp, administrator, reason, and unchanged document revision.'
                    USING ERRCODE = '22023';
            END IF;
        ELSE
            RAISE EXCEPTION 'Invalid certificate status transition.'
                USING ERRCODE = '55000';
        END IF;
    ELSE
        RAISE EXCEPTION 'Unknown prior certificate status; update is blocked.'
            USING ERRCODE = '55000';
    END IF;

    RETURN NEW;
END;
$function$;

ALTER FUNCTION public.prevent_certificate_issued_identity_change() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.prevent_certificate_issued_identity_change()
    FROM PUBLIC, anon, authenticated, service_role;

-- --------------------------------------------------------------------------
-- 6. Internal lifecycle event writers run only as triggers. The existing V5
--    issue/revoke RPCs stay intact; their guarded row transitions create events.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.record_certificate_issuance_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    INSERT INTO public.certificate_lifecycle_events (
        certificate_row_id,
        event_type,
        occurred_at,
        actor_master_member_id,
        reason,
        details
    )
    VALUES (
        NEW.id,
        'ISSUED',
        NEW.issued_at,
        NEW.issued_by_master_member_id,
        NULL,
        pg_catalog.jsonb_build_object(
            'document_revision', 1,
            'member_id', NEW.member_id_snapshot,
            'member_name', NEW.member_name_snapshot,
            'membership_type', NEW.membership_type_snapshot,
            'membership_month', NEW.membership_month_snapshot,
            'membership_year', NEW.membership_year_snapshot
        )
    );

    RETURN NEW;
END;
$function$;

ALTER FUNCTION public.record_certificate_issuance_event() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.record_certificate_issuance_event()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER trg_certificates_record_issuance_event
    AFTER INSERT ON public.certificates
    FOR EACH ROW
    EXECUTE FUNCTION public.record_certificate_issuance_event();

CREATE OR REPLACE FUNCTION public.record_certificate_revocation_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    INSERT INTO public.certificate_lifecycle_events (
        certificate_row_id,
        event_type,
        occurred_at,
        actor_master_member_id,
        reason,
        details
    )
    VALUES (
        NEW.id,
        'REVOKED',
        NEW.revoked_at,
        NEW.revoked_by_master_member_id,
        NEW.revocation_reason,
        pg_catalog.jsonb_build_object(
            'document_revision', NEW.current_document_revision,
            'issued_at', NEW.issued_at
        )
    );

    RETURN NEW;
END;
$function$;

ALTER FUNCTION public.record_certificate_revocation_event() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.record_certificate_revocation_event()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER trg_certificates_record_revocation_event
    AFTER UPDATE OF certificate_status ON public.certificates
    FOR EACH ROW
    WHEN (OLD.certificate_status = 'ISSUED' AND NEW.certificate_status = 'REVOKED')
    EXECUTE FUNCTION public.record_certificate_revocation_event();

-- --------------------------------------------------------------------------
-- 7. Admin 1: reinstate the same certificate after a documented reversal.
--    The event is inserted before the row transition; the certificate guard
--    requires that exact event and links it to the active revocation episode.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.reinstate_certificate(
    p_certificate_id text,
    p_reinstatement_reason text
)
RETURNS TABLE (
    certificate_id text,
    certificate_status text,
    issued_at timestamptz,
    reinstated_at timestamptz,
    current_document_revision integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_admin_master_member_id uuid;
    v_target_master_member_id uuid;
    v_certificate_row_id uuid;
    v_certificate_id text;
    v_certificate_status text;
    v_issued_at timestamptz;
    v_revoked_at timestamptz;
    v_revoked_by_master_member_id uuid;
    v_revocation_reason text;
    v_current_document_revision integer;
    v_reinstatement_reason text;
    v_reinstated_at timestamptz;
    v_prior_revocation_event_id uuid;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_current_user_admin_1() THEN
        RAISE EXCEPTION 'Active Admin 1 authorization is required to reinstate a certificate.'
            USING ERRCODE = '42501';
    END IF;

    v_reinstatement_reason := NULLIF(pg_catalog.btrim(p_reinstatement_reason), '');
    IF v_reinstatement_reason IS NULL
       OR pg_catalog.char_length(v_reinstatement_reason) > 1000 THEN
        RAISE EXCEPTION 'A reinstatement reason of 1 to 1000 characters is required.'
            USING ERRCODE = '22023';
    END IF;

    v_certificate_id := NULLIF(pg_catalog.btrim(p_certificate_id), '');
    IF v_certificate_id IS NULL THEN
        RAISE EXCEPTION 'Certificate ID is required.'
            USING ERRCODE = '22023';
    END IF;

    SELECT maa.master_member_id
      INTO v_admin_master_member_id
    FROM public.member_auth_accounts AS maa
    WHERE maa.auth_user_id = auth.uid();

    IF v_admin_master_member_id IS NULL THEN
        RAISE EXCEPTION 'Administrator member identity could not be resolved.'
            USING ERRCODE = '42501';
    END IF;

    SELECT c.master_member_id
      INTO v_target_master_member_id
    FROM public.certificates AS c
    WHERE c.certificate_id = v_certificate_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
    FROM public.master_members AS mm
    WHERE mm.id = v_target_master_member_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate owner Master Member record not found.'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT
        c.id,
        c.certificate_id,
        c.certificate_status,
        c.issued_at,
        c.revoked_at,
        c.revoked_by_master_member_id,
        c.revocation_reason,
        c.current_document_revision
    INTO
        v_certificate_row_id,
        v_certificate_id,
        v_certificate_status,
        v_issued_at,
        v_revoked_at,
        v_revoked_by_master_member_id,
        v_revocation_reason,
        v_current_document_revision
    FROM public.certificates AS c
    WHERE c.master_member_id = v_target_master_member_id
      AND c.certificate_id = v_certificate_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_certificate_status <> 'REVOKED' THEN
        RAISE EXCEPTION 'Only a currently REVOKED certificate may be reinstated.'
            USING ERRCODE = '22023';
    END IF;

    SELECT e.id
      INTO v_prior_revocation_event_id
    FROM public.certificate_lifecycle_events AS e
    WHERE e.certificate_row_id = v_certificate_row_id
      AND e.event_type = 'REVOKED'
      AND e.occurred_at = v_revoked_at
      AND e.actor_master_member_id = v_revoked_by_master_member_id
      AND e.reason = v_revocation_reason
    ORDER BY e.event_number DESC
    LIMIT 1;

    IF v_prior_revocation_event_id IS NULL THEN
        RAISE EXCEPTION 'The active revocation has no matching immutable history event; reinstatement is blocked for review.'
            USING ERRCODE = '55000';
    END IF;

    -- now() is transaction-stable and matches the existing updated_at trigger.
    v_reinstated_at := pg_catalog.now();

    INSERT INTO public.certificate_lifecycle_events (
        certificate_row_id,
        event_type,
        occurred_at,
        actor_master_member_id,
        reason,
        details
    )
    VALUES (
        v_certificate_row_id,
        'REINSTATED',
        v_reinstated_at,
        v_admin_master_member_id,
        v_reinstatement_reason,
        pg_catalog.jsonb_build_object(
            'prior_revocation_event_id', v_prior_revocation_event_id,
            'prior_revoked_at', v_revoked_at,
            'document_revision', v_current_document_revision
        )
    );

    UPDATE public.certificates AS c
    SET
        certificate_status = 'ISSUED',
        revoked_at = NULL,
        revoked_by_master_member_id = NULL,
        revocation_reason = NULL,
        updated_at = v_reinstated_at
    WHERE c.id = v_certificate_row_id;

    INSERT INTO public.audit_logs (
        actor_master_member_id,
        action,
        target_master_member_id,
        details
    )
    VALUES (
        v_admin_master_member_id,
        'CERTIFICATE_REINSTATED',
        v_target_master_member_id,
        pg_catalog.jsonb_build_object(
            'certificate_id', v_certificate_id,
            'prior_revocation_event_id', v_prior_revocation_event_id,
            'reinstated_at', v_reinstated_at,
            'reinstatement_reason', v_reinstatement_reason
        )
    );

    RETURN QUERY
    SELECT
        v_certificate_id,
        'ISSUED'::text,
        v_issued_at,
        v_reinstated_at,
        v_current_document_revision;
END;
$function$;

ALTER FUNCTION public.reinstate_certificate(text, text) OWNER TO postgres;

-- --------------------------------------------------------------------------
-- 8. Admin 1: create a corrected document revision from the current official
--    Master Member record. Original issue data and Certificate ID never change.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.correct_certificate_document(
    p_certificate_id text,
    p_correction_reason text
)
RETURNS TABLE (
    certificate_id text,
    document_revision integer,
    corrected_at timestamptz,
    member_name text,
    membership_type text,
    membership_month smallint,
    membership_year smallint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_admin_master_member_id uuid;
    v_target_master_member_id uuid;
    v_certificate_row_id uuid;
    v_certificate_id text;
    v_certificate_status text;
    v_current_document_revision integer;
    v_old_member_name text;
    v_old_membership_type text;
    v_old_membership_month smallint;
    v_old_membership_year smallint;
    v_new_member_name text;
    v_new_membership_type text;
    v_new_membership_month smallint;
    v_new_membership_year smallint;
    v_correction_reason text;
    v_corrected_at timestamptz;
    v_new_document_revision integer;
    v_revision_id uuid;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_current_user_admin_1() THEN
        RAISE EXCEPTION 'Active Admin 1 authorization is required to correct a certificate.'
            USING ERRCODE = '42501';
    END IF;

    v_correction_reason := NULLIF(pg_catalog.btrim(p_correction_reason), '');
    IF v_correction_reason IS NULL
       OR pg_catalog.char_length(v_correction_reason) > 1000 THEN
        RAISE EXCEPTION 'A correction reason of 1 to 1000 characters is required.'
            USING ERRCODE = '22023';
    END IF;

    v_certificate_id := NULLIF(pg_catalog.btrim(p_certificate_id), '');
    IF v_certificate_id IS NULL THEN
        RAISE EXCEPTION 'Certificate ID is required.'
            USING ERRCODE = '22023';
    END IF;

    SELECT maa.master_member_id
      INTO v_admin_master_member_id
    FROM public.member_auth_accounts AS maa
    WHERE maa.auth_user_id = auth.uid();

    IF v_admin_master_member_id IS NULL THEN
        RAISE EXCEPTION 'Administrator member identity could not be resolved.'
            USING ERRCODE = '42501';
    END IF;

    SELECT c.master_member_id
      INTO v_target_master_member_id
    FROM public.certificates AS c
    WHERE c.certificate_id = v_certificate_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
    FROM public.master_members AS mm
    WHERE mm.id = v_target_master_member_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate owner Master Member record not found.'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT
        c.id,
        c.certificate_id,
        c.certificate_status,
        c.current_document_revision,
        COALESCE(revision.member_name_snapshot, c.member_name_snapshot),
        COALESCE(revision.membership_type_snapshot, c.membership_type_snapshot),
        COALESCE(revision.membership_month_snapshot, c.membership_month_snapshot),
        COALESCE(revision.membership_year_snapshot, c.membership_year_snapshot)
    INTO
        v_certificate_row_id,
        v_certificate_id,
        v_certificate_status,
        v_current_document_revision,
        v_old_member_name,
        v_old_membership_type,
        v_old_membership_month,
        v_old_membership_year
    FROM public.certificates AS c
    LEFT JOIN public.certificate_document_revisions AS revision
      ON revision.certificate_row_id = c.id
     AND revision.revision_number = c.current_document_revision
    WHERE c.master_member_id = v_target_master_member_id
      AND c.certificate_id = v_certificate_id
    FOR UPDATE OF c;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_certificate_status <> 'ISSUED' THEN
        RAISE EXCEPTION 'A certificate must currently be ISSUED before its document can be corrected.'
            USING ERRCODE = '22023';
    END IF;

    IF v_current_document_revision > 1
       AND NOT EXISTS (
            SELECT 1
            FROM public.certificate_document_revisions AS revision
            WHERE revision.certificate_row_id = v_certificate_row_id
              AND revision.revision_number = v_current_document_revision
       ) THEN
        RAISE EXCEPTION 'The current document revision is missing; correction is blocked for review.'
            USING ERRCODE = '55000';
    END IF;

    SELECT
        pg_catalog.concat_ws(
            ' ', mm.first_name, mm.middle_name, mm.last_name, mm.suffix
        ),
        mm.membership_type,
        mm.membership_month,
        mm.membership_year
    INTO
        v_new_member_name,
        v_new_membership_type,
        v_new_membership_month,
        v_new_membership_year
    FROM public.master_members AS mm
    WHERE mm.id = v_target_master_member_id;

    IF NOT FOUND
       OR NULLIF(pg_catalog.btrim(v_new_member_name), '') IS NULL
       OR v_new_membership_type IS NULL
       OR v_new_membership_type NOT IN (
            'FOUNDER_ORGANIZER', 'PIONEER', 'SURVIVE', 'WELCOME', 'HONORARY'
       )
       OR v_new_membership_month IS NULL
       OR v_new_membership_month NOT BETWEEN 1 AND 12
       OR v_new_membership_year IS NULL
       OR v_new_membership_year < 1 THEN
        RAISE EXCEPTION 'The current Master Member record does not contain a valid certificate snapshot.'
            USING ERRCODE = '22023';
    END IF;

    IF v_new_member_name IS NOT DISTINCT FROM v_old_member_name
       AND v_new_membership_type IS NOT DISTINCT FROM v_old_membership_type
       AND v_new_membership_month IS NOT DISTINCT FROM v_old_membership_month
       AND v_new_membership_year IS NOT DISTINCT FROM v_old_membership_year THEN
        RAISE EXCEPTION 'The current official member record matches the certificate already; no correction revision is needed.'
            USING ERRCODE = '22023';
    END IF;

    v_new_document_revision := v_current_document_revision + 1;
    v_corrected_at := pg_catalog.now();

    INSERT INTO public.certificate_document_revisions (
        certificate_row_id,
        revision_number,
        member_name_snapshot,
        membership_type_snapshot,
        membership_month_snapshot,
        membership_year_snapshot,
        created_at,
        created_by_master_member_id,
        correction_reason
    )
    VALUES (
        v_certificate_row_id,
        v_new_document_revision,
        v_new_member_name,
        v_new_membership_type,
        v_new_membership_month,
        v_new_membership_year,
        v_corrected_at,
        v_admin_master_member_id,
        v_correction_reason
    )
    RETURNING id INTO v_revision_id;

    INSERT INTO public.certificate_lifecycle_events (
        certificate_row_id,
        event_type,
        occurred_at,
        actor_master_member_id,
        reason,
        details
    )
    VALUES (
        v_certificate_row_id,
        'CORRECTED',
        v_corrected_at,
        v_admin_master_member_id,
        v_correction_reason,
        pg_catalog.jsonb_build_object(
            'document_revision', v_new_document_revision,
            'revision_id', v_revision_id
        )
    );

    UPDATE public.certificates AS c
    SET
        current_document_revision = v_new_document_revision,
        updated_at = v_corrected_at
    WHERE c.id = v_certificate_row_id;

    INSERT INTO public.audit_logs (
        actor_master_member_id,
        action,
        target_master_member_id,
        details
    )
    VALUES (
        v_admin_master_member_id,
        'CERTIFICATE_DOCUMENT_CORRECTED',
        v_target_master_member_id,
        pg_catalog.jsonb_build_object(
            'certificate_id', v_certificate_id,
            'document_revision', v_new_document_revision,
            'revision_id', v_revision_id,
            'corrected_at', v_corrected_at,
            'correction_reason', v_correction_reason
        )
    );

    RETURN QUERY
    SELECT
        v_certificate_id,
        v_new_document_revision,
        v_corrected_at,
        v_new_member_name,
        v_new_membership_type,
        v_new_membership_month,
        v_new_membership_year;
END;
$function$;

ALTER FUNCTION public.correct_certificate_document(text, text) OWNER TO postgres;

-- --------------------------------------------------------------------------
-- 9. Admin 1 / Admin 2: read lifecycle history. Reasons stay private and are
--    never included in the public verifier or the member overview RPC.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_certificate_lifecycle_admin(
    p_certificate_id text
)
RETURNS TABLE (
    event_id uuid,
    event_number bigint,
    event_type text,
    occurred_at timestamptz,
    actor_member_id text,
    actor_name text,
    reason text,
    document_revision integer,
    revision_member_name text,
    revision_membership_type text,
    revision_membership_month smallint,
    revision_membership_year smallint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_certificate_id text;
    v_certificate_row_id uuid;
BEGIN
    IF auth.uid() IS NULL
       OR NOT (
            public.is_current_user_admin_1()
            OR public.is_current_user_admin_2()
       ) THEN
        RAISE EXCEPTION 'Admin 1 or Admin 2 authorization is required to read certificate history.'
            USING ERRCODE = '42501';
    END IF;

    v_certificate_id := NULLIF(pg_catalog.btrim(p_certificate_id), '');
    IF v_certificate_id IS NULL THEN
        RAISE EXCEPTION 'Certificate ID is required.'
            USING ERRCODE = '22023';
    END IF;

    SELECT c.id
      INTO v_certificate_row_id
    FROM public.certificates AS c
    WHERE c.certificate_id = v_certificate_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate not found.'
            USING ERRCODE = 'P0002';
    END IF;

    RETURN QUERY
    SELECT
        e.id,
        e.event_number,
        e.event_type,
        e.occurred_at,
        actor.member_id,
        pg_catalog.concat_ws(
            ' ', actor.first_name, actor.middle_name, actor.last_name, actor.suffix
        ),
        e.reason,
        NULLIF(e.details ->> 'document_revision', '')::integer,
        revision.member_name_snapshot,
        revision.membership_type_snapshot,
        revision.membership_month_snapshot,
        revision.membership_year_snapshot
    FROM public.certificate_lifecycle_events AS e
    JOIN public.master_members AS actor
      ON actor.id = e.actor_master_member_id
    LEFT JOIN public.certificate_document_revisions AS revision
      ON revision.id = NULLIF(e.details ->> 'revision_id', '')::uuid
    WHERE e.certificate_row_id = v_certificate_row_id
    ORDER BY e.event_number;
END;
$function$;

ALTER FUNCTION public.get_certificate_lifecycle_admin(text) OWNER TO postgres;

-- --------------------------------------------------------------------------
-- 10. Member overview now returns the latest document snapshot, while keeping
--     the V5 RPC signature unchanged for frontend compatibility.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_my_certificate_overview()
RETURNS TABLE (
    member_id text,
    member_name text,
    membership_type text,
    membership_month smallint,
    membership_year smallint,
    latest_request_id uuid,
    latest_request_status text,
    latest_request_at timestamptz,
    rejection_reason text,
    certificate_id text,
    certificate_status text,
    issued_at timestamptz,
    revoked_at timestamptz,
    certificate_member_id text,
    certificate_member_name text,
    certificate_membership_type text,
    certificate_membership_month smallint,
    certificate_membership_year smallint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    IF auth.uid() IS NULL
       OR NOT public.is_current_user_authenticated_member() THEN
        RAISE EXCEPTION 'Active authenticated USC Alpha membership is required.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        mm.member_id,
        pg_catalog.concat_ws(
            ' ', mm.first_name, mm.middle_name, mm.last_name, mm.suffix
        ),
        mm.membership_type,
        mm.membership_month,
        mm.membership_year,
        latest_request.id,
        latest_request.status,
        latest_request.requested_at,
        latest_request.rejection_reason,
        c.certificate_id,
        c.certificate_status,
        c.issued_at,
        c.revoked_at,
        c.member_id_snapshot,
        COALESCE(current_revision.member_name_snapshot, c.member_name_snapshot),
        COALESCE(current_revision.membership_type_snapshot, c.membership_type_snapshot),
        COALESCE(current_revision.membership_month_snapshot, c.membership_month_snapshot),
        COALESCE(current_revision.membership_year_snapshot, c.membership_year_snapshot)
    FROM public.member_auth_accounts AS maa
    JOIN public.master_members AS mm
      ON mm.id = maa.master_member_id
    LEFT JOIN LATERAL (
        SELECT cr.id, cr.status, cr.requested_at, cr.rejection_reason
        FROM public.certificate_requests AS cr
        WHERE cr.master_member_id = mm.id
        ORDER BY cr.requested_at DESC, cr.id DESC
        LIMIT 1
    ) AS latest_request ON true
    LEFT JOIN public.certificates AS c
      ON c.master_member_id = mm.id
    LEFT JOIN public.certificate_document_revisions AS current_revision
      ON current_revision.certificate_row_id = c.id
     AND current_revision.revision_number = c.current_document_revision
    WHERE maa.auth_user_id = auth.uid()
      AND mm.active IS TRUE;
END;
$function$;

ALTER FUNCTION public.get_my_certificate_overview() OWNER TO postgres;

-- --------------------------------------------------------------------------
-- 11. Public verification reports the current document snapshot and current
--     status. It deliberately does not reveal revocation/correction reasons.
--     The V5 verifier signature and minimal public fields remain unchanged.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.verify_certificate(p_certificate_id text)
RETURNS TABLE (
    certificate_found boolean,
    verification_status text,
    certificate_id text,
    member_id text,
    member_name text,
    membership_type text,
    chapter text,
    issued_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_certificate_id text;
    v_certificate_status text;
    v_member_id text;
    v_member_name text;
    v_membership_type text;
    v_issued_at timestamptz;
BEGIN
    v_certificate_id := NULLIF(pg_catalog.btrim(p_certificate_id), '');

    IF v_certificate_id IS NULL THEN
        RETURN QUERY
        SELECT false, 'NOT_FOUND'::text, NULL::text, NULL::text,
               NULL::text, NULL::text, NULL::text, NULL::timestamptz;
        RETURN;
    END IF;

    SELECT
        c.certificate_status,
        c.member_id_snapshot,
        COALESCE(current_revision.member_name_snapshot, c.member_name_snapshot),
        COALESCE(current_revision.membership_type_snapshot, c.membership_type_snapshot),
        c.issued_at
    INTO
        v_certificate_status,
        v_member_id,
        v_member_name,
        v_membership_type,
        v_issued_at
    FROM public.certificates AS c
    LEFT JOIN public.certificate_document_revisions AS current_revision
      ON current_revision.certificate_row_id = c.id
     AND current_revision.revision_number = c.current_document_revision
    WHERE c.certificate_id = v_certificate_id;

    IF NOT FOUND THEN
        RETURN QUERY
        SELECT false, 'NOT_FOUND'::text, NULL::text, NULL::text,
               NULL::text, NULL::text, NULL::text, NULL::timestamptz;
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        true,
        CASE v_certificate_status
            WHEN 'ISSUED' THEN 'VALID'
            WHEN 'REVOKED' THEN 'REVOKED'
            ELSE 'NOT_FOUND'
        END::text,
        v_certificate_id,
        v_member_id,
        v_member_name,
        v_membership_type,
        'USC Alpha'::text,
        v_issued_at;
END;
$function$;

ALTER FUNCTION public.verify_certificate(text) OWNER TO postgres;

-- --------------------------------------------------------------------------
-- 12. Lock down function execution. Trigger functions are not browser RPCs.
-- --------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.reinstate_certificate(text, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reinstate_certificate(text, text)
    TO authenticated;

REVOKE ALL ON FUNCTION public.correct_certificate_document(text, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.correct_certificate_document(text, text)
    TO authenticated;

REVOKE ALL ON FUNCTION public.get_certificate_lifecycle_admin(text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_certificate_lifecycle_admin(text)
    TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_certificate_overview()
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_certificate_overview()
    TO authenticated;

REVOKE ALL ON FUNCTION public.verify_certificate(text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.verify_certificate(text)
    TO anon, authenticated;

-- Explicitly ensure new trigger helper functions are not callable as RPCs.
REVOKE ALL ON FUNCTION public.record_certificate_issuance_event()
    FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.record_certificate_revocation_event()
    FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.reinstate_certificate(text, text) IS
    'Admin 1 only. Reinstates the same permanent certificate after a documented reversal, clears only the current active revocation fields, and preserves the revocation/reinstatement events in append-only history.';

COMMENT ON FUNCTION public.correct_certificate_document(text, text) IS
    'Admin 1 only. Creates an immutable corrected document revision from the current Master Member record. Keeps the permanent Certificate ID, Member ID, original issue timestamp, and original issuance snapshot.';

COMMENT ON FUNCTION public.get_certificate_lifecycle_admin(text) IS
    'Admin 1/Admin 2 read-only history of certificate issuance, revocation, reinstatement, and corrected document revisions. Private reasons are not returned to members or public verification.';

COMMIT;

-- APPLIED MIGRATION VERSION: 20261122180428 (2026-11-22)
-- END APPLIED MIGRATION — V6 EXTENDS V5
