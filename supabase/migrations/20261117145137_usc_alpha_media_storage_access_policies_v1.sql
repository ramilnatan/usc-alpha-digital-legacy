-- ============================================================================
-- USC ALPHA — A DIGITAL LEGACY
-- PRIVATE STORAGE ACCESS POLICIES — usc-alpha-media
-- DEPLOYED MIGRATION: 20261117145137
-- ============================================================================
-- Bucket configuration is managed separately through Storage settings:
-- private, 50 MiB per file, PDF/JPEG/PNG/WebP/HEIC/HEIF.
-- This migration does not create/change the bucket or storage.objects grants.
-- It adds narrowly scoped RLS policies and one Admin-only reservation helper.
-- Historical public/evidence paths are immutable through normal API access:
-- no historical UPDATE or DELETE policy is intentionally provided.
-- Gallery objects are manageable by Admin #1/#2 under gallery/ only.

DO $storage_preflight$
DECLARE
    v_bucket record;
    v_storage_rls boolean;
BEGIN
    SELECT id, public, file_size_limit, allowed_mime_types
      INTO v_bucket
    FROM storage.buckets
    WHERE id = 'usc-alpha-media';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'STOP: usc-alpha-media bucket is missing.';
    END IF;

    IF v_bucket.public IS DISTINCT FROM false
       OR v_bucket.file_size_limit IS DISTINCT FROM 52428800::bigint
       OR v_bucket.allowed_mime_types IS DISTINCT FROM ARRAY[
            'application/pdf',
            'image/jpeg',
            'image/png',
            'image/webp',
            'image/heic',
            'image/heif'
       ]::text[]
    THEN
        RAISE EXCEPTION 'STOP: usc-alpha-media no longer matches the approved private / 50 MiB / MIME configuration.';
    END IF;

    SELECT c.relrowsecurity
      INTO v_storage_rls
    FROM pg_catalog.pg_class c
    WHERE c.oid = 'storage.objects'::pg_catalog.regclass;

    IF v_storage_rls IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'STOP: storage.objects RLS is not enabled.';
    END IF;

    IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'usc-alpha-media') THEN
        RAISE EXCEPTION 'STOP: usc-alpha-media now contains objects. Inspect and reconcile before applying the initial policy set.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_catalog.pg_policies
        WHERE schemaname = 'storage'
          AND tablename = 'objects'
    ) THEN
        RAISE EXCEPTION 'STOP: storage.objects already has policies. Reconcile them before this policy migration.';
    END IF;

    IF pg_catalog.to_regclass('public.historical_document_storage_path_reservations') IS NULL
       OR pg_catalog.to_regclass('public.historical_document_admin_metadata') IS NULL
       OR pg_catalog.to_regclass('public.historical_documents') IS NULL
       OR pg_catalog.to_regclass('public.gallery_items') IS NULL
    THEN
        RAISE EXCEPTION 'STOP: V3 historical-document and gallery foundation is incomplete.';
    END IF;

    IF pg_catalog.to_regprocedure('public.is_current_user_admin_1()') IS NULL
       OR pg_catalog.to_regprocedure('public.is_current_user_admin_2()') IS NULL
       OR pg_catalog.to_regprocedure('public.is_current_user_authenticated_member()') IS NULL
    THEN
        RAISE EXCEPTION 'STOP: required authorization helpers are missing.';
    END IF;

    IF pg_catalog.to_regprocedure('public.can_access_historical_document_storage_path(text)') IS NOT NULL THEN
        RAISE EXCEPTION 'STOP: Storage authorization helper already exists. Inspect before continuing.';
    END IF;
END;
$storage_preflight$;

