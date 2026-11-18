-- ============================================================================
-- USC Alpha — Master Member Lifecycle — FOR MANUAL REVIEW ONLY
-- ============================================================================
-- Status: DRAFT. NOT APPLIED.
-- This file is never executed automatically. Apply only after review,
-- explicit approval, and verification against the deployed database.
--
-- Verified against deployed function definitions inspected on 2026-11-12.
--
-- Scope:
--   1. Update the three central authorization helpers to require an active
--      linked Master Member.
--   2. Add an Admin #1-only Master Member Deactivate/Reactivate RPC.
--   3. Add target-row locking and active-status checking to registration
--      claim generation so it cannot race with deactivation.
--
-- Intentionally unchanged:
--   - create_master_member()
--   - update_master_member_by_admin_1()
--   - get_admin_master_member_list()
--   - get_admin_member_for_edit()
--   - Frontend login and Member Encoding Form
--   - Existing RLS policies
--   - Storage configuration and Auth sessions
--   - Historical Grand Skeptron records
--
-- Deferred note:
--   update_my_member_profile() is SECURITY DEFINER and currently has no
--   frontend caller. Before a future Member Profile UI is connected, its
--   authorization must also require an active authenticated member.
--
-- Important:
--   CREATE OR REPLACE preserves the existing ACLs of the three helper
--   functions and the existing claim-generation function.
--   The new lifecycle RPC receives an explicit authenticated-only grant.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. CENTRAL AUTHORIZATION HELPERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_current_user_admin_1()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.member_auth_accounts AS maa
        JOIN public.member_authorizations AS ma
            ON ma.master_member_id = maa.master_member_id
        JOIN public.master_members AS mm
            ON mm.id = maa.master_member_id
        WHERE maa.auth_user_id = auth.uid()
          AND ma.authorization_role = 'ADMIN_1'
          AND mm.active IS TRUE
    );
$function$;


CREATE OR REPLACE FUNCTION public.is_current_user_admin_2()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.member_auth_accounts AS maa
        JOIN public.member_authorizations AS ma
            ON ma.master_member_id = maa.master_member_id
        JOIN public.master_members AS mm
            ON mm.id = maa.master_member_id
        WHERE maa.auth_user_id = auth.uid()
          AND ma.authorization_role = 'ADMIN_2'
          AND mm.active IS TRUE
    );
$function$;


CREATE OR REPLACE FUNCTION public.is_current_user_authenticated_member()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.member_auth_accounts AS maa
        JOIN public.member_authorizations AS ma
            ON ma.master_member_id = maa.master_member_id
        JOIN public.master_members AS mm
            ON mm.id = maa.master_member_id
        WHERE maa.auth_user_id = auth.uid()
          AND ma.authorization_role IN ('MEMBER', 'ADMIN_2', 'ADMIN_1')
          AND mm.active IS TRUE
    );
$function$;


