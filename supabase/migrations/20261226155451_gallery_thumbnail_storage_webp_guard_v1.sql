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
  AND (
    name !~ '/thumbnails/[0-9a-fA-F-]{36}[.]webp$'
    OR metadata ->> 'mimetype' = 'image/webp'
  )
  AND EXISTS (
    SELECT 1
    FROM public.gallery_items g
    WHERE g.storage_path = objects.name
       OR g.thumbnail_storage_path = objects.name
  )
);

ALTER POLICY usc_alpha_storage_gallery_admin_update
ON storage.objects
WITH CHECK (
  bucket_id = 'usc-alpha-media'
  AND name LIKE 'gallery/%'
  AND (
    public.is_current_user_admin_1() IS TRUE
    OR public.is_current_user_admin_2() IS TRUE
  )
  AND (
    name !~ '/thumbnails/[0-9a-fA-F-]{36}[.]webp$'
    OR metadata ->> 'mimetype' = 'image/webp'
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
  AND public.is_current_user_authenticated_member() IS TRUE
  AND (storage.foldername(name))[3] = usc_alpha_private.current_user_master_member_id()::text
  AND (
    (
      name ~ '^gallery/submissions/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
      AND (metadata ->> 'mimetype') IN ('image/jpeg','image/png','image/webp')
    )
    OR
    (
      name ~ '^gallery/submissions/[0-9a-fA-F-]{36}/thumbnails/[0-9a-fA-F-]{36}[.]webp$'
      AND metadata ->> 'mimetype' = 'image/webp'
    )
  )
);