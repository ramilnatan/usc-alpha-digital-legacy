DROP POLICY usc_alpha_storage_gallery_authenticated_select ON storage.objects;
CREATE POLICY usc_alpha_storage_gallery_authenticated_select
ON storage.objects
AS PERMISSIVE
FOR SELECT
TO authenticated
USING (
  bucket_id = 'usc-alpha-media'
  AND name LIKE 'gallery/%'
  AND (
    public.is_current_user_admin_1() IS TRUE
    OR public.is_current_user_admin_2() IS TRUE
    OR (
      public.is_current_user_authenticated_member() IS TRUE
      AND EXISTS (
        SELECT 1
        FROM public.gallery_items g
        WHERE g.published IS TRUE
          AND (g.storage_path = objects.name OR g.thumbnail_storage_path = objects.name)
      )
    )
  )
);

DROP POLICY usc_alpha_storage_gallery_admin_insert ON storage.objects;
CREATE POLICY usc_alpha_storage_gallery_admin_insert
ON storage.objects
AS PERMISSIVE
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'usc-alpha-media'
  AND name LIKE 'gallery/%'
  AND (
    public.is_current_user_admin_1() IS TRUE
    OR public.is_current_user_admin_2() IS TRUE
  )
  AND EXISTS (
    SELECT 1
    FROM public.gallery_items g
    WHERE g.storage_path = objects.name
       OR g.thumbnail_storage_path = objects.name
  )
);

DROP POLICY usc_alpha_storage_gallery_admin_delete ON storage.objects;
CREATE POLICY usc_alpha_storage_gallery_admin_delete
ON storage.objects
AS PERMISSIVE
FOR DELETE
TO authenticated
USING (
  bucket_id = 'usc-alpha-media'
  AND name LIKE 'gallery/%'
  AND (
    public.is_current_user_admin_1() IS TRUE
    OR public.is_current_user_admin_2() IS TRUE
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.gallery_items item
    WHERE item.storage_path = objects.name
       OR item.thumbnail_storage_path = objects.name
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.gallery_submissions submission
    WHERE submission.review_status = 'PENDING'
      AND (
        submission.storage_path = objects.name
        OR submission.thumbnail_storage_path = objects.name
      )
  )
);

DROP POLICY usc_alpha_gallery_submission_member_insert ON storage.objects;
CREATE POLICY usc_alpha_gallery_submission_member_insert
ON storage.objects
AS PERMISSIVE
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'usc-alpha-media'
  AND name ~ '^gallery/submissions/[0-9a-fA-F-]{36}/([0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)|thumbnails/[0-9a-fA-F-]{36}[.]webp)$'
  AND (metadata ->> 'mimetype') IN ('image/jpeg', 'image/png', 'image/webp')
  AND public.is_current_user_authenticated_member() IS TRUE
  AND (storage.foldername(name))[3] = usc_alpha_private.current_user_master_member_id()::text
);

DROP POLICY usc_alpha_gallery_submission_owner_admin_select ON storage.objects;
CREATE POLICY usc_alpha_gallery_submission_owner_admin_select
ON storage.objects
AS PERMISSIVE
FOR SELECT
TO authenticated
USING (
  bucket_id = 'usc-alpha-media'
  AND name ~ '^gallery/submissions/[0-9a-fA-F-]{36}/([0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)|thumbnails/[0-9a-fA-F-]{36}[.]webp)$'
  AND (
    public.is_current_user_admin_1() IS TRUE
    OR public.is_current_user_admin_2() IS TRUE
    OR (
      public.is_current_user_authenticated_member() IS TRUE
      AND (storage.foldername(name))[3] = usc_alpha_private.current_user_master_member_id()::text
    )
  )
);

DROP POLICY usc_alpha_gallery_submission_member_delete_own_unreferenced ON storage.objects;
CREATE POLICY usc_alpha_gallery_submission_member_delete_own_unreferenced
ON storage.objects
AS PERMISSIVE
FOR DELETE
TO authenticated
USING (
  bucket_id = 'usc-alpha-media'
  AND name ~ '^gallery/submissions/[0-9a-fA-F-]{36}/([0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)|thumbnails/[0-9a-fA-F-]{36}[.]webp)$'
  AND (storage.foldername(name))[3] = usc_alpha_private.current_user_master_member_id()::text
  AND public.is_current_user_authenticated_member() IS TRUE
  AND NOT EXISTS (
    SELECT 1
    FROM public.gallery_submissions submission
    WHERE submission.storage_path = objects.name
       OR submission.thumbnail_storage_path = objects.name
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.gallery_items item
    WHERE item.storage_path = objects.name
       OR item.thumbnail_storage_path = objects.name
  )
);