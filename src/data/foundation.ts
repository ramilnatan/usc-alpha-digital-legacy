/**
 * USC Alpha Skeptron Foundation
 *
 * Frontend data contract for Foundation pages, documents and reader metadata.
 * Keep this module independent from the Historical Documents data model.
 */

export const FOUNDATION_ASSETS_BUCKET = 'usc-alpha-foundation-assets';
/**
 * Original Homepage Teaser wording used as the initial Admin values
 * and public fallback until customized content is saved and published.
 */
export const DEFAULT_FOUNDATION_TEASER_TITLE = 'USC Alpha Skeptron Foundation';

export const DEFAULT_FOUNDATION_TEASER_DESCRIPTION =
  'Discover the institutional achievements of USC Alpha, from its founding in 1990 and the growth of its alumni organization to the establishment of the Foundation and its continuing mission of community service.';

/**
 * Initial Foundation Exhibition content, based on the existing public page.
 * Saved database values take priority; these values initialize blank fields.
 */
export const DEFAULT_FOUNDATION_EXHIBITION_TITLE =
  'USC Alpha Skeptron Foundation';

export const DEFAULT_FOUNDATION_EXHIBITION_SUBTITLE =
  'An institutional milestone in the continuing legacy of USC Alpha. From its pioneering beginnings in Cebu to a lasting commitment to alumni leadership and community service.';

export const DEFAULT_FOUNDATION_EXHIBITION_INTRO =
  'From a pioneering collegiate chapter to an institution extending its legacy through service.';

export const DEFAULT_FOUNDATION_EXHIBITION_BODY = [
  'The story of the USC Alpha Skeptron Foundation is rooted in the history of USC Alpha, founded on September 12, 1990. Recognized in USC Alpha\'s historical account as the first Senior Collegiate Chapter in Cebu and the Mother Chapter of AKRHO Cebu, USC Alpha built a legacy carried forward through generations.',
  'The USC Alpha Alumni Group began its separate organizational history in 2015. During the 2023–2025 term of Alumni Grand Skeptron Ferdinand Valmores, the alumni organization advanced into a formal corporate structure. On July 12, 2024, it was incorporated with the Securities and Exchange Commission under the registered name USC Alpha Alumni Association Inc. (USCAAI).',
  'During the same leadership term, Ferdinand Valmores founded the USC Alpha Skeptron Foundation. This marked another important development in the institutional journey of USC Alpha, extending its legacy beyond collegiate beginnings and alumni fellowship into organized community service and social welfare.',
  'The documentary record for this achievement also includes a Department of Social Welfare and Development (DSWD) Certificate of Registration and License to Operate dated March 25, 2025, documenting community-based services in Cebu City, Region VII.',
  'As USC Alpha reaches its 36th year in 2026, these achievements represent a continuing legacy: one rooted in its collegiate beginnings, strengthened through alumni leadership, and extended through service to the wider community.',
].join('\n\n');

export const FOUNDATION_ASSET_PATH_PREFIXES = {
  teaserAssets: 'teaser-assets/',
  exhibitionAssets: 'exhibition-assets/',
  documentOriginals: 'document-originals/',
  readerManifests: 'reader-manifests/',
  readerPages: 'reader-pages/',
} as const;

export const FOUNDATION_PAGE_KEYS = [
  'TEASER',
  'EXHIBITION',
] as const;

export type FoundationPageKey =
  (typeof FOUNDATION_PAGE_KEYS)[number];

export const FOUNDATION_PUBLICATION_STATUSES = [
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED',
] as const;

export type FoundationPublicationStatus =
  (typeof FOUNDATION_PUBLICATION_STATUSES)[number];

export const FOUNDATION_DOCUMENT_KINDS = [
  'SEC_REGISTRATION',
  'DSWD_COR_LTO',
  'DSWD_PUBLIC_SOLICITATION_PERMIT',
  'OPERATIONS_MANUAL_COVER',
  'OTHER',
] as const;

export type FoundationDocumentKind =
  (typeof FOUNDATION_DOCUMENT_KINDS)[number];

export const FOUNDATION_SOURCE_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type FoundationSourceMimeType =
  (typeof FOUNDATION_SOURCE_MIME_TYPES)[number];

export const FOUNDATION_SOURCE_EXTENSIONS = [
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'webp',
] as const;

export type FoundationSourceExtension =
  (typeof FOUNDATION_SOURCE_EXTENSIONS)[number];

export const FOUNDATION_READER_SCHEMA_VERSION = 1 as const;

export const FOUNDATION_MAX_SOURCE_FILE_SIZE_BYTES =
  50 * 1024 * 1024;

export const FOUNDATION_MAX_READER_PAGE_COUNT = 600;

export const FOUNDATION_MAX_READER_PAGE_IMAGE_SIZE_BYTES =
  15 * 1024 * 1024;

export const FOUNDATION_MAX_READER_PAGE_WIDTH = 1800;

export const FOUNDATION_MAX_READER_PAGE_HEIGHT = 2458;

export interface FoundationDocumentSeedDefinition {
  documentKey: string;
  documentKind: Exclude<FoundationDocumentKind, 'OTHER'>;
  title: string;
  displayOrder: number;
}

