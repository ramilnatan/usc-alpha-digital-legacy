-- ============================================================================
-- USC ALPHA — CERTIFICATE REQUEST, APPROVAL, AND ISSUANCE
-- REVIEW ONLY — DO NOT APPLY UNTIL REVIEWED AND APPROVED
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
--   * Public verification accepts Certificate ID only and returns minimal
--     certificate information, never private profile/contact/address fields.
--
-- Existing public.certificates unique constraints are intentionally retained.
-- The migration stops if certificates already contain rows, so a future
-- certificate cannot be silently backfilled with an invented issuance date.
-- ============================================================================

BEGIN;

DO $migration_guard$
BEGIN
    IF EXISTS (SELECT 1 FROM public.certificates LIMIT 1) THEN
        RAISE EXCEPTION
            'Certificate migration halted: public.certificates is no longer empty. Review and explicitly backfill existing certificate records before applying this migration.';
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
    ADD CONSTRAINT certificates_issued_by_master_member_fkey
        FOREIGN KEY (issued_by_master_member_id)
        REFERENCES public.master_members(id)
        ON DELETE RESTRICT,
    ADD CONSTRAINT certificates_certificate_id_format_check
        CHECK (certificate_id ~ '^USC-ALPHA-CERT-[A-F0-9]{32}$'),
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
        CHECK (membership_year_snapshot >= 1);

COMMENT ON COLUMN public.certificates.issued_at IS
    'Original official issuance timestamp. Set once during approval/issuance; never changed by viewing or reprinting.';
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

-- Protect the permanent certificate identity and original issuance timestamp
-- against ordinary UPDATE statements, including future admin UI changes.
CREATE OR REPLACE FUNCTION public.prevent_certificate_issued_identity_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
    IF NEW.master_member_id IS DISTINCT FROM OLD.master_member_id
       OR NEW.certificate_id IS DISTINCT FROM OLD.certificate_id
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

    RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_certificates_issued_identity_immutable
    BEFORE UPDATE ON public.certificates
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_certificate_issued_identity_change();

REVOKE ALL ON FUNCTION public.prevent_certificate_issued_identity_change()
    FROM PUBLIC, anon, authenticated;

-- Keep row-level member SELECT protection. All certificate writes go through
-- the transaction-safe issuance RPC, not arbitrary browser table mutations.
REVOKE ALL PRIVILEGES ON TABLE public.certificates FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
    ON TABLE public.certificates FROM authenticated;
GRANT SELECT ON TABLE public.certificates TO authenticated;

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

CREATE UNIQUE INDEX certificate_requests_one_pending_per_member
    ON public.certificate_requests(master_member_id)
    WHERE status = 'PENDING';

CREATE INDEX certificate_requests_member_history_idx
    ON public.certificate_requests(master_member_id, requested_at DESC);

CREATE INDEX certificate_requests_admin_queue_idx
    ON public.certificate_requests(status, requested_at DESC);

ALTER TABLE public.certificate_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.certificate_requests FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.certificate_requests IS
    'Append-preserving request history for USC Alpha membership certificates. Browser access is through guarded RPC functions only.';

-- --------------------------------------------------------------------------
-- 3. Member: retrieve the signed-in member's own certificate/request overview.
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
    issued_at timestamptz,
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
        c.issued_at,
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
    rejection_reason text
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
        cr.rejection_reason
    FROM public.certificate_requests AS cr
    JOIN public.master_members AS mm
      ON mm.id = cr.master_member_id
    LEFT JOIN public.master_members AS reviewer
      ON reviewer.id = cr.reviewed_by_master_member_id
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
    v_certificate_id :=
        'USC-ALPHA-CERT-' ||
        pg_catalog.upper(pg_catalog.encode(extensions.gen_random_bytes(16), 'hex'));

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
        membership_year_snapshot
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
        v_membership_year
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
-- 8. Public: verify by Certificate ID only.
--    Returns only certificate/member identity and official issue information.
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.verify_certificate(p_certificate_id text)
RETURNS TABLE (
    found boolean,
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
BEGIN
    v_certificate_id := NULLIF(pg_catalog.upper(pg_catalog.btrim(p_certificate_id)), '');

    IF v_certificate_id IS NULL THEN
        RETURN QUERY
        SELECT false, 'NOT_FOUND'::text, NULL::text, NULL::text,
               NULL::text, NULL::text, NULL::text, NULL::timestamptz;
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        true,
        'VALID'::text,
        c.certificate_id,
        c.member_id_snapshot,
        c.member_name_snapshot,
        c.membership_type_snapshot,
        'USC Alpha'::text,
        c.issued_at
    FROM public.certificates AS c
    WHERE c.certificate_id = v_certificate_id;

    IF NOT FOUND THEN
        RETURN QUERY
        SELECT false, 'NOT_FOUND'::text, NULL::text, NULL::text,
               NULL::text, NULL::text, NULL::text, NULL::timestamptz;
    END IF;
END;
$function$;

-- --------------------------------------------------------------------------
-- 9. Function execution permissions.
--    Every private function checks auth.uid() and the linked active member or
--    administrator role itself. Public can execute only the minimal verifier.
-- --------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.get_my_certificate_overview()
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_certificate_overview()
    TO authenticated;

REVOKE ALL ON FUNCTION public.request_my_certificate()
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_my_certificate()
    TO authenticated;

REVOKE ALL ON FUNCTION public.get_certificate_requests_admin()
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_certificate_requests_admin()
    TO authenticated;

REVOKE ALL ON FUNCTION public.issue_certificate_request(uuid)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_certificate_request(uuid)
    TO authenticated;

REVOKE ALL ON FUNCTION public.reject_certificate_request(uuid, text)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reject_certificate_request(uuid, text)
    TO authenticated;

REVOKE ALL ON FUNCTION public.verify_certificate(text)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_certificate(text)
    TO anon, authenticated;

COMMIT;

-- END REVIEW-ONLY MIGRATION
