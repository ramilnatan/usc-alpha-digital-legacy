import {
  FOUNDATION_ASSET_PATH_PREFIXES,
  FOUNDATION_ASSETS_BUCKET,
  FOUNDATION_DOCUMENT_KINDS,
  FOUNDATION_MAX_READER_PAGE_COUNT,
  FOUNDATION_MAX_READER_PAGE_HEIGHT,
  FOUNDATION_MAX_READER_PAGE_IMAGE_SIZE_BYTES,
  FOUNDATION_MAX_READER_PAGE_WIDTH,
  FOUNDATION_READER_SCHEMA_VERSION,
  type FoundationDocumentKind,
} from '@/data/foundation';

import { publicSupabase } from '@/lib/publicSupabase';
import { supabase } from '@/lib/supabase';

const READER_MANIFEST_FORMAT = 'usc-alpha-foundation-reader' as const;
const PAGE_CACHE_SECONDS = '31536000';
const MANIFEST_CACHE_SECONDS = '31536000';
const MAX_MANIFEST_SIZE_BYTES = 2 * 1024 * 1024;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FoundationReaderIdentity {
  documentId: string;
  documentKind: FoundationDocumentKind;
  versionId: string;
  versionNumber: number;
  generationId: string;
  totalPages: number;
  generatedAt: string;
}

export interface FoundationReaderPageInput {
  pageNumber: number;
  width: number;
  height: number;
  blob: Blob;
}

export interface FoundationReaderManifestPage {
  pageNumber: number;
  width: number;
  height: number;
  sizeBytes: number;
  path: string;
}

export interface FoundationReaderManifest {
  format: typeof READER_MANIFEST_FORMAT;
  schemaVersion: typeof FOUNDATION_READER_SCHEMA_VERSION;
  documentId: string;
  documentKind: FoundationDocumentKind;
  versionId: string;
  versionNumber: number;
  generationId: string;
  generatedAt: string;
  totalPages: number;
  pages: FoundationReaderManifestPage[];
}

interface FoundationReaderManifestInput extends FoundationReaderIdentity {
  pages: FoundationReaderManifestPage[];
}

export class FoundationReaderManifestPublicationError extends Error {
  readonly publicationOutcome = 'unknown' as const;

  readonly storagePath: string;

  readonly generationId: string;

  constructor(
    message: string,
    storagePath: string,
    generationId: string,
  ) {
    super(message);
    this.name = 'FoundationReaderManifestPublicationError';
    this.storagePath = storagePath;
    this.generationId = generationId;
  }
}

function requireUuid(value: string, label: string): string {
  if (!UUID_PATTERN.test(value)) {
    throw new Error(`The Foundation reader ${label} is invalid.`);
  }

  return value.toLowerCase();
}

function requireManifestUuid(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new Error(`The Foundation reader ${label} is invalid.`);
  }

  return requireUuid(value, label);
}

function normalizeReaderIdentity(
  identity: FoundationReaderIdentity,
): FoundationReaderIdentity {
  const documentId = requireUuid(identity.documentId, 'document ID');
  const versionId = requireUuid(identity.versionId, 'version ID');
  const generationId = requireUuid(
    identity.generationId,
    'generation ID',
  );

  if (!FOUNDATION_DOCUMENT_KINDS.includes(identity.documentKind)) {
    throw new Error('The Foundation reader document kind is invalid.');
  }

  if (
    !Number.isInteger(identity.versionNumber)
    || identity.versionNumber < 1
  ) {
    throw new Error('The Foundation reader version number is invalid.');
  }

  if (
    !Number.isInteger(identity.totalPages)
    || identity.totalPages < 1
    || identity.totalPages > FOUNDATION_MAX_READER_PAGE_COUNT
  ) {
    throw new Error('The Foundation reader page count is invalid.');
  }

  if (
    identity.documentKind === 'OPERATIONS_MANUAL_COVER'
    && identity.totalPages !== 1
  ) {
    throw new Error(
      'Only the Operations Manual cover page may be included in the public reader.',
    );
  }

  if (
    typeof identity.generatedAt !== 'string'
    || !Number.isFinite(Date.parse(identity.generatedAt))
  ) {
    throw new Error('The Foundation reader generation timestamp is invalid.');
  }

  return {
    documentId,
    documentKind: identity.documentKind,
    versionId,
    versionNumber: identity.versionNumber,
    generationId,
    totalPages: identity.totalPages,
    generatedAt: identity.generatedAt,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object'
    && value !== null
    && !Array.isArray(value)
  );
}

function getStorageErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }

  if (isRecord(error)) {
    const message = [
      error.message,
      error.msg,
      error.error_description,
      error.error,
    ].find(
      (value): value is string =>
        typeof value === 'string' && value.trim().length > 0,
    );

    if (message) {
      return message.trim();
    }
  }

  return 'Unknown Storage error.';
}

function validatePageDimensions(
  pageNumber: number,
  width: number,
  height: number,
): void {
  if (
    !Number.isInteger(pageNumber)
    || pageNumber < 1
    || pageNumber > FOUNDATION_MAX_READER_PAGE_COUNT
  ) {
    throw new Error('The Foundation reader page number is invalid.');
  }

  if (
    !Number.isInteger(width)
    || width < 1
    || width > FOUNDATION_MAX_READER_PAGE_WIDTH
    || !Number.isInteger(height)
    || height < 1
    || height > FOUNDATION_MAX_READER_PAGE_HEIGHT
  ) {
    throw new Error(
      `Foundation reader page ${pageNumber} has invalid dimensions.`,
    );
  }
}

async function hasWebpSignature(blob: Blob): Promise<boolean> {
  if (blob.size < 12) {
    return false;
  }

  const bytes = new Uint8Array(
    await blob.slice(0, 12).arrayBuffer(),
  );

  return (
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
    && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  );
}

async function validateWebpBlob(
  blob: Blob,
  pageNumber: number,
): Promise<void> {
  if (
    typeof Blob === 'undefined'
    || !(blob instanceof Blob)
    || blob.type !== 'image/webp'
  ) {
    throw new Error(
      `Foundation reader page ${pageNumber} is not a WebP image.`,
    );
  }

  if (
    blob.size <= 0
    || blob.size > FOUNDATION_MAX_READER_PAGE_IMAGE_SIZE_BYTES
  ) {
    throw new Error(
      `Foundation reader page ${pageNumber} exceeds the 15 MB image limit.`,
    );
  }

  if (!(await hasWebpSignature(blob))) {
    throw new Error(
      `Foundation reader page ${pageNumber} has an invalid WebP signature.`,
    );
  }
}

/**
 * Runs the exact reader-page validation without uploading or writing anything.
 */
export async function validateFoundationReaderPageInput(
  page: FoundationReaderPageInput,
): Promise<void> {
  validatePageDimensions(
    page.pageNumber,
    page.width,
    page.height,
  );

  await validateWebpBlob(page.blob, page.pageNumber);
}
export function createFoundationReaderGenerationId(): string {
  return crypto.randomUUID().toLowerCase();
}

export function createFoundationReaderManifestPath(
  documentId: string,
  generationId: string,
): string {
  const normalizedDocumentId = requireUuid(
    documentId,
    'document ID',
  );

  const normalizedGenerationId = requireUuid(
    generationId,
    'generation ID',
  );

  return (
    `${FOUNDATION_ASSET_PATH_PREFIXES.readerManifests}`
    + `${normalizedDocumentId}/`
    + `${normalizedGenerationId}/manifest.json`
  );
}

export function createFoundationReaderPagePath(
  documentId: string,
  generationId: string,
  pageNumber: number,
): string {
  const normalizedDocumentId = requireUuid(
    documentId,
    'document ID',
  );

  const normalizedGenerationId = requireUuid(
    generationId,
    'generation ID',
  );

  validatePageDimensions(pageNumber, 1, 1);

  const paddedPageNumber = String(pageNumber).padStart(4, '0');

  return (
    `${FOUNDATION_ASSET_PATH_PREFIXES.readerPages}`
    + `${normalizedDocumentId}/`
    + `${normalizedGenerationId}/`
    + `page-${paddedPageNumber}.webp`
  );
}

/**
 * Validates an untrusted manifest before any Storage path from it is used.
 * Document, version and generation identity must match trusted metadata.
 */
