import {
  HISTORICAL_DOCUMENTS_BUCKET,
  type HistoricalDocumentSeriesKey,
} from '@/data/historicalDocuments';

import { publicSupabase } from '@/lib/publicSupabase';
import { supabase } from '@/lib/supabase';

const READER_PATH_PREFIX = 'historical-document-readers/';
const MAX_PDF_PAGE_COUNT = 600;
const MAX_PAGE_IMAGE_SIZE_BYTES = 15 * 1024 * 1024;
const MAX_MANIFEST_SIZE_BYTES = 2 * 1024 * 1024;
const MAX_PAGE_WIDTH = 1800;
const MAX_PAGE_HEIGHT = 2458;
const PAGE_CACHE_SECONDS = '31536000';
const MANIFEST_CACHE_SECONDS = '60';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface HistoricalDocumentReaderIdentity {
  documentId: string;
  seriesKey: HistoricalDocumentSeriesKey;
  versionNumber: number;
}

export interface HistoricalDocumentReaderPageInput {
  pageNumber: number;
  width: number;
  height: number;
  blob: Blob;
}

export interface HistoricalDocumentReaderManifestPage {
  pageNumber: number;
  width: number;
  height: number;
  sizeBytes: number;
  path: string;
}

export interface HistoricalDocumentReaderManifest {
  format: 'usc-alpha-history-reader';
  schemaVersion: 1;
  documentId: string;
  seriesKey: HistoricalDocumentSeriesKey;
  versionNumber: number;
  generationId: string;
  generatedAt: string;
  totalPages: number;
  pages: HistoricalDocumentReaderManifestPage[];
}

export class HistoricalDocumentReaderManifestPublicationError extends Error {
  readonly publicationOutcome = 'unknown' as const;

  constructor(message: string) {
    super(message);
    this.name = 'HistoricalDocumentReaderManifestPublicationError';
  }
}

interface HistoricalDocumentReaderManifestInput
  extends HistoricalDocumentReaderIdentity {
  generationId: string;
  pages: HistoricalDocumentReaderManifestPage[];
}

function requireUuid(value: string, label: string): string {
  if (!UUID_PATTERN.test(value)) {
    throw new Error(`The Historical Document ${label} is invalid.`);
  }

  return value.toLowerCase();
}

function validateIdentity(
  identity: HistoricalDocumentReaderIdentity,
): void {
  requireUuid(identity.documentId, 'ID');

  if (
    !Number.isInteger(identity.versionNumber)
    || identity.versionNumber < 1
  ) {
    throw new Error('The Historical Document version number is invalid.');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object'
    && value !== null
    && !Array.isArray(value)
  );
}

function formatStorageReadError(error: unknown): string {
  const record = isRecord(error) ? error : null;

  const rawMessage = error instanceof Error
    ? error.message
    : typeof record?.message === 'string'
      ? record.message
      : typeof record?.msg === 'string'
        ? record.msg
        : typeof record?.error_description === 'string'
          ? record.error_description
          : typeof record?.error === 'string'
            ? record.error
            : '';

  const details: string[] = [];
  const message = rawMessage.trim();

  if (message && message !== '{}') {
    details.push(message);
  } else if (message === '{}') {
    details.push('Storage returned an empty error message');
  }

  if (
    typeof record?.status === 'number'
    && Number.isFinite(record.status)
  ) {
    details.push(`HTTP ${record.status}`);
  }

  if (
    typeof record?.statusCode === 'string'
    && record.statusCode.trim()
    && record.statusCode !== String(record.status ?? '')
  ) {
    details.push(`Storage code ${record.statusCode}`);
  }

  const originalError = record?.originalError;

  if (originalError instanceof Error && originalError.message.trim()) {
    details.push(`Cause: ${originalError.message.trim()}`);
  } else if (isRecord(originalError)) {
    const causeMessage = [
      originalError.message,
      originalError.msg,
      originalError.error_description,
      originalError.error,
    ].find(
      (value): value is string =>
        typeof value === 'string' && value.trim().length > 0,
    );

    if (causeMessage) {
      details.push(`Cause: ${causeMessage.trim()}`);
    }
  }

  return details.join(' · ') || 'Unknown Storage error.';
}
export function createHistoricalDocumentReaderGenerationId(): string {
  return crypto.randomUUID().toLowerCase();
}

export function createHistoricalDocumentReaderManifestPath(
  documentId: string,
): string {
  const normalizedDocumentId = requireUuid(documentId, 'ID');

  return `${READER_PATH_PREFIX}${normalizedDocumentId}/manifest.json`;
}

