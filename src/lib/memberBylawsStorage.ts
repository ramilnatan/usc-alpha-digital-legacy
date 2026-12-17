import { HISTORICAL_DOCUMENTS_BUCKET } from '@/data/historicalDocuments';
import { supabase } from '@/lib/supabase';

const MEMBER_BYLAWS_STORAGE_PATH = 'bylaws/usc-alpha-bylaws.pdf';
const MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024;

function validatePdfFile(file: File): void {
  if (typeof File === 'undefined' || !(file instanceof File)) {
    throw new Error('Please choose a valid PDF file.');
  }

  if (!file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('The selected file must have a .pdf extension.');
  }

  if (file.type && file.type !== 'application/pdf') {
    throw new Error('Please choose a PDF document.');
  }

  if (file.size <= 0 || file.size > MAX_PDF_SIZE_BYTES) {
    throw new Error('Please choose a PDF no larger than 50 MB.');
  }
}

async function validatePdfContent(blob: Blob): Promise<void> {
  if (!(blob instanceof Blob)) {
    throw new Error('Storage did not return a valid PDF file.');
  }

  if (blob.size <= 0 || blob.size > MAX_PDF_SIZE_BYTES) {
    throw new Error('The PDF is empty or exceeds the 50 MB limit.');
  }

  if (blob.type && blob.type !== 'application/pdf') {
    throw new Error('The Storage object is not an application/pdf file.');
  }

  const header = await blob.slice(0, 1024).text();

  if (!header.includes('%PDF-')) {
    throw new Error('The selected or stored file does not have a valid PDF header.');
  }
}

export async function downloadMemberBylawsPdf(): Promise<Blob> {
  const { data, error } = await supabase.storage
    .from(HISTORICAL_DOCUMENTS_BUCKET)
    .download(MEMBER_BYLAWS_STORAGE_PATH);

  if (error || !data) {
    throw new Error(
      `Could not load the USC Alpha By-Laws PDF: ${
        error?.message ?? 'Storage returned no file.'
      }`,
    );
  }

  await validatePdfContent(data);

  return data;
}

export async function uploadMemberBylawsPdf(file: File): Promise<void> {
  validatePdfFile(file);
  await validatePdfContent(file);

  const { error } = await supabase.storage
    .from(HISTORICAL_DOCUMENTS_BUCKET)
    .upload(MEMBER_BYLAWS_STORAGE_PATH, file, {
      cacheControl: '300',
      contentType: 'application/pdf',
      upsert: true,
    });

  if (error) {
    throw new Error(
      `Could not upload the USC Alpha By-Laws PDF: ${error.message}`,
    );
  }
}