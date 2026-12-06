export const HISTORICAL_DOCUMENTS_BUCKET = 'usc-alpha-media';

export const HISTORICAL_DOCUMENT_PUBLIC_PATH_PREFIX =
  'historical-documents/public/';

export const HISTORICAL_DOCUMENT_ADMIN_EVIDENCE_PATH_PREFIX =
  'historical-documents/admin-evidence/';

export const HISTORICAL_DOCUMENT_SERIES = [
  {
    seriesKey: 'usc-alpha-history',
    seriesTitle: 'USC Alpha History',
    legacySectionId: 'history',
  },
  {
    seriesKey: 'akrho-cebu-history',
    seriesTitle: 'AKRHO Cebu History',
    legacySectionId: 'akrho-history',
  },
] as const;

export type HistoricalDocumentSeriesKey =
  (typeof HISTORICAL_DOCUMENT_SERIES)[number]['seriesKey'];

export const HISTORICAL_DOCUMENT_PUBLICATION_STATUSES = [
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED',
  'ARCHIVED_PUBLIC',
] as const;

export type HistoricalDocumentPublicationStatus =
  (typeof HISTORICAL_DOCUMENT_PUBLICATION_STATUSES)[number];

export type HistoricalDocumentPublicStatus =
  Extract<
    HistoricalDocumentPublicationStatus,
    'PUBLISHED' | 'ARCHIVED_PUBLIC'
  >;

export type HistoricalDocumentStoragePathKind =
  | 'PUBLIC_DOCUMENT'
  | 'ADMIN_EVIDENCE';

// Public anonymous reads: only columns granted to anon.
export const PUBLIC_HISTORICAL_DOCUMENT_SERIES_SELECT = [
  'id',
  'series_key',
  'series_title',
  'created_at',
].join(',');

// Administrative reads: includes the next version counter.
export const ADMIN_HISTORICAL_DOCUMENT_SERIES_SELECT = [
  'id',
  'series_key',
  'series_title',
  'next_version_number',
  'created_at',
].join(',');

// Public anonymous reads: explicitly limited to approved document fields.
export const PUBLIC_HISTORICAL_DOCUMENT_SELECT = [
  'id',
  'title',
  'storage_path',
  'document_series_id',
  'version_number',
  'revision_date',
  'public_change_summary',
  'publication_status',
  'published_at',
  'public_access_approved_at',
].join(',');

// Administrative reads: all columns in historical_documents.
export const ADMIN_HISTORICAL_DOCUMENT_SELECT = [
  'id',
  'title',
  'storage_path',
  'created_at',
  'updated_at',
  'document_series_id',
  'version_number',
  'revision_date',
  'public_change_summary',
  'publication_status',
  'published_at',
  'archived_at',
  'public_access_approved_at',
].join(',');

export const ADMIN_HISTORICAL_DOCUMENT_METADATA_SELECT = [
  'document_id',
  'change_reason',
  'source_reference',
  'source_evidence_path',
  'uploaded_by_master_member_id',
  'uploaded_at',
  'published_by_master_member_id',
  'archived_by_master_member_id',
  'last_public_access_approved_at',
  'last_public_access_approved_by_master_member_id',
  'last_public_access_approval_reason',
].join(',');

export const ADMIN_HISTORICAL_DOCUMENT_AUDIT_SELECT = [
  'id',
  'document_series_id',
  'document_id',
  'actor_master_member_id',
  'event_type',
  'occurred_at',
  'details',
].join(',');

export interface HistoricalDocumentSeries {
  id: string;
  series_key: HistoricalDocumentSeriesKey;
  series_title: string;
  next_version_number?: number;
  created_at: string;
}

export interface HistoricalDocument {
  id: string;
  title: string;
  storage_path: string;
  created_at: string;
  updated_at: string;
  document_series_id: string;
  version_number: number;
  revision_date: string;
  public_change_summary: string;
  publication_status: HistoricalDocumentPublicationStatus;
  published_at: string | null;
  archived_at: string | null;
  public_access_approved_at: string | null;
}

export type PublicHistoricalDocument = Pick<
  HistoricalDocument,
  | 'id'
  | 'title'
  | 'storage_path'
  | 'document_series_id'
  | 'version_number'
  | 'revision_date'
  | 'public_change_summary'
  | 'publication_status'
  | 'published_at'
  | 'public_access_approved_at'
>;

export interface HistoricalDocumentAdminMetadata {
  document_id: string;
  change_reason: string;
  source_reference: string | null;
  source_evidence_path: string | null;
  uploaded_by_master_member_id: string | null;
  uploaded_at: string;
  published_by_master_member_id: string | null;
  archived_by_master_member_id: string | null;
  last_public_access_approved_at: string | null;
  last_public_access_approved_by_master_member_id: string | null;
  last_public_access_approval_reason: string | null;
}

export interface HistoricalDocumentAuditEntry {
  id: string;
  document_series_id: string;
  document_id: string | null;
  actor_master_member_id: string | null;
  event_type: string;
  occurred_at: string;
  details: unknown;
}