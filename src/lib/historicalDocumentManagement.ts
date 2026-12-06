import {
  ADMIN_HISTORICAL_DOCUMENT_AUDIT_SELECT,
  ADMIN_HISTORICAL_DOCUMENT_METADATA_SELECT,
  ADMIN_HISTORICAL_DOCUMENT_SELECT,
  ADMIN_HISTORICAL_DOCUMENT_SERIES_SELECT,
  HISTORICAL_DOCUMENT_ADMIN_EVIDENCE_PATH_PREFIX,
  HISTORICAL_DOCUMENT_PUBLIC_PATH_PREFIX,
  HISTORICAL_DOCUMENT_SERIES,
  PUBLIC_HISTORICAL_DOCUMENT_SELECT,
  PUBLIC_HISTORICAL_DOCUMENT_SERIES_SELECT,
  type HistoricalDocument,
  type HistoricalDocumentAdminMetadata,
  type HistoricalDocumentAuditEntry,
  type HistoricalDocumentSeries,
  type HistoricalDocumentSeriesKey,
  type PublicHistoricalDocument,
} from '@/data/historicalDocuments';

import { publicSupabase } from '@/lib/publicSupabase';
import { supabase } from '@/lib/supabase';

const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const PUBLIC_STATUSES = [
  'PUBLISHED',
  'ARCHIVED_PUBLIC',
] as const satisfies readonly string[];

export interface PublicHistoricalDocumentCard {
  series: HistoricalDocumentSeries;
  document: PublicHistoricalDocument;
}

export interface AdminHistoricalDocumentWorkspace {
  series: HistoricalDocumentSeries[];
  documents: HistoricalDocument[];
  metadata: HistoricalDocumentAdminMetadata[];
  audit: HistoricalDocumentAuditEntry[];
}

export interface HistoricalDocumentDraftFields {
  title: string;
  storagePath: string;
  revisionDate: string;
  publicChangeSummary: string;
  changeReason: string;
  sourceReference?: string | null;
  sourceEvidencePath?: string | null;
}

export interface CreateHistoricalDocumentDraftInput
  extends HistoricalDocumentDraftFields {
  documentSeriesId: string;
}

export interface UpdateHistoricalDocumentDraftInput
  extends HistoricalDocumentDraftFields {
  documentId: string;
}

function requireUuid(value: string, label: string): void {
  if (!UUID_PATTERN.test(value)) {
    throw new Error(`The ${label} is invalid.`);
  }
}

function requireRequiredText(value: string, label: string): string {
  const normalized = value.trim();

  if (!normalized) {
    throw new Error(`Please provide ${label}.`);
  }

  return normalized;
}

function requireRevisionDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Please provide a valid revision date.');
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (
    Number.isNaN(parsed.getTime())
    || parsed.toISOString().slice(0, 10) !== value
  ) {
    throw new Error('The revision date is not a valid calendar date.');
  }

  return value;
}

function requirePublicDocumentPath(value: string): string {
  const path = value.trim();

  if (
    !path.startsWith(HISTORICAL_DOCUMENT_PUBLIC_PATH_PREFIX)
    || !path.toLowerCase().endsWith('.pdf')
    || path.includes('..')
    || path.includes('\\')
  ) {
    throw new Error('The Historical Document PDF storage path is invalid.');
  }

  return path;
}

function requireEvidencePath(value: string | null | undefined): string | null {
  if (value == null || !value.trim()) {
    return null;
  }

  const path = value.trim();

  if (
    !path.startsWith(HISTORICAL_DOCUMENT_ADMIN_EVIDENCE_PATH_PREFIX)
    || path.includes('..')
    || path.includes('\\')
  ) {
    throw new Error('The administrative evidence storage path is invalid.');
  }

  return path;
}

function requireRows<T>(data: unknown, label: string): T[] {
  if (!Array.isArray(data)) {
    throw new Error(`${label} returned an unexpected response.`);
  }

  return data as T[];
}

function requireDraftFields(input: HistoricalDocumentDraftFields) {
  return {
    p_title: requireRequiredText(input.title, 'a document title'),
    p_storage_path: requirePublicDocumentPath(input.storagePath),
    p_revision_date: requireRevisionDate(input.revisionDate),
    p_public_change_summary: requireRequiredText(
      input.publicChangeSummary,
      'a public change summary',
    ),
    p_change_reason: requireRequiredText(
      input.changeReason,
      'an administrative change reason',
    ),
    p_source_reference: input.sourceReference?.trim() || null,
    p_source_evidence_path: requireEvidencePath(input.sourceEvidencePath),
  };
}

/**
 * Retrieves publicly visible history series and their newest publicly
 * accessible document versions using the anonymous-only Supabase client.
 */
export async function getPublicHistoricalDocuments(): Promise<
  Map<HistoricalDocumentSeriesKey, PublicHistoricalDocumentCard>
