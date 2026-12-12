import {
  FOUNDATION_DOCUMENT_KINDS,
  FOUNDATION_SOURCE_EXTENSIONS,
  type FoundationDocumentRecord,
  type FoundationDocumentVersionRecord,
  type FoundationSourceExtension,
} from '@/data/foundation';

import {
  createFoundationDocumentVersion,
  getAdminFoundationWorkspace,
  setFoundationDocumentCurrentVersion,
} from '@/lib/foundationManagement';

import {
  createFoundationOriginalStoragePath,
  downloadFoundationOriginalFile,
  uploadFoundationOriginalFile,
} from '@/lib/foundationStorage';

import {
  renderFoundationDocument,
  type FoundationDocumentRenderProgress,
} from '@/lib/foundationDocumentPageRenderer';

import {
  createFoundationReaderGenerationId,
  createFoundationReaderManifest,
  createFoundationReaderManifestPath,
  createFoundationReaderPagePath,
  uploadFoundationReaderManifest,
  uploadFoundationReaderPage,
  type FoundationReaderManifestPage,
} from '@/lib/foundationReaderStorage';

export type FoundationDocumentReaderGenerationStage =
  | 'validating'
  | 'uploading-original'
  | 'downloading-original'
  | 'rendering'
  | 'uploading-pages'
  | 'publishing-manifest'
  | 'saving-version'
  | 'promoting-version'
  | 'complete';

export interface FoundationDocumentReaderGenerationProgress {
  stage: FoundationDocumentReaderGenerationStage;
  message: string;
  currentPage: number;
  totalPages: number;
  percentage: number;
}

export interface GenerateFoundationDocumentReaderOptions {
  document: FoundationDocumentRecord;
  sourceFile: File;
  versionNumber: number;
  signal?: AbortSignal;
  onProgress?: (
    progress: FoundationDocumentReaderGenerationProgress,
  ) => void;
}

export interface FoundationDocumentReaderGenerationResult {
  documentId: string;
  documentKind: FoundationDocumentRecord['document_kind'];
  versionId: string;
  versionNumber: number;
  generationId: string;
  totalPages: number;
  originalStoragePath: string;
  manifestPath: string;
  version: FoundationDocumentVersionRecord;
  document: FoundationDocumentRecord;
}

export class FoundationDocumentReaderGenerationError extends Error {
  readonly stage: FoundationDocumentReaderGenerationStage;
  readonly documentId: string;
  readonly versionId: string;
  readonly generationId: string;
  readonly originalStoragePath: string | null;
  readonly manifestPath: string | null;
  readonly attemptedPagePaths: string[];
  readonly uploadedPages: FoundationReaderManifestPage[];
  readonly versionRecord: FoundationDocumentVersionRecord | null;
  readonly originalError: unknown;

  constructor(details: {
    stage: FoundationDocumentReaderGenerationStage;
    documentId: string;
    versionId: string;
    generationId: string;
    originalStoragePath: string | null;
    manifestPath: string | null;
    attemptedPagePaths: string[];
    uploadedPages: FoundationReaderManifestPage[];
    versionRecord?: FoundationDocumentVersionRecord | null;
    originalError: unknown;
  }) {
    super(
      `Foundation reader generation failed during ${details.stage}: `
      + getErrorMessage(details.originalError),
    );

    this.name = 'FoundationDocumentReaderGenerationError';
    this.stage = details.stage;
    this.documentId = details.documentId;
    this.versionId = details.versionId;
    this.generationId = details.generationId;
    this.originalStoragePath = details.originalStoragePath;
    this.manifestPath = details.manifestPath;
    this.attemptedPagePaths = [...details.attemptedPagePaths];
    this.uploadedPages = [...details.uploadedPages];
    this.versionRecord = details.versionRecord ?? null;
    this.originalError = details.originalError;
  }
}
export class FoundationDocumentVersionCreationError
  extends FoundationDocumentReaderGenerationError {
  readonly conflictingVersionId: string | null;
  readonly workspaceRefreshError: unknown;

  constructor(details: {
    documentId: string;
    versionId: string;
    generationId: string;
    originalStoragePath: string;
    manifestPath: string;
    attemptedPagePaths: string[];
    uploadedPages: FoundationReaderManifestPage[];
    conflictingVersionId?: string | null;
    workspaceRefreshError?: unknown;
    originalError: unknown;
  }) {
    super({
      stage: 'saving-version',
      documentId: details.documentId,
      versionId: details.versionId,
      generationId: details.generationId,
      originalStoragePath: details.originalStoragePath,
      manifestPath: details.manifestPath,
      attemptedPagePaths: details.attemptedPagePaths,
      uploadedPages: details.uploadedPages,
      originalError: details.originalError,
    });

    this.name = 'FoundationDocumentVersionCreationError';
    this.conflictingVersionId = details.conflictingVersionId ?? null;
    this.workspaceRefreshError = details.workspaceRefreshError;
  }
}

