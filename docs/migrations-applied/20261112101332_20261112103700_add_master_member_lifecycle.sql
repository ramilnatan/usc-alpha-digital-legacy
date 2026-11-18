
BEGIN;

-- 1. Central authorization helpers: only active linked Master Members qualify.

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

-- 2. Admin #1-only lifecycle operation.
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
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_active IS NULL THEN
        RAISE EXCEPTION 'Target active status is required.'
            USING ERRCODE = '22023';
    END IF;

    IF NULLIF(BTRIM(p_member_id), '') IS NULL THEN
        RAISE EXCEPTION 'Member ID is required.'
            USING ERRCODE = '22023';
    END IF;

    -- Serialize lifecycle operations and protect the last active Admin #1.
    PERFORM pg_catalog.pg_advisory_xact_lock(1431520065, 1);

    IF NOT public.is_current_user_admin_1() THEN
        RAISE EXCEPTION 'Active Admin #1 authorization required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT maa.master_member_id
    INTO v_actor_master_member_id
    FROM public.member_auth_accounts AS maa
    WHERE maa.auth_user_id = auth.uid();

    IF v_actor_master_member_id IS NULL THEN
        RAISE EXCEPTION 'Administrator identity could not be resolved.'
            USING ERRCODE = '42501';
    END IF;

    -- Same target-row lock is used by registration claim generation.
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

    -- Repeated reactivation is a no-op. Repeated deactivation still cleans
    -- up any leftover ACTIVE registration claim.
    IF v_current_active = p_active AND p_active IS TRUE THEN
        RETURN QUERY
        SELECT v_target_member_id, v_current_active;
        RETURN;
    END IF;

    -- A linked, active Admin #1 must remain available.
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

    IF v_current_active IS DISTINCT FROM p_active THEN
        UPDATE public.master_members AS mm
        SET active = p_active
        WHERE mm.id = v_target_master_member_id;
    END IF;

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

    RETURN QUERY
    SELECT v_target_member_id, p_active;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_master_member_active_by_admin_1(text, boolean)
    FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.set_master_member_active_by_admin_1(text, boolean)
    TO authenticated;

-- 3. Synchronize claim generation with deactivation using the same target
--    Master Member row lock. Existing no-expiry behavior is preserved.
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
    v_caller_auth_user_id := auth.uid();

    IF v_caller_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT maa.master_member_id
    INTO v_caller_master_member_id
    FROM public.member_auth_accounts AS maa
    WHERE maa.auth_user_id = v_caller_auth_user_id;

    IF v_caller_master_member_id IS NULL THEN
        RAISE EXCEPTION 'Authenticated account is not linked to a USC Alpha Member';
    END IF;

    -- Preserve Admin #1 / Admin #2 permissions, requiring an active admin.
    IF NOT (
        public.is_current_user_admin_1()
        OR public.is_current_user_admin_2()
    ) THEN
        RAISE EXCEPTION 'Administrative authorization required';
    END IF;

    -- The lifecycle RPC locks this same row. Whichever operation obtains
    -- the lock first determines the safe outcome.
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

    IF EXISTS (
        SELECT 1
        FROM public.member_auth_accounts AS maa
        WHERE maa.master_member_id = p_master_member_id
    ) THEN
        RAISE EXCEPTION 'Target Member already has an Auth Account';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.member_registration_claims AS mrc
        WHERE mrc.master_member_id = p_master_member_id
          AND mrc.status = 'ACTIVE'
    ) THEN
        RAISE EXCEPTION 'Target Member already has an ACTIVE registration claim';
    END IF;

    v_random_bytes := extensions.gen_random_bytes(8);

    FOR i IN 0..7 LOOP
        v_index := (get_byte(v_random_bytes, i) >> 3) + 1;
        v_code := v_code || substr(v_alphabet, v_index, 1);
    END LOOP;

    v_code_hash := encode(
        extensions.digest(v_code, 'sha256'),
        'hex'
    );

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

    RETURN v_code;
END;
$function$;

COMMIT;
