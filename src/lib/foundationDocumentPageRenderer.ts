import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentLoadingTask,
  type PDFPageProxy,
  type RenderTask,
} from 'pdfjs-dist';

import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

import {
  FOUNDATION_DOCUMENT_KINDS,
  FOUNDATION_MAX_READER_PAGE_COUNT,
  FOUNDATION_MAX_READER_PAGE_HEIGHT,
  FOUNDATION_MAX_READER_PAGE_IMAGE_SIZE_BYTES,
  FOUNDATION_MAX_READER_PAGE_WIDTH,
  FOUNDATION_MAX_SOURCE_FILE_SIZE_BYTES,
  type FoundationDocumentKind,
  type FoundationSourceExtension,
  type FoundationSourceMimeType,
} from '@/data/foundation';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MAX_RENDER_WIDTH = FOUNDATION_MAX_READER_PAGE_WIDTH;
const FOOTER_HEIGHT = 58;
const MAX_RENDER_CONTENT_HEIGHT =
  FOUNDATION_MAX_READER_PAGE_HEIGHT - FOOTER_HEIGHT;
const MAX_RENDER_PIXELS = 4_000_000;
const MAX_RENDER_SCALE = 2;
const WEBP_QUALITY = 0.86;

const SOURCE_MIME_BY_EXTENSION: Record<
  FoundationSourceExtension,
  FoundationSourceMimeType
> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export interface FoundationDocumentRenderedPage {
  pageNumber: number;
  totalPages: number;
  width: number;
  height: number;
  blob: Blob;
}

export interface FoundationDocumentRenderProgress {
  currentPage: number;
  totalPages: number;
  percentage: number;
}

export type FoundationDocumentRenderDiagnosticStage =
  | 'validating-render-options'
  | 'validating-source-file'
  | 'validating-source-signature'
  | 'decoding-image'
  | 'calculating-image-canvas'
  | 'drawing-image'
  | 'drawing-footer'
  | 'encoding-webp'
  | 'emitting-rendered-page';

export interface FoundationDocumentRenderOptions {
  documentKind: FoundationDocumentKind;
  documentTitle: string;
  signal?: AbortSignal;
  onProgress?: (progress: FoundationDocumentRenderProgress) => void;
  onDiagnosticStage?: (
    stage: FoundationDocumentRenderDiagnosticStage,
  ) => void;
  onPageRendered: (
    page: FoundationDocumentRenderedPage,
  ) => void | Promise<void>;
}

export interface FoundationDocumentRenderResult {
  totalPages: number;
  pagesRendered: number;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException(
      'Foundation document rendering was cancelled.',
      'AbortError',
    );
  }
}

function validateRenderOptions(
  options: FoundationDocumentRenderOptions,
): void {
  if (!FOUNDATION_DOCUMENT_KINDS.includes(options.documentKind)) {
    throw new Error('The Foundation document kind is invalid.');
  }

  if (
    typeof options.documentTitle !== 'string'
    || !options.documentTitle.trim()
    || options.documentTitle.trim().length > 255
  ) {
    throw new Error('A valid Foundation document title is required.');
  }

  if (typeof options.onPageRendered !== 'function') {
    throw new Error('A Foundation page-rendered callback is required.');
  }
}

function validateSourceFile(file: File): FoundationSourceMimeType {
  if (typeof File === 'undefined' || !(file instanceof File)) {
    throw new Error('Please provide a valid Foundation original file.');
  }

  if (
    file.size <= 0
    || file.size > FOUNDATION_MAX_SOURCE_FILE_SIZE_BYTES
  ) {
    throw new Error(
      'The Foundation original file is empty or exceeds the 50 MB limit.',
    );
  }

  const extensionText = file.name
    .slice(file.name.lastIndexOf('.') + 1)
    .toLowerCase();

  if (!Object.prototype.hasOwnProperty.call(
    SOURCE_MIME_BY_EXTENSION,
    extensionText,
  )) {
    throw new Error(
      'The Foundation source must be PDF, JPG, JPEG, PNG or WebP.',
    );
  }

  const extension = extensionText as FoundationSourceExtension;
  const expectedMimeType = SOURCE_MIME_BY_EXTENSION[extension];

  if (file.type !== expectedMimeType) {
    throw new Error(
      'The Foundation original file MIME type and extension do not match.',
    );
  }

  return expectedMimeType;
}

