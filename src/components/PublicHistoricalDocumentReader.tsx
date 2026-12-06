import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  X,
} from 'lucide-react';

import type {
  HistoricalDocumentSeries,
  PublicHistoricalDocument,
} from '@/data/historicalDocuments';

import {
  getPublicHistoricalDocumentReaderManifest,
  getPublicHistoricalDocumentReaderPage,
  type HistoricalDocumentReaderManifest,
} from '@/lib/historicalDocumentReaderStorage';

interface PublicHistoricalDocumentReaderProps {
  historicalDocument: PublicHistoricalDocument;
  series: HistoricalDocumentSeries;
  onClose: () => void;
}

interface LoadedPageAsset {
  documentId: string;
  versionNumber: number;
  pageNumber: number;
  url: string;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred while preparing this historical page.';
}

function PublicHistoricalDocumentReader({
  historicalDocument,
  series,
  onClose,
}: PublicHistoricalDocumentReaderProps) {
  const [manifest, setManifest] =
    useState<HistoricalDocumentReaderManifest | null>(null);
  const [isManifestLoading, setIsManifestLoading] = useState(true);
  const [manifestError, setManifestError] = useState<string | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageAsset, setPageAsset] = useState<LoadedPageAsset | null>(null);
  const [isPageLoading, setIsPageLoading] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageLoadAttempt, setPageLoadAttempt] = useState(0);

  const documentId = historicalDocument.id;
  const seriesKey = series.series_key;
  const versionNumber = historicalDocument.version_number;


  useEffect(() => {
    let isActive = true;

    setIsManifestLoading(true);
    setManifest(null);
    setManifestError(null);
    setCurrentPage(1);

    void getPublicHistoricalDocumentReaderManifest({
      documentId,
      seriesKey,
      versionNumber,
    })
      .then((result) => {
        if (isActive) {
          setManifest(result);
        }
      })
      .catch((error: unknown) => {
        if (isActive) {
          setManifestError(getErrorMessage(error));
        }
      })
      .finally(() => {
        if (isActive) {
          setIsManifestLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [documentId, seriesKey, versionNumber]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    if (!manifest) {
      return;
    }

    let isActive = true;
    let objectUrl: string | null = null;

    setIsPageLoading(true);
    setPageError(null);
    setPageAsset(null);

    void getPublicHistoricalDocumentReaderPage(
      {
        documentId,
        seriesKey,
        versionNumber,
      },
      manifest,
      currentPage,
    )
      .then((blob) => {
        if (!isActive) {
          return;
        }

        objectUrl = URL.createObjectURL(blob);

        setPageAsset({
          documentId,
          versionNumber,
          pageNumber: currentPage,
          url: objectUrl,
        });
      })
      .catch((error: unknown) => {
        if (isActive) {
          setPageError(getErrorMessage(error));
        }
      })
      .finally(() => {
        if (isActive) {
          setIsPageLoading(false);
        }
      });

    return () => {
      isActive = false;

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [
    documentId,
    seriesKey,
    versionNumber,
    manifest,
    currentPage,
    pageLoadAttempt,
  ]);

  const hasCurrentPageAsset = (
    pageAsset?.documentId === documentId
    && pageAsset.versionNumber === versionNumber
    && pageAsset.pageNumber === currentPage
  );

  const totalPages = manifest?.totalPages ?? 0;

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

  function retryCurrentPage(): void {
    setPageLoadAttempt((attempt) => attempt + 1);
  }

  return (
    <div
      className="public-history-reader"
      role="dialog"
      aria-modal="true"
      aria-label={`${historicalDocument.title} public reading copy`}
    >
      <button
        type="button"
        className="public-history-reader-close"
        onClick={onClose}
        aria-label="Close historical document reader"
        title="Close reader"
      >
        <X size={20} aria-hidden="true" />
      </button>
        <div
          className="public-history-reader-navigation"
          aria-label="Historical document page navigation"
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
            className="public-history-reader-page-count"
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

      <main
        className="public-history-reader-stage"
        aria-busy={isManifestLoading || isPageLoading}
      >
        {isManifestLoading && (
          <div className="public-history-reader-message" role="status">
            <LoaderCircle
              size={30}
              className="public-history-reader-spinner"
              aria-hidden="true"
            />
            <h3>Preparing the historical archive</h3>
            <p>Loading the document reading manifest...</p>
          </div>
        )}

        {!isManifestLoading && manifestError && (
          <div
            className="public-history-reader-message public-history-reader-message-error"
            role="alert"
          >
            <AlertTriangle size={30} aria-hidden="true" />
            <h3>The public reading copy is not available</h3>
            <p>
              {manifestError}
            </p>
            <p>
              The reading copy may not have been generated or made available
              yet. Please try again later.
            </p>
          </div>
        )}

        {!isManifestLoading && manifest && (
          <div className="public-history-reader-page-container">
            {hasCurrentPageAsset && pageAsset && (
              <img
                className="public-history-reader-page-image"
                src={pageAsset.url}
                alt={`${series.series_title}, page ${currentPage} of ${totalPages}`}
                draggable={false}
              />
            )}

            {isPageLoading && !hasCurrentPageAsset && (
              <div className="public-history-reader-message" role="status">
                <LoaderCircle
                  size={30}
                  className="public-history-reader-spinner"
                  aria-hidden="true"
                />
                <h3>Loading page {currentPage}</h3>
                <p>Preparing this page for reading...</p>
              </div>
            )}

            {pageError && !hasCurrentPageAsset && (
              <div
                className="public-history-reader-message public-history-reader-message-error"
                role="alert"
              >
                <AlertTriangle size={30} aria-hidden="true" />
                <h3>Could not load this page</h3>
                <p>{pageError}</p>
                <button
                  type="button"
                  className="public-history-reader-retry"
                  onClick={retryCurrentPage}
                >
                  Try Again
                </button>
              </div>
            )}
          </div>
        )}
      </main>

    </div>
  );
}

export default PublicHistoricalDocumentReader;