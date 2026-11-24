-- ============================================================================
-- USC ALPHA — CERTIFICATE REQUEST, ISSUANCE, AND REVOCATION
-- V5 REVIEW ONLY — DO NOT APPLY UNTIL REVIEWED AND APPROVED
--
-- Design commitments:
--   * One permanent certificate per Master Member.
--   * One permanent Certificate ID per issued certificate.
--   * Members request their own certificate; registration never issues one.
--   * Only one PENDING request per member. Rejected requests remain in history
--     and a member may submit a new request afterward.
--   * Admin 1 and Admin 2 may review, reject, and issue through guarded RPCs.
--   * The original issued_at timestamp and membership/name snapshots never
--     change when the certificate is viewed or printed again.
--   * Certificates may transition only once from ISSUED to REVOKED. Revoked
--     identity, issue, and revocation details are permanently retained.
--   * Admin 1 alone may revoke; Admin 1 and Admin 2 may review, reject, and issue.
--   * Public verification accepts Certificate ID only and returns VALID,
--     REVOKED, or NOT_FOUND with minimal information and no private profile,
--     contact, address, or internal revocation-reason fields.
--
-- Existing public.certificates unique constraints are intentionally retained.
-- V3 added identity binding to certificate insertion/revocation trigger checks
-- and avoided using the PL/pgSQL special variable name FOUND as a returned column.
-- V4 uses the USC Alpha 56-character ID alphabet for a 12-character,
-- case-sensitive Certificate ID suffix; removes obsolete direct-write policies;
-- revokes MAINTAIN from authenticated; and protects the certificate row UUID.
-- V5 repairs the member SELECT policy using a narrowly granted SECURITY DEFINER
-- ownership helper in the existing non-exposed usc_alpha_private schema,
-- without granting table access to member_auth_accounts.
-- The migration stops if certificates already contain rows or the request
-- table already exists, so existing records/history are never silently altered.
-- ============================================================================

BEGIN;

DO $migration_guard$
BEGIN
    IF EXISTS (SELECT 1 FROM public.certificates LIMIT 1) THEN
        RAISE EXCEPTION
            'Certificate migration halted: public.certificates is no longer empty. Review and explicitly backfill existing certificate records before applying this migration.';
    END IF;

    IF pg_catalog.to_regclass('public.certificate_requests') IS NOT NULL THEN
        RAISE EXCEPTION
            'Certificate migration halted: public.certificate_requests already exists. Inspect its schema and history before applying this migration.';
    END IF;
END;
$migration_guard$;

-- --------------------------------------------------------------------------
-- 1. Extend the existing one-member / one-certificate table.
-- --------------------------------------------------------------------------

ALTER TABLE public.certificates
    ADD COLUMN issued_at timestamptz NOT NULL,
    ADD COLUMN issued_by_master_member_id uuid NOT NULL,
    ADD COLUMN member_id_snapshot text NOT NULL,
    ADD COLUMN member_name_snapshot text NOT NULL,
    ADD COLUMN membership_type_snapshot text NOT NULL,
    ADD COLUMN membership_month_snapshot smallint NOT NULL,
    ADD COLUMN membership_year_snapshot smallint NOT NULL,
    ADD COLUMN certificate_status text NOT NULL,
    ADD COLUMN revoked_at timestamptz,
    ADD COLUMN revoked_by_master_member_id uuid,
    ADD COLUMN revocation_reason text,
    ADD CONSTRAINT certificates_issued_by_master_member_fkey
        FOREIGN KEY (issued_by_master_member_id)
        REFERENCES public.master_members(id)
        ON DELETE RESTRICT,
    ADD CONSTRAINT certificates_revoked_by_master_member_fkey
        FOREIGN KEY (revoked_by_master_member_id)
        REFERENCES public.master_members(id)
        ON DELETE RESTRICT,
    ADD CONSTRAINT certificates_certificate_id_format_check
        CHECK (certificate_id ~ '^USC-ALPHA-CERT-[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjklmnpqrstuvwxyz23456789]{12}$'),
    ADD CONSTRAINT certificates_member_id_snapshot_nonempty_check
        CHECK (length(btrim(member_id_snapshot)) > 0),
    ADD CONSTRAINT certificates_member_name_snapshot_nonempty_check
        CHECK (length(btrim(member_name_snapshot)) > 0),
    ADD CONSTRAINT certificates_membership_type_snapshot_check
        CHECK (membership_type_snapshot IN (
            'FOUNDER_ORGANIZER', 'PIONEER', 'SURVIVE', 'WELCOME', 'HONORARY'
        )),
    ADD CONSTRAINT certificates_membership_month_snapshot_check
        CHECK (membership_month_snapshot BETWEEN 1 AND 12),
    ADD CONSTRAINT certificates_membership_year_snapshot_check
        CHECK (membership_year_snapshot >= 1),
    ADD CONSTRAINT certificates_status_check
        CHECK (certificate_status IN ('ISSUED', 'REVOKED')),
    ADD CONSTRAINT certificates_revocation_state_check
        CHECK (
            (certificate_status = 'ISSUED'
                AND revoked_at IS NULL
                AND revoked_by_master_member_id IS NULL
                AND revocation_reason IS NULL)
            OR
            (certificate_status = 'REVOKED'
                AND revoked_at IS NOT NULL
                AND revoked_at >= issued_at
                AND revoked_by_master_member_id IS NOT NULL
                AND revocation_reason IS NOT NULL
                AND length(btrim(revocation_reason)) BETWEEN 1 AND 1000)
        );

