-- USC ALPHA — EVENTS & GALLERY MIGRATION DRAFT — VERSION 4
-- STATUS: REVIEW ONLY. DO NOT EXECUTE UNTIL THE USER APPROVES THIS EXACT SQL.
-- Target project: yipzfgwarhroshymsths (USC Alpha)
--
-- Design summary:
--   * Preserve public.events identity and its announcements/event_photos FKs.
--   * One published event + one poster path feeds both private and public upcoming views.
--   * Public upcoming eligibility: PUBLISHED, ends_at > now(), poster present.
--   * Featured is private-only; it is never granted to anon.
--   * Existing usc-alpha-media stays PRIVATE and is not made public or reconfigured.
--   * New usc-alpha-event-posters bucket is PUBLIC for promotional event posters only.
--     Draft poster URLs are also directly retrievable if someone already knows the URL;
--     the website itself will not list a draft event.
--   * Event albums are created automatically. Historical collections are admin-managed.
--   * Member submissions remain private until Admin #1/#2 approve them.
--   * Admin #1/#2 can delete Gallery Item records. Storage files are removed through
--     the Storage API only after no Gallery Item still references the same path.
--   * Historical Collections can be deleted only when empty. Event Albums are
--     automatic and cannot be manually deleted while their Event exists.
--   * Approved submission history survives later Gallery Item deletion.
--   * Anonymous public Event cards use narrowly granted columns on public.events.
--     The public Events component must use a separate anonymous Supabase client,
--     even when the visitor also has a signed-in private session.
--   * New public-schema tables explicitly revoke default PUBLIC/anon access.
--   * Replace the pre-existing broad Gallery Storage DELETE policy; permissive RLS
--     policies combine with OR, so adding a stricter policy alone is insufficient.
--   * Preserve existing Admin #1/#2 Gallery Item deletion semantics without a
--     duplicate permissive policy.
--   * Limit Album edits and Submission INSERT/UPDATE privileges to intended fields.
--   * Verify exact existing policy definitions before replacing them, and fail
--     if new Storage policy names already exist.
--   * FAQ and Contact Messages security/removal decisions are deferred and untouched.
--
-- This script is intentionally not applied. It remains a review draft. Frontend
-- integration (especially Storage cleanup and public Event reads) must be reviewed
-- separately before any live execution.

BEGIN;

-- -----------------------------------------------------------------------------
-- 0. LIVE-POLICY PREFLIGHT: stop if the previously audited policy state has drifted
-- -----------------------------------------------------------------------------
DO $preflight$
DECLARE
  v_qual text;
BEGIN
  -- The existing public Events policies must still be the exact broad policies
  -- audited for this project before this migration replaces them.
  SELECT pg_catalog.regexp_replace(pg_catalog.lower(qual), '\s+', '', 'g')
    INTO v_qual
  FROM pg_catalog.pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'events'
    AND policyname = 'events_public_select'
    AND permissive = 'PERMISSIVE'
    AND roles = ARRAY['anon']::name[]
    AND cmd = 'SELECT';
  IF NOT FOUND OR v_qual IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Expected anon events_public_select policy has changed or is missing; re-audit before migration.';
  END IF;

  SELECT pg_catalog.regexp_replace(pg_catalog.lower(qual), '\s+', '', 'g')
    INTO v_qual
  FROM pg_catalog.pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'events'
    AND policyname = 'events_authenticated_select'
    AND permissive = 'PERMISSIVE'
    AND roles = ARRAY['authenticated']::name[]
    AND cmd = 'SELECT';
  IF NOT FOUND OR v_qual IS DISTINCT FROM 'is_current_user_authenticated_member()' THEN
    RAISE EXCEPTION 'Expected authenticated events_authenticated_select policy has changed or is missing; re-audit before migration.';
  END IF;

  SELECT pg_catalog.regexp_replace(pg_catalog.lower(qual), '\s+', '', 'g')
    INTO v_qual
  FROM pg_catalog.pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'event_photos'
    AND policyname = 'event_photos_public_select'
    AND permissive = 'PERMISSIVE'
    AND roles = ARRAY['anon']::name[]
    AND cmd = 'SELECT';
  IF NOT FOUND OR v_qual IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Expected anon event_photos_public_select policy has changed or is missing; re-audit before migration.';
  END IF;

  -- Preserve the established Admin #1/#2 Gallery Item deletion policy. Its
  -- exact current definition was read from pg_policies during the live audit.
  SELECT pg_catalog.regexp_replace(pg_catalog.lower(qual), '\s+', '', 'g')
    INTO v_qual
  FROM pg_catalog.pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'gallery_items'
    AND policyname = 'gallery_items_admin_delete'
    AND permissive = 'PERMISSIVE'
    AND roles = ARRAY['authenticated']::name[]
    AND cmd = 'DELETE';
  IF NOT FOUND OR v_qual IS DISTINCT FROM
    '((selectis_current_user_admin_1()asis_current_user_admin_1)or(selectis_current_user_admin_2()asis_current_user_admin_2))' THEN
    RAISE EXCEPTION 'Expected gallery_items_admin_delete policy has changed or is missing; re-audit before migration.';
  END IF;

  -- Confirm the exact broad Storage policy that must be replaced. This prevents
  -- the migration from silently dropping an independently tightened policy.
  SELECT pg_catalog.regexp_replace(pg_catalog.lower(qual), '\s+', '', 'g')
    INTO v_qual
  FROM pg_catalog.pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
    AND policyname = 'usc_alpha_storage_gallery_admin_delete'
    AND permissive = 'PERMISSIVE'
    AND roles = ARRAY['authenticated']::name[]
    AND cmd = 'DELETE';
  IF NOT FOUND OR v_qual IS DISTINCT FROM
    '((bucket_id=''usc-alpha-media''::text)and(name~~''gallery/%''::text)and(is_current_user_admin_1()oris_current_user_admin_2()))' THEN
    RAISE EXCEPTION 'Expected broad usc_alpha_storage_gallery_admin_delete policy has changed or is missing; re-audit before migration.';
  END IF;

  -- This second name was absent in the live audit. Do not drop it if a future
  -- administrator has independently created a policy under this name.
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'usc_alpha_gallery_admin_delete'
  ) THEN
    RAISE EXCEPTION 'Unexpected usc_alpha_gallery_admin_delete policy exists; re-audit before migration.';
  END IF;

  -- All policy names created below must be unused, or the migration must stop
  -- rather than failing halfway through with an ambiguous pre-existing policy.
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname IN (
        'usc_alpha_event_posters_admin_select',
        'usc_alpha_event_posters_admin_insert',
        'usc_alpha_event_posters_admin_update',
        'usc_alpha_event_posters_admin_delete',
        'usc_alpha_gallery_submission_member_insert',
        'usc_alpha_gallery_submission_owner_admin_select'
      )
  ) THEN
    RAISE EXCEPTION 'One or more new Events/Gallery Storage policy names already exist; re-audit before migration.';
  END IF;