export class FoundationDocumentVersionPromotionError
  extends FoundationDocumentReaderGenerationError {
  readonly version: FoundationDocumentVersionRecord;
  readonly expectedCurrentVersionId: string | null;
  readonly observedCurrentVersionId: string | null;
  readonly refreshedDocument: FoundationDocumentRecord | null;
  readonly workspaceRefreshError: unknown;

  constructor(details: {
    version: FoundationDocumentVersionRecord;
    generationId: string;
    originalStoragePath: string;
    manifestPath: string;
    attemptedPagePaths: string[];
    uploadedPages: FoundationReaderManifestPage[];
    expectedCurrentVersionId: string | null;
    observedCurrentVersionId?: string | null;
    refreshedDocument?: FoundationDocumentRecord | null;
    workspaceRefreshError?: unknown;
    originalError: unknown;
  }) {
    super({
      stage: 'promoting-version',
      documentId: details.version.document_id,
      versionId: details.version.id,
      generationId: details.generationId,
      originalStoragePath: details.originalStoragePath,
      manifestPath: details.manifestPath,
      attemptedPagePaths: details.attemptedPagePaths,
      uploadedPages: details.uploadedPages,
      versionRecord: details.version,
      originalError: details.originalError,
    });

    this.name = 'FoundationDocumentVersionPromotionError';
    this.version = details.version;
    this.expectedCurrentVersionId = details.expectedCurrentVersionId;
    this.observedCurrentVersionId = details.observedCurrentVersionId ?? null;
    this.refreshedDocument = details.refreshedDocument ?? null;
    this.workspaceRefreshError = details.workspaceRefreshError;
  }
}
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException(
      'Foundation document reader generation was cancelled.',
      'AbortError',
    );
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }

  return 'Unknown error.';
}

