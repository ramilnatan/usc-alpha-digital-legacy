-- USC Alpha Foundation: public pages, document versions, reader publication, and private Storage.
-- Additive migration. Does not modify the existing milestones, Gallery, or Historical Documents modules.
-- Admin #1 and Admin #2 can manage page/document records; neither receives permanent-delete access.

BEGIN;

-- 1) Isolated, non-Data-API schema for narrow helper/trigger functions.
CREATE SCHEMA foundation_private;
REVOKE ALL ON SCHEMA foundation_private FROM PUBLIC;
GRANT USAGE ON SCHEMA foundation_private TO anon, authenticated;

-- 2) Foundation page content: exactly two durable page identities.
CREATE TABLE public.foundation_pages (
  page_key text PRIMARY KEY
    CHECK (page_key IN ('TEASER', 'EXHIBITION')),
  title text NOT NULL DEFAULT '',
  subtitle text NOT NULL DEFAULT '',
  intro_text text NOT NULL DEFAULT '',
  body_text text NOT NULL DEFAULT '',
  logo_storage_path text,
  poster_storage_path text,
  distinction_title text NOT NULL DEFAULT '',
  distinction_text text NOT NULL DEFAULT '',
  project_alpha_title text NOT NULL DEFAULT '',
  project_alpha_text text NOT NULL DEFAULT '',
  publication_status text NOT NULL DEFAULT 'DRAFT'
    CHECK (publication_status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT foundation_pages_asset_paths_check CHECK (
    (
      page_key = 'TEASER'
      AND (logo_storage_path IS NULL OR logo_storage_path ~ '^teaser-assets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}[.](jpg|jpeg|png|webp)$')
      AND (poster_storage_path IS NULL OR poster_storage_path ~ '^teaser-assets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}[.](jpg|jpeg|png|webp)$')
    )
    OR
    (
      page_key = 'EXHIBITION'
      AND (logo_storage_path IS NULL OR logo_storage_path ~ '^exhibition-assets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}[.](jpg|jpeg|png|webp)$')
      AND poster_storage_path IS NULL
    )
  ),
  CONSTRAINT foundation_pages_published_content_check CHECK (
    publication_status <> 'PUBLISHED'
    OR (
      page_key = 'TEASER'
      AND btrim(title) <> ''
      AND btrim(intro_text) <> ''
      AND logo_storage_path IS NOT NULL
      AND poster_storage_path IS NOT NULL
    )
    OR (
      page_key = 'EXHIBITION'
      AND btrim(title) <> ''
      AND btrim(intro_text) <> ''
      AND btrim(body_text) <> ''
      AND logo_storage_path IS NOT NULL
      AND btrim(distinction_title) <> ''
      AND btrim(distinction_text) <> ''
      AND btrim(project_alpha_title) <> ''
      AND btrim(project_alpha_text) <> ''
    )
  ),
  CONSTRAINT foundation_pages_publication_timestamps_check CHECK (
    (publication_status <> 'PUBLISHED' OR published_at IS NOT NULL)
    AND (publication_status <> 'ARCHIVED' OR archived_at IS NOT NULL)
  )
);

-- 3) Document records. Current version must belong to this exact document.
CREATE TABLE public.foundation_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_key text NOT NULL UNIQUE
    CHECK (document_key ~ '^[A-Z0-9_]{2,64}$'),
  document_kind text NOT NULL
    CHECK (document_kind IN (
      'SEC_REGISTRATION',
      'DSWD_COR_LTO',
      'DSWD_PUBLIC_SOLICITATION_PERMIT',
      'OPERATIONS_MANUAL_COVER',
      'OTHER'
    )),
  title text NOT NULL CHECK (btrim(title) <> ''),
  description text NOT NULL DEFAULT '',
  display_order smallint NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  current_version_id uuid,
  publication_status text NOT NULL DEFAULT 'DRAFT'
    CHECK (publication_status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT foundation_documents_published_version_check CHECK (
    publication_status <> 'PUBLISHED' OR current_version_id IS NOT NULL
  ),
  CONSTRAINT foundation_documents_publication_timestamps_check CHECK (
    (publication_status <> 'PUBLISHED' OR published_at IS NOT NULL)
    AND (publication_status <> 'ARCHIVED' OR archived_at IS NOT NULL)
  )
);