END;
$preflight$;

-- -----------------------------------------------------------------------------
-- 1. EVENTS: extend the existing table without replacing its identity
-- -----------------------------------------------------------------------------

ALTER TABLE public.events
  ADD COLUMN starts_at timestamptz,
  ADD COLUMN ends_at timestamptz,
  ADD COLUMN summary text NOT NULL DEFAULT '',
  ADD COLUMN poster_storage_path text,
  ADD COLUMN status text NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN additional_details jsonb NOT NULL DEFAULT '[]'::jsonb;

-- The legacy date remains available for compatibility, but drafts may be unscheduled.
ALTER TABLE public.events
  ALTER COLUMN event_date DROP NOT NULL;

ALTER TABLE public.events
  ADD CONSTRAINT events_status_allowed
    CHECK (status IN ('DRAFT', 'PUBLISHED', 'CANCELLED', 'POSTPONED')),
  ADD CONSTRAINT events_time_order_valid
    CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at),
  ADD CONSTRAINT events_published_ready
    CHECK (
      status <> 'PUBLISHED'
      OR (
        starts_at IS NOT NULL
        AND ends_at IS NOT NULL
        AND ends_at > starts_at
        AND poster_storage_path IS NOT NULL
      )
    ),
  ADD CONSTRAINT events_additional_details_array
    CHECK (jsonb_typeof(additional_details) = 'array'),
  ADD CONSTRAINT events_poster_path_format
    CHECK (
      poster_storage_path IS NULL
      OR poster_storage_path ~ ('^events/' || id::text || '/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$')
    );

CREATE INDEX events_published_ends_at_idx
  ON public.events (ends_at)
  WHERE status = 'PUBLISHED';

CREATE INDEX events_status_starts_at_idx
  ON public.events (status, starts_at);

CREATE INDEX events_poster_storage_path_idx
  ON public.events (poster_storage_path)
  WHERE poster_storage_path IS NOT NULL;

-- Keep legacy event_date aligned to the Philippine calendar date of starts_at.
CREATE OR REPLACE FUNCTION usc_alpha_private.sync_event_date_from_starts_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NEW.starts_at IS NOT NULL THEN
    NEW.event_date := (NEW.starts_at AT TIME ZONE 'Asia/Manila')::date;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.starts_at IS DISTINCT FROM OLD.starts_at THEN
      -- Clear the legacy date only when an existing schedule is intentionally removed.
      NEW.event_date := NULL;
    END IF;
  END IF;
  -- On INSERT with no starts_at, preserve a supplied legacy event_date.
  -- On unrelated UPDATEs, preserve the current date when starts_at is still NULL.
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION usc_alpha_private.sync_event_date_from_starts_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_events_sync_event_date
BEFORE INSERT OR UPDATE ON public.events
FOR EACH ROW
EXECUTE FUNCTION usc_alpha_private.sync_event_date_from_starts_at();

-- -----------------------------------------------------------------------------
-- 2. GALLERY ALBUMS: one automatic Event Album per Event, plus historic collections
-- -----------------------------------------------------------------------------