COMMENT ON COLUMN public.certificates.certificate_id IS
    'Permanent, case-sensitive identifier. The 12-character suffix uses the USC Alpha 56-character alphabet and is generated from cryptographically secure random bytes.';
COMMENT ON COLUMN public.certificates.issued_at IS
    'Original official issuance timestamp stored with timezone. Set once during approval/issuance; never changed by viewing or reprinting. Display the date in the chapter timezone (Asia/Manila).';
COMMENT ON COLUMN public.certificates.issued_by_master_member_id IS
    'Master Member identity of the Admin 1 or Admin 2 who officially issued the certificate.';
COMMENT ON COLUMN public.certificates.member_id_snapshot IS
    'Permanent Member ID copied into the issued certificate record.';
COMMENT ON COLUMN public.certificates.member_name_snapshot IS
    'Member name frozen at the time of official issuance for faithful future reprints.';
COMMENT ON COLUMN public.certificates.membership_type_snapshot IS
    'Membership classification frozen at the time of official issuance.';
COMMENT ON COLUMN public.certificates.membership_month_snapshot IS
    'Membership month frozen at the time of official issuance.';
COMMENT ON COLUMN public.certificates.membership_year_snapshot IS
    'Membership year frozen at the time of official issuance.';
COMMENT ON COLUMN public.certificates.certificate_status IS
    'ISSUED or permanently REVOKED. A revoked certificate cannot be reissued or restored.';
COMMENT ON COLUMN public.certificates.revoked_at IS
    'Original revocation timestamp. Set once by the Admin 1 revocation RPC and never changed.';
COMMENT ON COLUMN public.certificates.revoked_by_master_member_id IS
    'Master Member identity of the Admin 1 who revoked the certificate.';
COMMENT ON COLUMN public.certificates.revocation_reason IS
    'Internal reason recorded by Admin 1. It is not returned by public verification.';

-- Protect the permanent certificate identity and original issuance details.
-- The sole permitted state transition is ISSUED -> REVOKED, once, with a
-- complete revocation timestamp, administrator, and reason.
CREATE OR REPLACE FUNCTION public.prevent_certificate_issued_identity_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
    v_authenticated_admin_master_member_id uuid;
BEGIN
    -- Issuance is permitted only through an authenticated Admin 1/Admin 2
    -- context, and the stored issuer must be the caller's actual linked member.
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
           OR NEW.revocation_reason IS NOT NULL THEN
            RAISE EXCEPTION 'A certificate must be created in ISSUED state and cannot be inserted as revoked.'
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
        RAISE EXCEPTION 'Issued certificate identity and original issuance details are immutable.'
            USING ERRCODE = '55000';
    END IF;

    IF OLD.certificate_status = 'REVOKED' THEN
        IF NEW.certificate_status IS DISTINCT FROM OLD.certificate_status
           OR NEW.revoked_at IS DISTINCT FROM OLD.revoked_at
           OR NEW.revoked_by_master_member_id IS DISTINCT FROM OLD.revoked_by_master_member_id
           OR NEW.revocation_reason IS DISTINCT FROM OLD.revocation_reason THEN
            RAISE EXCEPTION 'A revoked certificate and its revocation record are permanent and immutable.'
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
               OR length(btrim(NEW.revocation_reason)) NOT BETWEEN 1 AND 1000 THEN
                RAISE EXCEPTION 'Revocation requires a valid timestamp, administrator, and reason.'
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

