ALTER TABLE public.gallery_items
  ADD COLUMN thumbnail_storage_path text;

ALTER TABLE public.gallery_submissions
  ADD COLUMN thumbnail_storage_path text;

ALTER TABLE public.gallery_items
  ADD CONSTRAINT gallery_items_thumbnail_path_matches_original
  CHECK (
    thumbnail_storage_path IS NULL
    OR (
      storage_path ~ '^gallery/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
      AND lower(album_id::text) = lower(
        (regexp_match(
          storage_path,
          '^gallery/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
        ))[1]
      )
      AND thumbnail_storage_path =
        'gallery/' ||
        (regexp_match(
          storage_path,
          '^gallery/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
        ))[1] ||
        '/thumbnails/' ||
        (regexp_match(
          storage_path,
          '^gallery/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
        ))[2] ||
        '.webp'
    )
  );

ALTER TABLE public.gallery_submissions
  ADD CONSTRAINT gallery_submissions_thumbnail_path_matches_original
  CHECK (
    thumbnail_storage_path IS NULL
    OR (
      storage_path ~ '^gallery/submissions/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
      AND lower(contributor_master_member_id::text) = lower(
        (regexp_match(
          storage_path,
          '^gallery/submissions/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
        ))[1]
      )
      AND thumbnail_storage_path =
        'gallery/submissions/' ||
        (regexp_match(
          storage_path,
          '^gallery/submissions/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
        ))[1] ||
        '/thumbnails/' ||
        (regexp_match(
          storage_path,
          '^gallery/submissions/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
        ))[2] ||
        '.webp'
    )
  );

CREATE UNIQUE INDEX gallery_items_thumbnail_storage_path_key
  ON public.gallery_items (thumbnail_storage_path)
  WHERE thumbnail_storage_path IS NOT NULL;

CREATE UNIQUE INDEX gallery_submissions_thumbnail_storage_path_key
  ON public.gallery_submissions (thumbnail_storage_path)
  WHERE thumbnail_storage_path IS NOT NULL;

GRANT INSERT (thumbnail_storage_path)
  ON TABLE public.gallery_submissions
  TO authenticated;