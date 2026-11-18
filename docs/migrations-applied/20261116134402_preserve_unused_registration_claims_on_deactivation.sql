
CREATE OR REPLACE FUNCTION public.set_master_member_active_by_admin_1(
    p_member_id text,
    p_active boolean
)
RETURNS TABLE(member_id text, active boolean)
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

    -- Lock the target Master Member record.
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

    -- Repeated requests for the current state are no-ops.
    -- Registration claims are never modified by lifecycle changes.
    IF v_current_active IS NOT DISTINCT FROM p_active THEN
        RETURN QUERY
        SELECT v_target_member_id, v_current_active;
        RETURN;
    END IF;

    -- Protect the last active Admin #1.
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

    -- Change only the Master Member lifecycle status.
    -- Do NOT revoke or modify registration claims.
    UPDATE public.master_members AS mm
    SET active = p_active
    WHERE mm.id = v_target_master_member_id;

    IF p_active IS FALSE THEN
        v_action := 'MASTER_MEMBER_DEACTIVATED';
    ELSE
        v_action := 'MASTER_MEMBER_REACTIVATED';
    END IF;

    -- Record the actual lifecycle change.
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
            'source', 'ADMIN_1_MASTER_MEMBER_LIFECYCLE'
        )
    );

    RETURN QUERY
    SELECT v_target_member_id, p_active;
END;
$function$;