CREATE TRIGGER trg_certificates_issued_identity_immutable
    BEFORE INSERT OR UPDATE OR DELETE ON public.certificates
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_certificate_issued_identity_change();

REVOKE ALL ON FUNCTION public.prevent_certificate_issued_identity_change()
    FROM PUBLIC, anon, authenticated, service_role;

-- Keep row-level member SELECT protection. All certificate writes go through
-- guarded RPCs; direct mutation is closed to browser roles and service_role.
REVOKE ALL PRIVILEGES ON TABLE public.certificates
    FROM PUBLIC, anon, service_role;
-- Remove obsolete direct-write policies. Certificate changes now occur
-- only through the role-checked SECURITY DEFINER RPC functions below.
DROP POLICY IF EXISTS certificates_admin_1_insert ON public.certificates;
DROP POLICY IF EXISTS certificates_admin_1_update ON public.certificates;
DROP POLICY IF EXISTS certificates_admin_1_delete ON public.certificates;

-- Authenticated members retain SELECT only; MAINTAIN is also explicitly
-- revoked because this project runs PostgreSQL 17.6.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
    ON TABLE public.certificates FROM authenticated;
GRANT SELECT ON TABLE public.certificates TO authenticated;

-- The member SELECT policy cannot safely query member_auth_accounts directly:
-- authenticated has no SELECT grant on that table, and its RLS is enabled with
-- no browser-facing policies. Use a narrow ownership predicate in the existing
-- non-exposed usc_alpha_private schema. This avoids creating another public RPC.
-- The function runs as its trusted owner to inspect the private Auth-to-member
-- link, but returns only whether the supplied member UUID belongs to auth.uid().
-- Authenticated needs schema USAGE to resolve the helper inside the RLS policy;
-- this does not grant table access or access to other functions without EXECUTE.
GRANT USAGE ON SCHEMA usc_alpha_private TO authenticated;

CREATE OR REPLACE FUNCTION usc_alpha_private.is_current_user_certificate_owner(
    p_master_member_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT
        auth.uid() IS NOT NULL
        AND public.is_current_user_authenticated_member()
        AND EXISTS (
            SELECT 1
            FROM public.member_auth_accounts AS maa
            WHERE maa.auth_user_id = auth.uid()
              AND maa.master_member_id = p_master_member_id
        );
$function$;

-- Ensure the definer is the trusted database owner that can inspect the
-- RLS-protected Auth-to-member mapping without granting callers table access.
ALTER FUNCTION usc_alpha_private.is_current_user_certificate_owner(uuid)
    OWNER TO postgres;

COMMENT ON FUNCTION usc_alpha_private.is_current_user_certificate_owner(uuid) IS
    'RLS helper: returns true only when the active authenticated USC Alpha member owns the supplied Master Member UUID. Does not expose member_auth_accounts.';

-- Functions are executable by PUBLIC by default. Restrict this helper to the
-- authenticated role that evaluates the member certificate SELECT policy.
REVOKE ALL ON FUNCTION usc_alpha_private.is_current_user_certificate_owner(uuid)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION usc_alpha_private.is_current_user_certificate_owner(uuid)
    TO authenticated;

-- Replace the old policy whose direct member_auth_accounts subquery fails for
-- authenticated callers because they have no SELECT privilege on that table.
DROP POLICY IF EXISTS certificates_authenticated_select ON public.certificates;
CREATE POLICY certificates_authenticated_select
    ON public.certificates
    FOR SELECT
    TO authenticated
    USING (
        usc_alpha_private.is_current_user_certificate_owner(certificates.master_member_id)
    );

-- The existing certificates_admin_1_select policy is intentionally retained.

-- --------------------------------------------------------------------------
-- 2. Certificate request history.
--    Direct table access is closed; callers use narrowly scoped RPC functions.
-- --------------------------------------------------------------------------

CREATE TABLE public.certificate_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    master_member_id uuid NOT NULL
        REFERENCES public.master_members(id) ON DELETE RESTRICT,
    status text NOT NULL DEFAULT 'PENDING',
    requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    reviewed_at timestamptz,
    reviewed_by_master_member_id uuid
        REFERENCES public.master_members(id) ON DELETE RESTRICT,
    rejection_reason text,
    CONSTRAINT certificate_requests_status_check
        CHECK (status IN ('PENDING', 'REJECTED', 'ISSUED')),
    CONSTRAINT certificate_requests_review_state_check
        CHECK (
            (status = 'PENDING'
                AND reviewed_at IS NULL
                AND reviewed_by_master_member_id IS NULL
                AND rejection_reason IS NULL)
            OR
            (status = 'REJECTED'
                AND reviewed_at IS NOT NULL
                AND reviewed_by_master_member_id IS NOT NULL
                AND rejection_reason IS NOT NULL
                AND length(btrim(rejection_reason)) > 0)
            OR
            (status = 'ISSUED'
                AND reviewed_at IS NOT NULL
                AND reviewed_by_master_member_id IS NOT NULL
                AND rejection_reason IS NULL)
        )
);

