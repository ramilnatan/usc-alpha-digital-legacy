CREATE OR REPLACE FUNCTION public.verify_member_id(p_member_id text)
RETURNS TABLE (
    member_found boolean,
    verification_status text,
    member_id text,
    member_name text,
    membership_type text,
    membership_status text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_requested_member_id text;
    v_member_id text;
    v_member_name text;
    v_membership_type text;
    v_member_active boolean;
BEGIN
    v_requested_member_id := NULLIF(pg_catalog.btrim(p_member_id), '');

    IF v_requested_member_id IS NULL
       OR v_requested_member_id !~ '^USC-ALPHA-[A-Za-z0-9]{8}$' THEN
        RETURN QUERY
        SELECT
            false,
            'NOT_FOUND'::text,
            NULL::text,
            NULL::text,
            NULL::text,
            NULL::text;
        RETURN;
    END IF;

    SELECT
        mm.member_id,
        pg_catalog.concat_ws(
            ' ',
            NULLIF(pg_catalog.btrim(mm.first_name), ''),
            NULLIF(pg_catalog.btrim(mm.middle_name), ''),
            NULLIF(pg_catalog.btrim(mm.last_name), ''),
            NULLIF(pg_catalog.btrim(mm.suffix), '')
        ),
        mm.membership_type,
        mm.active
    INTO
        v_member_id,
        v_member_name,
        v_membership_type,
        v_member_active
    FROM public.master_members AS mm
    WHERE mm.member_id = v_requested_member_id
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN QUERY
        SELECT
            false,
            'NOT_FOUND'::text,
            NULL::text,
            NULL::text,
            NULL::text,
            NULL::text;
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        true,
        CASE
            WHEN v_member_active IS TRUE THEN 'VALID'
            ELSE 'NOT_VALID'
        END::text,
        v_member_id,
        v_member_name,
        v_membership_type,
        CASE
            WHEN v_member_active IS TRUE THEN 'ACTIVE'
            ELSE 'INACTIVE'
        END::text;
END;
$function$;

REVOKE ALL ON FUNCTION public.verify_member_id(text)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.verify_member_id(text)
    TO anon, authenticated;