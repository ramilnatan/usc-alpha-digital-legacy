ALTER TABLE public.gallery_items
  DROP CONSTRAINT gallery_items_thumbnail_path_matches_original;

ALTER TABLE public.gallery_items
  ADD CONSTRAINT gallery_items_thumbnail_path_matches_original
  CHECK (
    thumbnail_storage_path IS NULL
    OR (
      (
        storage_path ~ '^gallery/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
        AND lower(album_id::text) = lower(
          (pg_catalog.regexp_match(
            storage_path,
            '^gallery/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
          ))[1]
        )
        AND thumbnail_storage_path =
          'gallery/' ||
          (pg_catalog.regexp_match(
            storage_path,
            '^gallery/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
          ))[1] ||
          '/thumbnails/' ||
          (pg_catalog.regexp_match(
            storage_path,
            '^gallery/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
          ))[2] ||
          '.webp'
      )
      OR
      (
        storage_path ~ '^gallery/submissions/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
        AND thumbnail_storage_path =
          'gallery/submissions/' ||
          (pg_catalog.regexp_match(
            storage_path,
            '^gallery/submissions/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
          ))[1] ||
          '/thumbnails/' ||
          (pg_catalog.regexp_match(
            storage_path,
            '^gallery/submissions/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
          ))[2] ||
          '.webp'
      )
    )
  );

CREATE OR REPLACE FUNCTION public.register_gallery_item_thumbnail(
  p_gallery_item_id uuid,
  p_thumbnail_storage_path text
)
RETURNS text
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_item public.gallery_items%ROWTYPE;
  v_path_parts text[];
  v_expected_thumbnail_path text;
BEGIN
  IF auth.uid() IS NULL OR NOT (
    public.is_current_user_admin_1() IS TRUE
    OR public.is_current_user_admin_2() IS TRUE
  ) THEN
    RAISE EXCEPTION 'Authorized USC Alpha administrator access is required.' USING ERRCODE = '42501';
  END IF;

  IF p_gallery_item_id IS NULL OR p_thumbnail_storage_path IS NULL
    OR pg_catalog.btrim(p_thumbnail_storage_path) = ''
  THEN
    RAISE EXCEPTION 'A Gallery item and its thumbnail path are required.' USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO v_item
  FROM public.gallery_items
  WHERE id = p_gallery_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The Gallery item could not be found.' USING ERRCODE = 'P0002';
  END IF;

  v_path_parts := pg_catalog.regexp_match(
    v_item.storage_path,
    '^gallery/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
  );

  IF v_path_parts IS NOT NULL THEN
    IF pg_catalog.lower(v_path_parts[1]) <> pg_catalog.lower(v_item.album_id::text) THEN
      RAISE EXCEPTION 'The original Gallery image path does not match its album.' USING ERRCODE = '22023';
    END IF;

    v_expected_thumbnail_path := pg_catalog.format(
      'gallery/%s/thumbnails/%s.webp',
      v_path_parts[1],
      v_path_parts[2]
    );
  ELSE
    v_path_parts := pg_catalog.regexp_match(
      v_item.storage_path,
      '^gallery/submissions/([0-9a-fA-F-]{36})/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
    );

    IF v_path_parts IS NULL THEN
      RAISE EXCEPTION 'The original Gallery image path is not a recognized admin or member Gallery path.' USING ERRCODE = '22023';
    END IF;

    v_expected_thumbnail_path := pg_catalog.format(
      'gallery/submissions/%s/thumbnails/%s.webp',
      v_path_parts[1],
      v_path_parts[2]
    );
  END IF;

  IF p_thumbnail_storage_path <> v_expected_thumbnail_path THEN
    RAISE EXCEPTION 'The Gallery thumbnail path must match the original image UUID and folder.' USING ERRCODE = '22023';
  END IF;

  IF v_item.thumbnail_storage_path IS NOT NULL THEN
    IF v_item.thumbnail_storage_path = p_thumbnail_storage_path THEN
      RETURN p_thumbnail_storage_path;
    END IF;

    RAISE EXCEPTION 'A different thumbnail path is already registered for this Gallery item.' USING ERRCODE = '23505';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.gallery_items other_item
    WHERE other_item.id <> v_item.id
      AND (
        other_item.storage_path = p_thumbnail_storage_path
        OR other_item.thumbnail_storage_path = p_thumbnail_storage_path
      )
  ) OR EXISTS (
    SELECT 1
    FROM public.gallery_submissions submission
    WHERE submission.storage_path = p_thumbnail_storage_path
       OR submission.thumbnail_storage_path = p_thumbnail_storage_path
  ) THEN
    RAISE EXCEPTION 'This thumbnail path is already referenced by another Gallery record.' USING ERRCODE = '23505';
  END IF;

  UPDATE public.gallery_items
  SET thumbnail_storage_path = p_thumbnail_storage_path
  WHERE id = v_item.id;

  RETURN p_thumbnail_storage_path;
END;
$function$;

REVOKE ALL ON FUNCTION public.register_gallery_item_thumbnail(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_gallery_item_thumbnail(uuid, text) TO authenticated, service_role;