> {
  const { data: seriesData, error: seriesError } = await publicSupabase
    .from('historical_document_series')
    .select(PUBLIC_HISTORICAL_DOCUMENT_SERIES_SELECT)
    .in(
      'series_key',
      HISTORICAL_DOCUMENT_SERIES.map((series) => series.seriesKey),
    )
    .order('series_title', { ascending: true });

  if (seriesError) {
    throw new Error(`Could not load public History series: ${seriesError.message}`);
  }

  const seriesRows = requireRows<HistoricalDocumentSeries>(
    seriesData,
    'Public History series',
  );

  const seriesById = new Map(
    seriesRows.map((series) => [series.id, series]),
  );

  if (seriesById.size === 0) {
    return new Map();
  }

  const { data: documentData, error: documentError } = await publicSupabase
    .from('historical_documents')
    .select(PUBLIC_HISTORICAL_DOCUMENT_SELECT)
    .in('document_series_id', Array.from(seriesById.keys()))
    .in('publication_status', [...PUBLIC_STATUSES])
    .order('version_number', { ascending: false });

  if (documentError) {
    throw new Error(`Could not load public History documents: ${documentError.message}`);
  }

  const documents = requireRows<PublicHistoricalDocument>(
    documentData,
    'Public History documents',
  );

  const result = new Map<
    HistoricalDocumentSeriesKey,
    PublicHistoricalDocumentCard
  >();

  // The query is newest-first. Keep the first public version for each series.
  for (const document of documents) {
    const series = seriesById.get(document.document_series_id);

    if (!series || result.has(series.series_key)) {
      continue;
    }

    result.set(series.series_key, { series, document });
  }

  return result;
}

/**
 * Loads the administrative workspace using the authenticated client.
 * Admin #1 and Admin #2 may read these records under the existing RLS rules.
 */
export async function getAdminHistoricalDocumentWorkspace(): Promise<
  AdminHistoricalDocumentWorkspace
> {
  const { data: seriesData, error: seriesError } = await supabase
    .from('historical_document_series')
    .select(ADMIN_HISTORICAL_DOCUMENT_SERIES_SELECT)
    .in(
      'series_key',
      HISTORICAL_DOCUMENT_SERIES.map((series) => series.seriesKey),
    )
    .order('series_title', { ascending: true });

  if (seriesError) {
    throw new Error(`Could not load administrative History series: ${seriesError.message}`);
  }

  const series = requireRows<HistoricalDocumentSeries>(
    seriesData,
    'Administrative History series',
  );

  if (series.length === 0) {
    return {
      series: [],
      documents: [],
      metadata: [],
      audit: [],
    };
  }

  const seriesIds = series.map((item) => item.id);

  const [documentResult, auditResult] = await Promise.all([
    supabase
      .from('historical_documents')
      .select(ADMIN_HISTORICAL_DOCUMENT_SELECT)
      .in('document_series_id', seriesIds)
      .order('version_number', { ascending: false }),
    supabase
      .from('historical_document_audit')
      .select(ADMIN_HISTORICAL_DOCUMENT_AUDIT_SELECT)
      .in('document_series_id', seriesIds)
      .order('occurred_at', { ascending: false }),
  ]);

  if (documentResult.error) {
    throw new Error(
      `Could not load administrative History documents: ${documentResult.error.message}`,
    );
  }

  if (auditResult.error) {
    throw new Error(
      `Could not load Historical Documents audit history: ${auditResult.error.message}`,
    );
  }

  const documents = requireRows<HistoricalDocument>(
    documentResult.data,
    'Administrative History documents',
  );

  const audit = requireRows<HistoricalDocumentAuditEntry>(
    auditResult.data,
    'Historical Documents audit history',
  );

  let metadata: HistoricalDocumentAdminMetadata[] = [];

  if (documents.length > 0) {
    const documentIds = documents.map((document) => document.id);

    const { data: metadataData, error: metadataError } = await supabase
      .from('historical_document_admin_metadata')
      .select(ADMIN_HISTORICAL_DOCUMENT_METADATA_SELECT)
      .in('document_id', documentIds);

    if (metadataError) {
      throw new Error(
        `Could not load Historical Documents administrative metadata: ${metadataError.message}`,
      );
    }

    metadata = requireRows<HistoricalDocumentAdminMetadata>(
      metadataData,
      'Historical Documents administrative metadata',
    );
  }

  return {
    series,
    documents,
    metadata,
    audit,
  };
}

/**
 * Creates one of the two approved History series through the existing
 * Admin #1-only RPC. Loading the workspace never creates database records.
 */
export async function createHistoricalDocumentSeries(
  seriesKey: HistoricalDocumentSeriesKey,
): Promise<void> {
  const seriesDefinition = HISTORICAL_DOCUMENT_SERIES.find(
    (item) => item.seriesKey === seriesKey,
  );

  if (!seriesDefinition) {
    throw new Error('The Historical Document series is not recognized.');
  }

  const { error } = await supabase.rpc(
    'create_historical_document_series',
    {
      p_series_key: seriesDefinition.seriesKey,
      p_series_title: seriesDefinition.seriesTitle,
    },
  );

  if (error) {
    throw new Error(`Could not create the History series: ${error.message}`);
  }
}