-- 4) Immutable uploaded source/reader revisions. Original object paths are deterministic
-- and intentionally not returned by the public reader view.
CREATE TABLE public.foundation_document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL
    REFERENCES public.foundation_documents(id) ON DELETE RESTRICT,
  version_number integer NOT NULL CHECK (version_number >= 1),
  source_file_name text NOT NULL
    CHECK (btrim(source_file_name) <> '' AND char_length(source_file_name) <= 255),
  source_mime_type text NOT NULL
    CHECK (source_mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  source_extension text NOT NULL
    CHECK (source_extension IN ('pdf', 'jpg', 'jpeg', 'png', 'webp')),
  source_size_bytes bigint NOT NULL
    CHECK (source_size_bytes BETWEEN 1 AND 52428800),
  reader_generation_id uuid NOT NULL,
  reader_manifest_path text NOT NULL,
  reader_total_pages smallint NOT NULL
    CHECK (reader_total_pages BETWEEN 1 AND 600),
  reader_schema_version smallint NOT NULL DEFAULT 1
    CHECK (reader_schema_version = 1),
  reader_generated_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT foundation_document_versions_document_version_unique UNIQUE (document_id, version_number),
  CONSTRAINT foundation_document_versions_id_document_unique UNIQUE (id, document_id),
  CONSTRAINT foundation_document_versions_generation_unique UNIQUE (document_id, reader_generation_id),
  CONSTRAINT foundation_document_versions_manifest_path_check CHECK (
    reader_manifest_path = 'reader-manifests/' || document_id::text || '/' || reader_generation_id::text || '/manifest.json'
  ),
  CONSTRAINT foundation_document_versions_mime_extension_check CHECK (
    (source_mime_type = 'application/pdf' AND source_extension = 'pdf')
    OR (source_mime_type = 'image/jpeg' AND source_extension IN ('jpg', 'jpeg'))
    OR (source_mime_type = 'image/png' AND source_extension = 'png')
    OR (source_mime_type = 'image/webp' AND source_extension = 'webp')
  )
);

ALTER TABLE public.foundation_documents
  ADD CONSTRAINT foundation_documents_current_version_same_document_fkey
  FOREIGN KEY (current_version_id, id)
  REFERENCES public.foundation_document_versions (id, document_id)
  ON DELETE NO ACTION
  DEFERRABLE INITIALLY DEFERRED;

CREATE INDEX foundation_documents_public_order_idx
  ON public.foundation_documents (publication_status, display_order);
CREATE INDEX foundation_document_versions_document_version_idx
  ON public.foundation_document_versions (document_id, version_number DESC);

ALTER TABLE public.foundation_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.foundation_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.foundation_document_versions ENABLE ROW LEVEL SECURITY;

-- 5) Timestamp and integrity triggers.
CREATE FUNCTION foundation_private.set_foundation_publication_timestamps()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.publication_status IS DISTINCT FROM OLD.publication_status THEN
    IF NEW.publication_status = 'PUBLISHED' THEN
      NEW.published_at := clock_timestamp();
      NEW.archived_at := NULL;
    ELSIF NEW.publication_status = 'ARCHIVED' THEN
      NEW.archived_at := clock_timestamp();
    ELSIF NEW.publication_status = 'DRAFT' THEN
      NEW.archived_at := NULL;
    END IF;
  END IF;

  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER foundation_pages_publication_timestamps
  BEFORE INSERT OR UPDATE ON public.foundation_pages
  FOR EACH ROW EXECUTE FUNCTION foundation_private.set_foundation_publication_timestamps();

CREATE TRIGGER foundation_documents_publication_timestamps
  BEFORE INSERT OR UPDATE ON public.foundation_documents
  FOR EACH ROW EXECUTE FUNCTION foundation_private.set_foundation_publication_timestamps();

