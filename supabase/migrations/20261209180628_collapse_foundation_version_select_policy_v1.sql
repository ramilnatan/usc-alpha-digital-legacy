-- USC Alpha Foundation policy cleanup.
-- Consolidates overlapping authenticated SELECT policies without changing effective access.

BEGIN;

DROP POLICY foundation_document_versions_admin_select
  ON public.foundation_document_versions;

COMMIT;
