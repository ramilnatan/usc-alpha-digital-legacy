-- Correct current-version ID qualification in Foundation reader SELECT policies.
-- Preserve the existing anon and authenticated access conditions.

ALTER POLICY foundation_document_versions_anon_published_select
ON public.foundation_document_versions
USING (
  EXISTS (
    SELECT 1
    FROM public.foundation_documents AS d
    JOIN public.foundation_pages AS p
      ON p.page_key = 'EXHIBITION'
    WHERE d.id = foundation_document_versions.document_id
      AND d.current_version_id = foundation_document_versions.id
      AND d.publication_status = 'PUBLISHED'
      AND p.publication_status = 'PUBLISHED'
  )
);

ALTER POLICY foundation_document_versions_authenticated_published_select
ON public.foundation_document_versions
USING (
  EXISTS (
    SELECT 1
    FROM public.foundation_documents AS d
    JOIN public.foundation_pages AS p
      ON p.page_key = 'EXHIBITION'
    WHERE d.id = foundation_document_versions.document_id
      AND d.current_version_id = foundation_document_versions.id
      AND d.publication_status = 'PUBLISHED'
      AND p.publication_status = 'PUBLISHED'
  )
  OR (SELECT public.is_current_user_admin_1())
  OR (SELECT public.is_current_user_admin_2())
);