CREATE FUNCTION foundation_private.guard_foundation_document_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.document_key IS DISTINCT FROM OLD.document_key
     OR NEW.document_kind IS DISTINCT FROM OLD.document_kind THEN
    RAISE EXCEPTION 'Foundation document identity and kind are immutable.';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER foundation_documents_identity_immutable
  BEFORE UPDATE ON public.foundation_documents
  FOR EACH ROW EXECUTE FUNCTION foundation_private.guard_foundation_document_identity();

CREATE FUNCTION foundation_private.validate_foundation_document_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  v_document_kind text;
BEGIN
  SELECT d.document_kind
    INTO v_document_kind
  FROM public.foundation_documents AS d
  WHERE d.id = NEW.document_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Foundation document does not exist.';
  END IF;

  IF v_document_kind = 'OPERATIONS_MANUAL_COVER' AND NEW.reader_total_pages <> 1 THEN
    RAISE EXCEPTION 'Only the Operations Manual cover page may be stored in the public reader.';
  END IF;

  IF NEW.reader_manifest_path <> 'reader-manifests/' || NEW.document_id::text || '/' || NEW.reader_generation_id::text || '/manifest.json' THEN
    RAISE EXCEPTION 'Foundation reader manifest path does not match its document and generation.';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER foundation_document_versions_validate_insert
  BEFORE INSERT ON public.foundation_document_versions
  FOR EACH ROW EXECUTE FUNCTION foundation_private.validate_foundation_document_version();

CREATE FUNCTION foundation_private.prevent_foundation_version_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  RAISE EXCEPTION 'Foundation document versions are append-only; create a new version instead.';
END;
$function$;

CREATE TRIGGER foundation_document_versions_append_only
  BEFORE UPDATE OR DELETE ON public.foundation_document_versions
  FOR EACH ROW EXECUTE FUNCTION foundation_private.prevent_foundation_version_mutation();

-- 7) RLS: public sees published content; both Admins manage drafts/published/archive states.
CREATE POLICY foundation_pages_anon_published_select
  ON public.foundation_pages FOR SELECT TO anon
  USING (publication_status = 'PUBLISHED');

CREATE POLICY foundation_pages_authenticated_select
  ON public.foundation_pages FOR SELECT TO authenticated
  USING (
    publication_status = 'PUBLISHED'
    OR (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
  );

CREATE POLICY foundation_pages_admin_update
  ON public.foundation_pages FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
  )
  WITH CHECK (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
  );

CREATE POLICY foundation_documents_anon_published_select
  ON public.foundation_documents FOR SELECT TO anon
  USING (
    publication_status = 'PUBLISHED'
    AND EXISTS (
      SELECT 1 FROM public.foundation_pages AS p
      WHERE p.page_key = 'EXHIBITION'
        AND p.publication_status = 'PUBLISHED'
    )
  );

CREATE POLICY foundation_documents_authenticated_select
  ON public.foundation_documents FOR SELECT TO authenticated
  USING (
    (
      publication_status = 'PUBLISHED'
      AND EXISTS (
        SELECT 1 FROM public.foundation_pages AS p
        WHERE p.page_key = 'EXHIBITION'
          AND p.publication_status = 'PUBLISHED'
      )
    )
    OR (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
  );

CREATE POLICY foundation_documents_admin_insert
  ON public.foundation_documents FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
  );

CREATE POLICY foundation_documents_admin_update
  ON public.foundation_documents FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
  )
  WITH CHECK (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
  );

CREATE POLICY foundation_document_versions_admin_select
  ON public.foundation_document_versions FOR SELECT TO authenticated
  USING (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
  );

CREATE POLICY foundation_document_versions_admin_insert
  ON public.foundation_document_versions FOR INSERT TO authenticated
  WITH CHECK (
    (
      (SELECT public.is_current_user_admin_1())
      OR (SELECT public.is_current_user_admin_2())
    )
    AND EXISTS (
      SELECT 1 FROM public.foundation_documents AS d
      WHERE d.id = document_id
    )
  );

-- Least-privilege Data API grants. No DELETE privilege is granted to browser roles.
GRANT SELECT ON public.foundation_pages TO anon, authenticated;
GRANT UPDATE ON public.foundation_pages TO authenticated;

