GRANT DELETE ON TABLE public.gallery_submissions TO authenticated;

CREATE POLICY gallery_submissions_member_delete_own_unapproved
ON public.gallery_submissions
FOR DELETE
TO authenticated
USING (
  (SELECT public.is_current_user_authenticated_member()) IS TRUE
  AND contributor_master_member_id = (
    SELECT usc_alpha_private.current_user_master_member_id()
  )
  AND storage_path ~ (
    '^gallery/submissions/'
    || (SELECT usc_alpha_private.current_user_master_member_id())::text
    || '/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
  )
  AND review_status IN ('PENDING', 'REJECTED')
  AND approved_gallery_item_id IS NULL
  AND approved_gallery_item_deleted_at IS NULL
);

CREATE POLICY usc_alpha_gallery_submission_member_delete_own_unreferenced
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'usc-alpha-media'
  AND name ~ '^gallery/submissions/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
  AND (storage.foldername(name))[3] = (
    SELECT usc_alpha_private.current_user_master_member_id()
  )::text
  AND (SELECT public.is_current_user_authenticated_member()) IS TRUE
  AND NOT EXISTS (
    SELECT 1
    FROM public.gallery_submissions AS submission
    WHERE submission.storage_path = objects.name
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.gallery_items AS item
    WHERE item.storage_path = objects.name
  )
);