-- ============================================================================
-- 2. ADMIN #1 MASTER MEMBER LIFECYCLE RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_master_member_active_by_admin_1(
    p_member_id text,
    p_active boolean
)
RETURNS TABLE (
    member_id text,
    active boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
    v_actor_master_member_id uuid;
    v_target_master_member_id uuid;
    v_target_member_id text;
    v_current_active boolean;
    v_target_is_admin_1 boolean;
    v_active_admin_1_count bigint;
    v_revoked_claim_count bigint := 0;
    v_action text;
BEGIN
    -- 1. Require authentication.
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    -- 2. Validate the requested status and Member ID.
    IF p_active IS NULL THEN
        RAISE EXCEPTION 'Target active status is required.'
            USING ERRCODE = '22023';
    END IF;

    IF NULLIF(BTRIM(p_member_id), '') IS NULL THEN
        RAISE EXCEPTION 'Member ID is required.'
            USING ERRCODE = '22023';
    END IF;

    -- 3. Serialize lifecycle operations so two concurrent Admin #1
    --    deactivations cannot both pass the last-active-Admin #1 check.
    --
    --    Reserved application advisory-lock key: ('USCA', 1).
    PERFORM pg_catalog.pg_advisory_xact_lock(1431520065, 1);

    -- 4. Recheck authorization after acquiring the transaction lock.
    IF NOT public.is_current_user_admin_1() THEN
        RAISE EXCEPTION 'Active Admin #1 authorization required.'
            USING ERRCODE = '42501';
    END IF;

    -- 5. Resolve the administrator's permanent Master Member identity.
    SELECT maa.master_member_id
    INTO v_actor_master_member_id
    FROM public.member_auth_accounts AS maa
    WHERE maa.auth_user_id = auth.uid();

    IF v_actor_master_member_id IS NULL THEN
        RAISE EXCEPTION 'Administrator identity could not be resolved.'
            USING ERRCODE = '42501';
    END IF;

    -- 6. Lock the target Master Member.
    --    Registration claim generation uses this same row lock.
    SELECT
        mm.id,
        mm.member_id,
        mm.active
    INTO
        v_target_master_member_id,
        v_target_member_id,
        v_current_active
    FROM public.master_members AS mm
    WHERE mm.member_id = BTRIM(p_member_id)
    FOR UPDATE;

    IF v_target_master_member_id IS NULL THEN
        RAISE EXCEPTION 'Master Member record not found.'
            USING ERRCODE = 'P0002';
    END IF;

    -- 7. Repeated reactivation is a no-op. Repeated deactivation continues
    --    below so any leftover ACTIVE registration claims can be revoked.
    IF v_current_active = p_active AND p_active IS TRUE THEN
        RETURN QUERY
        SELECT v_target_member_id, v_current_active;
        RETURN;
    END IF;

    -- 8. Protect the last active Admin #1 when its status is changing.
    IF v_current_active IS TRUE AND p_active IS FALSE THEN
        SELECT EXISTS (
            SELECT 1
            FROM public.member_authorizations AS ma
            WHERE ma.master_member_id = v_target_master_member_id
              AND ma.authorization_role = 'ADMIN_1'
        )
        INTO v_target_is_admin_1;

        IF v_target_is_admin_1 THEN
            SELECT COUNT(DISTINCT mm.id)
            INTO v_active_admin_1_count
            FROM public.master_members AS mm
            JOIN public.member_authorizations AS ma
                ON ma.master_member_id = mm.id
            JOIN public.member_auth_accounts AS maa
                ON maa.master_member_id = mm.id
            WHERE ma.authorization_role = 'ADMIN_1'
              AND mm.active IS TRUE;

            IF v_active_admin_1_count <= 1 THEN
                RAISE EXCEPTION
                    'The last active Admin #1 cannot be deactivated.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
    END IF;

    -- 9. Change only the lifecycle status.
    IF v_current_active IS DISTINCT FROM p_active THEN
        UPDATE public.master_members AS mm
        SET active = p_active
        WHERE mm.id = v_target_master_member_id;
    END IF;

    -- 10. Deactivation revokes every outstanding ACTIVE registration claim.
    --     Reactivation deliberately does not restore any previously revoked
    --     claim. A fresh claim must be generated separately.
    IF p_active IS FALSE THEN
        UPDATE public.member_registration_claims AS mrc
        SET
            status = 'REVOKED',
            revoked_at = COALESCE(
                mrc.revoked_at,
                pg_catalog.clock_timestamp()
            )
        WHERE mrc.master_member_id = v_target_master_member_id
          AND mrc.status = 'ACTIVE';

        GET DIAGNOSTICS v_revoked_claim_count = ROW_COUNT;

        IF v_current_active IS TRUE THEN
            v_action := 'MASTER_MEMBER_DEACTIVATED';
        ELSE
            v_action := 'MASTER_MEMBER_ACTIVE_CLAIMS_REVOKED';
        END IF;
    ELSE
        v_action := 'MASTER_MEMBER_REACTIVATED';
    END IF;

    -- 11. Record the status change in the existing audit table.
    IF v_current_active IS DISTINCT FROM p_active
       OR v_revoked_claim_count > 0 THEN
        INSERT INTO public.audit_logs (
            actor_master_member_id,
            action,
            target_master_member_id,
            details
        )
        VALUES (
            v_actor_master_member_id,
            v_action,
            v_target_master_member_id,
            pg_catalog.jsonb_build_object(
                'previous_active', v_current_active,
                'new_active', p_active,
                'revoked_claim_count', v_revoked_claim_count,
                'source', 'ADMIN_1_MASTER_MEMBER_LIFECYCLE'
            )
        );
    END IF;

    -- 12. Return the permanent Member ID and confirmed status.
    RETURN QUERY
    SELECT v_target_member_id, p_active;
END;
$function$;


-- The new RPC must not be executable by anonymous users or PUBLIC.
REVOKE ALL ON FUNCTION public.set_master_member_active_by_admin_1(text, boolean)
    FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.set_master_member_active_by_admin_1(text, boolean)
    TO authenticated;


-- ============================================================================
-- 3. REGISTRATION CLAIM GENERATION — SYNCHRONIZED WITH DEACTIVATION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.generate_member_registration_claim(
    p_master_member_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
    v_caller_auth_user_id uuid;
    v_caller_master_member_id uuid;
    v_claim_id uuid;
    v_code text := '';
    v_code_hash text;
    v_random_bytes bytea;
    v_target_active boolean;
    v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_index integer;
    i integer;
BEGIN
    -- 1. Require an authenticated caller.
    v_caller_auth_user_id := auth.uid();

    IF v_caller_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- 2. Resolve the authenticated caller to exactly one USC Alpha Member.
    SELECT maa.master_member_id
    INTO v_caller_master_member_id
    FROM public.member_auth_accounts AS maa
    WHERE maa.auth_user_id = v_caller_auth_user_id;

    IF v_caller_master_member_id IS NULL THEN
        RAISE EXCEPTION 'Authenticated account is not linked to a USC Alpha Member';
    END IF;

    -- 3. Preserve Admin #1 / Admin #2 permissions while requiring an active
    --    administrator through the central authorization helpers.
    IF NOT (
        public.is_current_user_admin_1()
        OR public.is_current_user_admin_2()
    ) THEN
        RAISE EXCEPTION 'Administrative authorization required';
    END IF;

    -- 4. Lock the target Master Member and read its current active status.
    --
    --    This is the same row locked by the lifecycle RPC.
    --    If claim generation locks first, deactivation waits and then
    --    revokes the newly created claim.
    --    If deactivation locks first, claim generation waits and sees the
    --    updated inactive status before it can create a claim.
    SELECT mm.active
    INTO v_target_active
    FROM public.master_members AS mm
    WHERE mm.id = p_master_member_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target Master Member does not exist';
    END IF;

    IF v_target_active IS FALSE THEN
        RAISE EXCEPTION 'Inactive Master Member cannot receive a registration claim';
    END IF;

    -- 5. A Member may have only one Auth Account.
    IF EXISTS (
        SELECT 1
        FROM public.member_auth_accounts AS maa
        WHERE maa.master_member_id = p_master_member_id
    ) THEN
        RAISE EXCEPTION 'Target Member already has an Auth Account';
    END IF;

    -- 6. A Member may have only one ACTIVE registration claim.
    IF EXISTS (
        SELECT 1
        FROM public.member_registration_claims AS mrc
        WHERE mrc.master_member_id = p_master_member_id
          AND mrc.status = 'ACTIVE'
    ) THEN
        RAISE EXCEPTION 'Target Member already has an ACTIVE registration claim';
    END IF;

    -- 7. Generate exactly 8 characters using 5 unbiased random bits
    --    per character. The alphabet contains exactly 32 characters.
    v_random_bytes := extensions.gen_random_bytes(8);

    FOR i IN 0..7 LOOP
        v_index := (get_byte(v_random_bytes, i) >> 3) + 1;
        v_code := v_code || substr(v_alphabet, v_index, 1);
    END LOOP;

    -- 8. Store only the SHA-256 hash of the usable claim code.
    v_code_hash := encode(
        extensions.digest(v_code, 'sha256'),
        'hex'
    );

    -- 9. Store the claim and capture its permanent record ID.
    INSERT INTO public.member_registration_claims (
        master_member_id,
        code_hash,
        status
    )
    VALUES (
        p_master_member_id,
        v_code_hash,
        'ACTIVE'
    )
    RETURNING id INTO v_claim_id;

    -- 10. Record the administrative action.
    --     The raw claim code is intentionally NEVER written to the audit log.
    INSERT INTO public.audit_logs (
        actor_master_member_id,
        action,
        target_master_member_id,
        details
    )
    VALUES (
        v_caller_master_member_id,
        'REGISTRATION_CLAIM_GENERATED',
        p_master_member_id,
        pg_catalog.jsonb_build_object(
            'claim_id', v_claim_id
        )
    );

    -- 11. Return the raw code exactly once to the authorized administrator.
    RETURN v_code;
END;
$function$;


-- ============================================================================
-- END OF REVIEW DRAFT
-- ============================================================================
-- Before applying:
--   1. Review the complete diff and deployed function signatures.
--   2. Confirm the advisory-lock key is reserved for this application.
--   3. Confirm the existing helper ACLs remain as intended.
--   4. Apply only after explicit approval.
--   5. Test deactivation, reactivation, last-Admin #1 protection, claim
--      generation, and the claim-generation/deactivation concurrency case.
--
-- This transaction is intentionally included so all definitions and grants
-- are applied together or rolled back together if an error occurs.
-- ============================================================================

COMMIT;