CREATE TABLE public.gallery_albums (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  album_type text NOT NULL
    CHECK (album_type IN ('EVENT', 'HISTORICAL_COLLECTION')),
  event_id uuid NULL
    REFERENCES public.events(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gallery_albums_type_event_match
    CHECK (
      (album_type = 'EVENT' AND event_id IS NOT NULL)
      OR
      (album_type = 'HISTORICAL_COLLECTION' AND event_id IS NULL)
    )
);

CREATE UNIQUE INDEX gallery_albums_one_per_event_idx
  ON public.gallery_albums (event_id)
  WHERE event_id IS NOT NULL;

ALTER TABLE public.gallery_albums ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.gallery_albums FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.gallery_albums TO authenticated;
-- Album identity and Event linkage are immutable through the client. Admins may
-- edit only the visible album content/order; the Event-title trigger may also
-- update title using this same column privilege.
GRANT UPDATE (title, description, display_order) ON TABLE public.gallery_albums TO authenticated;

-- Extend existing Gallery Items. Existing items, if any, are assigned to one
-- Historical Collection before album_id becomes required.
ALTER TABLE public.gallery_items
  ADD COLUMN album_id uuid,
  ADD COLUMN is_cover boolean NOT NULL DEFAULT false;

DO $block$
DECLARE
  v_album_id uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM public.gallery_items WHERE album_id IS NULL) THEN
    INSERT INTO public.gallery_albums (album_type, title, description, display_order)
    VALUES (
      'HISTORICAL_COLLECTION',
      'Historical Collection',
      'Previously encoded photographs preserved in the USC Alpha archive.',
      0
    )
    RETURNING id INTO v_album_id;

    UPDATE public.gallery_items
    SET album_id = v_album_id
    WHERE album_id IS NULL;
  END IF;
END;
$block$;

ALTER TABLE public.gallery_items
  ALTER COLUMN album_id SET NOT NULL,
  ADD CONSTRAINT gallery_items_album_id_fkey
    FOREIGN KEY (album_id) REFERENCES public.gallery_albums(id) ON DELETE RESTRICT;

CREATE INDEX gallery_items_album_display_order_idx
  ON public.gallery_items (album_id, display_order);

-- Speeds up Storage access checks and safe deletion when paths are still referenced.
CREATE INDEX gallery_items_storage_path_idx
  ON public.gallery_items (storage_path);

CREATE UNIQUE INDEX gallery_items_one_cover_per_album_idx
  ON public.gallery_items (album_id)
  WHERE is_cover IS TRUE;

-- Ensure every Event created after this migration receives exactly one Event Album.
CREATE OR REPLACE FUNCTION usc_alpha_private.create_event_gallery_album()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.gallery_albums (album_type, event_id, title, description, display_order)
  VALUES ('EVENT', NEW.id, NEW.title, 'Photographs from this USC Alpha event.', 0);
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION usc_alpha_private.create_event_gallery_album() FROM PUBLIC, anon, authenticated;

-- Backfill any existing Event records. Current live table count was verified as zero.
INSERT INTO public.gallery_albums (album_type, event_id, title, description, display_order)
SELECT 'EVENT', e.id, e.title, 'Photographs from this USC Alpha event.', 0
FROM public.events AS e
WHERE NOT EXISTS (
  SELECT 1 FROM public.gallery_albums AS a WHERE a.event_id = e.id
);

CREATE TRIGGER trg_events_create_gallery_album
AFTER INSERT ON public.events
FOR EACH ROW
EXECUTE FUNCTION usc_alpha_private.create_event_gallery_album();

-- Keep the automatic Event Album title in sync with its Event title.
CREATE OR REPLACE FUNCTION usc_alpha_private.sync_event_gallery_album_title()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  UPDATE public.gallery_albums
  SET title = NEW.title
  WHERE event_id = NEW.id
    AND album_type = 'EVENT';
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION usc_alpha_private.sync_event_gallery_album_title() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_events_sync_gallery_album_title
AFTER UPDATE OF title ON public.events
FOR EACH ROW
WHEN (OLD.title IS DISTINCT FROM NEW.title)
EXECUTE FUNCTION usc_alpha_private.sync_event_gallery_album_title();

-- -----------------------------------------------------------------------------
-- 3. MEMBER PHOTO SUBMISSIONS: private until reviewed by Admin #1/#2
-- -----------------------------------------------------------------------------

