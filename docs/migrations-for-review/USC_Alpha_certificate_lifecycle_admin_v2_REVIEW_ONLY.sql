-- ============================================================================
-- USC ALPHA - CERTIFICATE LIFECYCLE ADMIN HISTORY V2
-- REVIEW ONLY - DO NOT EXECUTE OR APPLY WITHOUT SEPARATE APPROVAL
--
-- Purpose:
--   Preserve the existing V6 history RPC contract and add a separate,
--   read-only Admin #1 / Admin #2 RPC which also returns the immutable
--   original Revision 1 snapshot stored on public.certificates.
--
-- This script does NOT:
--   * replace or alter get_certificate_lifecycle_admin(text)
--   * modify certificates, requests, lifecycle events, or document revisions
--   * change certificate status, Certificate ID, issued_at, or permissions
--   * grant direct table access
--
-- Security model:
--   * SECURITY DEFINER owned by postgres, matching the existing V6 admin RPC
--   * empty search_path; all relations/functions are schema-qualified
--   * explicit auth.uid() and Admin #1 / Admin #2 authorization check
--   * EXECUTE granted only to authenticated (not anon or PUBLIC)
--
-- Data notes:
--   * Original Revision 1 values come from immutable certificates.*_snapshot.
--   * Revisions 2+ come from certificate_document_revisions.
--   * Actor/issuer names are resolved from the current master_members name;
--     their permanent Member IDs are also returned. The existing V6 event
--     model does not store an immutable actor-name snapshot, so a later
--     Admin #1 name correction can change the displayed actor name. This
--     limitation is documented for review; this RPC does not rewrite history.
--   * Certificate-level fields are repeated on each event row. The function
--     returns one row per lifecycle event, ordered by event_number.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_certificate_lifecycle_admin_v2(
    p_certificate_id text
)
RETURNS TABLE (
    certificate_id text,
    certificate_status text,
    issued_at timestamptz,
    current_document_revision integer,
    issued_by_member_id text,
    issued_by_name text,
    member_id_snapshot text,
    member_name_snapshot text,
    membership_type_snapshot text,
    membership_month_snapshot smallint,
    membership_year_snapshot smallint,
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
        c.certificate_id,
        c.certificate_status,
        c.issued_at,
        c.current_document_revision,
        issuer.member_id,
        pg_catalog.concat_ws(
            ' ', issuer.first_name, issuer.middle_name,
            issuer.last_name, issuer.suffix
        ),
        c.member_id_snapshot,
        c.member_name_snapshot,
        c.membership_type_snapshot,
        c.membership_month_snapshot,
        c.membership_year_snapshot,
        e.id,
        e.event_number,
        e.event_type,
        e.occurred_at,
        actor.member_id,
        pg_catalog.concat_ws(
            ' ', actor.first_name, actor.middle_name,
            actor.last_name, actor.suffix
        ),
        e.reason,
        NULLIF(e.details ->> 'document_revision', '')::integer,
        revision.member_name_snapshot,
        revision.membership_type_snapshot,
        revision.membership_month_snapshot,
        revision.membership_year_snapshot
    FROM public.certificates AS c
    JOIN public.certificate_lifecycle_events AS e
      ON e.certificate_row_id = c.id
    JOIN public.master_members AS actor
      ON actor.id = e.actor_master_member_id
    JOIN public.master_members AS issuer
      ON issuer.id = c.issued_by_master_member_id
    LEFT JOIN public.certificate_document_revisions AS revision
      ON revision.id = NULLIF(e.details ->> 'revision_id', '')::uuid
    WHERE c.id = v_certificate_row_id
    ORDER BY e.event_number;
END;
$function$;

ALTER FUNCTION public.get_certificate_lifecycle_admin_v2(text) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_certificate_lifecycle_admin_v2(text)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_certificate_lifecycle_admin_v2(text)
    TO authenticated;

COMMENT ON FUNCTION public.get_certificate_lifecycle_admin_v2(text) IS
    'Read-only Admin #1 / Admin #2 certificate lifecycle history. Returns immutable original certificates snapshot, current certificate status/revision, lifecycle events, and corrected document revision snapshots. Original event and correction history remains append-only.';

-- ============================================================================
-- POST-APPLY VERIFICATION QUERIES (FOR A FUTURE, SEPARATELY APPROVED APPLY)
-- These are intentionally comments and are NOT executed by this script.
-- ============================================================================
-- SELECT
--   p.proname,
--   pg_get_function_identity_arguments(p.oid) AS arguments,
--   pg_get_userbyid(p.proowner) AS owner,
--   p.prosecdef AS security_definer,
--   p.proconfig AS function_settings,
--   has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute,
--   has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute
-- FROM pg_proc AS p
-- JOIN pg_namespace AS n ON n.oid = p.pronamespace
-- WHERE n.nspname = 'public'
--   AND p.proname = 'get_certificate_lifecycle_admin_v2';
--
-- A real RPC result test requires an existing Certificate ID and an authorized
-- authenticated Admin #1 or Admin #2 session. Do not create a live certificate
-- solely to test this function without a separately approved test plan.
