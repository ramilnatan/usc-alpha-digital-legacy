import {
  FOUNDATION_ADMIN_DOCUMENT_SELECT,
  FOUNDATION_ADMIN_DOCUMENT_VERSION_SELECT,
  FOUNDATION_ASSET_PATH_PREFIXES,
  FOUNDATION_DOCUMENT_SEED_DEFINITIONS,
  FOUNDATION_MAX_READER_PAGE_COUNT,
  FOUNDATION_MAX_SOURCE_FILE_SIZE_BYTES,
  FOUNDATION_PUBLIC_DOCUMENT_READER_SELECT,
  FOUNDATION_PAGE_KEYS,
  FOUNDATION_PAGE_SELECT,
  FOUNDATION_PUBLICATION_STATUSES,
  FOUNDATION_READER_SCHEMA_VERSION,
  FOUNDATION_SOURCE_EXTENSIONS,
  FOUNDATION_SOURCE_MIME_TYPES,
  type FoundationDocumentKind,
  type FoundationDocumentRecord,
  type FoundationDocumentVersionRecord,
  type FoundationPageKey,
  type FoundationPageRecord,
  type FoundationPublicationStatus,
  type FoundationPublicDocumentReader,
  type FoundationSourceExtension,
  type FoundationSourceMimeType,
} from '@/data/foundation';

import { publicSupabase } from '@/lib/publicSupabase';
import { supabase } from '@/lib/supabase';

const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const UUID_ASSET_FILE_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp)$/i;

const MIME_EXTENSION_MAP: Record<
  FoundationSourceMimeType,
  readonly FoundationSourceExtension[]
