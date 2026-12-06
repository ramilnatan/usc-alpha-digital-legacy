import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentLoadingTask,
  type PDFPageProxy,
  type RenderTask,
} from 'pdfjs-dist';

import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024;
const MAX_PDF_PAGE_COUNT = 600;

const MAX_RENDER_WIDTH = 1800;
const MAX_RENDER_HEIGHT = 2400;
const MAX_RENDER_PIXELS = 4_000_000;
const MAX_RENDER_SCALE = 2;

const FOOTER_HEIGHT = 58;
const WEBP_QUALITY = 0.86;
const MAX_PAGE_IMAGE_SIZE_BYTES = 15 * 1024 * 1024;

export interface HistoricalDocumentRenderedPage {
  pageNumber: number;
  totalPages: number;
  width: number;
  height: number;
  blob: Blob;
}

export interface HistoricalDocumentRenderProgress {
  currentPage: number;
  totalPages: number;
  percentage: number;
}

export interface HistoricalDocumentRenderOptions {
  seriesTitle: string;
  signal?: AbortSignal;
  onProgress?: (progress: HistoricalDocumentRenderProgress) => void;
  onPageRendered: (
    page: HistoricalDocumentRenderedPage,
  ) => void | Promise<void>;
}

export interface HistoricalDocumentRenderResult {
  totalPages: number;
  pagesRendered: number;
}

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

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException(
      'Historical PDF rendering was cancelled.',
      'AbortError',
    );
  }
}

function createWebpBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size <= 0) {
          reject(new Error('Could not create the Historical Document page image.'));
          return;
        }

        if (blob.type !== 'image/webp') {
          reject(new Error('This browser does not support WebP image conversion.'));
          return;
        }

        if (blob.size > MAX_PAGE_IMAGE_SIZE_BYTES) {
          reject(new Error('A rendered page exceeds the 15 MB image limit.'));
          return;
        }

        resolve(blob);
      },
      'image/webp',
      WEBP_QUALITY,
    );
  });
}

function drawArchiveFooter(
  context: CanvasRenderingContext2D,
  width: number,
  pageTop: number,
  pageNumber: number,
  totalPages: number,
  seriesTitle: string,
): void {
  const footerTop = pageTop;
  const footerCenter = footerTop + FOOTER_HEIGHT / 2;
  const horizontalPadding = Math.min(
    34,
    Math.max(16, Math.round(width * 0.02)),
  );

  context.save();

  context.fillStyle = '#f3f5f2';
  context.fillRect(0, footerTop, width, FOOTER_HEIGHT);

  context.fillStyle = 'rgba(8, 63, 43, 0.15)';
  context.fillRect(0, footerTop, width, 1);

  const fontSize = Math.min(18, Math.max(11, Math.round(width / 95)));

  context.font = `600 ${fontSize}px Arial, sans-serif`;
  context.textBaseline = 'middle';
  context.fillStyle = '#476357';

  const pageLabel = `PAGE ${pageNumber} / ${totalPages}`;
  const pageLabelWidth = context.measureText(pageLabel).width;

  const label = `${seriesTitle.trim()} · DIGITAL HISTORY ARCHIVE`;
  const availableLabelWidth = Math.max(
    80,
    width - horizontalPadding * 2 - pageLabelWidth - 24,
  );

  context.textAlign = 'left';
  context.fillText(
    label,
    horizontalPadding,
    footerCenter,
    availableLabelWidth,
  );

  context.textAlign = 'right';
  context.fillText(
    pageLabel,
    width - horizontalPadding,
    footerCenter,
  );

  context.restore();
}

