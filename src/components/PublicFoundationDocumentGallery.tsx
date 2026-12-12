import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  LoaderCircle,
  RefreshCw,
  X,
} from 'lucide-react';

import type { FoundationPublicDocumentReader } from '@/data/foundation';

import { usePublicFoundationDocuments } from '@/hooks/usePublicFoundationDocuments';

import {
  getPublicFoundationReaderManifest,
  getPublicFoundationReaderPage,
  type FoundationReaderIdentity,
  type FoundationReaderManifest,
} from '@/lib/foundationReaderStorage';

interface LoadedPageAsset {
  versionId: string;
  pageNumber: number;
  url: string;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error && error.message.trim()
    ? error.message.trim()
    : 'An unexpected error occurred while preparing this Foundation document.';
}

function createReaderIdentity(
  document: FoundationPublicDocumentReader,
): FoundationReaderIdentity {
  return {
    documentId: document.document_id,
    documentKind: document.document_kind,
    versionId: document.version_id,
    versionNumber: document.version_number,
    generationId: document.reader_generation_id,
    totalPages: document.reader_total_pages,
    generatedAt: document.reader_generated_at,
  };
}

function PublicFoundationDocumentGallery() {
  const {
    documents,
    isLoading,
    loadError,
    refresh,
  } = usePublicFoundationDocuments();

  const [selectedDocumentId, setSelectedDocumentId] =
    useState<string | null>(null);

  const selectedDocument = documents.find(
    (document) => document.document_id === selectedDocumentId,
  ) ?? null;

  const [manifest, setManifest] =
    useState<FoundationReaderManifest | null>(null);
  const [isManifestLoading, setIsManifestLoading] = useState(false);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [manifestLoadAttempt, setManifestLoadAttempt] = useState(0);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageAsset, setPageAsset] = useState<LoadedPageAsset | null>(null);
  const [isPageLoading, setIsPageLoading] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageLoadAttempt, setPageLoadAttempt] = useState(0);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);

  const readerIdentity = useMemo(
    () => selectedDocument
      ? createReaderIdentity(selectedDocument)
      : null,
    [selectedDocument],
  );

  const closeReader = useCallback(() => {
    setSelectedDocumentId(null);
  }, []);

  function openReader(document: FoundationPublicDocumentReader): void {
    setManifest(null);
    setManifestError(null);
    setManifestLoadAttempt(0);
    setCurrentPage(1);
    setPageAsset(null);
    setPageError(null);
    setPageLoadAttempt(0);
    setSelectedDocumentId(document.document_id);
  }

  useEffect(() => {
    if (!selectedDocument || !readerIdentity) {
      setManifest(null);
      setIsManifestLoading(false);
      setManifestError(null);
      return;
    }

    let active = true;

    setManifest(null);
    setManifestError(null);
    setCurrentPage(1);
    setPageAsset(null);
    setPageError(null);
    setIsManifestLoading(true);

    void getPublicFoundationReaderManifest(
      readerIdentity,
      selectedDocument.reader_manifest_path,
    )
      .then((result) => {
        if (active) {
          setManifest(result);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setManifestError(getErrorMessage(error));
        }
      })
      .finally(() => {
        if (active) {
          setIsManifestLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    selectedDocument,
    readerIdentity,
    manifestLoadAttempt,
  ]);

  useEffect(() => {
    if (!selectedDocument || !readerIdentity || !manifest) {
      setIsPageLoading(false);
      return;
    }

    let active = true;
    let objectUrl: string | null = null;

    setPageAsset(null);
    setPageError(null);
    setIsPageLoading(true);

    void getPublicFoundationReaderPage(
      readerIdentity,
      manifest,
      currentPage,
    )
      .then((blob) => {
        if (!active) return;

        objectUrl = URL.createObjectURL(blob);

        setPageAsset({
          versionId: readerIdentity.versionId,
          pageNumber: currentPage,
          url: objectUrl,
        });
      })
      .catch((error: unknown) => {
        if (active) {
          setPageError(getErrorMessage(error));
        }
      })
      .finally(() => {
        if (active) {
          setIsPageLoading(false);
        }
      });

    return () => {
      active = false;

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [
    selectedDocument,
    readerIdentity,
    manifest,
    currentPage,
    pageLoadAttempt,
  ]);

  useEffect(() => {
    if (!selectedDocument) return;

    const previousOverflow = document.body.style.overflow;

    previouslyFocusedElementRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeReader();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusableElements =
        dialogRef.current?.querySelectorAll<HTMLElement>(
          [
            'button:not([disabled])',
            '[href]',
            'input:not([disabled])',
            'select:not([disabled])',
            'textarea:not([disabled])',
            '[tabindex]:not([tabindex="-1"])',
          ].join(','),
        );

      if (!focusableElements?.length) {
        event.preventDefault();
        closeButtonRef.current?.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      const isFocusInsideDialog = Boolean(
        dialogRef.current?.contains(activeElement),
      );

      if (!isFocusInsideDialog) {
        event.preventDefault();
        (event.shiftKey ? lastElement : firstElement).focus();
      } else if (event.shiftKey && activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;

      if (previouslyFocusedElementRef.current?.isConnected) {
        previouslyFocusedElementRef.current.focus();
      }

      previouslyFocusedElementRef.current = null;
    };
  }, [selectedDocument, closeReader]);

  const totalPages = manifest?.totalPages ?? 0;

  const hasCurrentPageAsset = Boolean(
    readerIdentity
    && pageAsset?.versionId === readerIdentity.versionId
    && pageAsset.pageNumber === currentPage,
  );

  function goToPreviousPage(): void {
    if (currentPage > 1 && !isPageLoading) {
      setCurrentPage((page) => Math.max(1, page - 1));
    }
  }

  function goToNextPage(): void {
    if (currentPage < totalPages && !isPageLoading) {
      setCurrentPage((page) => Math.min(totalPages, page + 1));
    }
  }

  function retryManifest(): void {
    setManifestLoadAttempt((attempt) => attempt + 1);
  }

  function retryCurrentPage(): void {
    setPageLoadAttempt((attempt) => attempt + 1);
  }

  return (
    <>
      <section
        className="public-foundation-documents"
        aria-labelledby="public-foundation-documents-title"
      >
        <div className="public-foundation-documents-heading">
          <div className="public-foundation-documents-symbol" aria-hidden="true">
            <BookOpen size={25} strokeWidth={1.5} />
          </div>

          <p className="public-foundation-documents-eyebrow">
            OFFICIAL FOUNDATION RECORDS
          </p>

          <h3 id="public-foundation-documents-title">
            Foundation Documents
          </h3>

          <p>
            Explore the official supporting records preserved by the
            USC Alpha Alumni Association and made available for public reading.
          </p>
        </div>

        {isLoading ? (
          <div className="public-foundation-documents-state" role="status">
            <LoaderCircle
              className="public-foundation-documents-spinner"
              size={25}
              aria-hidden="true"
            />
            <p>Loading published Foundation documents...</p>
          </div>
        ) : loadError ? (
          <div
            className="public-foundation-documents-state public-foundation-documents-state-error"
            role="alert"
          >
            <AlertTriangle size={27} aria-hidden="true" />
            <p>{loadError}</p>
            <button
              type="button"
              className="public-foundation-documents-retry"
              onClick={() => void refresh()}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : documents.length > 0 ? (
          <div className="public-foundation-documents-grid">
            {documents.map((document) => (
              <article
                className="public-foundation-document-card"
                key={document.document_id}
              >
                <div className="public-foundation-document-card-top">
                  <span className="public-foundation-document-icon">
                    <FileText size={23} strokeWidth={1.6} aria-hidden="true" />
                  </span>

                  <span className="public-foundation-document-label">
                    PUBLIC READING COPY
                  </span>
                </div>

                <h4>{document.title}</h4>

                {document.description.trim() ? (
                  <p className="public-foundation-document-description">
                    {document.description}
                  </p>
                ) : null}

                <div className="public-foundation-document-meta">
                  <span>Version {document.version_number}</span>
                  <span>
                    {document.reader_total_pages}{' '}
                    {document.reader_total_pages === 1 ? 'page' : 'pages'}
                  </span>
                </div>

                <button
                  type="button"
                  className="public-foundation-document-open"
                  onClick={() => openReader(document)}
                  aria-label={`Read ${document.title}`}
                >
                  <BookOpen size={15} aria-hidden="true" />
                  Read document
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="public-foundation-documents-state public-foundation-documents-empty">
            <FileText size={29} strokeWidth={1.4} aria-hidden="true" />
            <h4>Foundation documents are being prepared.</h4>
            <p>
              Official supporting records will appear here as they are
              reviewed and approved for public reading.
            </p>
          </div>
        )}
      </section>

      {selectedDocument && readerIdentity && (
        <div
          className="public-foundation-reader"
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="public-foundation-reader-title"
        >
          <h2
            id="public-foundation-reader-title"
            className="public-foundation-reader-visually-hidden"
          >
            {selectedDocument.title} public reading copy
          </h2>

          <button
            ref={closeButtonRef}
            type="button"
            className="public-foundation-reader-close"
            onClick={closeReader}
            aria-label="Close Foundation document reader"
            title="Close reader"
          >
            <X size={20} aria-hidden="true" />
          </button>

          <div
            className="public-foundation-reader-stage"
            role="region"
            aria-label={`${selectedDocument.title} reading area`}
            aria-busy={isManifestLoading || isPageLoading}
          >
            {isManifestLoading && (
              <div className="public-foundation-reader-message" role="status">
                <LoaderCircle
                  size={30}
                  className="public-foundation-reader-spinner"
                  aria-hidden="true"
                />
                <h3>Preparing the Foundation document</h3>
                <p>Loading the verified public reading copy...</p>
              </div>
            )}

            {!isManifestLoading && manifestError && (
              <div
                className="public-foundation-reader-message public-foundation-reader-message-error"
                role="alert"
              >
                <AlertTriangle size={30} aria-hidden="true" />
                <h3>The public reading copy is not available</h3>
                <p>{manifestError}</p>
                <button
                  type="button"
                  className="public-foundation-reader-retry"
                  onClick={retryManifest}
                >
                  Try again
                </button>
              </div>
            )}

            {!isManifestLoading && manifest && (
              <div className="public-foundation-reader-page-container">
                {hasCurrentPageAsset && pageAsset && (
                  <img
                    className="public-foundation-reader-page-image"
                    src={pageAsset.url}
                    alt={`${selectedDocument.title}, page ${currentPage} of ${totalPages}`}
                    draggable={false}
                  />
                )}

                {isPageLoading && !hasCurrentPageAsset && (
                  <div className="public-foundation-reader-message" role="status">
                    <LoaderCircle
                      size={30}
                      className="public-foundation-reader-spinner"
                      aria-hidden="true"
                    />
                    <h3>Loading page {currentPage}</h3>
                    <p>Preparing this page for reading...</p>
                  </div>
                )}

                {pageError && !hasCurrentPageAsset && (
                  <div
                    className="public-foundation-reader-message public-foundation-reader-message-error"
                    role="alert"
                  >
                    <AlertTriangle size={30} aria-hidden="true" />
                    <h3>Could not load this page</h3>
                    <p>{pageError}</p>
                    <button
                      type="button"
                      className="public-foundation-reader-retry"
                      onClick={retryCurrentPage}
                    >
                      Try again
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div
            className="public-foundation-reader-navigation"
            aria-label="Foundation document page navigation"
          >
            <button
              type="button"
              onClick={goToPreviousPage}
              disabled={!manifest || currentPage <= 1 || isPageLoading}
              aria-label="Previous page"
            >
              <ChevronLeft size={17} aria-hidden="true" />
              <span>Previous</span>
            </button>

            <span
              className="public-foundation-reader-page-count"
              aria-live="polite"
            >
              Page {manifest ? currentPage : '—'} of {manifest ? totalPages : '—'}
            </span>

            <button
              type="button"
              onClick={goToNextPage}
              disabled={
                !manifest
                || currentPage >= totalPages
                || isPageLoading
              }
              aria-label="Next page"
            >
              <span>Next</span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default PublicFoundationDocumentGallery;
