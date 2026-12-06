import {
  HISTORICAL_DOCUMENTS_BUCKET,
  HISTORICAL_DOCUMENT_PUBLIC_PATH_PREFIX,
  HISTORICAL_DOCUMENT_SERIES,
  type HistoricalDocumentSeriesKey,
} from '@/data/historicalDocuments';

import { publicSupabase } from '@/lib/publicSupabase';
import { supabase } from '@/lib/supabase';

const MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024;
const SIGNED_URL_LIFETIME_SECONDS = 5 * 60;

const HISTORICAL_PDF_PATH_PATTERN =
  /^historical-documents\/public\/(usc-alpha-history|akrho-cebu-history)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/i;

export type HistoricalDocumentAccess = 'public' | 'admin';

function validatePdfFile(file: File): void {
  if (typeof File === 'undefined' || !(file instanceof File)) {
    throw new Error('Please choose a valid PDF file.');
  }

  if (file.type !== 'application/pdf') {
    throw new Error('Please choose a PDF document.');
  }

  if (!file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('The selected file must have a .pdf extension.');
  }

  if (file.size <= 0 || file.size > MAX_PDF_SIZE_BYTES) {
    throw new Error('Please choose a PDF no larger than 50 MB.');
  }
}

function validateHistoricalPdfPath(storagePath: string): void {
  if (
    !storagePath.startsWith(HISTORICAL_DOCUMENT_PUBLIC_PATH_PREFIX)
    || !HISTORICAL_PDF_PATH_PATTERN.test(storagePath)
  ) {
    throw new Error('The Historical Document PDF storage path is invalid.');
  }
}

export function createHistoricalDocumentPdfPath(
  seriesKey: HistoricalDocumentSeriesKey,
  file: File,
): string {
  validatePdfFile(file);

  const seriesExists = HISTORICAL_DOCUMENT_SERIES.some(
    (series) => series.seriesKey === seriesKey,
  );

  if (!seriesExists) {
    throw new Error('The Historical Document series is not recognized.');
  }

  return `${HISTORICAL_DOCUMENT_PUBLIC_PATH_PREFIX}${seriesKey}/${crypto.randomUUID().toLowerCase()}.pdf`;
}

/**
 * Uploads a PDF to the private Storage bucket.
 *
 * The draft and immutable Storage path reservation must already exist.
 * A failed upload leaves the draft and reservation intact for retry.
 */
export async function uploadHistoricalDocumentPdf(
  storagePath: string,
  file: File,
): Promise<void> {
  validateHistoricalPdfPath(storagePath);
  validatePdfFile(file);

  // Confirm the file has a PDF header before uploading.
  const header = await file.slice(0, 1024).text();

  if (!header.includes('%PDF-')) {
    throw new Error('The selected file does not have a valid PDF header.');
  }

  const { error } = await supabase.storage
    .from(HISTORICAL_DOCUMENTS_BUCKET)
    .upload(storagePath, file, {
      cacheControl: '300',
      contentType: 'application/pdf',
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Could not upload the Historical Document PDF: ${error.message}`,
    );
  }
}

/**
 * Downloads an existing original PDF for Admin #1 reader generation.
 *
 * Uses the authenticated client directly and never creates or exposes
 * a signed URL. The returned File is validated before rendering.
 */
export async function downloadHistoricalDocumentPdf(
  storagePath: string,
): Promise<File> {
  validateHistoricalPdfPath(storagePath);

  const { data: isAdmin1, error: authorizationError } = await supabase.rpc(
    'is_current_user_admin_1',
  );

  if (authorizationError || isAdmin1 !== true) {
    throw new Error(
      'Only an active Admin #1 account can generate a History reading copy.',
    );
  }

  const { data, error } = await supabase.storage
    .from(HISTORICAL_DOCUMENTS_BUCKET)
    .download(storagePath);

  if (error || !data) {
    throw new Error(
      `Could not download the original Historical Document PDF: ${
        error?.message ?? 'Storage returned no file.'
      }`,
    );
  }

  if (!(data instanceof Blob)) {
    throw new Error('Storage did not return a valid PDF file.');
  }

  if (data.size <= 0 || data.size > MAX_PDF_SIZE_BYTES) {
    throw new Error('The original PDF is empty or exceeds the 50 MB limit.');
  }

  if (data.type !== 'application/pdf') {
    throw new Error('The original Storage object is not an application/pdf file.');
  }

  const header = await data.slice(0, 1024).text();

  if (!header.includes('%PDF-')) {
    throw new Error('The downloaded file does not have a valid PDF header.');
  }

  const fileName = storagePath.slice(storagePath.lastIndexOf('/') + 1);

  return new File([data], fileName, {
    type: 'application/pdf',
  });
}

/**
 * Creates a short-lived signed URL.
 *
 * Public access uses the anonymous client and existing public Storage RLS.
 * Administrative access uses the authenticated client and existing admin RLS.
 */
export async function getHistoricalDocumentSignedUrl(
  storagePath: string,
  access: HistoricalDocumentAccess,
): Promise<string> {
  validateHistoricalPdfPath(storagePath);

  const storageClient = access === 'public'
    ? publicSupabase
    : supabase;

  const { data, error } = await storageClient.storage
    .from(HISTORICAL_DOCUMENTS_BUCKET)
    .createSignedUrl(
      storagePath,
      SIGNED_URL_LIFETIME_SECONDS,
    );

  if (error) {
    throw new Error(
      `Could not create a secure Historical Document URL: ${error.message}`,
    );
  }

  if (!data?.signedUrl) {
    throw new Error(
      'Storage did not return a valid Historical Document URL.',
    );
  }

  return data.signedUrl;
}