export function createHistoricalDocumentReaderPagePath(
  documentId: string,
  generationId: string,
  pageNumber: number,
): string {
  const normalizedDocumentId = requireUuid(documentId, 'ID');
  const normalizedGenerationId = requireUuid(generationId, 'generation ID');

  if (
    !Number.isInteger(pageNumber)
    || pageNumber < 1
    || pageNumber > MAX_PDF_PAGE_COUNT
  ) {
    throw new Error('The Historical Document page number is invalid.');
  }

  const paddedPageNumber = String(pageNumber).padStart(6, '0');

  return (
    `${READER_PATH_PREFIX}${normalizedDocumentId}`
    + `/generations/${normalizedGenerationId}`
    + `/pages/${paddedPageNumber}.webp`
  );
}

/**
 * Validates an untrusted manifest before any path from it is used.
 * Every page path must match the document and generation IDs in the manifest.
 */
export function validateHistoricalDocumentReaderManifest(
  value: unknown,
  expected: HistoricalDocumentReaderIdentity,
): HistoricalDocumentReaderManifest {
  validateIdentity(expected);

  if (!isRecord(value)) {
    throw new Error('The Historical Document reader manifest is invalid.');
  }

  if (
    value.format !== 'usc-alpha-history-reader'
    || value.schemaVersion !== 1
    || value.documentId !== expected.documentId
    || value.seriesKey !== expected.seriesKey
    || value.versionNumber !== expected.versionNumber
  ) {
    throw new Error(
      'The Historical Document reader manifest does not match this document version.',
    );
  }

  if (typeof value.generationId !== 'string') {
    throw new Error('The reader generation ID is invalid.');
  }

  const generationId = requireUuid(
    value.generationId,
    'generation ID',
  );

  if (
    typeof value.generatedAt !== 'string'
    || !Number.isFinite(Date.parse(value.generatedAt))
  ) {
    throw new Error('The reader generation date is invalid.');
  }

  if (
    typeof value.totalPages !== 'number'
    || !Number.isInteger(value.totalPages)
    || value.totalPages < 1
    || value.totalPages > MAX_PDF_PAGE_COUNT
  ) {
    throw new Error('The reader page count is invalid.');
  }

  if (
    !Array.isArray(value.pages)
    || value.pages.length !== value.totalPages
  ) {
    throw new Error('The reader manifest page list is incomplete.');
  }

  const pages = value.pages.map(
    (pageValue: unknown, index: number): HistoricalDocumentReaderManifestPage => {
      if (!isRecord(pageValue)) {
        throw new Error(`Reader page ${index + 1} metadata is invalid.`);
      }

      const pageNumber = pageValue.pageNumber;
      const width = pageValue.width;
      const height = pageValue.height;
      const sizeBytes = pageValue.sizeBytes;
      const path = pageValue.path;

      if (
        typeof pageNumber !== 'number'
        || !Number.isInteger(pageNumber)
        || pageNumber !== index + 1
      ) {
        throw new Error(`Reader page ${index + 1} has an invalid page number.`);
      }

      if (
        typeof width !== 'number'
        || !Number.isInteger(width)
        || width < 1
        || width > MAX_PAGE_WIDTH
      ) {
        throw new Error(`Reader page ${pageNumber} has invalid dimensions.`);
      }

      if (
        typeof height !== 'number'
        || !Number.isInteger(height)
        || height < 1
        || height > MAX_PAGE_HEIGHT
      ) {
        throw new Error(`Reader page ${pageNumber} has invalid dimensions.`);
      }

      if (
        typeof sizeBytes !== 'number'
        || !Number.isInteger(sizeBytes)
        || sizeBytes < 1
        || sizeBytes > MAX_PAGE_IMAGE_SIZE_BYTES
      ) {
        throw new Error(`Reader page ${pageNumber} has an invalid file size.`);
      }

      const expectedPath = createHistoricalDocumentReaderPagePath(
        expected.documentId,
        generationId,
        pageNumber,
      );

      if (typeof path !== 'string' || path !== expectedPath) {
        throw new Error(`Reader page ${pageNumber} has an invalid Storage path.`);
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
    format: 'usc-alpha-history-reader',
    schemaVersion: 1,
    documentId: expected.documentId,
    seriesKey: expected.seriesKey,
    versionNumber: expected.versionNumber,
    generationId,
    generatedAt: value.generatedAt,
    totalPages: value.totalPages,
    pages,
  };
}

/**
 * Creates a complete manifest after all page uploads have been verified.
 */
export function createHistoricalDocumentReaderManifest(
  input: HistoricalDocumentReaderManifestInput,
): HistoricalDocumentReaderManifest {
  const manifest = {
    format: 'usc-alpha-history-reader',
    schemaVersion: 1,
    documentId: input.documentId,
    seriesKey: input.seriesKey,
    versionNumber: input.versionNumber,
    generationId: input.generationId,
    generatedAt: new Date().toISOString(),
    totalPages: input.pages.length,
    pages: input.pages,
  } satisfies HistoricalDocumentReaderManifest;

  return validateHistoricalDocumentReaderManifest(
    manifest,
    input,
  );
}

/**
 * Uploads one immutable WebP page and verifies its stored metadata.
 * The caller must be authorized by the dedicated Admin #1 Storage policies.
 */
export async function uploadHistoricalDocumentReaderPage(
  documentId: string,
  generationId: string,
  page: HistoricalDocumentReaderPageInput,
): Promise<HistoricalDocumentReaderManifestPage> {
  const path = createHistoricalDocumentReaderPagePath(
    documentId,
    generationId,
    page.pageNumber,
  );

  if (
    !Number.isInteger(page.width)
    || page.width < 1
    || page.width > MAX_PAGE_WIDTH
    || !Number.isInteger(page.height)
    || page.height < 1
    || page.height > MAX_PAGE_HEIGHT
  ) {
    throw new Error(`Reader page ${page.pageNumber} has invalid dimensions.`);
  }

  if (!(page.blob instanceof Blob) || page.blob.type !== 'image/webp') {
    throw new Error(`Reader page ${page.pageNumber} is not a WebP image.`);
  }

  if (
    page.blob.size <= 0
    || page.blob.size > MAX_PAGE_IMAGE_SIZE_BYTES
  ) {
    throw new Error(
      `Reader page ${page.pageNumber} exceeds the 15 MB image limit.`,
    );
  }

  const { data: uploadData, error: uploadError } = await supabase.storage
    .from(HISTORICAL_DOCUMENTS_BUCKET)
    .upload(path, page.blob, {
      cacheControl: PAGE_CACHE_SECONDS,
      contentType: 'image/webp',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(
      `Could not upload reader page ${page.pageNumber}: ${uploadError.message}`,
    );
  }

  if (!uploadData?.path || uploadData.path !== path) {
    throw new Error(
      `Storage did not confirm the expected path for reader page ${page.pageNumber}.`,
    );
  }

  const { data: storedFile, error: verificationError } = await supabase.storage
    .from(HISTORICAL_DOCUMENTS_BUCKET)
    .info(path);

  if (verificationError || !storedFile) {
    throw new Error(
      `Reader page ${page.pageNumber} uploaded but could not be verified: ${
        verificationError?.message ?? 'Storage returned no file metadata.'
      }`,
    );
  }

  if (
    storedFile.contentType !== 'image/webp'
    || storedFile.size !== page.blob.size
  ) {
    throw new Error(
      `Reader page ${page.pageNumber} failed its Storage metadata verification.`,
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
 * Replaces the stable manifest only after the caller has uploaded and
 * verified every immutable page in the new generation.
 *
 * This operation intentionally uses upsert for the manifest only.
 */
export async function uploadHistoricalDocumentReaderManifest(
  value: HistoricalDocumentReaderManifest,
): Promise<string> {
  const manifest = validateHistoricalDocumentReaderManifest(
    value,
    value,
  );

  const path = createHistoricalDocumentReaderManifestPath(
    manifest.documentId,
  );

  const body = new Blob(
    [JSON.stringify(manifest)],
    { type: 'application/json' },
  );

  if (
    body.size <= 0
    || body.size > MAX_MANIFEST_SIZE_BYTES
  ) {
    throw new Error('The Historical Document reader manifest is too large.');
  }

  try {
    const { data, error } = await supabase.storage
      .from(HISTORICAL_DOCUMENTS_BUCKET)
      .upload(path, body, {
        cacheControl: MANIFEST_CACHE_SECONDS,
        contentType: 'application/json',
        upsert: true,
      });

    if (error) {
      throw new Error(error.message);
    }

    if (!data?.path || data.path !== path) {
      throw new Error('Storage did not confirm the expected manifest path.');
    }
  } catch (error) {
    const detail = error instanceof Error
      ? error.message
      : 'Unknown Storage error.';

    throw new HistoricalDocumentReaderManifestPublicationError(
      `The manifest publication outcome is uncertain. It may already reference generation ${manifest.generationId}. Keep this page generation and inspect the active manifest before retrying. ${detail}`,
    );
  }

  try {
    const { data: storedFile, error: infoError } = await supabase.storage
      .from(HISTORICAL_DOCUMENTS_BUCKET)
      .info(path);

    if (infoError || !storedFile) {
      throw new Error('Manifest metadata verification failed.');
    }

    if (
      storedFile.contentType !== 'application/json'
      || storedFile.size !== body.size
    ) {
      throw new Error('The stored manifest MIME type or size does not match the uploaded manifest.');
    }

    const { data: storedBody, error: downloadError } = await supabase.storage
      .from(HISTORICAL_DOCUMENTS_BUCKET)
      .download(path);

    if (downloadError || !storedBody) {
      throw new Error('Manifest read-back failed.');
    }

    if (
      storedBody.type !== 'application/json'
      || storedBody.size !== body.size
    ) {
      throw new Error('The downloaded manifest MIME type or size does not match.');
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(await storedBody.text()) as unknown;
    } catch {
      throw new Error('The stored manifest is not valid JSON.');
    }

    const verifiedManifest = validateHistoricalDocumentReaderManifest(
      parsed,
      manifest,
    );

    if (JSON.stringify(verifiedManifest) !== JSON.stringify(manifest)) {
      throw new Error('The stored manifest content does not match the intended generation.');
    }
  } catch (error) {
    const detail = error instanceof Error
      ? error.message
      : 'Unknown verification error.';

    throw new HistoricalDocumentReaderManifestPublicationError(
      `The manifest may now reference generation ${manifest.generationId}, but read-back verification failed. Keep this page generation and inspect the active manifest before retrying. ${detail}`,
    );
  }

  return path;
}

/**
 * Downloads the stable manifest using the anonymous-only client.
 * No signed URL is created or exposed to the public browser.
 */
export async function getPublicHistoricalDocumentReaderManifest(
  expected: HistoricalDocumentReaderIdentity,
): Promise<HistoricalDocumentReaderManifest> {
  validateIdentity(expected);

  const path = createHistoricalDocumentReaderManifestPath(
    expected.documentId,
  );

  const { data, error } = await publicSupabase.storage
    .from(HISTORICAL_DOCUMENTS_BUCKET)
    .download(path);

  if (error || !data) {
    throw new Error(
      `Could not load the public History reader manifest: ${
        error ? formatStorageReadError(error) : 'Storage returned no manifest.'
      }`,
    );
  }

  if (
    data.size <= 0
    || data.size > MAX_MANIFEST_SIZE_BYTES
    || (data.type && data.type !== 'application/json')
  ) {
    throw new Error('The public History reader manifest has an invalid format.');
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(await data.text()) as unknown;
  } catch {
    throw new Error('The public History reader manifest is not valid JSON.');
  }

  return validateHistoricalDocumentReaderManifest(parsed, expected);
}

/**
 * Downloads one public page as a Blob.
 * The manifest is revalidated before its Storage path is used.
 */
export async function getPublicHistoricalDocumentReaderPage(
  expected: HistoricalDocumentReaderIdentity,
  manifestValue: unknown,
  pageNumber: number,
): Promise<Blob> {
  const manifest = validateHistoricalDocumentReaderManifest(
    manifestValue,
    expected,
  );

  if (
    !Number.isInteger(pageNumber)
    || pageNumber < 1
    || pageNumber > manifest.totalPages
  ) {
    throw new Error('The requested History reader page does not exist.');
  }

  const page = manifest.pages[pageNumber - 1];

  const { data, error } = await publicSupabase.storage
    .from(HISTORICAL_DOCUMENTS_BUCKET)
    .download(page.path);

  if (error || !data) {
    throw new Error(
      `Could not load History reader page ${pageNumber}: ${
        error ? formatStorageReadError(error) : 'Storage returned no page image.'
      }`,
    );
  }

  if (
    data.type !== 'image/webp'
    || data.size !== page.sizeBytes
    || data.size <= 0
    || data.size > MAX_PAGE_IMAGE_SIZE_BYTES
  ) {
    throw new Error(
      `History reader page ${pageNumber} failed its file verification.`,
    );
  }

  return data;
}