-- Make the promotional poster optional for the published Homepage Teaser.
-- Milestone title, description and LOGO 1 remain required.
-- EXHIBITION publication requirements remain unchanged.

ALTER TABLE public.foundation_pages
  DROP CONSTRAINT foundation_pages_published_content_check;

ALTER TABLE public.foundation_pages
  ADD CONSTRAINT foundation_pages_published_content_check
  CHECK (
    (publication_status <> 'PUBLISHED')
    OR (
      page_key = 'TEASER'
      AND btrim(title) <> ''
      AND btrim(intro_text) <> ''
      AND logo_storage_path IS NOT NULL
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
  );