CREATE TABLE public.gallery_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contributor_master_member_id uuid NOT NULL
    REFERENCES public.master_members(id) ON DELETE RESTRICT,
  storage_path text NOT NULL UNIQUE
    CHECK (
      storage_path ~ '^gallery/submissions/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
    ),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  photo_date date NULL,
  approximate_year smallint NULL,
  date_precision text NOT NULL DEFAULT 'UNKNOWN'
    CHECK (date_precision IN ('EXACT_DATE', 'APPROXIMATE_DATE', 'YEAR_ONLY', 'UNKNOWN')),
  people_or_subjects text NOT NULL DEFAULT '',
  location text NULL,
  source_note text NULL,
  review_status text NOT NULL DEFAULT 'PENDING'
    CHECK (review_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by_master_member_id uuid NULL
    REFERENCES public.master_members(id) ON DELETE RESTRICT,
  reviewed_at timestamptz NULL,
  review_note text NULL,
  approved_gallery_item_id uuid NULL UNIQUE
    REFERENCES public.gallery_items(id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
  approved_gallery_item_deleted_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gallery_submissions_review_state_valid
    CHECK (
      (review_status = 'PENDING'
        AND reviewed_by_master_member_id IS NULL
        AND reviewed_at IS NULL
        AND approved_gallery_item_id IS NULL
        AND approved_gallery_item_deleted_at IS NULL)
      OR
      (review_status = 'APPROVED'
        AND reviewed_by_master_member_id IS NOT NULL
        AND reviewed_at IS NOT NULL
        AND (
          (approved_gallery_item_id IS NOT NULL AND approved_gallery_item_deleted_at IS NULL)
          OR
          (approved_gallery_item_id IS NULL AND approved_gallery_item_deleted_at IS NOT NULL)
        ))
      OR
      (review_status = 'REJECTED'
        AND reviewed_by_master_member_id IS NOT NULL
        AND reviewed_at IS NOT NULL
        AND approved_gallery_item_id IS NULL
        AND approved_gallery_item_deleted_at IS NULL)
    )
);

CREATE INDEX gallery_submissions_contributor_created_idx
  ON public.gallery_submissions (contributor_master_member_id, created_at DESC);

CREATE INDEX gallery_submissions_review_queue_idx
  ON public.gallery_submissions (review_status, created_at);

-- When an approved Gallery Item is deleted, retain the submission/review record
-- and mark that its resulting Gallery Item was intentionally removed. The deferred
-- NO ACTION FK allows this BEFORE DELETE trigger to clear the link before commit.
CREATE OR REPLACE FUNCTION usc_alpha_private.preserve_gallery_submission_history()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  UPDATE public.gallery_submissions
  SET approved_gallery_item_id = NULL,
      approved_gallery_item_deleted_at = pg_catalog.now()
  WHERE approved_gallery_item_id = OLD.id;
  RETURN OLD;
END;
$function$;

REVOKE ALL ON FUNCTION usc_alpha_private.preserve_gallery_submission_history() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_gallery_items_preserve_submission_history
BEFORE DELETE ON public.gallery_items
FOR EACH ROW
EXECUTE FUNCTION usc_alpha_private.preserve_gallery_submission_history();

ALTER TABLE public.gallery_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.gallery_submissions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.gallery_submissions TO authenticated;
-- Members may insert only the fields that describe their contribution. IDs,
-- review state, reviewer fields, deletion markers and timestamps remain database-controlled.
GRANT INSERT (
  contributor_master_member_id,
  storage_path,
  title,
  description,
  photo_date,
  approximate_year,
  date_precision,
  people_or_subjects,
  location,
  source_note
) ON TABLE public.gallery_submissions TO authenticated;
-- Original contributor identity, storage path, submitted title/description,
-- date and source details cannot be rewritten after submission. Only review
-- state/attribution and the approved-item deletion marker are updateable.
GRANT UPDATE (
  review_status,
  reviewed_by_master_member_id,
  reviewed_at,
  review_note,
  approved_gallery_item_id,
  approved_gallery_item_deleted_at
) ON TABLE public.gallery_submissions TO authenticated;

-- Resolve the signed-in active user's own permanent Master Member identity.
-- This function is kept in the existing non-exposed private schema.
CREATE OR REPLACE FUNCTION usc_alpha_private.current_user_master_member_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT account.master_member_id
  FROM public.member_auth_accounts AS account
  JOIN public.master_members AS member
    ON member.id = account.master_member_id
  WHERE account.auth_user_id = auth.uid()
    AND member.active IS TRUE
    AND auth.uid() IS NOT NULL
    AND (
      public.is_current_user_authenticated_member() IS TRUE
      OR public.is_current_user_admin_1() IS TRUE
      OR public.is_current_user_admin_2() IS TRUE
    )
  LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION usc_alpha_private.current_user_master_member_id() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION usc_alpha_private.current_user_master_member_id() TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. UPDATED_AT TRIGGER HELPER FOR NEW TABLES
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION usc_alpha_private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION usc_alpha_private.set_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_gallery_albums_updated_at
BEFORE UPDATE ON public.gallery_albums
FOR EACH ROW
EXECUTE FUNCTION usc_alpha_private.set_updated_at();

CREATE TRIGGER trg_gallery_submissions_updated_at
BEFORE UPDATE ON public.gallery_submissions
FOR EACH ROW
EXECUTE FUNCTION usc_alpha_private.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. EVENTS ACCESS: public visitors get only upcoming card columns
-- -----------------------------------------------------------------------------

DROP POLICY IF EXISTS events_public_select ON public.events;
DROP POLICY IF EXISTS events_authenticated_select ON public.events;

CREATE POLICY events_public_select
ON public.events
FOR SELECT
TO anon
USING (
  status = 'PUBLISHED'
  AND ends_at > pg_catalog.now()
  AND poster_storage_path IS NOT NULL
);

CREATE POLICY events_authenticated_select
ON public.events
FOR SELECT
TO authenticated
USING (
  public.is_current_user_admin_1() IS TRUE
  OR public.is_current_user_admin_2() IS TRUE
  OR (
    public.is_current_user_authenticated_member() IS TRUE
    AND status = 'PUBLISHED'
  )
);

-- Public clients can read only fields needed for public Event cards.
-- Private columns such as is_featured, status, and additional_details are not
-- granted to anon. The policy further limits rows to published, unexpired Events.
REVOKE ALL PRIVILEGES ON TABLE public.events FROM PUBLIC, anon;
REVOKE SELECT (
  id, title, event_type, event_date, description, location,
  created_at, updated_at, starts_at, ends_at, summary,
  poster_storage_path, status, is_featured, additional_details
) ON TABLE public.events FROM PUBLIC, anon;
GRANT SELECT (
  id,
  title,
  event_type,
  event_date,
  description,
  location,
  starts_at,
  ends_at,
  summary,
  poster_storage_path
) ON TABLE public.events TO anon;

-- IMPORTANT: the public Events component must use a separate Supabase client
-- configured with the anon key and auth.persistSession=false. Do not use the
-- authenticated app client for public Events, because the anon policy does not
-- apply to the authenticated role. Private Events continue using the normal client.

-- Keep legacy Event Photos but close their old anonymous/PUBLIC read path.
DROP POLICY IF EXISTS event_photos_public_select ON public.event_photos;
REVOKE ALL PRIVILEGES ON TABLE public.event_photos FROM PUBLIC, anon;
REVOKE SELECT (id, event_id, storage_path, display_order, created_at)
  ON TABLE public.event_photos FROM PUBLIC, anon;

-- -----------------------------------------------------------------------------
-- 6. GALLERY ACCESS: admins see/manage all; members see albums with published photos
-- -----------------------------------------------------------------------------

CREATE POLICY gallery_albums_authenticated_select
ON public.gallery_albums
FOR SELECT
TO authenticated
USING (
  public.is_current_user_admin_1() IS TRUE
  OR public.is_current_user_admin_2() IS TRUE
  OR (
    public.is_current_user_authenticated_member() IS TRUE
    AND EXISTS (
      SELECT 1
      FROM public.gallery_items AS item
      WHERE item.album_id = gallery_albums.id
        AND item.published IS TRUE
    )
  )
);

CREATE POLICY gallery_albums_admin_insert
ON public.gallery_albums
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_current_user_admin_1() IS TRUE
  OR public.is_current_user_admin_2() IS TRUE
);