function getExpectedOriginalStoragePath(
  documentId: string,
  versionId: string,
  file: File,
): string | null {
  const extensionText = file.name
    .slice(file.name.lastIndexOf('.') + 1)
    .toLowerCase();

  if (
    !FOUNDATION_SOURCE_EXTENSIONS.includes(
      extensionText as FoundationSourceExtension,
    )
  ) {
    return null;
  }

  return createFoundationOriginalStoragePath(
    documentId,
    versionId,
    extensionText as FoundationSourceExtension,
  );
}
function matchesExpectedFoundationVersion(
  actual: FoundationDocumentVersionRecord,
  expected: {
    versionId: string;
    documentId: string;
    versionNumber: number;
    sourceFileName: string;
    sourceMimeType: FoundationDocumentVersionRecord['source_mime_type'];
    sourceExtension: FoundationDocumentVersionRecord['source_extension'];
    sourceSizeBytes: number;
    generationId: string;
    totalPages: number;
    generatedAt: string;
  },
): boolean {
  const actualTimestamp = Date.parse(actual.reader_generated_at);
  const expectedTimestamp = Date.parse(expected.generatedAt);

  return (
    actual.id.toLowerCase() === expected.versionId.toLowerCase()
    && actual.document_id.toLowerCase() === expected.documentId.toLowerCase()
    && actual.version_number === expected.versionNumber
    && actual.source_file_name === expected.sourceFileName
    && actual.source_mime_type === expected.sourceMimeType
    && actual.source_extension === expected.sourceExtension
    && actual.source_size_bytes === expected.sourceSizeBytes
    && actual.reader_generation_id.toLowerCase() === expected.generationId.toLowerCase()
    && actual.reader_manifest_path === createFoundationReaderManifestPath(
      expected.documentId,
      expected.generationId,
    )
    && actual.reader_total_pages === expected.totalPages
    && actual.reader_schema_version === 1
    && Number.isFinite(actualTimestamp)
    && actualTimestamp === expectedTimestamp
  );
}
function validateGenerationOptions(
  options: GenerateFoundationDocumentReaderOptions,
): void {
  const { document, sourceFile, versionNumber } = options;

  if (!document || !UUID_PATTERN.test(document.id)) {
    throw new Error('The Foundation document identity is invalid.');
  }

  if (!FOUNDATION_DOCUMENT_KINDS.includes(document.document_kind)) {
    throw new Error('The Foundation document kind is invalid.');
  }

  if (
    typeof document.title !== 'string'
    || !document.title.trim()
    || document.title.trim().length > 255
  ) {
    throw new Error('The Foundation document title is invalid.');
  }

  if (
    !Number.isInteger(versionNumber)
    || versionNumber < 1
  ) {
    throw new Error('The Foundation document version number is invalid.');
  }

  if (
    document.current_version_id !== null
    && !UUID_PATTERN.test(document.current_version_id)
  ) {
    throw new Error('The existing Foundation current-version ID is invalid.');
  }

  if (typeof File === 'undefined' || !(sourceFile instanceof File)) {
    throw new Error('Please choose a valid Foundation original file.');
  }
}

