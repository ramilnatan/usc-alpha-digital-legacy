import type {
  FoundationDocumentRecord,
  FoundationSourceExtension,
} from '@/data/foundation';

import {
  renderFoundationDocument,
  type FoundationDocumentRenderDiagnosticStage,
} from '@/lib/foundationDocumentPageRenderer';

import {
  downloadFoundationOriginalFile,
} from '@/lib/foundationStorage';

import {
  validateFoundationReaderPageInput,
} from '@/lib/foundationReaderStorage';

export type FoundationDocumentReaderPreflightStage =
  | 'downloading-original'
  | FoundationDocumentRenderDiagnosticStage
  | 'validating-reader-page'
  | 'complete';

export interface FoundationDocumentReaderPreflightPage {
  pageNumber: number;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
}

export interface FoundationDocumentReaderPreflightResult {
  documentId: string;
  versionId: string;
  sourceFileName: string;
  sourceMimeType: string;
  sourceSizeBytes: number;
  totalPages: number;
  pages: FoundationDocumentReaderPreflightPage[];
}

export interface FoundationDocumentReaderPreflightOptions {
  document: FoundationDocumentRecord;
  versionId: string;
  sourceExtension: FoundationSourceExtension;
  onStage?: (stage: FoundationDocumentReaderPreflightStage) => void;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }

  return 'Unknown diagnostic error.';
}

export class FoundationDocumentReaderPreflightError extends Error {
  readonly stage: FoundationDocumentReaderPreflightStage;
  readonly originalError: unknown;

  constructor(
    stage: FoundationDocumentReaderPreflightStage,
    originalError: unknown,
  ) {
    super(
      `Foundation reader preflight failed during ${stage}: `
      + getErrorMessage(originalError),
    );

    this.name = 'FoundationDocumentReaderPreflightError';
    this.stage = stage;
    this.originalError = originalError;
  }
}

/**
 * Downloads and tests an existing private original without writing to
 * Storage or creating, inserting, or promoting any document version.
 */
export async function runFoundationDocumentReaderPreflight(
  options: FoundationDocumentReaderPreflightOptions,
): Promise<FoundationDocumentReaderPreflightResult> {
  const { document, versionId, sourceExtension, onStage } = options;

  let stage: FoundationDocumentReaderPreflightStage =
    'downloading-original';

  const reportStage = (
    nextStage: FoundationDocumentReaderPreflightStage,
  ): void => {
    stage = nextStage;
    onStage?.(nextStage);
  };

  const pages: FoundationDocumentReaderPreflightPage[] = [];

  try {
    reportStage('downloading-original');

    const sourceFile = await downloadFoundationOriginalFile(
      document.id,
      versionId,
      sourceExtension,
    );

    const renderResult = await renderFoundationDocument(sourceFile, {
      documentKind: document.document_kind,
      documentTitle: document.title,

      onDiagnosticStage: (
        renderStage: FoundationDocumentRenderDiagnosticStage,
      ) => {
        reportStage(renderStage);
      },

      onPageRendered: async (page) => {
        reportStage('validating-reader-page');

        await validateFoundationReaderPageInput({
          pageNumber: page.pageNumber,
          width: page.width,
          height: page.height,
          blob: page.blob,
        });

        pages.push({
          pageNumber: page.pageNumber,
          width: page.width,
          height: page.height,
          sizeBytes: page.blob.size,
          mimeType: page.blob.type,
        });
      },
    });

    reportStage('validating-reader-page');

    if (
      renderResult.totalPages < 1
      || renderResult.pagesRendered !== renderResult.totalPages
      || pages.length !== renderResult.totalPages
    ) {
      throw new Error(
        'The preflight did not receive every rendered and validated reader page.',
      );
    }

    const pagesAreSequential = pages.every(
      (page, index) => page.pageNumber === index + 1,
    );

    if (!pagesAreSequential) {
      throw new Error(
        'The preflight received reader pages that were not sequential.',
      );
    }

    reportStage('complete');

    return {
      documentId: document.id,
      versionId,
      sourceFileName: sourceFile.name,
      sourceMimeType: sourceFile.type,
      sourceSizeBytes: sourceFile.size,
      totalPages: renderResult.totalPages,
      pages,
    };
  } catch (error) {
    if (error instanceof FoundationDocumentReaderPreflightError) {
      throw error;
    }

    throw new FoundationDocumentReaderPreflightError(stage, error);
  }
}