CREATE POLICY gallery_albums_admin_update
ON public.gallery_albums
FOR UPDATE
TO authenticated
USING (
  public.is_current_user_admin_1() IS TRUE
  OR public.is_current_user_admin_2() IS TRUE
)
WITH CHECK (
  public.is_current_user_admin_1() IS TRUE
  OR public.is_current_user_admin_2() IS TRUE
);

CREATE POLICY gallery_albums_admin_delete
ON public.gallery_albums
FOR DELETE
TO authenticated
USING (
  album_type = 'HISTORICAL_COLLECTION'
  AND (
    public.is_current_user_admin_1() IS TRUE
    OR public.is_current_user_admin_2() IS TRUE
  )
);

-- Event Albums are generated from Events and cannot be manually deleted.
-- Historical Collections can be deleted only after their Gallery Items have
-- been moved or deleted; gallery_items.album_id uses ON DELETE RESTRICT.

-- Gallery Items remain private. Row policies continue to distinguish active
-- members (published SELECT only) from Admin #1/#2 (full management).
REVOKE ALL PRIVILEGES ON TABLE public.gallery_items FROM PUBLIC, anon;
REVOKE SELECT (id, title, description, storage_path, display_order, published,
               created_at, updated_at, album_id, is_cover)
  ON TABLE public.gallery_items FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.gallery_items TO authenticated;

-- Preserve the existing Admin #1/#2 delete permission under its established
-- policy name; do not add a second permissive policy with the same effect.
DROP POLICY IF EXISTS gallery_items_admin_delete ON public.gallery_items;
CREATE POLICY gallery_items_admin_delete
ON public.gallery_items
FOR DELETE
TO authenticated
USING (
  public.is_current_user_admin_1() IS TRUE
  OR public.is_current_user_admin_2() IS TRUE
);

CREATE POLICY gallery_submissions_owner_admin_select
ON public.gallery_submissions
FOR SELECT
TO authenticated
USING (
  public.is_current_user_admin_1() IS TRUE
  OR public.is_current_user_admin_2() IS TRUE
  OR (
    public.is_current_user_authenticated_member() IS TRUE
    AND contributor_master_member_id = usc_alpha_private.current_user_master_member_id()
  )
);

CREATE POLICY gallery_submissions_member_insert
ON public.gallery_submissions
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_current_user_authenticated_member() IS TRUE
  AND contributor_master_member_id = usc_alpha_private.current_user_master_member_id()
  AND review_status = 'PENDING'
  AND reviewed_by_master_member_id IS NULL
  AND reviewed_at IS NULL
  AND review_note IS NULL
  AND approved_gallery_item_id IS NULL
  AND approved_gallery_item_deleted_at IS NULL
  AND storage_path ~ (
    '^gallery/submissions/' || usc_alpha_private.current_user_master_member_id()::text
    || '/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
  )
  AND EXISTS (
    SELECT 1
    FROM storage.objects AS object
    WHERE object.bucket_id = 'usc-alpha-media'
      AND object.name = gallery_submissions.storage_path
      AND object.metadata ->> 'mimetype' IN ('image/jpeg', 'image/png', 'image/webp')
  )
);