CREATE INDEX certificates_status_issued_at_idx
    ON public.certificates(certificate_status, issued_at DESC);

CREATE UNIQUE INDEX certificate_requests_one_pending_per_member
    ON public.certificate_requests(master_member_id)
    WHERE status = 'PENDING';

CREATE INDEX certificate_requests_member_history_idx
    ON public.certificate_requests(master_member_id, requested_at DESC);

CREATE INDEX certificate_requests_admin_queue_idx
    ON public.certificate_requests(status, requested_at DESC);

ALTER TABLE public.certificate_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.certificate_requests
    FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON TABLE public.certificate_requests IS
    'Append-preserving request history for USC Alpha membership certificates. Browser access is through guarded RPC functions only.';
COMMENT ON COLUMN public.certificate_requests.status IS
    'PENDING requests may be issued or rejected. REJECTED history is retained and a new request may be submitted. ISSUED is final.';

-- --------------------------------------------------------------------------
-- 3. Member: retrieve the signed-in member's own certificate/request overview.
-- --------------------------------------------------------------------------

-- Returns the caller's linked member record plus their own certificate
-- status. A revoked certificate remains visible as REVOKED, but frontend code
-- must not present it as a valid certificate for printing/verification.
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
            ' ',
            mm.first_name,
            mm.middle_name,
            mm.last_name,
            mm.suffix
        ) AS member_name,
        mm.membership_type,
        mm.membership_month,
        mm.membership_year,
        latest_request.id AS latest_request_id,
        latest_request.status AS latest_request_status,
        latest_request.requested_at AS latest_request_at,
        latest_request.rejection_reason,
        c.certificate_id,
        c.certificate_status,
        c.issued_at,
        c.revoked_at,
        c.member_id_snapshot AS certificate_member_id,
        c.member_name_snapshot AS certificate_member_name,
        c.membership_type_snapshot AS certificate_membership_type,
        c.membership_month_snapshot AS certificate_membership_month,
        c.membership_year_snapshot AS certificate_membership_year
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
    WHERE maa.auth_user_id = auth.uid()
      AND mm.active IS TRUE;
END;
$function$;