> = {
  'application/pdf': ['pdf'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
};

const ALLOWED_PUBLICATION_TRANSITIONS: Record<
  FoundationPublicationStatus,
  readonly FoundationPublicationStatus[]
> = {
  DRAFT: ['PUBLISHED'],
  PUBLISHED: ['DRAFT', 'ARCHIVED'],
  ARCHIVED: ['DRAFT'],
};

export interface AdminFoundationWorkspace {
  pages: FoundationPageRecord[];
  documents: FoundationDocumentRecord[];
  versions: FoundationDocumentVersionRecord[];
}

export interface PublicFoundationWorkspace {
  pages: FoundationPageRecord[];
  documentReaders: FoundationPublicDocumentReader[];
}

export interface UpdateFoundationPageInput {
  pageKey: FoundationPageKey;
  title: string;
  subtitle: string;
  introText: string;
  bodyText: string;
  logoStoragePath: string | null;
  posterStoragePath: string | null;
  distinctionTitle: string;
  distinctionText: string;
  projectAlphaTitle: string;
  projectAlphaText: string;
}

export interface UpdateFoundationDocumentInput {
  documentId: string;
  title: string;
  description: string;
  displayOrder: number;
}

export interface CreateOtherFoundationDocumentInput {
  documentKey: string;
  title: string;
  description: string;
  displayOrder: number;
}

export interface CreateFoundationDocumentVersionInput {
  id: string;
  documentId: string;
  documentKind: FoundationDocumentKind;
  versionNumber: number;
  sourceFileName: string;
  sourceMimeType: FoundationSourceMimeType;
  sourceExtension: FoundationSourceExtension;
  sourceSizeBytes: number;
  readerGenerationId: string;
  readerTotalPages: number;
  readerGeneratedAt: string;
}

function requireUuid(value: string, label: string): void {
  if (!UUID_PATTERN.test(value)) {
    throw new Error(`The Foundation ${label} is invalid.`);
  }
}

function requireText(value: string, label: string): string {
  if (typeof value !== 'string') {
    throw new Error(`The Foundation ${label} must be text.`);
  }

  return value.trim();
}

function requireRequiredText(value: string, label: string): string {
  const normalized = requireText(value, label);

  if (!normalized) {
    throw new Error(`Please provide ${label}.`);
  }

  return normalized;
}

function requireRows<T>(data: unknown, label: string): T[] {
  if (!Array.isArray(data)) {
    throw new Error(`${label} returned an unexpected response.`);
  }

  return data as T[];
}

function requireOne<T>(data: unknown, label: string): T {
  if (
    typeof data !== 'object'
    || data === null
    || Array.isArray(data)
  ) {
    throw new Error(`${label} did not return a valid record.`);
  }

  return data as T;
}

function validateAssetPath(
  value: string | null,
  expectedPrefix: string,
  label: string,
): string | null {
  if (value === null) {
    return null;
  }

  const path = value.trim();

  if (
    !path.startsWith(expectedPrefix)
    || !UUID_ASSET_FILE_PATTERN.test(path.slice(expectedPrefix.length))
    || path.includes('..')
    || path.includes('\\')
  ) {
    throw new Error(`The Foundation ${label} Storage path is invalid.`);
  }

  return path;
}

function requireAllowedTransition(
  currentStatus: FoundationPublicationStatus,
  nextStatus: FoundationPublicationStatus,
  label: string,
): void {
  if (
    !FOUNDATION_PUBLICATION_STATUSES.includes(currentStatus)
    || !ALLOWED_PUBLICATION_TRANSITIONS[currentStatus].includes(nextStatus)
  ) {
    throw new Error(
      `The requested ${label} publication transition is not permitted. ` +
      'Restore archived content to Draft before publishing it again.',
    );
  }
}

function createReaderManifestPath(
  documentId: string,
  generationId: string,
): string {
  requireUuid(documentId, 'document ID');
  requireUuid(generationId, 'reader generation ID');

  return (
    `${FOUNDATION_ASSET_PATH_PREFIXES.readerManifests}`
    + `${documentId.toLowerCase()}/`
    + `${generationId.toLowerCase()}/manifest.json`
  );
}

/**
 * Loads both fixed Foundation pages, all document records and all
 * immutable versions for the authorized administrative workspace.
 *
 * Authorization is enforced by the existing authenticated RLS policies.
 */
export async function getAdminFoundationWorkspace(): Promise<
  AdminFoundationWorkspace
> {
  const [pageResult, documentResult, versionResult] = await Promise.all([
    supabase
      .from('foundation_pages')
      .select(FOUNDATION_PAGE_SELECT)
      .order('page_key', { ascending: true }),

    supabase
      .from('foundation_documents')
      .select(FOUNDATION_ADMIN_DOCUMENT_SELECT)
      .order('display_order', { ascending: true })
      .order('document_key', { ascending: true }),

    supabase
      .from('foundation_document_versions')
      .select(FOUNDATION_ADMIN_DOCUMENT_VERSION_SELECT)
      .order('document_id', { ascending: true })
      .order('version_number', { ascending: false }),
  ]);

  if (pageResult.error) {
    throw new Error(
      `Could not load Foundation pages: ${pageResult.error.message}`,
    );
  }

  if (documentResult.error) {
    throw new Error(
      `Could not load Foundation documents: ${documentResult.error.message}`,
    );
  }

  if (versionResult.error) {
    throw new Error(
      `Could not load Foundation document versions: ${versionResult.error.message}`,
    );
  }

  return {
    pages: requireRows<FoundationPageRecord>(
      pageResult.data,
      'Foundation pages',
    ),
    documents: requireRows<FoundationDocumentRecord>(
      documentResult.data,
      'Foundation documents',
    ),
    versions: requireRows<FoundationDocumentVersionRecord>(
      versionResult.data,
      'Foundation document versions',
    ),
  };
}

/**
 * Loads published Foundation pages and safe public reader metadata.
 * Original source metadata is never requested by this function.
 */
export async function getPublicFoundationWorkspace(): Promise<
  PublicFoundationWorkspace
> {
  const [pageResult, readerResult] = await Promise.all([
    publicSupabase
      .from('foundation_pages')
      .select(FOUNDATION_PAGE_SELECT)
      .eq('publication_status', 'PUBLISHED')
      .order('page_key', { ascending: true }),

    publicSupabase
      .from('foundation_public_document_readers')
      .select(FOUNDATION_PUBLIC_DOCUMENT_READER_SELECT)
      .order('display_order', { ascending: true })
      .order('document_key', { ascending: true }),
  ]);

  if (pageResult.error) {
    throw new Error(
      `Could not load public Foundation pages: ${pageResult.error.message}`,
    );
  }

  if (readerResult.error) {
    throw new Error(
      `Could not load public Foundation document readers: ${readerResult.error.message}`,
    );
  }

  return {
    pages: requireRows<FoundationPageRecord>(
      pageResult.data,
      'Public Foundation pages',
    ),
    documentReaders: requireRows<FoundationPublicDocumentReader>(
      readerResult.data,
      'Public Foundation document readers',
    ),
  };
}

/**
 * Updates content and asset pointers on one of the two existing pages.
 * Publication timestamps remain managed by the database trigger.
 */
export async function updateFoundationPage(
  input: UpdateFoundationPageInput,
): Promise<FoundationPageRecord> {
  if (!FOUNDATION_PAGE_KEYS.includes(input.pageKey)) {
    throw new Error('The Foundation page identity is not recognized.');
  }

  const assetPrefix = input.pageKey === 'TEASER'
    ? FOUNDATION_ASSET_PATH_PREFIXES.teaserAssets
    : FOUNDATION_ASSET_PATH_PREFIXES.exhibitionAssets;

  const logoStoragePath = validateAssetPath(
    input.logoStoragePath,
    assetPrefix,
    'logo',
  );

  const posterStoragePath = input.pageKey === 'TEASER'
    ? validateAssetPath(
      input.posterStoragePath,
      FOUNDATION_ASSET_PATH_PREFIXES.teaserAssets,
      'promotional poster',
    )
    : validateAssetPath(
      input.posterStoragePath,
      '',
      'exhibition poster',
    );

  if (input.pageKey === 'EXHIBITION' && posterStoragePath !== null) {
    throw new Error('The Foundation Exhibition cannot have a poster asset.');
  }

  const { data, error } = await supabase
    .from('foundation_pages')
    .update({
      title: requireText(input.title, 'page title'),
      subtitle: requireText(input.subtitle, 'page subtitle'),
      intro_text: requireText(input.introText, 'page introduction'),
      body_text: requireText(input.bodyText, 'page body'),
      logo_storage_path: logoStoragePath,
      poster_storage_path: posterStoragePath,
      distinction_title: requireText(
        input.distinctionTitle,
        'historical distinction title',
      ),
      distinction_text: requireText(
        input.distinctionText,
        'historical distinction text',
      ),
      project_alpha_title: requireText(
        input.projectAlphaTitle,
        'Project Alpha title',
      ),
      project_alpha_text: requireText(
        input.projectAlphaText,
        'Project Alpha text',
      ),
    })
    .eq('page_key', input.pageKey)
    .select(FOUNDATION_PAGE_SELECT)
    .single();

  if (error) {
    throw new Error(
      `Could not update the Foundation ${input.pageKey} page: ${error.message}`,
    );
  }

  return requireOne<FoundationPageRecord>(
    data,
    'Foundation page update',
  );
}

/**
 * Changes page publication status using an expected-current-status check.
 * This prevents a stale Admin screen from silently overwriting a newer state.
 */
export async function transitionFoundationPageStatus(
  pageKey: FoundationPageKey,
  expectedStatus: FoundationPublicationStatus,
  nextStatus: FoundationPublicationStatus,
): Promise<FoundationPageRecord> {
  if (!FOUNDATION_PAGE_KEYS.includes(pageKey)) {
    throw new Error('The Foundation page identity is not recognized.');
  }

  requireAllowedTransition(expectedStatus, nextStatus, 'page');

  const { data, error } = await supabase
    .from('foundation_pages')
    .update({ publication_status: nextStatus })
    .eq('page_key', pageKey)
    .eq('publication_status', expectedStatus)
    .select(FOUNDATION_PAGE_SELECT)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Could not change Foundation page publication status: ${error.message}`,
    );
  }

  if (!data) {
    throw new Error(
      'The Foundation page status has changed or the page is unavailable. Refresh the workspace and try again.',
    );
  }

  return requireOne<FoundationPageRecord>(
    data,
    'Foundation page status update',
  );
}

/**
 * Updates editable metadata only.
 * Document identity, document kind and current-version pointer are excluded.
 */
export async function updateFoundationDocument(
  input: UpdateFoundationDocumentInput,
): Promise<FoundationDocumentRecord> {
  requireUuid(input.documentId, 'document ID');

  const title = requireRequiredText(input.title, 'a document title');
  const description = requireText(input.description, 'document description');

  if (
    !Number.isInteger(input.displayOrder)
    || input.displayOrder < 0
    || input.displayOrder > 32767
  ) {
    throw new Error('The Foundation document display order is invalid.');
  }

  const { data, error } = await supabase
    .from('foundation_documents')
    .update({
      title,
      description,
      display_order: input.displayOrder,
    })
    .eq('id', input.documentId.toLowerCase())
    .select(FOUNDATION_ADMIN_DOCUMENT_SELECT)
    .single();

  if (error) {
    throw new Error(
      `Could not update the Foundation document: ${error.message}`,
    );
  }

  return requireOne<FoundationDocumentRecord>(
    data,
    'Foundation document update',
  );
}

/**
 * Creates an additional document record of kind OTHER.
 * The four seeded document identities cannot be recreated here.
 */
export async function createOtherFoundationDocument(
  input: CreateOtherFoundationDocumentInput,
): Promise<FoundationDocumentRecord> {
  const documentKey = requireRequiredText(
    input.documentKey,
    'a document key',
  );

  if (!/^[A-Z0-9_]{2,64}$/.test(documentKey)) {
    throw new Error(
      'The additional document key must contain 2–64 uppercase letters, numbers or underscores.',
    );
  }

  if (
    FOUNDATION_DOCUMENT_SEED_DEFINITIONS.some(
      (item) => item.documentKey === documentKey,
    )
  ) {
    throw new Error(
      'This document identity is already reserved by the Foundation.',
    );
  }

  const title = requireRequiredText(input.title, 'a document title');
  const description = requireText(input.description, 'document description');

  if (
    !Number.isInteger(input.displayOrder)
    || input.displayOrder < 0
    || input.displayOrder > 32767
  ) {
    throw new Error('The Foundation document display order is invalid.');
  }

  const { data, error } = await supabase
    .from('foundation_documents')
    .insert({
      document_key: documentKey,
      document_kind: 'OTHER',
      title,
      description,
      display_order: input.displayOrder,
      publication_status: 'DRAFT',
    })
    .select(FOUNDATION_ADMIN_DOCUMENT_SELECT)
    .single();

  if (error) {
    throw new Error(
      `Could not create the additional Foundation document: ${error.message}`,
    );
  }

  return requireOne<FoundationDocumentRecord>(
    data,
    'Foundation document creation',
  );
}

/**
 * Changes document publication status with an expected-current-status check.
 * Publishing without a current version is rejected by the database.
 */
export async function transitionFoundationDocumentStatus(
  documentId: string,
  expectedStatus: FoundationPublicationStatus,
  nextStatus: FoundationPublicationStatus,
): Promise<FoundationDocumentRecord> {
  requireUuid(documentId, 'document ID');
  requireAllowedTransition(expectedStatus, nextStatus, 'document');

  const { data, error } = await supabase
    .from('foundation_documents')
    .update({ publication_status: nextStatus })
    .eq('id', documentId.toLowerCase())
    .eq('publication_status', expectedStatus)
    .select(FOUNDATION_ADMIN_DOCUMENT_SELECT)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Could not change Foundation document publication status: ${error.message}`,
    );
  }

  if (!data) {
    throw new Error(
      'The Foundation document status has changed or the document is unavailable. Refresh the workspace and try again.',
    );
  }

  return requireOne<FoundationDocumentRecord>(
    data,
    'Foundation document status update',
  );
}