CREATE FUNCTION public.can_access_historical_document_storage_path(p_storage_path text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT
        p_storage_path IS NOT NULL
        AND auth.uid() IS NOT NULL
        AND (
            public.is_current_user_admin_1()
            OR public.is_current_user_admin_2()
        )
        AND EXISTS (
            SELECT 1
            FROM public.historical_document_storage_path_reservations AS r
            WHERE r.storage_path = p_storage_path
              AND r.path_kind IN ('PUBLIC_DOCUMENT', 'ADMIN_EVIDENCE')
        );
$function$;

REVOKE ALL ON FUNCTION public.can_access_historical_document_storage_path(text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_access_historical_document_storage_path(text)
    TO authenticated;


-- PUBLIC HISTORICAL DOCUMENTS: ANONYMOUS VISITORS
CREATE POLICY usc_alpha_storage_historical_public_anon_select
ON storage.objects
FOR SELECT
TO anon
USING (
    bucket_id = 'usc-alpha-media'
    AND name LIKE 'historical-documents/public/%'
    AND EXISTS (
        SELECT 1
        FROM public.historical_documents AS d
        WHERE d.storage_path = name
          AND d.publication_status IN ('PUBLISHED', 'ARCHIVED_PUBLIC')
    )
);


-- PUBLIC HISTORICAL DOCUMENTS: AUTHENTICATED MEMBERS AND ADMINS
CREATE POLICY usc_alpha_storage_historical_public_authenticated_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'usc-alpha-media'
    AND name LIKE 'historical-documents/public/%'
    AND (
        public.can_access_historical_document_storage_path(name)
        OR (
            public.is_current_user_authenticated_member()
            AND EXISTS (
                SELECT 1
                FROM public.historical_documents AS d
                WHERE d.storage_path = name
                  AND d.publication_status IN ('PUBLISHED', 'ARCHIVED_PUBLIC')
            )
        )
    )
);


-- RESTRICTED SOURCE EVIDENCE: ADMIN #1 AND ADMIN #2 ONLY
-- The path registry preserves historical evidence access even when a draft
-- pointer changes or the associated draft is deleted.
CREATE POLICY usc_alpha_storage_historical_evidence_admin_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'usc-alpha-media'
    AND name LIKE 'historical-documents/admin-evidence/%'
    AND public.can_access_historical_document_storage_path(name)
);


-- PRIVATE GALLERY: ACTIVE MEMBERS SEE PUBLISHED; ADMINS SEE ALL
CREATE POLICY usc_alpha_storage_gallery_authenticated_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'usc-alpha-media'
    AND name LIKE 'gallery/%'
    AND (
        public.is_current_user_admin_1()
        OR public.is_current_user_admin_2()
        OR (
            public.is_current_user_authenticated_member()
            AND EXISTS (
                SELECT 1
                FROM public.gallery_items AS g
                WHERE g.storage_path = name
                  AND g.published IS TRUE
            )
        )
    )
);


-- HISTORICAL PUBLIC DOCUMENT UPLOAD: ADMIN #1, DRAFT PATHS ONLY
CREATE POLICY usc_alpha_storage_historical_public_admin1_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'usc-alpha-media'
    AND name LIKE 'historical-documents/public/%'
    AND public.is_current_user_admin_1()
    AND EXISTS (
        SELECT 1
        FROM public.historical_documents AS d
        WHERE d.storage_path = name
          AND d.publication_status = 'DRAFT'
    )
);


-- RESTRICTED EVIDENCE UPLOAD: ADMIN #1, CURRENTLY ASSIGNED PATHS ONLY
CREATE POLICY usc_alpha_storage_historical_evidence_admin1_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'usc-alpha-media'
    AND name LIKE 'historical-documents/admin-evidence/%'
    AND public.is_current_user_admin_1()
    AND EXISTS (
        SELECT 1
        FROM public.historical_document_admin_metadata AS m
        WHERE m.source_evidence_path = name
    )
);


-- PRIVATE GALLERY UPLOAD: ADMIN #1 / ADMIN #2, GALLERY-ROW PATHS ONLY
CREATE POLICY usc_alpha_storage_gallery_admin_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'usc-alpha-media'
    AND name LIKE 'gallery/%'
    AND (
        public.is_current_user_admin_1()
        OR public.is_current_user_admin_2()
    )
    AND EXISTS (
        SELECT 1
        FROM public.gallery_items AS g
        WHERE g.storage_path = name
    )
);


-- PRIVATE GALLERY REPLACEMENT / MOVE: ADMIN #1 / ADMIN #2 ONLY
CREATE POLICY usc_alpha_storage_gallery_admin_update
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'usc-alpha-media'
    AND name LIKE 'gallery/%'
    AND (
        public.is_current_user_admin_1()
        OR public.is_current_user_admin_2()
    )
)
WITH CHECK (
    bucket_id = 'usc-alpha-media'
    AND name LIKE 'gallery/%'
    AND (
        public.is_current_user_admin_1()
        OR public.is_current_user_admin_2()
    )
);


-- PRIVATE GALLERY CLEANUP: ADMIN #1 / ADMIN #2 ONLY
CREATE POLICY usc_alpha_storage_gallery_admin_delete
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'usc-alpha-media'
    AND name LIKE 'gallery/%'
    AND (
        public.is_current_user_admin_1()
        OR public.is_current_user_admin_2()
    )
);