function reportProgress(
  callback: GenerateFoundationDocumentReaderOptions['onProgress'],
  stage: FoundationDocumentReaderGenerationStage,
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
 * Generates a complete immutable Foundation reader version.
 *
 * The selected original is uploaded first and downloaded again through the
 * authenticated client. Reader pages and their unique manifest are uploaded
 * and verified before the immutable database version is inserted.
 *
 * The document's current-version pointer is promoted only after version
 * creation succeeds. The expected previous pointer prevents a concurrent
 * administrator from silently overwriting another promotion.
 *
 * No uploaded originals, pages, manifests, or versions are automatically
 * deleted when a later operation fails.
 */
export async function generateFoundationDocumentReader(
  options: GenerateFoundationDocumentReaderOptions,
): Promise<FoundationDocumentReaderGenerationResult> {
  const {
    document,
    sourceFile,
    versionNumber,
    signal,
    onProgress,
  } = options;

  validateGenerationOptions(options);
  throwIfAborted(signal);

  const versionId = crypto.randomUUID().toLowerCase();
  const generationId = createFoundationReaderGenerationId();

  const uploadedPages: FoundationReaderManifestPage[] = [];
  const attemptedPagePaths: string[] = [];

  const plannedOriginalPath = getExpectedOriginalStoragePath(
    document.id,
    versionId,
    sourceFile,
  );

  const manifestPath = createFoundationReaderManifestPath(
    document.id,
    generationId,
  );

  let originalStoragePath: string | null = plannedOriginalPath;
  let expectedTotalPages = 0;
  let stage: FoundationDocumentReaderGenerationStage = 'validating';
  let versionRecord: FoundationDocumentVersionRecord | null = null;

  try {
    reportProgress(
      onProgress,
      stage,
      'Validating the Foundation document and selected original file...',
    );

    throwIfAborted(signal);

    stage = 'uploading-original';

    reportProgress(
      onProgress,
      stage,
      'Uploading the private original file...',
    );

    const original = await uploadFoundationOriginalFile(
      document.id,
      versionId,
      sourceFile,
    );

    originalStoragePath = original.storagePath;

    throwIfAborted(signal);

    stage = 'downloading-original';

    reportProgress(
      onProgress,
      stage,
      'Verifying the stored original before reader generation...',
    );

    const storedOriginal = await downloadFoundationOriginalFile(
      document.id,
      versionId,
      original.sourceExtension,
    );

    throwIfAborted(signal);

    stage = 'rendering';

    const renderResult = await renderFoundationDocument(storedOriginal, {
      documentKind: document.document_kind,
      documentTitle: document.title,
      signal,

      onProgress: (progress: FoundationDocumentRenderProgress) => {
        if (
          !Number.isInteger(progress.totalPages)
          || progress.totalPages < 1
        ) {
          throw new Error(
            'The Foundation renderer returned an invalid page count.',
          );
        }

        if (
          expectedTotalPages !== 0
          && expectedTotalPages !== progress.totalPages
        ) {
          throw new Error(
            'The Foundation renderer changed its expected page count.',
          );
        }

        expectedTotalPages = progress.totalPages;

        if (progress.currentPage === 0) {
          reportProgress(
            onProgress,
            'rendering',
            'Original opened. Preparing reader-page conversion...',
            0,
            progress.totalPages,
            0,
          );
          return;
        }

        reportProgress(
          onProgress,
          'uploading-pages',
          `Uploaded and verified page ${progress.currentPage} of ${progress.totalPages}.`,
          progress.currentPage,
          progress.totalPages,
          progress.percentage,
        );
      },

      onPageRendered: async (page) => {
        throwIfAborted(signal);

        if (
          !Number.isInteger(page.pageNumber)
          || page.pageNumber !== uploadedPages.length + 1
          || page.totalPages !== expectedTotalPages
        ) {
          throw new Error(
            'The Foundation renderer returned a duplicate, out-of-order or mismatched page.',
          );
        }

        if (
          document.document_kind === 'OPERATIONS_MANUAL_COVER'
          && (page.pageNumber !== 1 || page.totalPages !== 1)
        ) {
          throw new Error(
            'Only the Operations Manual cover page may be uploaded to the public reader.',
          );
        }

        stage = 'uploading-pages';

        const expectedPagePath = createFoundationReaderPagePath(
          document.id,
          generationId,
          page.pageNumber,
        );

        // Record the attempted path before upload. A failed response may
        // occur after Storage has already accepted the immutable object.
        attemptedPagePaths.push(expectedPagePath);

        reportProgress(
          onProgress,
          stage,
          `Uploading page ${page.pageNumber} of ${page.totalPages}...`,
          page.pageNumber,
          page.totalPages,
          Math.round(
            ((page.pageNumber - 1) / page.totalPages) * 100,
          ),
        );

        const uploadedPage = await uploadFoundationReaderPage(
          document.id,
          generationId,
          {
            pageNumber: page.pageNumber,
            width: page.width,
            height: page.height,
            blob: page.blob,
          },
        );

        if (uploadedPage.path !== expectedPagePath) {
          throw new Error(
            `Storage returned an unexpected path for reader page ${page.pageNumber}.`,
          );
        }

        uploadedPages.push(uploadedPage);

        throwIfAborted(signal);
      },
    });

    throwIfAborted(signal);

    if (
      renderResult.totalPages < 1
      || renderResult.totalPages !== expectedTotalPages
      || renderResult.pagesRendered !== renderResult.totalPages
      || uploadedPages.length !== renderResult.totalPages
    ) {
      throw new Error(
        'Foundation reader generation stopped before every page was uploaded and verified.',
      );
    }

    if (
      document.document_kind === 'OPERATIONS_MANUAL_COVER'
      && renderResult.totalPages !== 1
    ) {
      throw new Error(
        'The Operations Manual public reader must contain exactly one cover page.',
      );
    }

    const pagesAreSequential = uploadedPages.every(
      (page, index) => page.pageNumber === index + 1,
    );

    if (!pagesAreSequential) {
      throw new Error(
        'The Foundation reader pages are incomplete or out of sequence.',
      );
    }

    const readerGeneratedAt = new Date().toISOString();

    const readerIdentity = {
      documentId: document.id,
      documentKind: document.document_kind,
      versionId,
      versionNumber,
      generationId,
      totalPages: renderResult.totalPages,
      generatedAt: readerGeneratedAt,
    };

    const manifest = createFoundationReaderManifest({
      ...readerIdentity,
      pages: uploadedPages,
    });

    throwIfAborted(signal);

    stage = 'publishing-manifest';

    reportProgress(
      onProgress,
      stage,
      'All pages are verified. Publishing the immutable reader manifest...',
      renderResult.totalPages,
      renderResult.totalPages,
      100,
    );

    const publishedManifestPath = await uploadFoundationReaderManifest(
      manifest,
      readerIdentity,
    );

    if (publishedManifestPath !== manifestPath) {
      throw new Error(
        'Storage returned an unexpected Foundation reader manifest path.',
      );
    }

    throwIfAborted(signal);

    stage = 'saving-version';

    reportProgress(
      onProgress,
      stage,
      'Reader manifest verified. Saving the immutable database version...',
      renderResult.totalPages,
      renderResult.totalPages,
      100,
    );

    const expectedVersion = {
      versionId,
      documentId: document.id,
      versionNumber,
      sourceFileName: original.sourceFileName,
      sourceMimeType: original.sourceMimeType,
      sourceExtension: original.sourceExtension,
      sourceSizeBytes: original.sourceSizeBytes,
      generationId,
      totalPages: renderResult.totalPages,
      generatedAt: readerGeneratedAt,
    };

    try {
      versionRecord = await createFoundationDocumentVersion({
        id: versionId,
        documentId: document.id,
        documentKind: document.document_kind,
        versionNumber,
        sourceFileName: original.sourceFileName,
        sourceMimeType: original.sourceMimeType,
        sourceExtension: original.sourceExtension,
        sourceSizeBytes: original.sourceSizeBytes,
        readerGenerationId: generationId,
        readerTotalPages: renderResult.totalPages,
        readerGeneratedAt,
      });
    } catch (creationError) {
      /*
       * The insert response may have been lost after PostgreSQL committed.
       * Refresh the workspace and verify the exact immutable version ID.
       * Never retry the insert blindly.
       */
      let workspace;

      try {
        workspace = await getAdminFoundationWorkspace();
      } catch (workspaceRefreshError) {
        throw new FoundationDocumentVersionCreationError({
          documentId: document.id,
          versionId,
          generationId,
          originalStoragePath: original.storagePath,
          manifestPath,
          attemptedPagePaths,
          uploadedPages,
          workspaceRefreshError,
          originalError: creationError,
        });
      }

      const existingVersion = workspace.versions.find(
        (candidate) =>
          candidate.id.toLowerCase() === versionId.toLowerCase(),
      );

      if (
        existingVersion
        && matchesExpectedFoundationVersion(
          existingVersion,
          expectedVersion,
        )
      ) {
        versionRecord = existingVersion;
      } else {
        const conflictingVersion =
          existingVersion
          ?? workspace.versions.find(
            (candidate) =>
              candidate.document_id.toLowerCase() === document.id.toLowerCase()
              && candidate.version_number === versionNumber,
          );

        throw new FoundationDocumentVersionCreationError({
          documentId: document.id,
          versionId,
          generationId,
          originalStoragePath: original.storagePath,
          manifestPath,
          attemptedPagePaths,
          uploadedPages,
          conflictingVersionId: conflictingVersion?.id ?? null,
          originalError: creationError,
        });
      }
    }

    if (
      !versionRecord
      || !matchesExpectedFoundationVersion(
        versionRecord,
        expectedVersion,
      )
    ) {
      throw new FoundationDocumentVersionCreationError({
        documentId: document.id,
        versionId,
        generationId,
        originalStoragePath: original.storagePath,
        manifestPath,
        attemptedPagePaths,
        uploadedPages,
        conflictingVersionId: versionRecord?.id ?? null,
        originalError: new Error(
          'The database returned a version record that did not match the expected immutable metadata.',
        ),
      });
    }

    /*
     * Once the immutable version exists, do not stop on AbortSignal before
     * attempting pointer promotion. Complete or verify this operation so a
     * successfully created version is not accidentally left inactive.
     */
    stage = 'promoting-version';

    reportProgress(
      onProgress,
      stage,
      'Immutable version saved. Promoting or verifying the current document version...',
      renderResult.totalPages,
      renderResult.totalPages,
      100,
    );

    let promotedDocument: FoundationDocumentRecord | null = null;

    try {
      const updatedDocument = await setFoundationDocumentCurrentVersion(
        document.id,
        versionRecord.id,
        document.current_version_id,
      );

      if (
        updatedDocument.current_version_id?.toLowerCase()
        !== versionRecord.id.toLowerCase()
      ) {
        throw new Error(
          'The promotion response did not confirm the expected current-version pointer.',
        );
      }

      promotedDocument = updatedDocument;
    } catch (promotionError) {
      /*
       * The update may have committed even if its response was lost.
       * Refresh before declaring failure or suggesting another promotion.
       */
      let refreshedDocument: FoundationDocumentRecord | null = null;
      let workspaceRefreshError: unknown;

      try {
        const workspace = await getAdminFoundationWorkspace();

        refreshedDocument =
          workspace.documents.find(
            (candidate) =>
              candidate.id.toLowerCase() === document.id.toLowerCase(),
          ) ?? null;
      } catch (refreshError) {
        workspaceRefreshError = refreshError;
      }

      if (
        refreshedDocument?.current_version_id?.toLowerCase()
        === versionRecord.id.toLowerCase()
      ) {
        promotedDocument = refreshedDocument;
      } else {
        throw new FoundationDocumentVersionPromotionError({
          version: versionRecord,
          generationId,
          originalStoragePath: original.storagePath,
          manifestPath,
          attemptedPagePaths,
          uploadedPages,
          expectedCurrentVersionId: document.current_version_id,
          observedCurrentVersionId:
            refreshedDocument?.current_version_id ?? null,
          refreshedDocument,
          workspaceRefreshError,
          originalError: promotionError,
        });
      }
    }

    if (!promotedDocument) {
      throw new Error(
        'The Foundation current-version promotion could not be confirmed.',
      );
    }

    stage = 'complete';

    reportProgress(
      onProgress,
      stage,
      `Foundation reader version ${versionNumber} generated successfully with ${renderResult.totalPages} page(s).`,
      renderResult.totalPages,
      renderResult.totalPages,
      100,
    );

    return {
      documentId: document.id,
      documentKind: document.document_kind,
      versionId: versionRecord.id,
      versionNumber: versionRecord.version_number,
      generationId,
      totalPages: renderResult.totalPages,
      originalStoragePath: original.storagePath,
      manifestPath,
      version: versionRecord,
      document: promotedDocument,
    };
  } catch (error) {
    if (error instanceof FoundationDocumentReaderGenerationError) {
      throw error;
    }

    throw new FoundationDocumentReaderGenerationError({
      stage,
      documentId: document.id,
      versionId,
      generationId,
      originalStoragePath,
      manifestPath,
      attemptedPagePaths,
      uploadedPages,
      versionRecord,
      originalError: error,
    });
  }
}