/**
 * Inserts one immutable document version after its original source,
 * reader pages and unique manifest have been uploaded and verified.
 *
 * The caller supplies the version UUID because the original Storage path
 * is derived from document ID and version ID.
 */
export async function createFoundationDocumentVersion(
  input: CreateFoundationDocumentVersionInput,
): Promise<FoundationDocumentVersionRecord> {
  requireUuid(input.id, 'version ID');
  requireUuid(input.documentId, 'document ID');
  requireUuid(input.readerGenerationId, 'reader generation ID');

  if (
    !Number.isInteger(input.versionNumber)
    || input.versionNumber < 1
  ) {
    throw new Error('The Foundation document version number is invalid.');
  }

  const sourceFileName = requireRequiredText(
    input.sourceFileName,
    'the original source filename',
  );

  if (sourceFileName.length > 255) {
    throw new Error('The original source filename exceeds 255 characters.');
  }

  if (
    !FOUNDATION_SOURCE_MIME_TYPES.includes(input.sourceMimeType)
    || !FOUNDATION_SOURCE_EXTENSIONS.includes(input.sourceExtension)
    || !MIME_EXTENSION_MAP[input.sourceMimeType].includes(input.sourceExtension)
  ) {
    throw new Error('The Foundation source MIME type and extension do not match.');
  }

  if (
    !Number.isInteger(input.sourceSizeBytes)
    || input.sourceSizeBytes < 1
    || input.sourceSizeBytes > FOUNDATION_MAX_SOURCE_FILE_SIZE_BYTES
  ) {
    throw new Error('The Foundation source file size is invalid or exceeds 50 MB.');
  }

  if (
    !Number.isInteger(input.readerTotalPages)
    || input.readerTotalPages < 1
    || input.readerTotalPages > FOUNDATION_MAX_READER_PAGE_COUNT
  ) {
    throw new Error('The Foundation reader page count is invalid.');
  }

  if (
    input.documentKind === 'OPERATIONS_MANUAL_COVER'
    && input.readerTotalPages !== 1
  ) {
    throw new Error(
      'Only the Operations Manual cover page may be included in the public reader.',
    );
  }

  if (
    !Number.isFinite(Date.parse(input.readerGeneratedAt))
  ) {
    throw new Error('The Foundation reader generation timestamp is invalid.');
  }

  const manifestPath = createReaderManifestPath(
    input.documentId,
    input.readerGenerationId,
  );

  const { data, error } = await supabase
    .from('foundation_document_versions')
    .insert({
      id: input.id.toLowerCase(),
      document_id: input.documentId.toLowerCase(),
      version_number: input.versionNumber,
      source_file_name: sourceFileName,
      source_mime_type: input.sourceMimeType,
      source_extension: input.sourceExtension,
      source_size_bytes: input.sourceSizeBytes,
      reader_generation_id: input.readerGenerationId.toLowerCase(),
      reader_manifest_path: manifestPath,
      reader_total_pages: input.readerTotalPages,
      reader_schema_version: FOUNDATION_READER_SCHEMA_VERSION,
      reader_generated_at: input.readerGeneratedAt,
    })
    .select(FOUNDATION_ADMIN_DOCUMENT_VERSION_SELECT)
    .single();

  if (error) {
    throw new Error(
      `Could not insert the immutable Foundation document version: ${error.message}`,
    );
  }

  return requireOne<FoundationDocumentVersionRecord>(
    data,
    'Foundation document version creation',
  );
}