GRANT SELECT ON public.foundation_documents TO anon, authenticated;
GRANT INSERT, UPDATE ON public.foundation_documents TO authenticated;

GRANT SELECT, INSERT ON public.foundation_document_versions TO authenticated;

-- 8) Restricted public reader view: never includes original source filename, path, MIME, or size.
CREATE VIEW public.foundation_public_document_readers
WITH (security_invoker = false, security_barrier = true)
AS
SELECT
  d.id AS document_id,
  d.document_key,
  d.document_kind,
  d.title,
  d.description,
  d.display_order,
  v.id AS version_id,
  v.version_number,
  v.reader_generation_id,
  v.reader_manifest_path,
  v.reader_total_pages,
  v.reader_schema_version,
  v.reader_generated_at
FROM public.foundation_documents AS d
JOIN public.foundation_document_versions AS v
  ON v.id = d.current_version_id
 AND v.document_id = d.id
JOIN public.foundation_pages AS p
  ON p.page_key = 'EXHIBITION'
WHERE d.publication_status = 'PUBLISHED'
  AND p.publication_status = 'PUBLISHED';

GRANT SELECT ON public.foundation_public_document_readers TO anon, authenticated;

COMMENT ON VIEW public.foundation_public_document_readers IS
  'Safe public reader metadata for current published Foundation documents; original source files and source metadata are excluded.';
COMMENT ON TABLE public.foundation_document_versions IS
  'Append-only Foundation source/reader revisions. Original objects use document-originals/{document_id}/{version_id}/original.{extension}; public clients receive reader metadata only.';
COMMENT ON TABLE public.foundation_pages IS
  'The two independently published Foundation experiences: TEASER and EXHIBITION.';
COMMENT ON TABLE public.foundation_documents IS
  'Foundation exhibition document records. Admin #1 and Admin #2 may create, edit, publish, archive and restore; permanent deletion is not granted.';

-- 9) Dedicated private bucket, isolated from existing USC Alpha media namespaces.
INSERT INTO storage.buckets
  (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'usc-alpha-foundation-assets',
    'usc-alpha-foundation-assets',
    false,
    52428800,
    ARRAY['application/pdf', 'application/json', 'image/jpeg', 'image/png', 'image/webp']::text[]
  );

-- Public object-read decision is centralized in a private SECURITY DEFINER predicate.
-- It returns only a boolean and never returns document data or source paths.
CREATE FUNCTION foundation_private.is_public_foundation_storage_object(p_object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT CASE
    WHEN p_object_name IS NULL THEN false

    WHEN p_object_name ~ '^teaser-assets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}[.](jpg|jpeg|png|webp)$'
    THEN EXISTS (
      SELECT 1
      FROM public.foundation_pages AS p
      WHERE p.page_key = 'TEASER'
        AND p.publication_status = 'PUBLISHED'
        AND p_object_name IN (p.logo_storage_path, p.poster_storage_path)
    )

    WHEN p_object_name ~ '^exhibition-assets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}[.](jpg|jpeg|png|webp)$'
    THEN EXISTS (
      SELECT 1
      FROM public.foundation_pages AS p
      WHERE p.page_key = 'EXHIBITION'
        AND p.publication_status = 'PUBLISHED'
        AND p.logo_storage_path = p_object_name
    )

    WHEN p_object_name ~ '^reader-manifests/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/manifest[.]json$'
    THEN EXISTS (
      SELECT 1
      FROM public.foundation_documents AS d
      JOIN public.foundation_document_versions AS v
        ON v.id = d.current_version_id
       AND v.document_id = d.id
      JOIN public.foundation_pages AS p
        ON p.page_key = 'EXHIBITION'
      WHERE d.publication_status = 'PUBLISHED'
        AND p.publication_status = 'PUBLISHED'
        AND v.reader_manifest_path = p_object_name
    )

    WHEN p_object_name ~ '^reader-pages/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/page-[0-9]{4}[.]webp$'
    THEN EXISTS (
      SELECT 1
      FROM public.foundation_documents AS d
      JOIN public.foundation_document_versions AS v
        ON v.id = d.current_version_id
       AND v.document_id = d.id
      JOIN public.foundation_pages AS p
        ON p.page_key = 'EXHIBITION'
      WHERE d.publication_status = 'PUBLISHED'
        AND p.publication_status = 'PUBLISHED'
        AND p_object_name LIKE
          'reader-pages/' || d.id::text || '/' || v.reader_generation_id::text || '/%'
        AND substring(p_object_name FROM 'page-([0-9]{4})[.]webp$')::integer
          BETWEEN 1 AND v.reader_total_pages
    )

    ELSE false
  END;
$function$;

REVOKE ALL ON FUNCTION foundation_private.is_public_foundation_storage_object(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION foundation_private.is_public_foundation_storage_object(text) TO anon, authenticated;

-- Admins can inspect every Foundation object, including private original files.
CREATE POLICY foundation_assets_admin_select
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'usc-alpha-foundation-assets'
    AND (
      (SELECT public.is_current_user_admin_1())
      OR (SELECT public.is_current_user_admin_2())
    )
  );

-- Public retrieval is limited to exact page assets and current published reader generations.
-- Object listing is intentionally not permitted by this policy.
CREATE POLICY foundation_assets_public_select
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'usc-alpha-foundation-assets'
    AND storage.allow_any_operation(ARRAY[
      'object.get_authenticated_info'::text,
      'object.get_authenticated'::text
    ])
    AND (SELECT foundation_private.is_public_foundation_storage_object(name))
  );

