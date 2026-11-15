-- ============================================================================
-- USC ALPHA — MEMBER REGISTRATION CLAIM MANAGEMENT
-- STATUS: APPLIED TO THE EXISTING SUPABASE PROJECT
--
-- Purpose:
--   1. Report membership, linked-account, and latest registration-claim status
--      separately for one selected Master Member.
--   2. Generate a registration claim by the public Member ID, resolving the
--      internal Master Member UUID inside the database and delegating actual
--      code creation to the existing generate_member_registration_claim().
--   3. Revoke an unused ACTIVE registration claim by public Member ID.
--
-- Permissions:
--   These registration-claim management RPCs allow an active Admin #1 OR
--   active Admin #2, matching the existing registration-claim authorization
--   policy. The current frontend implementation phase may expose the panel to
--   Admin #1 only; Admin #2 frontend integration is a later phase.
--
-- Security rationale:
--   The four affected tables have RLS enabled and authenticated has no direct
--   table privileges. SECURITY DEFINER is therefore used only for these
--   narrow, authenticated administrator RPCs. Each function checks auth.uid()
--   and active Admin #1/Admin #2 authorization, uses an empty search_path, and
--   fully qualifies referenced objects. EXECUTE is revoked from PUBLIC and
--   anon, then granted only to authenticated.
--
-- Explicitly unchanged:
--   - No table, column, index, constraint, trigger, policy, or storage changes.
--   - No changes to the existing generate_member_registration_claim() body.
--   - No changes to member lifecycle functions.
--   - No automatic claim expiry. ACTIVE claims remain valid until consumed or
--     manually revoked, according to the approved USC Alpha policy.
--   - Plaintext registration codes are returned only by the generation RPC;
--     the existing generator stores only the SHA-256 hash and does not log the
--     plaintext code.
--
-- VOLATILITY NOTE:
--   The status RPC is explicitly VOLATILE because its authorization gate calls
--   the existing is_current_user_admin_1()/is_current_user_admin_2() helpers,
--   which are currently catalogued as VOLATILE in this project.
--
-- DEPLOYMENT RECORD:
--   Approved and applied under migration history name
--   add_member_registration_claim_management_v3.
--   See the companion README.md for deployment and verification details.-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Read-only account and registration-claim status for one Master Member.
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.get_admin_member_registration_status(
    p_member_id text
)
RETURNS TABLE (
    member_id text,
    member_active boolean,
    account_linked boolean,
    registration_claim_status text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_member_id text;
    v_member_active boolean;
    v_account_linked boolean;
    v_registration_claim_status text;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT (
        public.is_current_user_admin_1()
        OR public.is_current_user_admin_2()
    ) THEN
        RAISE EXCEPTION 'Active administrator authorization required.'
            USING ERRCODE = '42501';
    END IF;

    IF NULLIF(pg_catalog.btrim(p_member_id), '') IS NULL THEN
        RAISE EXCEPTION 'Member ID is required.'
            USING ERRCODE = '22023';
    END IF;

    -- Capture membership, account, and claim status in one SQL statement.
    -- Under PostgreSQL READ COMMITTED, every part of this statement (including
    -- its EXISTS and scalar subquery) uses the same statement snapshot.
    SELECT
        mm.member_id,
        mm.active,
        EXISTS (
            SELECT 1
            FROM public.member_auth_accounts AS maa
            WHERE maa.master_member_id = mm.id
        ),
        COALESCE(
            (
                SELECT mrc.status
                FROM public.member_registration_claims AS mrc
                WHERE mrc.master_member_id = mm.id
                ORDER BY mrc.created_at DESC, mrc.id DESC
                LIMIT 1
            ),
            'NONE'::text
        )
    INTO
        v_member_id,
        v_member_active,
        v_account_linked,
        v_registration_claim_status
    FROM public.master_members AS mm
    WHERE mm.member_id = pg_catalog.btrim(p_member_id);

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Master Member record not found.'
            USING ERRCODE = 'P0002';
    END IF;

    RETURN QUERY
    SELECT
        v_member_id,
        v_member_active,
        v_account_linked,
        v_registration_claim_status;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 2. Generate by public Member ID; never expose the internal UUID to React.
--    The existing generator continues to enforce active status, no linked
--    Auth account, no existing ACTIVE claim, random code creation, SHA-256
--    hash storage, and generation audit logging.
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.generate_member_registration_claim_by_member_id(
    p_member_id text
)
RETURNS TABLE (
    member_id text,
    registration_code text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_target_master_member_id uuid;
    v_target_member_id text;
    v_target_active boolean;
    v_registration_code text;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT (
        public.is_current_user_admin_1()
        OR public.is_current_user_admin_2()
    ) THEN
        RAISE EXCEPTION 'Active administrator authorization required.'
            USING ERRCODE = '42501';
    END IF;

    IF NULLIF(pg_catalog.btrim(p_member_id), '') IS NULL THEN
        RAISE EXCEPTION 'Member ID is required.'
            USING ERRCODE = '22023';
    END IF;

    -- Serialize this operation with lifecycle changes and manual revocation.
    -- The existing generator takes the same target-row lock before creation.
    SELECT
        mm.id,
        mm.member_id,
        mm.active
    INTO
        v_target_master_member_id,
        v_target_member_id,
        v_target_active
    FROM public.master_members AS mm
    WHERE mm.member_id = pg_catalog.btrim(p_member_id)
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Master Member record not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_target_active IS NOT TRUE THEN
        RAISE EXCEPTION 'Inactive Master Member cannot receive a registration claim.'
            USING ERRCODE = '22023';
    END IF;

    -- The existing function repeats the authoritative account, active-status,
    -- and existing-ACTIVE-claim checks under the same transaction/row lock.
    v_registration_code := public.generate_member_registration_claim(
        v_target_master_member_id
    );

    RETURN QUERY
    SELECT v_target_member_id, v_registration_code;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 3. Manually revoke the one unused ACTIVE claim for a selected Master Member.
--    The member-row lock serializes this with generation and deactivation.
--    The raw code is never read or returned; only the claim UUID is included
--    in the audit record. Previously revoked claims remain revoked.
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.revoke_member_registration_claim_by_member_id(
    p_member_id text
)
RETURNS TABLE (
    member_id text,
    claim_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor_master_member_id uuid;
    v_target_master_member_id uuid;
    v_target_member_id text;
    v_claim_id uuid;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT (
        public.is_current_user_admin_1()
        OR public.is_current_user_admin_2()
    ) THEN
        RAISE EXCEPTION 'Active administrator authorization required.'
            USING ERRCODE = '42501';
    END IF;

    IF NULLIF(pg_catalog.btrim(p_member_id), '') IS NULL THEN
        RAISE EXCEPTION 'Member ID is required.'
            USING ERRCODE = '22023';
    END IF;

    SELECT maa.master_member_id
    INTO v_actor_master_member_id
    FROM public.member_auth_accounts AS maa
    WHERE maa.auth_user_id = auth.uid();

    IF v_actor_master_member_id IS NULL THEN
        RAISE EXCEPTION 'Administrator identity could not be resolved.'
            USING ERRCODE = '42501';
    END IF;

    -- Match the lock used by generation and member lifecycle changes.
    SELECT
        mm.id,
        mm.member_id
    INTO
        v_target_master_member_id,
        v_target_member_id
    FROM public.master_members AS mm
    WHERE mm.member_id = pg_catalog.btrim(p_member_id)
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Master Member record not found.'
            USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.member_registration_claims AS mrc
    SET
        status = 'REVOKED',
        revoked_at = COALESCE(
            mrc.revoked_at,
            pg_catalog.clock_timestamp()
        )
    WHERE mrc.master_member_id = v_target_master_member_id
      AND mrc.status = 'ACTIVE'
    RETURNING mrc.id
    INTO v_claim_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No ACTIVE registration claim exists for this Master Member.'
            USING ERRCODE = 'P0002';
    END IF;

    INSERT INTO public.audit_logs (
        actor_master_member_id,
        action,
        target_master_member_id,
        details
    )
    VALUES (
        v_actor_master_member_id,
        'REGISTRATION_CLAIM_REVOKED',
        v_target_master_member_id,
        pg_catalog.jsonb_build_object(
            'claim_id', v_claim_id,
            'source', 'ADMIN_MEMBER_MANAGEMENT'
        )
    );

    RETURN QUERY
    SELECT v_target_member_id, 'REVOKED'::text;
END;
$function$;

-- ---------------------------------------------------------------------------
-- Explicit function privileges. Do not rely on PostgreSQL's default PUBLIC
-- EXECUTE grant for functions created in the public schema.
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.get_admin_member_registration_status(text)
    FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_admin_member_registration_status(text)
    FROM anon;
GRANT EXECUTE ON FUNCTION public.get_admin_member_registration_status(text)
    TO authenticated;

REVOKE ALL ON FUNCTION public.generate_member_registration_claim_by_member_id(text)
    FROM PUBLIC;
REVOKE ALL ON FUNCTION public.generate_member_registration_claim_by_member_id(text)
    FROM anon;
GRANT EXECUTE ON FUNCTION public.generate_member_registration_claim_by_member_id(text)
    TO authenticated;

REVOKE ALL ON FUNCTION public.revoke_member_registration_claim_by_member_id(text)
    FROM PUBLIC;
REVOKE ALL ON FUNCTION public.revoke_member_registration_claim_by_member_id(text)
    FROM anon;
GRANT EXECUTE ON FUNCTION public.revoke_member_registration_claim_by_member_id(text)
    TO authenticated;

COMMENT ON FUNCTION public.get_admin_member_registration_status(text) IS
    'Admin #1/Admin #2 read-only status for membership, linked Auth account, and latest registration claim.';

COMMENT ON FUNCTION public.generate_member_registration_claim_by_member_id(text) IS
    'Admin #1/Admin #2 wrapper that resolves a public Member ID and delegates one-time code generation to the existing UUID-based generator.';

COMMENT ON FUNCTION public.revoke_member_registration_claim_by_member_id(text) IS
    'Admin #1/Admin #2 revokes the current ACTIVE registration claim for a Member ID and writes an audit event.';

COMMIT;

-- END OF APPLIED SOURCE ARCHIVE. See README.md for migration history details.
