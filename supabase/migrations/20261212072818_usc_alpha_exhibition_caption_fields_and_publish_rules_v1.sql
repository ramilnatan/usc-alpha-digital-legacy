-- Add optional, editable LOGO 2 caption fields.
-- Preserve the existing Exhibition caption as the initial content.
-- Remove legacy Distinction and Project Alpha fields from Exhibition publication requirements.
-- Keep the Homepage Teaser publication requirements unchanged.

ALTER TABLE public.foundation_pages
  ADD COLUMN IF NOT EXISTS logo_display_name text,
  ADD COLUMN IF NOT EXISTS logo_heading text,
  ADD COLUMN IF NOT EXISTS logo_description text;

UPDATE public.foundation_pages
SET
  logo_display_name = COALESCE(logo_display_name, 'USC Alpha Alumni'),
  logo_heading = COALESCE(logo_heading, 'Skeptron Foundation'),
  logo_description = COALESCE(
    logo_description,
    'An enduring commitment to alumni leadership and community service.'
  )
WHERE page_key = 'EXHIBITION';

ALTER TABLE public.foundation_pages
  DROP CONSTRAINT IF EXISTS foundation_pages_published_content_check;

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
      AND btrim(subtitle) <> ''
      AND btrim(intro_text) <> ''
      AND btrim(body_text) <> ''
      AND logo_storage_path IS NOT NULL
    )
  );