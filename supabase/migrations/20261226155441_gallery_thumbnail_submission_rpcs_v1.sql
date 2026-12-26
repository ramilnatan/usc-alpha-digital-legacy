CREATE OR REPLACE FUNCTION public.submit_gallery_submission_v2(
  p_storage_path text,
  p_title text,
  p_description text DEFAULT ''::text,
  p_photo_date date DEFAULT NULL::date,
  p_approximate_year smallint DEFAULT NULL::smallint,
  p_date_precision text DEFAULT 'UNKNOWN'::text,
  p_people_or_subjects text DEFAULT ''::text,
  p_location text DEFAULT NULL::text,
  p_source_note text DEFAULT NULL::text,
  p_thumbnail_storage_path text DEFAULT NULL::text
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_member_id uuid;
  v_submission_id uuid;
  v_image_id text;
BEGIN
  IF auth.uid() IS NULL OR public.is_current_user_authenticated_member() IS NOT TRUE THEN
    RAISE EXCEPTION 'Active USC Alpha membership is required.' USING ERRCODE = '42501';
  END IF;

  v_member_id := usc_alpha_private.current_user_master_member_id();
  IF v_member_id IS NULL THEN
    RAISE EXCEPTION 'A linked active Master Member account is required.' USING ERRCODE = '42501';
  END IF;

  IF p_title IS NULL OR pg_catalog.btrim(p_title) = '' THEN
    RAISE EXCEPTION 'Please provide a title for the photo.' USING ERRCODE = '22023';
  END IF;

  IF p_storage_path IS NULL OR p_storage_path !~ (
    '^gallery/submissions/' || v_member_id::text || '/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
  ) THEN
    RAISE EXCEPTION 'The Gallery submission image path is invalid.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects object
    WHERE object.bucket_id = 'usc-alpha-media'
      AND object.name = p_storage_path
      AND object.metadata ->> 'mimetype' IN ('image/jpeg','image/png','image/webp')
  ) THEN
    RAISE EXCEPTION 'The uploaded Gallery image was not found or is not JPEG, PNG, or WebP.' USING ERRCODE = 'P0002';
  END IF;

  v_image_id := (pg_catalog.regexp_match(
    p_storage_path,
    '^gallery/submissions/' || v_member_id::text || '/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
  ))[1];

  IF p_thumbnail_storage_path IS NOT NULL THEN
    IF v_image_id IS NULL
      OR p_thumbnail_storage_path <> pg_catalog.format(
        'gallery/submissions/%s/thumbnails/%s.webp',
        v_member_id,
        v_image_id
      )
    THEN
      RAISE EXCEPTION 'The Gallery thumbnail path must match the original photo and member folder.' USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM storage.objects object
      WHERE object.bucket_id = 'usc-alpha-media'
        AND object.name = p_thumbnail_storage_path
        AND object.metadata ->> 'mimetype' = 'image/webp'
    ) THEN
      RAISE EXCEPTION 'The optional Gallery thumbnail was not found as WebP in private storage.' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  INSERT INTO public.gallery_submissions (
    contributor_master_member_id,
    storage_path,
    thumbnail_storage_path,
    title,
    description,
    photo_date,
    approximate_year,
    date_precision,
    people_or_subjects,
    location,
    source_note
  )
  VALUES (
    v_member_id,
    p_storage_path,
    p_thumbnail_storage_path,
    pg_catalog.btrim(p_title),
    COALESCE(p_description,''),
    p_photo_date,
    p_approximate_year,
    COALESCE(p_date_precision,'UNKNOWN'),
    COALESCE(p_people_or_subjects,''),
    p_location,
    p_source_note
  )
  RETURNING id INTO v_submission_id;

  RETURN v_submission_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.review_gallery_submission(
  p_submission_id uuid,
  p_decision text,
  p_album_id uuid DEFAULT NULL::uuid,
  p_review_note text DEFAULT NULL::text
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_submission public.gallery_submissions%ROWTYPE;
  v_reviewer_id uuid;
  v_gallery_item_id uuid;
  v_display_order integer;
  v_locked_album_id uuid;
  v_image_id text;
BEGIN
  IF auth.uid() IS NULL OR NOT (
    public.is_current_user_admin_1() IS TRUE
    OR public.is_current_user_admin_2() IS TRUE
  ) THEN
    RAISE EXCEPTION 'Authorized USC Alpha administrator access is required.' USING ERRCODE = '42501';
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('APPROVE','REJECT') THEN
    RAISE EXCEPTION 'The Gallery review decision is invalid.' USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO v_submission
  FROM public.gallery_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND OR v_submission.review_status <> 'PENDING' THEN
    RAISE EXCEPTION 'The pending Gallery submission could not be found.' USING ERRCODE = 'P0002';
  END IF;

  v_reviewer_id := usc_alpha_private.current_user_master_member_id();
  IF v_reviewer_id IS NULL THEN
    RAISE EXCEPTION 'The administrator account must be linked to an active Master Member record.'
      USING ERRCODE = '42501';
  END IF;

  IF p_decision = 'REJECT' THEN
    UPDATE public.gallery_submissions
    SET review_status = 'REJECTED',
        reviewed_by_master_member_id = v_reviewer_id,
        reviewed_at = pg_catalog.now(),
        review_note = p_review_note
    WHERE id = p_submission_id;

    RETURN NULL;
  END IF;

  IF p_album_id IS NULL THEN
    RAISE EXCEPTION 'Choose a valid Event Album or Historical Collection.' USING ERRCODE = '22023';
  END IF;

  SELECT album.id
  INTO v_locked_album_id
  FROM public.gallery_albums album
  WHERE album.id = p_album_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Choose a valid Event Album or Historical Collection.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects object
    WHERE object.bucket_id = 'usc-alpha-media'
      AND object.name = v_submission.storage_path
      AND object.metadata ->> 'mimetype' IN ('image/jpeg','image/png','image/webp')
  ) THEN
    RAISE EXCEPTION 'The submitted Gallery image is no longer available as JPEG, PNG, or WebP in private storage.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_submission.thumbnail_storage_path IS NOT NULL THEN
    v_image_id := (pg_catalog.regexp_match(
      v_submission.storage_path,
      '^gallery/submissions/' || v_submission.contributor_master_member_id::text || '/([0-9a-fA-F-]{36})[.](jpg|jpeg|png|webp)$'
    ))[1];

    IF v_image_id IS NULL
      OR v_submission.thumbnail_storage_path <> pg_catalog.format(
        'gallery/submissions/%s/thumbnails/%s.webp',
        v_submission.contributor_master_member_id,
        v_image_id
      )
    THEN
      RAISE EXCEPTION 'The stored Gallery thumbnail path does not match its original photo.' USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM storage.objects object
      WHERE object.bucket_id = 'usc-alpha-media'
        AND object.name = v_submission.thumbnail_storage_path
        AND object.metadata ->> 'mimetype' = 'image/webp'
    ) THEN
      RAISE EXCEPTION 'The submitted Gallery thumbnail is no longer available as WebP in private storage.'
        USING ERRCODE = 'P0002';
    END IF;
  END IF;

  SELECT COALESCE(MAX(display_order),0) + 1
  INTO v_display_order
  FROM public.gallery_items
  WHERE album_id = v_locked_album_id;

  IF v_display_order > 32767 THEN
    RAISE EXCEPTION 'This album has reached its display-order limit.' USING ERRCODE = '22003';
  END IF;

  INSERT INTO public.gallery_items (
    album_id,
    title,
    description,
    storage_path,
    thumbnail_storage_path,
    display_order,
    published,
    is_cover
  )
  VALUES (
    p_album_id,
    v_submission.title,
    v_submission.description,
    v_submission.storage_path,
    v_submission.thumbnail_storage_path,
    v_display_order::smallint,
    true,
    false
  )
  RETURNING id INTO v_gallery_item_id;

  UPDATE public.gallery_submissions
  SET review_status = 'APPROVED',
      reviewed_by_master_member_id = v_reviewer_id,
      reviewed_at = pg_catalog.now(),
      review_note = p_review_note,
      approved_gallery_item_id = v_gallery_item_id
  WHERE id = p_submission_id;

  RETURN v_gallery_item_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_gallery_submission_v2(
  text, text, text, date, smallint, text, text, text, text, text
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.submit_gallery_submission_v2(
  text, text, text, date, smallint, text, text, text, text, text
) TO authenticated, service_role;