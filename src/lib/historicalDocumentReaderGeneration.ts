import type {
  HistoricalDocument,
  HistoricalDocumentSeries,
} from '@/data/historicalDocuments';

import {
  downloadHistoricalDocumentPdf,
} from '@/lib/historicalDocumentStorage';

import {
  renderHistoricalDocumentPdf,
  type HistoricalDocumentRenderProgress,
} from '@/lib/historicalDocumentPageRenderer';

import {
  createHistoricalDocumentReaderGenerationId,
  createHistoricalDocumentReaderManifest,
  uploadHistoricalDocumentReaderManifest,
  uploadHistoricalDocumentReaderPage,
  type HistoricalDocumentReaderManifestPage,
} from '@/lib/historicalDocumentReaderStorage';

export type HistoricalDocumentReaderGenerationStage =
  | 'downloading'
  | 'rendering'
  | 'uploading'
  | 'publishing-manifest'
  | 'complete';

export interface HistoricalDocumentReaderGenerationProgress {
  stage: HistoricalDocumentReaderGenerationStage;
  message: string;
  currentPage: number;
  totalPages: number;
  percentage: number;
}

export interface GenerateHistoricalDocumentReaderOptions {
  document: HistoricalDocument;
  series: HistoricalDocumentSeries;
  signal?: AbortSignal;
  onProgress?: (
    progress: HistoricalDocumentReaderGenerationProgress,
  ) => void;
}

export interface HistoricalDocumentReaderGenerationResult {
  documentId: string;
  seriesKey: HistoricalDocumentSeries['series_key'];
  versionNumber: number;
  generationId: string;
  totalPages: number;
  manifestPath: string;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException(
      'Historical Document reader generation was cancelled.',
      'AbortError',
    );
  }
}

function reportProgress(
  callback: GenerateHistoricalDocumentReaderOptions['onProgress'],
  stage: HistoricalDocumentReaderGenerationStage,
  message: string,
  currentPage = 0,
  totalPages = 0,
  percentage = 0,
): void {
  callback?.({
    stage,
    message,
    currentPage,
    totalPages,
    percentage,
  });
}

/**
 * Generates a new immutable page generation and publishes its manifest
 * only after every rendered page has been uploaded and verified.
 *
 * The source PDF is downloaded through the authenticated Admin #1 helper.
 * Failed page uploads never publish a manifest. Any already-uploaded pages
 * remain isolated under their unused generation ID.
 */
export async function generateHistoricalDocumentReaderCopy(
  options: GenerateHistoricalDocumentReaderOptions,
): Promise<HistoricalDocumentReaderGenerationResult> {
  const { document, series, signal, onProgress } = options;

  if (document.document_series_id !== series.id) {
    throw new Error(
      'The Historical Document does not belong to the selected series.',
    );
  }

  if (
    !Number.isInteger(document.version_number)
    || document.version_number < 1
  ) {
    throw new Error('The Historical Document version number is invalid.');
  }

  if (!series.series_title.trim() || series.series_title.length > 80) {
    throw new Error('The Historical Document series title is invalid.');
  }

  throwIfAborted(signal);

  reportProgress(
    onProgress,
    'downloading',
    'Downloading the original PDF securely...',
  );

  const pdfFile = await downloadHistoricalDocumentPdf(document.storage_path);

  throwIfAborted(signal);

  const generationId = createHistoricalDocumentReaderGenerationId();
  const uploadedPages: HistoricalDocumentReaderManifestPage[] = [];

  const renderResult = await renderHistoricalDocumentPdf(pdfFile, {
    seriesTitle: series.series_title,
    signal,
    onProgress: (progress: HistoricalDocumentRenderProgress) => {
      if (progress.currentPage === 0) {
        reportProgress(
          onProgress,
          'rendering',
          'PDF opened. Preparing page conversion...',
          0,
          progress.totalPages,
          0,
        );
        return;
      }

      // Renderer progress follows the completed page upload and verification.
      reportProgress(
        onProgress,
        'uploading',
        `Uploaded and verified page ${progress.currentPage} of ${progress.totalPages}.`,
        progress.currentPage,
        progress.totalPages,
        progress.percentage,
      );
    },
    onPageRendered: async (page) => {
      throwIfAborted(signal);

      reportProgress(
        onProgress,
        'uploading',
        `Uploading page ${page.pageNumber} of ${page.totalPages}...`,
        page.pageNumber,
        page.totalPages,
        Math.round(((page.pageNumber - 1) / page.totalPages) * 100),
      );

      const uploadedPage = await uploadHistoricalDocumentReaderPage(
        document.id,
        generationId,
        {
          pageNumber: page.pageNumber,
          width: page.width,
          height: page.height,
          blob: page.blob,
        },
      );

      uploadedPages.push(uploadedPage);

      throwIfAborted(signal);
    },
  });

  throwIfAborted(signal);

  if (
    renderResult.totalPages < 1
    || renderResult.pagesRendered !== renderResult.totalPages
    || uploadedPages.length !== renderResult.totalPages
  ) {
    throw new Error(
      'Reader generation stopped before every PDF page was uploaded.',
    );
  }

  const pagesAreSequential = uploadedPages.every(
    (page, index) => page.pageNumber === index + 1,
  );

  if (!pagesAreSequential) {
    throw new Error(
      'The uploaded reader pages are incomplete or out of sequence.',
    );
  }

  const manifest = createHistoricalDocumentReaderManifest({
    documentId: document.id,
    seriesKey: series.series_key,
    versionNumber: document.version_number,
    generationId,
    pages: uploadedPages,
  });

  throwIfAborted(signal);

  reportProgress(
    onProgress,
    'publishing-manifest',
    'All pages are verified. Publishing the reader manifest...',
    renderResult.totalPages,
    renderResult.totalPages,
    100,
  );

  const manifestPath = await uploadHistoricalDocumentReaderManifest(manifest);

  reportProgress(
    onProgress,
    'complete',
    `Reading copy generated successfully: ${renderResult.totalPages} pages.`,
    renderResult.totalPages,
    renderResult.totalPages,
    100,
  );

  return {
    documentId: document.id,
    seriesKey: series.series_key,
    versionNumber: document.version_number,
    generationId,
    totalPages: renderResult.totalPages,
    manifestPath,
  };
}