async function validateSourceSignature(
  file: File,
  mimeType: FoundationSourceMimeType,
): Promise<void> {
  if (mimeType === 'application/pdf') {
    const header = await file.slice(0, 1024).text();

    if (!header.includes('%PDF-')) {
      throw new Error('The Foundation original does not have a valid PDF header.');
    }

    return;
  }

  const bytes = new Uint8Array(
    await file.slice(0, 16).arrayBuffer(),
  );

  let validSignature = false;

  if (mimeType === 'image/jpeg') {
    validSignature =
      bytes.length >= 3
      && bytes[0] === 0xff
      && bytes[1] === 0xd8
      && bytes[2] === 0xff;
  } else if (mimeType === 'image/png') {
    validSignature =
      bytes.length >= 8
      && bytes[0] === 0x89
      && bytes[1] === 0x50
      && bytes[2] === 0x4e
      && bytes[3] === 0x47
      && bytes[4] === 0x0d
      && bytes[5] === 0x0a
      && bytes[6] === 0x1a
      && bytes[7] === 0x0a;
  } else if (mimeType === 'image/webp') {
    validSignature =
      bytes.length >= 12
      && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
      && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  }

  if (!validSignature) {
    throw new Error(
      'The Foundation original image content does not match its declared file type.',
    );
  }
}

function calculateRenderScale(
  sourceWidth: number,
  sourceHeight: number,
  allowUpscaling: boolean,
): number {
  if (
    !Number.isFinite(sourceWidth)
    || !Number.isFinite(sourceHeight)
    || sourceWidth <= 0
    || sourceHeight <= 0
  ) {
    throw new Error('The Foundation source has invalid image dimensions.');
  }

  const pixelCount = sourceWidth * sourceHeight;

  const maximumScale = Math.min(
    allowUpscaling ? MAX_RENDER_SCALE : 1,
    MAX_RENDER_WIDTH / sourceWidth,
    MAX_RENDER_CONTENT_HEIGHT / sourceHeight,
    Math.sqrt(MAX_RENDER_PIXELS / pixelCount),
  );

  if (!Number.isFinite(maximumScale) || maximumScale <= 0) {
    throw new Error('The Foundation source cannot be safely rendered.');
  }

  // Evaluate the actual rounded canvas dimensions, not only the
  // floating-point dimensions used to calculate the initial scale.
  const fitsCanvasLimits = (scale: number): boolean => {
    const width = Math.max(1, Math.ceil(sourceWidth * scale));
    const contentHeight = Math.max(1, Math.ceil(sourceHeight * scale));

    return (
      width <= MAX_RENDER_WIDTH
      && contentHeight <= MAX_RENDER_CONTENT_HEIGHT
      && width * contentHeight <= MAX_RENDER_PIXELS
    );
  };

  // Preserve the original scale whenever its rounded dimensions are safe.
  if (fitsCanvasLimits(maximumScale)) {
    return maximumScale;
  }

  // Find the largest scale whose rounded canvas remains within every limit.
  let safeScale = 0;
  let unsafeScale = maximumScale;

  for (let iteration = 0; iteration < 64; iteration += 1) {
    const candidateScale = (safeScale + unsafeScale) / 2;

    if (fitsCanvasLimits(candidateScale)) {
      safeScale = candidateScale;
    } else {
      unsafeScale = candidateScale;
    }
  }

  if (!Number.isFinite(safeScale) || safeScale <= 0) {
    throw new Error('The Foundation source cannot be safely rendered.');
  }

  return safeScale;
}
interface FoundationRenderCanvas {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  width: number;
  contentHeight: number;
  height: number;
}