-- --------------------------------------------------------------------------
-- 4. Member: request one certificate for their own linked Master Member.
--    Duplicate clicks return the existing PENDING request; they do not create
--    another row. A member with an issued certificate cannot request another.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.request_my_certificate()
RETURNS TABLE (
    request_id uuid,
    request_status text,
    requested_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_master_member_id uuid;
    v_request_id uuid;
    v_requested_at timestamptz;
BEGIN
    IF auth.uid() IS NULL
       OR NOT public.is_current_user_authenticated_member() THEN
        RAISE EXCEPTION 'Active authenticated USC Alpha membership is required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT maa.master_member_id
      INTO v_master_member_id
    FROM public.member_auth_accounts AS maa
    WHERE maa.auth_user_id = auth.uid();

    IF v_master_member_id IS NULL THEN
        RAISE EXCEPTION 'Authenticated member link could not be resolved.'
            USING ERRCODE = '42501';
    END IF;

    -- Serialize requests and issuance against the Master Member record.
    PERFORM 1
    FROM public.master_members AS mm
    WHERE mm.id = v_master_member_id
      AND mm.active IS TRUE
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active Master Member record not found.'
            USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.certificates AS c
        WHERE c.master_member_id = v_master_member_id
    ) THEN
        RAISE EXCEPTION 'An official certificate has already been issued for this member.'
            USING ERRCODE = '23505';
    END IF;

    SELECT cr.id, cr.requested_at
      INTO v_request_id, v_requested_at
    FROM public.certificate_requests AS cr
    WHERE cr.master_member_id = v_master_member_id
      AND cr.status = 'PENDING'
    ORDER BY cr.requested_at DESC
    LIMIT 1;

    IF FOUND THEN
        RETURN QUERY
        SELECT v_request_id, 'PENDING'::text, v_requested_at;
        RETURN;
    END IF;

    INSERT INTO public.certificate_requests (master_member_id)
    VALUES (v_master_member_id)
    RETURNING id, certificate_requests.requested_at
         INTO v_request_id, v_requested_at;

    INSERT INTO public.audit_logs (
        actor_master_member_id,
        action,
        target_master_member_id,
        details
    )
    VALUES (
        v_master_member_id,
        'CERTIFICATE_REQUESTED',
        v_master_member_id,
        pg_catalog.jsonb_build_object('request_id', v_request_id)
    );

    RETURN QUERY
    SELECT v_request_id, 'PENDING'::text, v_requested_at;
END;
$function$;