export function validateFoundationReaderManifest(
  value: unknown,
  expected: FoundationReaderIdentity,
): FoundationReaderManifest {
  const identity = normalizeReaderIdentity(expected);

  if (!isRecord(value)) {
    throw new Error('The Foundation reader manifest is invalid.');
  }

  if (
    value.format !== READER_MANIFEST_FORMAT
    || value.schemaVersion !== FOUNDATION_READER_SCHEMA_VERSION
  ) {
    throw new Error('The Foundation reader manifest format is unsupported.');
  }

  const documentId = requireManifestUuid(
    value.documentId,
    'document ID',
  );

  const versionId = requireManifestUuid(
    value.versionId,
    'version ID',
  );

  const generationId = requireManifestUuid(
    value.generationId,
    'generation ID',
  );

  if (
    documentId !== identity.documentId
    || versionId !== identity.versionId
    || generationId !== identity.generationId
    || value.documentKind !== identity.documentKind
    || value.versionNumber !== identity.versionNumber
    || value.totalPages !== identity.totalPages
  ) {
    throw new Error(
      'The Foundation reader manifest does not match the expected document version.',
    );
  }

  if (
    typeof value.generatedAt !== 'string'
    || !Number.isFinite(Date.parse(value.generatedAt))
  ) {
    throw new Error('The Foundation reader manifest date is invalid.');
  }

  if (
    Date.parse(value.generatedAt) !== Date.parse(identity.generatedAt)
  ) {
    throw new Error(
      'The Foundation reader manifest timestamp does not match the expected version.',
    );
  }

  if (
    !Array.isArray(value.pages)
    || value.pages.length !== identity.totalPages
  ) {
    throw new Error('The Foundation reader manifest page list is incomplete.');
  }

  const pages = value.pages.map(
    (
      pageValue: unknown,
      index: number,
    ): FoundationReaderManifestPage => {
      const expectedPageNumber = index + 1;

      if (!isRecord(pageValue)) {
        throw new Error(
          `Foundation reader page ${expectedPageNumber} metadata is invalid.`,
        );
      }

      const { pageNumber, width, height, sizeBytes, path } = pageValue;

      if (
        typeof pageNumber !== 'number'
        || !Number.isInteger(pageNumber)
        || pageNumber !== expectedPageNumber
      ) {
        throw new Error(
          `Foundation reader page ${expectedPageNumber} has an invalid page number.`,
        );
      }

      if (
        typeof width !== 'number'
        || typeof height !== 'number'
      ) {
        throw new Error(
          `Foundation reader page ${pageNumber} has invalid dimensions.`,
        );
      }

      validatePageDimensions(pageNumber, width, height);

      if (
        typeof sizeBytes !== 'number'
        || !Number.isInteger(sizeBytes)
        || sizeBytes < 1
        || sizeBytes > FOUNDATION_MAX_READER_PAGE_IMAGE_SIZE_BYTES
      ) {
        throw new Error(
          `Foundation reader page ${pageNumber} has an invalid file size.`,
        );
      }

      const expectedPath = createFoundationReaderPagePath(
        identity.documentId,
        identity.generationId,
        pageNumber,
      );

      if (typeof path !== 'string' || path !== expectedPath) {
        throw new Error(
          `Foundation reader page ${pageNumber} has an invalid Storage path.`,
        );
      }

      return {
        pageNumber,
        width,
        height,
        sizeBytes,
        path: expectedPath,
      };
    },
  );

  return {
    format: READER_MANIFEST_FORMAT,
    schemaVersion: FOUNDATION_READER_SCHEMA_VERSION,
    ...identity,
    pages,
  };
}

/**
 * Creates a complete validated manifest from the trusted generation identity.
 * The caller supplies one timestamp and reuses it in the database version row.
 */
export function createFoundationReaderManifest(
  input: FoundationReaderManifestInput,
): FoundationReaderManifest {
  const identity = normalizeReaderIdentity(input);

  const manifest: FoundationReaderManifest = {
    format: READER_MANIFEST_FORMAT,
    schemaVersion: FOUNDATION_READER_SCHEMA_VERSION,
    ...identity,
    pages: input.pages,
  };

  return validateFoundationReaderManifest(
    manifest,
    identity,
  );
}

