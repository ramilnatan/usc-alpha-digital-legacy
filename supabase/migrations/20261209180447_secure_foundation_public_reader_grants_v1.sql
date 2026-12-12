-- USC Alpha Foundation hardening migration.
-- Removes project-default broad table/view grants and makes the public reader view invoker-secured.
-- Does not change milestones, existing Foundation records, or existing Storage policies outside the new bucket.

BEGIN;

-- Supabase project defaults may grant broad privileges to PUBLIC/anon/authenticated.
-- Revoke them explicitly, then re-grant only the operations each browser role needs.
REVOKE ALL PRIVILEGES ON TABLE
  public.foundation_pages,
  public.foundation_documents,
  public.foundation_document_versions
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES ON TABLE public.foundation_public_document_readers
FROM PUBLIC, anon, authenticated;

-- Page identities are fixed to TEASER and EXHIBITION; Admins update them but do not insert/delete.
GRANT SELECT ON public.foundation_pages TO anon, authenticated;
GRANT UPDATE ON public.foundation_pages TO authenticated;

-- Both Admins create/update document records; public visitors see only rows allowed by RLS.
GRANT SELECT ON public.foundation_documents TO anon, authenticated;
GRANT INSERT, UPDATE ON public.foundation_documents TO authenticated;

-- Anon receives only reader metadata columns. Authenticated users receive full metadata,
-- but RLS limits non-admin users to the current published version. No update/delete grant exists.
GRANT SELECT (
  id,
  document_id,
  version_number,
  reader_generation_id,
  reader_manifest_path,
  reader_total_pages,
  reader_schema_version,
  reader_generated_at
) ON public.foundation_document_versions TO anon;
GRANT SELECT, INSERT ON public.foundation_document_versions TO authenticated;

-- Public readers can read only the current version when both the document and exhibition are published.
CREATE POLICY foundation_document_versions_anon_published_select
  ON public.foundation_document_versions FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.foundation_documents AS d
      JOIN public.foundation_pages AS p
        ON p.page_key = 'EXHIBITION'
      WHERE d.id = document_id
        AND d.current_version_id = id
        AND d.publication_status = 'PUBLISHED'
        AND p.publication_status = 'PUBLISHED'
    )
  );

CREATE POLICY foundation_document_versions_authenticated_published_select
  ON public.foundation_document_versions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.foundation_documents AS d
      JOIN public.foundation_pages AS p
        ON p.page_key = 'EXHIBITION'
      WHERE d.id = document_id
        AND d.current_version_id = id
        AND d.publication_status = 'PUBLISHED'
        AND p.publication_status = 'PUBLISHED'
    )
    OR (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
  );

-- The view now runs with the caller's privileges and respects underlying RLS.
-- It exposes only fields needed by the public read-only document gallery.
CREATE OR REPLACE VIEW public.foundation_public_document_readers
WITH (security_invoker = true, security_barrier = true)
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

-- Trigger functions are callable by triggers, not directly by browser roles.
REVOKE ALL ON FUNCTION foundation_private.set_foundation_publication_timestamps() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION foundation_private.guard_foundation_document_identity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION foundation_private.validate_foundation_document_version() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION foundation_private.prevent_foundation_version_mutation() FROM PUBLIC, anon, authenticated;

COMMIT;