CREATE POLICY gallery_submissions_admin_update
ON public.gallery_submissions
FOR UPDATE
TO authenticated
USING (
  public.is_current_user_admin_1() IS TRUE
  OR public.is_current_user_admin_2() IS TRUE
)
WITH CHECK (
  public.is_current_user_admin_1() IS TRUE
  OR public.is_current_user_admin_2() IS TRUE
);

-- Submission history is retained; admins approve/reject rather than deleting the review record.

-- -----------------------------------------------------------------------------
-- 7. GALLERY SUBMISSION RPCs: member submission and atomic admin review
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.submit_gallery_submission(
  p_storage_path text,
  p_title text,
  p_description text DEFAULT '',
  p_photo_date date DEFAULT NULL,
  p_approximate_year smallint DEFAULT NULL,
  p_date_precision text DEFAULT 'UNKNOWN',
  p_people_or_subjects text DEFAULT '',
  p_location text DEFAULT NULL,
  p_source_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_member_id uuid;
  v_submission_id uuid;
BEGIN
  IF auth.uid() IS NULL
     OR public.is_current_user_authenticated_member() IS NOT TRUE THEN
    RAISE EXCEPTION 'Active USC Alpha membership is required.' USING ERRCODE = '42501';
  END IF;

  v_member_id := usc_alpha_private.current_user_master_member_id();
  IF v_member_id IS NULL THEN
    RAISE EXCEPTION 'A linked active Master Member account is required.' USING ERRCODE = '42501';
  END IF;

  IF p_title IS NULL OR pg_catalog.btrim(p_title) = '' THEN
    RAISE EXCEPTION 'Please provide a title for the photo.' USING ERRCODE = '22023';
  END IF;

  IF p_storage_path IS NULL
     OR p_storage_path !~ (
       '^gallery/submissions/' || v_member_id::text || '/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
     ) THEN
    RAISE EXCEPTION 'The Gallery submission image path is invalid.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects AS object
    WHERE object.bucket_id = 'usc-alpha-media'
      AND object.name = p_storage_path
      AND object.metadata ->> 'mimetype' IN ('image/jpeg', 'image/png', 'image/webp')
  ) THEN
    RAISE EXCEPTION 'The uploaded Gallery image was not found or is not JPEG, PNG, or WebP.' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.gallery_submissions (
    contributor_master_member_id,
    storage_path,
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
    pg_catalog.btrim(p_title),
    COALESCE(p_description, ''),
    p_photo_date,
    p_approximate_year,
    COALESCE(p_date_precision, 'UNKNOWN'),
    COALESCE(p_people_or_subjects, ''),
    p_location,
    p_source_note
  )
  RETURNING id INTO v_submission_id;

  RETURN v_submission_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_gallery_submission(text, text, text, date, smallint, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_gallery_submission(text, text, text, date, smallint, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_gallery_submission(
  p_submission_id uuid,
  p_decision text,
  p_album_id uuid DEFAULT NULL,
  p_review_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_submission public.gallery_submissions%ROWTYPE;
  v_reviewer_id uuid;
  v_gallery_item_id uuid;
  v_display_order integer;
  v_locked_album_id uuid;
BEGIN
  IF auth.uid() IS NULL
     OR NOT (
       public.is_current_user_admin_1() IS TRUE
       OR public.is_current_user_admin_2() IS TRUE
     ) THEN
    RAISE EXCEPTION 'Authorized USC Alpha administrator access is required.' USING ERRCODE = '42501';
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('APPROVE', 'REJECT') THEN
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

  -- Lock the destination Album so two simultaneous approvals do not choose
  -- the same next display_order value.
  IF p_album_id IS NULL THEN
    RAISE EXCEPTION 'Choose a valid Event Album or Historical Collection.' USING ERRCODE = '22023';
  END IF;

  SELECT album.id
  INTO v_locked_album_id
  FROM public.gallery_albums AS album
  WHERE album.id = p_album_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Choose a valid Event Album or Historical Collection.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects AS object
    WHERE object.bucket_id = 'usc-alpha-media'
      AND object.name = v_submission.storage_path
      AND object.metadata ->> 'mimetype' IN ('image/jpeg', 'image/png', 'image/webp')
  ) THEN
    RAISE EXCEPTION 'The submitted Gallery image is no longer available as JPEG, PNG, or WebP in private storage.'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(MAX(display_order), 0) + 1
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
    display_order,
    published,
    is_cover
  )
  VALUES (
    p_album_id,
    v_submission.title,
    v_submission.description,
    v_submission.storage_path,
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

REVOKE ALL ON FUNCTION public.review_gallery_submission(uuid, text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_gallery_submission(uuid, text, uuid, text) TO authenticated;

-- A published Event must point to a real JPEG/PNG/WebP object in the public
-- poster bucket. The admin SELECT policy below allows this invoker trigger to
-- verify the uploaded object without broadening public Storage access.
CREATE OR REPLACE FUNCTION usc_alpha_private.validate_published_event_poster()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NEW.status = 'PUBLISHED' AND NOT EXISTS (
    SELECT 1
    FROM storage.objects AS object
    WHERE object.bucket_id = 'usc-alpha-event-posters'
      AND object.name = NEW.poster_storage_path
      AND object.metadata ->> 'mimetype' IN ('image/jpeg', 'image/png', 'image/webp')
  ) THEN
    RAISE EXCEPTION 'Upload a valid JPEG, PNG, or WebP Event Poster before publishing.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION usc_alpha_private.validate_published_event_poster() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_events_validate_published_poster
BEFORE INSERT OR UPDATE ON public.events
FOR EACH ROW
EXECUTE FUNCTION usc_alpha_private.validate_published_event_poster();

-- -----------------------------------------------------------------------------
-- 8. STORAGE: add a PUBLIC bucket only for promotional Event Posters
-- -----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'usc-alpha-event-posters',
  'usc-alpha-event-posters',
  true,
  52428800,
  ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO NOTHING;

-- Never silently accept an existing bucket with different privacy or upload limits.
DO $block$
DECLARE
  v_bucket storage.buckets%ROWTYPE;
  v_mime_types text[];
BEGIN
  SELECT * INTO v_bucket
  FROM storage.buckets
  WHERE id = 'usc-alpha-event-posters';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The usc-alpha-event-posters bucket could not be created.';
  END IF;

  SELECT ARRAY(
    SELECT allowed.mime_type
    FROM pg_catalog.unnest(v_bucket.allowed_mime_types) AS allowed(mime_type)
    ORDER BY allowed.mime_type
  ) INTO v_mime_types;

  IF v_bucket.name IS DISTINCT FROM 'usc-alpha-event-posters'
     OR v_bucket.public IS DISTINCT FROM true
     OR v_bucket.file_size_limit IS DISTINCT FROM 52428800
     OR v_mime_types IS DISTINCT FROM ARRAY['image/jpeg', 'image/png', 'image/webp']::text[] THEN
    RAISE EXCEPTION 'Existing usc-alpha-event-posters bucket settings do not match the approved public/50MB/JPEG-PNG-WebP configuration. No automatic reconfiguration was attempted.';
  END IF;
END;
$block$;

-- Admins may inspect/list poster objects; public downloads use the public URL
-- and do not require a public SELECT policy. The MIME checks below validate the
-- Storage-recorded mimetype declaration; they do not perform binary magic-byte
-- inspection of file contents.
CREATE POLICY usc_alpha_event_posters_admin_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'usc-alpha-event-posters'
  AND (public.is_current_user_admin_1() IS TRUE OR public.is_current_user_admin_2() IS TRUE)
);

CREATE POLICY usc_alpha_event_posters_admin_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'usc-alpha-event-posters'
  AND name ~ '^events/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
  AND metadata ->> 'mimetype' IN ('image/jpeg', 'image/png', 'image/webp')
  AND (public.is_current_user_admin_1() IS TRUE OR public.is_current_user_admin_2() IS TRUE)
  AND EXISTS (
    SELECT 1
    FROM public.events AS event
    WHERE event.id::text = (storage.foldername(name))[2]
  )
);

CREATE POLICY usc_alpha_event_posters_admin_update
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'usc-alpha-event-posters'
  AND name LIKE 'events/%'
  AND (public.is_current_user_admin_1() IS TRUE OR public.is_current_user_admin_2() IS TRUE)
)
WITH CHECK (
  bucket_id = 'usc-alpha-event-posters'
  AND name ~ '^events/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
  AND metadata ->> 'mimetype' IN ('image/jpeg', 'image/png', 'image/webp')
  AND (public.is_current_user_admin_1() IS TRUE OR public.is_current_user_admin_2() IS TRUE)
  AND EXISTS (
    SELECT 1
    FROM public.events AS event
    WHERE event.id::text = (storage.foldername(name))[2]
  )
);