/**
 * Uploads one immutable WebP page using the authenticated Admin client.
 * Admin #1 and Admin #2 authorization is enforced by Storage RLS.
 */
export async function uploadFoundationReaderPage(
  documentId: string,
  generationId: string,
  page: FoundationReaderPageInput,
): Promise<FoundationReaderManifestPage> {
  const path = createFoundationReaderPagePath(
    documentId,
    generationId,
    page.pageNumber,
  );

  await validateFoundationReaderPageInput(page);

  const { data: uploadData, error: uploadError } = await supabase.storage
    .from(FOUNDATION_ASSETS_BUCKET)
    .upload(path, page.blob, {
      cacheControl: PAGE_CACHE_SECONDS,
      contentType: 'image/webp',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(
      `Could not upload Foundation reader page ${page.pageNumber}. `
      + `Preserve its immutable path for inspection: ${path}. `
      + getStorageErrorMessage(uploadError),
    );
  }

  if (!uploadData?.path || uploadData.path !== path) {
    throw new Error(
      `Storage did not confirm Foundation reader page ${page.pageNumber}. `
      + `Preserve its immutable path for inspection: ${path}.`,
    );
  }

  const { data: storedFile, error: verificationError } =
    await supabase.storage
      .from(FOUNDATION_ASSETS_BUCKET)
      .info(path);

  if (verificationError || !storedFile) {
    throw new Error(
      `Foundation reader page ${page.pageNumber} uploaded but its `
      + `Storage metadata could not be verified. Preserve path: ${path}. `
      + getStorageErrorMessage(verificationError),
    );
  }

  if (
    storedFile.contentType !== 'image/webp'
    || storedFile.size !== page.blob.size
  ) {
    throw new Error(
      `Foundation reader page ${page.pageNumber} failed Storage metadata `
      + `verification. Preserve path: ${path}.`,
    );
  }

  return {
    pageNumber: page.pageNumber,
    width: page.width,
    height: page.height,
    sizeBytes: storedFile.size,
    path,
  };
}

/**
 * Uploads a unique immutable manifest only after all page uploads succeed.
 * It verifies Storage metadata and downloads the manifest for read-back.
 *
 * The expected identity must come from trusted document/version metadata,
 * never from fields inside the untrusted manifest itself.
 */
export async function uploadFoundationReaderManifest(
  value: unknown,
  expected: FoundationReaderIdentity,
): Promise<string> {
  const identity = normalizeReaderIdentity(expected);

  const manifest = validateFoundationReaderManifest(
    value,
    identity,
  );

  const path = createFoundationReaderManifestPath(
    identity.documentId,
    identity.generationId,
  );

  const body = new Blob(
    [JSON.stringify(manifest)],
    { type: 'application/json' },
  );

  if (
    body.size <= 0
    || body.size > MAX_MANIFEST_SIZE_BYTES
  ) {
    throw new Error('The Foundation reader manifest exceeds the 2 MB limit.');
  }

  try {
    const { data: uploadData, error: uploadError } =
      await supabase.storage
        .from(FOUNDATION_ASSETS_BUCKET)
        .upload(path, body, {
          cacheControl: MANIFEST_CACHE_SECONDS,
          contentType: 'application/json',
          upsert: false,
        });

    if (uploadError) {
      throw new Error(getStorageErrorMessage(uploadError));
    }

    if (!uploadData?.path || uploadData.path !== path) {
      throw new Error('Storage did not confirm the expected manifest path.');
    }

    const { data: storedFile, error: infoError } =
      await supabase.storage
        .from(FOUNDATION_ASSETS_BUCKET)
        .info(path);

    if (infoError || !storedFile) {
      throw new Error(
        `Manifest metadata verification failed. `
        + getStorageErrorMessage(infoError),
      );
    }

    if (
      storedFile.contentType !== 'application/json'
      || storedFile.size !== body.size
    ) {
      throw new Error(
        'The stored Foundation manifest MIME type or size does not match.',
      );
    }

    const { data: storedBody, error: downloadError } =
      await supabase.storage
        .from(FOUNDATION_ASSETS_BUCKET)
        .download(path);

    if (downloadError || !storedBody) {
      throw new Error(
        `Foundation manifest read-back failed. `
        + getStorageErrorMessage(downloadError),
      );
    }

    if (
      !(storedBody instanceof Blob)
      || storedBody.type !== 'application/json'
      || storedBody.size !== body.size
      || storedBody.size > MAX_MANIFEST_SIZE_BYTES
    ) {
      throw new Error(
        'The downloaded Foundation manifest failed file verification.',
      );
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(await storedBody.text()) as unknown;
    } catch {
      throw new Error('The stored Foundation manifest is not valid JSON.');
    }

    const verifiedManifest = validateFoundationReaderManifest(
      parsed,
      identity,
    );

    if (
      JSON.stringify(verifiedManifest)
      !== JSON.stringify(manifest)
    ) {
      throw new Error(
        'The stored Foundation manifest does not match the intended generation.',
      );
    }

    return path;
  } catch (error) {
    throw new FoundationReaderManifestPublicationError(
      `The Foundation manifest publication outcome is uncertain for `
      + `generation ${identity.generationId}. Preserve all uploaded reader `
      + `pages and inspect this immutable manifest path before retrying: `
      + `${path}. ${getStorageErrorMessage(error)}`,
      path,
      identity.generationId,
    );
  }
}

/**
 * Downloads the exact immutable public manifest using the anonymous-only
 * client. Its path must match the published version metadata.
 */
export async function getPublicFoundationReaderManifest(
  expected: FoundationReaderIdentity,
  manifestPath: string,
): Promise<FoundationReaderManifest> {
  const identity = normalizeReaderIdentity(expected);

  const expectedPath = createFoundationReaderManifestPath(
    identity.documentId,
    identity.generationId,
  );

  if (manifestPath !== expectedPath) {
    throw new Error(
      'The public Foundation manifest path does not match the published version.',
    );
  }

  const { data, error } = await publicSupabase.storage
    .from(FOUNDATION_ASSETS_BUCKET)
    .download(expectedPath);

  if (error || !data) {
    throw new Error(
      `Could not load the public Foundation reader manifest: `
      + getStorageErrorMessage(error),
    );
  }

  if (
    !(data instanceof Blob)
    || data.size <= 0
    || data.size > MAX_MANIFEST_SIZE_BYTES
    || data.type !== 'application/json'
  ) {
    throw new Error(
      'The public Foundation reader manifest has an invalid format.',
    );
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(await data.text()) as unknown;
  } catch {
    throw new Error(
      'The public Foundation reader manifest is not valid JSON.',
    );
  }

  return validateFoundationReaderManifest(
    parsed,
    identity,
  );
}

/**
 * Downloads one public WebP page only after validating the complete manifest.
 * The manifest path is never accepted directly from untrusted page metadata.
 */
export async function getPublicFoundationReaderPage(
  expected: FoundationReaderIdentity,
  manifestValue: unknown,
  pageNumber: number,
): Promise<Blob> {
  const manifest = validateFoundationReaderManifest(
    manifestValue,
    expected,
  );

  if (
    !Number.isInteger(pageNumber)
    || pageNumber < 1
    || pageNumber > manifest.totalPages
  ) {
    throw new Error(
      'The requested public Foundation reader page does not exist.',
    );
  }

  const page = manifest.pages[pageNumber - 1];

  const { data, error } = await publicSupabase.storage
    .from(FOUNDATION_ASSETS_BUCKET)
    .download(page.path);

  if (error || !data) {
    throw new Error(
      `Could not load public Foundation reader page ${pageNumber}: `
      + getStorageErrorMessage(error),
    );
  }

  if (
    !(data instanceof Blob)
    || data.type !== 'image/webp'
    || data.size !== page.sizeBytes
    || data.size <= 0
    || data.size > FOUNDATION_MAX_READER_PAGE_IMAGE_SIZE_BYTES
  ) {
    throw new Error(
      `Public Foundation reader page ${pageNumber} failed file verification.`,
    );
  }

  if (!(await hasWebpSignature(data))) {
    throw new Error(
      `Public Foundation reader page ${pageNumber} has an invalid WebP signature.`,
    );
  }

  return data;
}