export async function renderHistoricalDocumentPdf(
  file: File,
  options: HistoricalDocumentRenderOptions,
): Promise<HistoricalDocumentRenderResult> {
  validatePdfFile(file);

  if (!options.seriesTitle.trim() || options.seriesTitle.trim().length > 80) {
    throw new Error('A valid Historical Document series title is required.');
  }

  if (typeof options.onPageRendered !== 'function') {
    throw new Error('A page-rendered callback is required.');
  }

  throwIfAborted(options.signal);

  const header = await file.slice(0, 1024).text();

  if (!header.includes('%PDF-')) {
    throw new Error('The selected file does not have a valid PDF header.');
  }

  throwIfAborted(options.signal);

  const pdfData = new Uint8Array(await file.arrayBuffer());

  throwIfAborted(options.signal);

  let loadingTask: PDFDocumentLoadingTask | null = null;
  let loadingTaskDestroyPromise: Promise<void> | null = null;
  let activePage: PDFPageProxy | null = null;
  let activeRenderTask: RenderTask | null = null;
  let canvas: HTMLCanvasElement | null = null;

  const destroyLoadingTask = (): Promise<void> => {
    if (!loadingTask) {
      return Promise.resolve();
    }

    if (!loadingTaskDestroyPromise) {
      loadingTaskDestroyPromise = loadingTask.destroy();
    }

    return loadingTaskDestroyPromise;
  };

  const abortHandler = (): void => {
    activeRenderTask?.cancel();

    void destroyLoadingTask().catch(() => {
      // The shared cleanup promise is also awaited in finally.
    });
  };

  options.signal?.addEventListener('abort', abortHandler);

  try {
    loadingTask = getDocument({
      data: pdfData,
      stopAtErrors: true,
      maxImageSize: MAX_RENDER_PIXELS,
      canvasMaxAreaInBytes: 32 * 1024 * 1024,
      useSystemFonts: true,
    });

    const pdf = await loadingTask.promise.catch((error: unknown) => {
      throwIfAborted(options.signal);
      throw error;
    });

    throwIfAborted(options.signal);

    const totalPages = pdf.numPages;

    if (!Number.isInteger(totalPages) || totalPages < 1) {
      throw new Error('The PDF does not contain any readable pages.');
    }

    if (totalPages > MAX_PDF_PAGE_COUNT) {
      throw new Error(
        `The PDF exceeds the ${MAX_PDF_PAGE_COUNT}-page conversion limit.`,
      );
    }

    let pagesRendered = 0;

    options.onProgress?.({
      currentPage: 0,
      totalPages,
      percentage: 0,
    });

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
      throwIfAborted(options.signal);

      try {
        activePage = await pdf.getPage(pageNumber);
      } catch (error) {
        throwIfAborted(options.signal);
        throw error;
      }

      throwIfAborted(options.signal);

      const originalViewport = activePage.getViewport({ scale: 1 });

      const scale = Math.min(
        MAX_RENDER_SCALE,
        MAX_RENDER_WIDTH / originalViewport.width,
        MAX_RENDER_HEIGHT / originalViewport.height,
        Math.sqrt(
          MAX_RENDER_PIXELS /
            (originalViewport.width * originalViewport.height),
        ),
      );

      if (!Number.isFinite(scale) || scale <= 0) {
        throw new Error(`Page ${pageNumber} has invalid dimensions.`);
      }

      const viewport = activePage.getViewport({ scale });

      const width = Math.max(1, Math.ceil(viewport.width));
      const pageHeight = Math.max(1, Math.ceil(viewport.height));
      const height = pageHeight + FOOTER_HEIGHT;

      canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext('2d', { alpha: false });

      if (!context) {
        throw new Error('The browser could not create a canvas rendering context.');
      }

      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, width, height);

      activeRenderTask = activePage.render({
        canvas,
        viewport,
        background: '#ffffff',
      });

      try {
        await activeRenderTask.promise;
      } catch (error) {
        throwIfAborted(options.signal);
        throw error;
      } finally {
        activeRenderTask = null;
      }

      throwIfAborted(options.signal);

      drawArchiveFooter(
        context,
        width,
        pageHeight,
        pageNumber,
        totalPages,
        options.seriesTitle,
      );

      let blob: Blob;

      try {
        blob = await createWebpBlob(canvas);
      } catch (error) {
        throwIfAborted(options.signal);
        throw error;
      }

      throwIfAborted(options.signal);

      try {
        await options.onPageRendered({
          pageNumber,
          totalPages,
          width,
          height,
          blob,
        });
      } catch (error) {
        throwIfAborted(options.signal);
        throw error;
      }

      throwIfAborted(options.signal);

      pagesRendered += 1;

      options.onProgress?.({
        currentPage: pageNumber,
        totalPages,
        percentage: Math.round((pageNumber / totalPages) * 100),
      });

      throwIfAborted(options.signal);

      activePage.cleanup();
      activePage = null;

      canvas.width = 0;
      canvas.height = 0;
      canvas = null;
    }

    return {
      totalPages,
      pagesRendered,
    };
  } finally {
    options.signal?.removeEventListener('abort', abortHandler);

    activeRenderTask?.cancel();

    try {
      activePage?.cleanup();
    } catch {
      // Continue resource cleanup even if page cleanup fails.
    }

    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }

    try {
      await destroyLoadingTask();
    } catch {
      // Preserve the original rendering or upload error.
    }
  }
}