-- Both Admins may upload new uniquely named objects. No UPDATE/DELETE policy is created:
-- replacement means upload a new path and change the database pointer; old files are retained.
CREATE POLICY foundation_assets_admin_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'usc-alpha-foundation-assets'
    AND (
      (SELECT public.is_current_user_admin_1())
      OR (SELECT public.is_current_user_admin_2())
    )
    AND (
      (
        name ~ '^teaser-assets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}[.](jpg|jpeg|png|webp)$'
        AND (metadata ->> 'mimetype') = ANY (ARRAY['image/jpeg', 'image/png', 'image/webp']::text[])
      )
      OR
      (
        name ~ '^exhibition-assets/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}[.](jpg|jpeg|png|webp)$'
        AND (metadata ->> 'mimetype') = ANY (ARRAY['image/jpeg', 'image/png', 'image/webp']::text[])
      )
      OR
      (
        name ~ '^document-originals/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/original[.](pdf|jpg|jpeg|png|webp)$'
        AND (metadata ->> 'mimetype') = ANY (ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']::text[])
      )
      OR
      (
        name ~ '^reader-manifests/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/manifest[.]json$'
        AND (metadata ->> 'mimetype') = 'application/json'
      )
      OR
      (
        name ~ '^reader-pages/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/page-[0-9]{4}[.]webp$'
        AND (metadata ->> 'mimetype') = 'image/webp'
      )
    )
  );

-- 6) Seed the two managed pages and four initial document placeholders as unpublished drafts.
INSERT INTO public.foundation_pages (page_key, title, publication_status)
VALUES
  ('TEASER', '', 'DRAFT'),
  ('EXHIBITION', '', 'DRAFT');

INSERT INTO public.foundation_documents
  (document_key, document_kind, title, description, display_order, publication_status)
VALUES
  ('SEC_REGISTRATION', 'SEC_REGISTRATION', 'SEC Registration', '', 1, 'DRAFT'),
  ('DSWD_COR_LTO', 'DSWD_COR_LTO', 'DSWD COR/LTO', '', 2, 'DRAFT'),
  ('DSWD_PUBLIC_SOLICITATION_PERMIT', 'DSWD_PUBLIC_SOLICITATION_PERMIT', 'DSWD Public Solicitation Permit', '', 3, 'DRAFT'),
  ('OPERATIONS_MANUAL_COVER', 'OPERATIONS_MANUAL_COVER', 'Operations Manual (Cover Page Only)', '', 4, 'DRAFT');

COMMIT;