CREATE POLICY usc_alpha_event_posters_admin_delete
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'usc-alpha-event-posters'
  AND name ~ '^events/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
  AND (public.is_current_user_admin_1() IS TRUE OR public.is_current_user_admin_2() IS TRUE)
  AND NOT EXISTS (
    SELECT 1
    FROM public.events AS event
    WHERE event.poster_storage_path = storage.objects.name
  )
);

-- Keep member submission objects inside the existing PRIVATE bucket.
CREATE POLICY usc_alpha_gallery_submission_member_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'usc-alpha-media'
  AND name ~ '^gallery/submissions/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
  AND metadata ->> 'mimetype' IN ('image/jpeg', 'image/png', 'image/webp')
  AND public.is_current_user_authenticated_member() IS TRUE
  AND (storage.foldername(name))[3] = usc_alpha_private.current_user_master_member_id()::text
);

CREATE POLICY usc_alpha_gallery_submission_owner_admin_select
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'usc-alpha-media'
  AND name ~ '^gallery/submissions/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}[.](jpg|jpeg|png|webp)$'
  AND (
    public.is_current_user_admin_1() IS TRUE
    OR public.is_current_user_admin_2() IS TRUE
    OR (
      public.is_current_user_authenticated_member() IS TRUE
      AND (storage.foldername(name))[3] = usc_alpha_private.current_user_master_member_id()::text
    )
  )
);