function createRenderCanvasAtDimensions(
  renderedWidth: number,
  renderedHeight: number,
): FoundationRenderCanvas {
  if (
    !Number.isFinite(renderedWidth)
    || !Number.isFinite(renderedHeight)
    || renderedWidth <= 0
    || renderedHeight <= 0
  ) {
    throw new Error('The Foundation rendered dimensions are invalid.');
  }

  const width = Math.max(1, Math.ceil(renderedWidth));
  const contentHeight = Math.max(1, Math.ceil(renderedHeight));
  const height = contentHeight + FOOTER_HEIGHT;

  const pixelCount = width * contentHeight;
  const widthExceeded = width > MAX_RENDER_WIDTH;
  const heightExceeded = height > FOUNDATION_MAX_READER_PAGE_HEIGHT;
  const pixelLimitExceeded = pixelCount > MAX_RENDER_PIXELS;

  if (widthExceeded || heightExceeded || pixelLimitExceeded) {
    throw new Error(
      'The rendered Foundation page exceeds its dimension limits. '
      + `Floating dimensions: ${renderedWidth.toFixed(4)} × ${renderedHeight.toFixed(4)}. `
      + `Rounded dimensions: ${width} × ${height}. `
      + `Content pixels: ${pixelCount.toLocaleString()}. `
      + `Limits: width ${MAX_RENDER_WIDTH}, height ${FOUNDATION_MAX_READER_PAGE_HEIGHT}, `
      + `pixels ${MAX_RENDER_PIXELS.toLocaleString()}. `
      + `Exceeded: width=${widthExceeded}, height=${heightExceeded}, pixels=${pixelLimitExceeded}.`,
    );
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d', { alpha: false });

  if (!context) {
    canvas.width = 0;
    canvas.height = 0;

    throw new Error(
      'The browser could not create a Foundation rendering canvas.',
    );
  }

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);

  return {
    canvas,
    context,
    width,
    contentHeight,
    height,
  };
}

function createRenderCanvas(
  sourceWidth: number,
  sourceHeight: number,
): FoundationRenderCanvas {
  const scale = calculateRenderScale(
    sourceWidth,
    sourceHeight,
    true,
  );

  return createRenderCanvasAtDimensions(
    sourceWidth * scale,
    sourceHeight * scale,
  );
}
function createWebpBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size <= 0) {
          reject(
            new Error('Could not create the Foundation reader page image.'),
          );
          return;
        }

        if (blob.type !== 'image/webp') {
          reject(
            new Error('This browser does not support WebP image conversion.'),
          );
          return;
        }

        if (blob.size > FOUNDATION_MAX_READER_PAGE_IMAGE_SIZE_BYTES) {
          reject(
            new Error('A Foundation rendered page exceeds the 15 MB limit.'),
          );
          return;
        }

        resolve(blob);
      },
      'image/webp',
      WEBP_QUALITY,
    );
  });
}