/**
 * The four durable document identities seeded by the Foundation migration.
 * These identities must not be recreated or renamed by the Admin interface.
 */
export const FOUNDATION_DOCUMENT_SEED_DEFINITIONS = [
  {
    documentKey: 'SEC_REGISTRATION',
    documentKind: 'SEC_REGISTRATION',
    title: 'SEC Registration',
    displayOrder: 1,
  },
  {
    documentKey: 'DSWD_COR_LTO',
    documentKind: 'DSWD_COR_LTO',
    title: 'DSWD COR/LTO',
    displayOrder: 2,
  },
  {
    documentKey: 'DSWD_PUBLIC_SOLICITATION_PERMIT',
    documentKind: 'DSWD_PUBLIC_SOLICITATION_PERMIT',
    title: 'DSWD Public Solicitation Permit',
    displayOrder: 3,
  },
  {
    documentKey: 'OPERATIONS_MANUAL_COVER',
    documentKind: 'OPERATIONS_MANUAL_COVER',
    title: 'Operations Manual (Cover Page Only)',
    displayOrder: 4,
  },
] as const satisfies readonly FoundationDocumentSeedDefinition[];

/**
 * Foundation page columns.
 * Anonymous access is still restricted by the database publication RLS policy.
 */
export const FOUNDATION_PAGE_SELECT = [
  'page_key',
  'title',
  'subtitle',
  'intro_text',
  'body_text',
  'logo_storage_path',
  'logo_display_name',
  'logo_heading',
  'logo_description',
  'poster_storage_path',
  'distinction_title',
  'distinction_text',
  'project_alpha_title',
  'project_alpha_text',
  'publication_status',
  'published_at',
  'archived_at',
  'created_at',
  'updated_at',
].join(',');

/**
 * Administrative document records.
 * Source file metadata is stored in the separate version table.
 */
export const FOUNDATION_ADMIN_DOCUMENT_SELECT = [
  'id',
  'document_key',
  'document_kind',
  'title',
  'description',
  'display_order',
  'current_version_id',
  'publication_status',
  'published_at',
  'archived_at',
  'created_at',
  'updated_at',
].join(',');

/**
 * Full document-version metadata for authorized administrators only.
 * Versions are append-only and must never be updated or deleted.
 */
export const FOUNDATION_ADMIN_DOCUMENT_VERSION_SELECT = [
  'id',
  'document_id',
  'version_number',
  'source_file_name',
  'source_mime_type',
  'source_extension',
  'source_size_bytes',
  'reader_generation_id',
  'reader_manifest_path',
  'reader_total_pages',
  'reader_schema_version',
  'reader_generated_at',
  'created_at',
].join(',');

/**
 * Restricted public view columns.
 * Never add original source filename, path, MIME type or source size here.
 */
export const FOUNDATION_PUBLIC_DOCUMENT_READER_SELECT = [
  'document_id',
  'document_key',
  'document_kind',
  'title',
  'description',
  'display_order',
  'version_id',
  'version_number',
  'reader_generation_id',
  'reader_manifest_path',
  'reader_total_pages',
  'reader_schema_version',
  'reader_generated_at',
].join(',');

export interface FoundationPageRecord {
  page_key: FoundationPageKey;
  title: string;
  subtitle: string;
  intro_text: string;
  body_text: string;
  logo_storage_path: string | null;
  logo_display_name: string | null;
  logo_heading: string | null;
  logo_description: string | null;
  poster_storage_path: string | null;
  distinction_title: string;
  distinction_text: string;
  project_alpha_title: string;
  project_alpha_text: string;
  publication_status: FoundationPublicationStatus;
  published_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FoundationDocumentRecord {
  id: string;
  document_key: string;
  document_kind: FoundationDocumentKind;
  title: string;
  description: string;
  display_order: number;
  current_version_id: string | null;
  publication_status: FoundationPublicationStatus;
  published_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Administrative version record.
 * Contains private original-source metadata and must never be used as
 * the public reader response type.
 */
export interface FoundationDocumentVersionRecord {
  id: string;
  document_id: string;
  version_number: number;
  source_file_name: string;
  source_mime_type: FoundationSourceMimeType;
  source_extension: FoundationSourceExtension;
  source_size_bytes: number;
  reader_generation_id: string;
  reader_manifest_path: string;
  reader_total_pages: number;
  reader_schema_version: typeof FOUNDATION_READER_SCHEMA_VERSION;
  reader_generated_at: string;
  created_at: string;
}

/**
 * Safe public metadata returned by foundation_public_document_readers.
 * Original source metadata is deliberately excluded.
 */
export interface FoundationPublicDocumentReader {
  document_id: string;
  document_key: string;
  document_kind: FoundationDocumentKind;
  title: string;
  description: string;
  display_order: number;
  version_id: string;
  version_number: number;
  reader_generation_id: string;
  reader_manifest_path: string;
  reader_total_pages: number;
  reader_schema_version: typeof FOUNDATION_READER_SCHEMA_VERSION;
  reader_generated_at: string;
}