-- Replace the existing broad usc_alpha_storage_gallery_admin_delete policy.
-- Storage RLS policies are permissive by default and combine with OR: leaving the
-- old policy in place would bypass the reference checks below.
DROP POLICY IF EXISTS usc_alpha_storage_gallery_admin_delete ON storage.objects;

-- Admins may delete Gallery storage objects only after all Gallery Item rows and
-- pending submissions stop referencing the object. Use the Storage API, not SQL.
CREATE POLICY usc_alpha_storage_gallery_admin_delete
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'usc-alpha-media'
  AND name LIKE 'gallery/%'
  AND (public.is_current_user_admin_1() IS TRUE OR public.is_current_user_admin_2() IS TRUE)
  AND NOT EXISTS (
    SELECT 1
    FROM public.gallery_items AS item
    WHERE item.storage_path = storage.objects.name
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.gallery_submissions AS submission
    WHERE submission.storage_path = storage.objects.name
      AND submission.review_status = 'PENDING'
  )
);

-- IMPORTANT APPLICATION INTEGRATION NOTES (not SQL execution steps):
-- 1. To delete a Gallery photo, first delete its Gallery Item row. The BEFORE DELETE
--    trigger preserves any approved member-submission review record. Then check whether
--    another Gallery Item still references the same storage_path. If none do, remove the
--    object with supabase.storage.from('usc-alpha-media').remove([storage_path]).
--    The replacement Storage DELETE policy blocks removal while any Gallery Item
--    or PENDING submission still references it. It replaces the older broad policy.
-- 2. If Storage cleanup fails after the row deletion, the Gallery record is already gone
--    and the remaining private object is an orphan that Admin #1/#2 can retry cleaning up.
--    Never delete rows directly from storage.objects with SQL; that does not remove bytes.
-- 3. To delete a Historical Collection, move or delete its photos first. Event Albums
--    are automatic and are removed only when their Event is deleted and the album is empty.
-- 4. Event creation must start as DRAFT: insert Event (including the legacy required
--    event_type and description fields), upload poster, save poster path, then publish.
--    Public Upcoming reads should use the separate anonymous Supabase client; the
--    private Events section uses the authenticated app client. The public client must
--    explicitly select only: id,title,event_type,event_date,description,location,
--    starts_at,ends_at,summary,poster_storage_path (not select *).
--    An already-open Events page must refresh/reclassify an Event when its ends_at passes.
-- 5. After an Event poster is replaced or an Event is deleted, an unreferenced poster
--    can be removed through the Storage API. The poster DELETE policy blocks removal
--    while any Event still references that object.
--
COMMIT;

-- -----------------------------------------------------------------------------
-- 9. POST-MIGRATION VERIFICATION CHECKLIST (run separately; read-only)
-- -----------------------------------------------------------------------------
-- A. public.events retains the same PK and both original foreign-key relationships.
-- B. events_public_select returns only PUBLISHED rows whose ends_at is in the future.
-- C. anon can SELECT only the public event-card columns; is_featured is not selectable.
-- D. anon can no longer SELECT public.event_photos or unpublished/past events.
-- E. gallery_albums is visible to members only when a published photo exists; admins see all.
-- F. Members can insert only contribution fields and read only their own submissions/status.
-- G. Admin #1/#2 can review submissions; approval creates one published Gallery Item
--    that reuses the submission's exact storage_path.
-- H. usc-alpha-media remains PRIVATE and existing member-photo/document policies remain unchanged.
-- I. Only Admin #1/#2 can delete Gallery Item rows via the single established policy.
-- J. Exact baseline policy definitions were verified before the old Storage DELETE policy was replaced.
-- K. The Storage API cannot delete an object while any Gallery Item or PENDING submission
--    still references it; approved submission history survives deletion of its Gallery Item.
-- L. Album UPDATE is limited to title/description/display_order; type and Event linkage are protected.
-- M. Submission UPDATE is limited to review fields/deletion marker; original submitted data is preserved.
-- N. Historical Collections can be deleted only when empty; Event Albums remain tied to Events.
-- O. anon can SELECT only Event-card columns and only PUBLISHED rows with future ends_at
--    and a poster path. The signed-in public page uses a separate anonymous Supabase client.
-- P. An authenticated non-member cannot query the private Events table directly.
-- Q. usc-alpha-event-posters is PUBLIC for direct GET/download; uploads/updates/deletes are
--    controlled by Storage policies. Direct URLs remain retrievable after event expiry.
-- R. Admin #1/#2 have linked active Master Member records so review attribution succeeds.
-- S. A published Event cannot be saved unless its poster object exists and has an allowed MIME.
-- T. Existing public Heritage Gallery and historical-document/member-photo systems remain untouched.
-- U. File-reference indexes exist on gallery_items.storage_path and events.poster_storage_path.

-- VERSION 4 REVIEW NOTES:
-- This draft has not been executed. It includes column-specific submission INSERT
-- privileges, stricter live-policy preflight checks, safe album locking during review,
-- and explicit public Events query/expiry-refresh integration requirements.