function drawFoundationFooter(
  context: CanvasRenderingContext2D,
  width: number,
  pageTop: number,
  pageNumber: number,
  totalPages: number,
  documentTitle: string,
): void {
  const footerCenter = pageTop + FOOTER_HEIGHT / 2;
  const horizontalPadding = Math.min(
    34,
    Math.max(16, Math.round(width * 0.02)),
  );

  context.save();

  context.fillStyle = '#f3f5f2';
  context.fillRect(0, pageTop, width, FOOTER_HEIGHT);

  context.fillStyle = 'rgba(8, 63, 43, 0.15)';
  context.fillRect(0, pageTop, width, 1);

  const fontSize = Math.min(18, Math.max(11, Math.round(width / 95)));

  context.font = `600 ${fontSize}px Arial, sans-serif`;
  context.textBaseline = 'middle';
  context.fillStyle = '#476357';

  const pageLabel = `PAGE ${pageNumber} / ${totalPages}`;
  const pageLabelWidth = context.measureText(pageLabel).width;

  const label =
    `USC ALPHA SKEPTRON FOUNDATION · ${documentTitle.trim()}`;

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

async function emitRenderedPage(
  input: {
    canvas: HTMLCanvasElement;
    context: CanvasRenderingContext2D;
    width: number;
    contentHeight: number;
    height: number;
    pageNumber: number;
    totalPages: number;
  },
  options: FoundationDocumentRenderOptions,
): Promise<void> {
  throwIfAborted(options.signal);

  options.onDiagnosticStage?.('drawing-footer');

  drawFoundationFooter(
    input.context,
    input.width,
    input.contentHeight,
    input.pageNumber,
    input.totalPages,
    options.documentTitle,
  );

  let blob: Blob;

  try {
    options.onDiagnosticStage?.('encoding-webp');
    blob = await createWebpBlob(input.canvas);
  } catch (error) {
    throwIfAborted(options.signal);
    throw error;
  }

  throwIfAborted(options.signal);

  options.onDiagnosticStage?.('emitting-rendered-page');

  await options.onPageRendered({
    pageNumber: input.pageNumber,
    totalPages: input.totalPages,
    width: input.width,
    height: input.height,
    blob,
  });

  throwIfAborted(options.signal);
}

async function renderFoundationImage(
  file: File,
  options: FoundationDocumentRenderOptions,
): Promise<FoundationDocumentRenderResult> {
  throwIfAborted(options.signal);

  let bitmap: ImageBitmap | null = null;
  let canvas: HTMLCanvasElement | null = null;

  try {
    options.onDiagnosticStage?.('decoding-image');
    bitmap = await createImageBitmap(file);

    throwIfAborted(options.signal);

    options.onDiagnosticStage?.('calculating-image-canvas');

    const dimensions = createRenderCanvas(
      bitmap.width,
      bitmap.height,
    );

    canvas = dimensions.canvas;

    const {
      context,
      width,
      contentHeight,
    } = dimensions;

    options.onDiagnosticStage?.('drawing-image');

    context.drawImage(
      bitmap,
      0,
      0,
      width,
      contentHeight,
    );

    options.onProgress?.({
      currentPage: 0,
      totalPages: 1,
      percentage: 0,
    });

    await emitRenderedPage(
      {
        ...dimensions,
        pageNumber: 1,
        totalPages: 1,
      },
      options,
    );

    options.onProgress?.({
      currentPage: 1,
      totalPages: 1,
      percentage: 100,
    });

    return {
      totalPages: 1,
      pagesRendered: 1,
    };
  } finally {
    bitmap?.close();

    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

async function renderFoundationPdf(
  file: File,
  options: FoundationDocumentRenderOptions,
): Promise<FoundationDocumentRenderResult> {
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
    throwIfAborted(options.signal);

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

    const sourcePageCount = pdf.numPages;

    if (
      !Number.isInteger(sourcePageCount)
      || sourcePageCount < 1
    ) {
      throw new Error('The Foundation PDF does not contain readable pages.');
    }

    if (sourcePageCount > FOUNDATION_MAX_READER_PAGE_COUNT) {
      throw new Error(
        `The Foundation PDF exceeds the ${FOUNDATION_MAX_READER_PAGE_COUNT}-page limit.`,
      );
    }

    const totalPages =
      options.documentKind === 'OPERATIONS_MANUAL_COVER'
        ? 1
        : sourcePageCount;

    let pagesRendered = 0;

    options.onProgress?.({
      currentPage: 0,
      totalPages,
      percentage: 0,
    });

    for (
      let pageNumber = 1;
      pageNumber <= totalPages;
      pageNumber += 1
    ) {
      throwIfAborted(options.signal);

      try {
        activePage = await pdf.getPage(pageNumber);
      } catch (error) {
        throwIfAborted(options.signal);
        throw error;
      }

      throwIfAborted(options.signal);

      const originalViewport = activePage.getViewport({ scale: 1 });

      const scale = calculateRenderScale(
        originalViewport.width,
        originalViewport.height,
        true,
      );

      const viewport = activePage.getViewport({ scale });

      const dimensions = createRenderCanvasAtDimensions(
        viewport.width,
        viewport.height,
      );

      canvas = dimensions.canvas;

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

      await emitRenderedPage(
        {
          ...dimensions,
          pageNumber,
          totalPages,
        },
        options,
      );

      throwIfAborted(options.signal);

      pagesRendered += 1;

      options.onProgress?.({
        currentPage: pageNumber,
        totalPages,
        percentage: Math.round((pageNumber / totalPages) * 100),
      });

      throwIfAborted(options.signal);

      try {
        activePage.cleanup();
      } finally {
        activePage = null;
      }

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

/**
 * Converts one Foundation PDF or image original into sequential WebP pages.
 *
 * Operations Manual PDFs are deliberately restricted to source page 1.
 * The reader receives a single cover-page image and no inner pages.
 */
export async function renderFoundationDocument(
  file: File,
  options: FoundationDocumentRenderOptions,
): Promise<FoundationDocumentRenderResult> {
  options.onDiagnosticStage?.('validating-render-options');
  validateRenderOptions(options);

  throwIfAborted(options.signal);

  options.onDiagnosticStage?.('validating-source-file');
  const mimeType = validateSourceFile(file);

  options.onDiagnosticStage?.('validating-source-signature');
  await validateSourceSignature(file, mimeType);

  throwIfAborted(options.signal);

  if (mimeType === 'application/pdf') {
    return renderFoundationPdf(file, options);
  }

  return renderFoundationImage(file, options);
}