/**
 * Creates a DRAFT and its immutable Storage path reservation through the
 * existing Admin #1-only RPC. The returned UUID identifies the new draft.
 */
export async function createHistoricalDocumentDraft(
  input: CreateHistoricalDocumentDraftInput,
): Promise<string> {
  requireUuid(input.documentSeriesId, 'document series ID');

  const arguments_ = {
    p_document_series_id: input.documentSeriesId,
    ...requireDraftFields(input),
  };

  const { data, error } = await supabase.rpc(
    'create_historical_document_draft',
    arguments_,
  );

  if (error) {
    throw new Error(`Could not create the Historical Document draft: ${error.message}`);
  }

  if (typeof data !== 'string' || !UUID_PATTERN.test(data)) {
    throw new Error(
      'The draft creation response did not contain a valid Historical Document ID.',
    );
  }

  return data;
}

/**
 * Updates an existing DRAFT through the existing Admin #1-only RPC.
 * Changing its Storage path reserves a new immutable path.
 */
export async function updateHistoricalDocumentDraft(
  input: UpdateHistoricalDocumentDraftInput,
): Promise<void> {
  requireUuid(input.documentId, 'document ID');

  const arguments_ = requireDraftFields(input);

  const { error } = await supabase.rpc(
    'update_historical_document_draft',
    {
      p_document_id: input.documentId,
      ...arguments_,
    },
  );

  if (error) {
    throw new Error(`Could not update the Historical Document draft: ${error.message}`);
  }
}

/**
 * Publishes a DRAFT through the existing Admin #1-only lifecycle RPC.
 */
export async function publishHistoricalDocumentVersion(
  documentId: string,
  publicationReason: string,
): Promise<void> {
  requireUuid(documentId, 'document ID');

  const reason = requireRequiredText(
    publicationReason,
    'a publication reason',
  );

  const { error } = await supabase.rpc(
    'publish_historical_document_version',
    {
      p_document_id: documentId,
      p_publication_reason: reason,
    },
  );

  if (error) {
    throw new Error(`Could not publish the Historical Document version: ${error.message}`);
  }
}

/**
 * Archives a PUBLISHED version through the existing Admin #1-only RPC.
 */
export async function archiveHistoricalDocumentVersion(
  documentId: string,
  archiveReason: string,
): Promise<void> {
  requireUuid(documentId, 'document ID');

  const reason = requireRequiredText(
    archiveReason,
    'an archive reason',
  );

  const { error } = await supabase.rpc(
    'archive_historical_document_version',
    {
      p_document_id: documentId,
      p_archive_reason: reason,
    },
  );

  if (error) {
    throw new Error(`Could not archive the Historical Document version: ${error.message}`);
  }
}

/**
 * Approves public access to an ARCHIVED version through the Admin #1-only RPC.
 */
export async function approveArchivedHistoricalDocumentPublicAccess(
  documentId: string,
  approvalReason: string,
): Promise<void> {
  requireUuid(documentId, 'document ID');

  const reason = requireRequiredText(
    approvalReason,
    'a public-access approval reason',
  );

  const { error } = await supabase.rpc(
    'approve_archived_historical_document_public_access',
    {
      p_document_id: documentId,
      p_approval_reason: reason,
    },
  );

  if (error) {
    throw new Error(
      `Could not approve archived public access: ${error.message}`,
    );
  }
}

/**
 * Withdraws public access from an ARCHIVED_PUBLIC version through the
 * existing Admin #1-only RPC.
 */
export async function withdrawArchivedHistoricalDocumentPublicAccess(
  documentId: string,
  withdrawalReason: string,
): Promise<void> {
  requireUuid(documentId, 'document ID');

  const reason = requireRequiredText(
    withdrawalReason,
    'a public-access withdrawal reason',
  );

  const { error } = await supabase.rpc(
    'withdraw_archived_historical_document_public_access',
    {
      p_document_id: documentId,
      p_withdrawal_reason: reason,
    },
  );

  if (error) {
    throw new Error(
      `Could not withdraw archived public access: ${error.message}`,
    );
  }
}

/**
 * Deletes only the DRAFT database record through the existing Admin #1-only
 * RPC. The RPC does not delete the Storage object or release its reservation.
 */
export async function deleteHistoricalDocumentDraft(
  documentId: string,
  deletionReason: string,
): Promise<void> {
  requireUuid(documentId, 'document ID');

  const reason = requireRequiredText(
    deletionReason,
    'a draft deletion reason',
  );

  const { error } = await supabase.rpc(
    'delete_historical_document_draft',
    {
      p_document_id: documentId,
      p_deletion_reason: reason,
    },
  );

  if (error) {
    throw new Error(`Could not delete the Historical Document draft: ${error.message}`);
  }
}