-- --------------------------------------------------------------------------
-- 5. Admin 1 / Admin 2: request queue with only certificate-review fields.
--    No addresses, DOB, phone numbers, or contact email are returned.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_certificate_requests_admin()
RETURNS TABLE (
    request_id uuid,
    member_id text,
    member_name text,
    membership_type text,
    membership_month smallint,
    membership_year smallint,
    member_active boolean,
    request_status text,
    requested_at timestamptz,
    reviewed_at timestamptz,
    reviewed_by_name text,
    rejection_reason text,
    certificate_id text,
    certificate_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
    IF auth.uid() IS NULL
       OR NOT (
            public.is_current_user_admin_1()
            OR public.is_current_user_admin_2()
       ) THEN
        RAISE EXCEPTION 'Admin 1 or Admin 2 authorization is required.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        cr.id,
        mm.member_id,
        pg_catalog.concat_ws(
            ' ', mm.first_name, mm.middle_name, mm.last_name, mm.suffix
        ),
        mm.membership_type,
        mm.membership_month,
        mm.membership_year,
        mm.active,
        cr.status,
        cr.requested_at,
        cr.reviewed_at,
        pg_catalog.concat_ws(
            ' ', reviewer.first_name, reviewer.middle_name,
            reviewer.last_name, reviewer.suffix
        ),
        cr.rejection_reason,
        c.certificate_id,
        c.certificate_status
    FROM public.certificate_requests AS cr
    JOIN public.master_members AS mm
      ON mm.id = cr.master_member_id
    LEFT JOIN public.master_members AS reviewer
      ON reviewer.id = cr.reviewed_by_master_member_id
    LEFT JOIN public.certificates AS c
      ON c.master_member_id = cr.master_member_id
    ORDER BY
        CASE WHEN cr.status = 'PENDING' THEN 0 ELSE 1 END,
        cr.requested_at DESC,
        cr.id DESC;
END;
$function$;

-- --------------------------------------------------------------------------
-- 6. Admin 1 / Admin 2: atomically approve and issue one permanent certificate.
--    The issuance timestamp, issuer, identity, and membership snapshots are
--    captured in this transaction. The request and certificate cannot split.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.issue_certificate_request(p_request_id uuid)
RETURNS TABLE (
    request_id uuid,
    certificate_id text,
    issued_at timestamptz,
    member_id text,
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
    v_request_status text;
    v_member_id text;
    v_member_name text;
    v_membership_type text;
    v_membership_month smallint;
    v_membership_year smallint;
    v_member_active boolean;
    v_certificate_id text;
    v_issued_at timestamptz;
    v_certificate_suffix text;
    v_random_byte integer;
    v_certificate_alphabet CONSTANT text :=
        'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjklmnpqrstuvwxyz23456789';
BEGIN
    IF auth.uid() IS NULL
       OR NOT (
            public.is_current_user_admin_1()
            OR public.is_current_user_admin_2()
       ) THEN
        RAISE EXCEPTION 'Admin 1 or Admin 2 authorization is required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT maa.master_member_id
      INTO v_admin_master_member_id
    FROM public.member_auth_accounts AS maa
    WHERE maa.auth_user_id = auth.uid();

    IF v_admin_master_member_id IS NULL THEN
        RAISE EXCEPTION 'Administrator member identity could not be resolved.'
            USING ERRCODE = '42501';
    END IF;

    -- Read the target ID without locking the request, then lock the member
    -- first. Request submission and all review decisions use this same lock
    -- order (Master Member -> Request) to avoid request/issuance deadlocks.
    SELECT cr.master_member_id
      INTO v_target_master_member_id
    FROM public.certificate_requests AS cr
    WHERE cr.id = p_request_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate request not found.'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT
        mm.member_id,
        pg_catalog.concat_ws(
            ' ', mm.first_name, mm.middle_name, mm.last_name, mm.suffix
        ),
        mm.membership_type,
        mm.membership_month,
        mm.membership_year,
        mm.active
    INTO
        v_member_id,
        v_member_name,
        v_membership_type,
        v_membership_month,
        v_membership_year,
        v_member_active
    FROM public.master_members AS mm
    WHERE mm.id = v_target_master_member_id
    FOR UPDATE;

    IF NOT FOUND OR v_member_active IS NOT TRUE THEN
        RAISE EXCEPTION 'The requested Master Member is not active; certificate cannot be issued.'
            USING ERRCODE = '22023';
    END IF;

    SELECT cr.master_member_id, cr.status
      INTO v_target_master_member_id, v_request_status
    FROM public.certificate_requests AS cr
    WHERE cr.id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate request not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_request_status <> 'PENDING' THEN
        RAISE EXCEPTION 'Only a PENDING certificate request can be issued.'
            USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.certificates AS c
        WHERE c.master_member_id = v_target_master_member_id
    ) THEN
        RAISE EXCEPTION 'A permanent certificate already exists for this member.'
            USING ERRCODE = '23505';
    END IF;

    v_issued_at := pg_catalog.clock_timestamp();

    -- Generate 12 characters using the same 56-character alphabet as
    -- USC Alpha Member IDs. Preserve case: Certificate IDs are
    -- case-sensitive. Use cryptographically secure random bytes.
    -- Reject byte values 224-255 so each of the 56 characters has
    -- exactly four accepted byte values (no modulo-reduction bias).
    -- Retry the complete suffix if a Certificate ID collision occurs.
    LOOP
        v_certificate_suffix := '';

        FOR i IN 1..12 LOOP
            LOOP
                v_random_byte := pg_catalog.get_byte(
                    extensions.gen_random_bytes(1),
                    0
                );
                EXIT WHEN v_random_byte < 224;
            END LOOP;

            v_certificate_suffix := v_certificate_suffix ||
                pg_catalog.substr(
                    v_certificate_alphabet,
                    (v_random_byte % 56) + 1,
                    1
                );
        END LOOP;

        v_certificate_id := 'USC-ALPHA-CERT-' || v_certificate_suffix;

        EXIT WHEN NOT EXISTS (
            SELECT 1
            FROM public.certificates AS existing_certificate
            WHERE existing_certificate.certificate_id = v_certificate_id
        );
    END LOOP;

    INSERT INTO public.certificates (
        master_member_id,
        certificate_id,
        created_at,
        updated_at,
        issued_at,
        issued_by_master_member_id,
        member_id_snapshot,
        member_name_snapshot,
        membership_type_snapshot,
        membership_month_snapshot,
        membership_year_snapshot,
        certificate_status
    )
    VALUES (
        v_target_master_member_id,
        v_certificate_id,
        v_issued_at,
        v_issued_at,
        v_issued_at,
        v_admin_master_member_id,
        v_member_id,
        v_member_name,
        v_membership_type,
        v_membership_month,
        v_membership_year,
        'ISSUED'
    );

    UPDATE public.certificate_requests AS cr
    SET
        status = 'ISSUED',
        reviewed_at = v_issued_at,
        reviewed_by_master_member_id = v_admin_master_member_id,
        rejection_reason = NULL
    WHERE cr.id = p_request_id;

    INSERT INTO public.audit_logs (
        actor_master_member_id,
        action,
        target_master_member_id,
        details
    )
    VALUES (
        v_admin_master_member_id,
        'CERTIFICATE_REQUEST_APPROVED_AND_ISSUED',
        v_target_master_member_id,
        pg_catalog.jsonb_build_object(
            'request_id', p_request_id,
            'certificate_id', v_certificate_id,
            'issued_at', v_issued_at
        )
    );

    RETURN QUERY
    SELECT
        p_request_id,
        v_certificate_id,
        v_issued_at,
        v_member_id,
        v_member_name,
        v_membership_type,
        v_membership_month,
        v_membership_year;
END;
$function$;

-- --------------------------------------------------------------------------
-- 7. Admin 1 / Admin 2: reject a pending request with a recorded reason.
--    Rejected history remains, and the member may submit a fresh request.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.reject_certificate_request(
    p_request_id uuid,
    p_rejection_reason text
)
RETURNS TABLE (
    request_id uuid,
    request_status text,
    reviewed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_admin_master_member_id uuid;
    v_target_master_member_id uuid;
    v_request_status text;
    v_reason text;
    v_reviewed_at timestamptz;
BEGIN
    IF auth.uid() IS NULL
       OR NOT (
            public.is_current_user_admin_1()
            OR public.is_current_user_admin_2()
       ) THEN
        RAISE EXCEPTION 'Admin 1 or Admin 2 authorization is required.'
            USING ERRCODE = '42501';
    END IF;

    v_reason := NULLIF(pg_catalog.btrim(p_rejection_reason), '');
    IF v_reason IS NULL OR pg_catalog.char_length(v_reason) > 1000 THEN
        RAISE EXCEPTION 'A rejection reason of 1 to 1000 characters is required.'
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

    -- Keep the same Master Member -> Request lock order used by request and
    -- issuance operations. A rejected request can later be requested again.
    SELECT cr.master_member_id
      INTO v_target_master_member_id
    FROM public.certificate_requests AS cr
    WHERE cr.id = p_request_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate request not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
    FROM public.master_members AS mm
    WHERE mm.id = v_target_master_member_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Requested Master Member record not found.'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT cr.master_member_id, cr.status
      INTO v_target_master_member_id, v_request_status
    FROM public.certificate_requests AS cr
    WHERE cr.id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate request not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_request_status <> 'PENDING' THEN
        RAISE EXCEPTION 'Only a PENDING certificate request can be rejected.'
            USING ERRCODE = '22023';
    END IF;

    v_reviewed_at := pg_catalog.clock_timestamp();

    UPDATE public.certificate_requests AS cr
    SET
        status = 'REJECTED',
        reviewed_at = v_reviewed_at,
        reviewed_by_master_member_id = v_admin_master_member_id,
        rejection_reason = v_reason
    WHERE cr.id = p_request_id;

    INSERT INTO public.audit_logs (
        actor_master_member_id,
        action,
        target_master_member_id,
        details
    )
    VALUES (
        v_admin_master_member_id,
        'CERTIFICATE_REQUEST_REJECTED',
        v_target_master_member_id,
        pg_catalog.jsonb_build_object(
            'request_id', p_request_id,
            'rejection_reason', v_reason
        )
    );

    RETURN QUERY
    SELECT p_request_id, 'REJECTED'::text, v_reviewed_at;
END;
$function$;

-- --------------------------------------------------------------------------
-- 8. Admin 1 only: permanently revoke an issued certificate.
--    Admin 2 may review, reject, and issue, but cannot revoke an issued record.
--    A certificate cannot be restored or reissued after revocation.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.revoke_certificate(
    p_certificate_id text,
    p_revocation_reason text
)
RETURNS TABLE (
    certificate_id text,
    certificate_status text,
    issued_at timestamptz,
    revoked_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_admin_master_member_id uuid;
    v_target_master_member_id uuid;
    v_certificate_id text;
    v_certificate_status text;
    v_revocation_reason text;
    v_revoked_at timestamptz;
    v_issued_at timestamptz;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_current_user_admin_1() THEN
        RAISE EXCEPTION 'Active Admin 1 authorization is required to revoke a certificate.'
            USING ERRCODE = '42501';
    END IF;

    -- Certificate IDs contain upper- and lowercase characters; preserve
    -- case and trim only surrounding whitespace.
    v_certificate_id := NULLIF(pg_catalog.btrim(p_certificate_id), '');
    IF v_certificate_id IS NULL THEN
        RAISE EXCEPTION 'Certificate ID is required.'
            USING ERRCODE = '22023';
    END IF;

    v_revocation_reason := NULLIF(pg_catalog.btrim(p_revocation_reason), '');
    IF v_revocation_reason IS NULL
       OR pg_catalog.char_length(v_revocation_reason) > 1000 THEN
        RAISE EXCEPTION 'A revocation reason of 1 to 1000 characters is required.'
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

    -- Keep the same Member -> Certificate lock order used by issuance.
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

    SELECT c.certificate_status, c.issued_at
      INTO v_certificate_status, v_issued_at
    FROM public.certificates AS c
    WHERE c.master_member_id = v_target_master_member_id
      AND c.certificate_id = v_certificate_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Certificate not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_certificate_status <> 'ISSUED' THEN
        RAISE EXCEPTION 'Only an ISSUED certificate may be revoked. Revocation is permanent.'
            USING ERRCODE = '22023';
    END IF;

    v_revoked_at := pg_catalog.clock_timestamp();

    UPDATE public.certificates AS c
    SET
        certificate_status = 'REVOKED',
        revoked_at = v_revoked_at,
        revoked_by_master_member_id = v_admin_master_member_id,
        revocation_reason = v_revocation_reason
    WHERE c.master_member_id = v_target_master_member_id
      AND c.certificate_id = v_certificate_id;

    INSERT INTO public.audit_logs (
        actor_master_member_id,
        action,
        target_master_member_id,
        details
    )
    VALUES (
        v_admin_master_member_id,
        'CERTIFICATE_REVOKED',
        v_target_master_member_id,
        pg_catalog.jsonb_build_object(
            'certificate_id', v_certificate_id,
            'issued_at', v_issued_at,
            'revoked_at', v_revoked_at,
            'revocation_reason', v_revocation_reason
        )
    );

    RETURN QUERY
    SELECT v_certificate_id, 'REVOKED'::text, v_issued_at, v_revoked_at;
END;
$function$;

-- --------------------------------------------------------------------------
-- 9. Public: verify by Certificate ID only.
--    A revoked record is found but explicitly returned as REVOKED, never VALID.
--    Revocation reason and administrator identity remain private.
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
    -- Certificate IDs contain upper- and lowercase characters; preserve
    -- case and trim only surrounding whitespace.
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
        c.member_name_snapshot,
        c.membership_type_snapshot,
        c.issued_at
    INTO
        v_certificate_status,
        v_member_id,
        v_member_name,
        v_membership_type,
        v_issued_at
    FROM public.certificates AS c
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

-- --------------------------------------------------------------------------
-- 10. Function execution permissions.
--     Private operations are available only to authenticated callers; every
--     function also validates the caller's linked member or administrator role.
--     Public callers can execute only the minimal Certificate-ID verifier.
-- --------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.get_my_certificate_overview()
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_certificate_overview()
    TO authenticated;

REVOKE ALL ON FUNCTION public.request_my_certificate()
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_my_certificate()
    TO authenticated;

REVOKE ALL ON FUNCTION public.get_certificate_requests_admin()
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_certificate_requests_admin()
    TO authenticated;

REVOKE ALL ON FUNCTION public.issue_certificate_request(uuid)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.issue_certificate_request(uuid)
    TO authenticated;

REVOKE ALL ON FUNCTION public.reject_certificate_request(uuid, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_certificate_request(uuid, text)
    TO authenticated;

REVOKE ALL ON FUNCTION public.revoke_certificate(text, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_certificate(text, text)
    TO authenticated;

REVOKE ALL ON FUNCTION public.verify_certificate(text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.verify_certificate(text)
    TO anon, authenticated;

COMMIT;

-- END REVIEW-ONLY MIGRATION — V5 SUPERSEDES V1, V2, V3, AND V4 FOR REVIEW; APPLY ONLY AFTER APPROVAL