/**
 * Sets the current version using an expected previous pointer.
 * The database composite foreign key verifies that the new version belongs
 * to the specified document. A failed update leaves the prior pointer intact.
 */
export async function setFoundationDocumentCurrentVersion(
  documentId: string,
  versionId: string,
  expectedCurrentVersionId: string | null,
): Promise<FoundationDocumentRecord> {
  requireUuid(documentId, 'document ID');
  requireUuid(versionId, 'version ID');

  if (expectedCurrentVersionId !== null) {
    requireUuid(expectedCurrentVersionId, 'expected current version ID');
  }

  let query = supabase
    .from('foundation_documents')
    .update({ current_version_id: versionId.toLowerCase() })
    .eq('id', documentId.toLowerCase());

  query = expectedCurrentVersionId === null
    ? query.is('current_version_id', null)
    : query.eq('current_version_id', expectedCurrentVersionId.toLowerCase());

  const { data, error } = await query
    .select(FOUNDATION_ADMIN_DOCUMENT_SELECT)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Could not activate the new Foundation document version: ${error.message}`,
    );
  }

  if (!data) {
    throw new Error(
      'The document current-version pointer changed or the document is unavailable. Refresh the workspace before retrying.',
    );
  }

  return requireOne<FoundationDocumentRecord>(
    data,
    'Foundation current-version update',
  );
}
/**
 * Focused Exhibition editor input.
 * Legacy distinction and Project Alpha columns are deliberately excluded.
 */
interface UpdateFoundationExhibitionInput {
  title: string;
  subtitle: string;
  introText: string;
  bodyText: string;
  logoStoragePath: string | null;
  logoDisplayName: string | null;
  logoHeading: string | null;
  logoDescription: string | null;
}

/**
 * Loads the fixed EXHIBITION page for the authorized Admin workspace.
 */
export async function getAdminFoundationExhibition(): Promise<FoundationPageRecord> {
  const { data, error } = await supabase
    .from('foundation_pages')
    .select(FOUNDATION_PAGE_SELECT)
    .eq('page_key', 'EXHIBITION')
    .single();

  if (error) {
    throw new Error(
      `Could not load Foundation Exhibition: ${error.message}`,
    );
  }

  const page = requireOne<FoundationPageRecord>(
    data,
    'Foundation Exhibition',
  );

  if (page.page_key !== 'EXHIBITION') {
    throw new Error('The requested Foundation Exhibition record is invalid.');
  }

  return page;
}

/**
 * Updates only the visible Foundation Exhibition content and LOGO 2 pointer.
 * Legacy distinction and Project Alpha columns remain untouched.
 * Existing immutable Storage objects are never overwritten or deleted.
 */
export async function updateFoundationExhibition(
  input: UpdateFoundationExhibitionInput,
): Promise<FoundationPageRecord> {
  const logoStoragePath = validateAssetPath(
    input.logoStoragePath,
    FOUNDATION_ASSET_PATH_PREFIXES.exhibitionAssets,
    'Exhibition logo',
  );

  const { data, error } = await supabase
    .from('foundation_pages')
    .update({
      title: requireRequiredText(input.title, 'a Foundation Exhibition title'),
      subtitle: requireRequiredText(input.subtitle, 'a Foundation Exhibition subtitle'),
      intro_text: requireRequiredText(input.introText, 'a Foundation Exhibition introduction'),
      body_text: requireRequiredText(input.bodyText, 'the Foundation Exhibition narrative'),
      logo_storage_path: logoStoragePath,
      logo_display_name: input.logoDisplayName?.trim() || null,
      logo_heading: input.logoHeading?.trim() || null,
      logo_description: input.logoDescription?.trim() || null,
    })
    .eq('page_key', 'EXHIBITION')
    .select(FOUNDATION_PAGE_SELECT)
    .single();

  if (error) {
    throw new Error(
      `Could not update Foundation Exhibition: ${error.message}`,
    );
  }

  const page = requireOne<FoundationPageRecord>(
    data,
    'Foundation Exhibition update',
  );

  if (page.page_key !== 'EXHIBITION') {
    throw new Error('The updated Foundation Exhibition record is invalid.');
  }

  return page;
}

/**
 * Loads only the published Foundation Exhibition through the anonymous client.
 * Unpublished or missing Exhibition records return null.
 */
export async function getPublicFoundationExhibition(): Promise<
  FoundationPageRecord | null
> {
  const { data, error } = await publicSupabase
    .from('foundation_pages')
    .select(FOUNDATION_PAGE_SELECT)
    .eq('page_key', 'EXHIBITION')
    .eq('publication_status', 'PUBLISHED')
    .maybeSingle();

  if (error) {
    throw new Error(
      `Could not load the public Foundation Exhibition: ${error.message}`,
    );
  }

  if (data === null) {
    return null;
  }

  const page = requireOne<FoundationPageRecord>(
    data,
    'Public Foundation Exhibition',
  );

  if (
    page.page_key !== 'EXHIBITION'
    || page.publication_status !== 'PUBLISHED'
  ) {
    throw new Error('The public Foundation Exhibition record is invalid.');
  }

  return page;
}

interface UpdateFoundationTeaserInput {
  title: string;
  introText: string;
  logoStoragePath: string | null;
  posterStoragePath: string | null;
}
/**
 * Loads only the fixed TEASER page for the authorized Admin workspace.
 */
export async function getAdminFoundationTeaser(): Promise<FoundationPageRecord> {
  const { data, error } = await supabase
    .from('foundation_pages')
    .select(FOUNDATION_PAGE_SELECT)
    .eq('page_key', 'TEASER')
    .single();

  if (error) {
    throw new Error(
      `Could not load Homepage Teaser: ${error.message}`,
    );
  }

  const page = requireOne<FoundationPageRecord>(
    data,
    'Homepage Teaser',
  );

  if (page.page_key !== 'TEASER') {
    throw new Error('The requested Homepage Teaser record is invalid.');
  }

  return page;
}

/**
 * Updates the existing TEASER text and asset pointers.
 * Required text is validated before saving.
 * Existing immutable Storage objects are never overwritten or deleted.
 */
export async function updateFoundationTeaser(
  input: UpdateFoundationTeaserInput,
): Promise<FoundationPageRecord> {
  const logoStoragePath = validateAssetPath(
    input.logoStoragePath,
    FOUNDATION_ASSET_PATH_PREFIXES.teaserAssets,
    'teaser logo',
  );

  const posterStoragePath = validateAssetPath(
    input.posterStoragePath,
    FOUNDATION_ASSET_PATH_PREFIXES.teaserAssets,
    'teaser poster',
  );

  const { data, error } = await supabase
    .from('foundation_pages')
    .update({
      title: requireRequiredText(input.title, 'a Homepage Teaser title'),
      intro_text: requireRequiredText(input.introText, 'a Homepage Teaser description'),
      logo_storage_path: logoStoragePath,
      poster_storage_path: posterStoragePath,
    })
    .eq('page_key', 'TEASER')
    .select(FOUNDATION_PAGE_SELECT)
    .single();

  if (error) {
    throw new Error(
      `Could not update Homepage Teaser: ${error.message}`,
    );
  }

  const page = requireOne<FoundationPageRecord>(
    data,
    'Homepage Teaser update',
  );

  if (page.page_key !== 'TEASER') {
    throw new Error('The updated Homepage Teaser record is invalid.');
  }

  return page;
}
/**
 * Loads only the published Homepage Teaser through the anonymous client.
 * Unpublished or missing teaser records return null for the public fallback.
 */
export async function getPublicFoundationTeaser(): Promise<
  FoundationPageRecord | null
> {
  const { data, error } = await publicSupabase
    .from('foundation_pages')
    .select(FOUNDATION_PAGE_SELECT)
    .eq('page_key', 'TEASER')
    .eq('publication_status', 'PUBLISHED')
    .maybeSingle();

  if (error) {
    throw new Error(
      `Could not load the public Homepage Teaser: ${error.message}`,
    );
  }

  if (data === null) {
    return null;
  }

  const page = requireOne<FoundationPageRecord>(
    data,
    'Public Homepage Teaser',
  );

  if (
    page.page_key !== 'TEASER'
    || page.publication_status !== 'PUBLISHED'
  ) {
    throw new Error('The public Homepage Teaser record is invalid.');
  }

  return page;
}
