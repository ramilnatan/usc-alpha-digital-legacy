
import { useEffect, useState } from 'react';
import { Archive, FileText, ImageIcon } from 'lucide-react';
import PublicHistoricalDocumentReader from '@/components/PublicHistoricalDocumentReader';
import { getPublicHistoricalDocuments, type PublicHistoricalDocumentCard } from '@/lib/historicalDocumentManagement';
import { getHistoricalDocumentSignedUrl } from '@/lib/historicalDocumentStorage';
import type { HistoricalDocumentSeriesKey } from '@/data/historicalDocuments';
import pioneer1Portrait from '@/assets/images/Pioneer_1.jpeg';
import pioneer2Portrait from '@/assets/images/Pioneer_2A.jpeg';
import pioneer4Portrait from '@/assets/images/Pioneer_4.jpeg';

const pioneers = [
  {
    number: 1,
    name: 'Brod. Edward "Ewa" Mosot',
    portrait: pioneer1Portrait,
    alt: 'Portrait of Brod. Edward "Ewa" Mosot, Pioneer 1 of USC Alpha',
  },
  {
    number: 2,
    name: 'Brod. Engr. Clark Ramirez Algallar',
    portrait: pioneer2Portrait,
    alt: 'Portrait of Brod. Engr. Clark Ramirez Algallar, Pioneer 2 of USC Alpha',
  },
  {
    number: 3,
    name: 'Brod. Donn Alicer Oberes',
    portrait: null,
    alt: 'Portrait of Brod. Dondon Oberes, Pioneer 3 of USC Alpha',
  },
  {
    number: 4,
    name: 'Brod. Engr. Neil Banzon Meting',
    portrait: pioneer4Portrait,
    alt: 'Portrait of Brod. Engr. Neil Banzon Meting, Pioneer 4 of USC Alpha',
  },
];

function OurLegacySection() {
  const [publicDocuments, setPublicDocuments] = useState<
    Map<HistoricalDocumentSeriesKey, PublicHistoricalDocumentCard>
  >(() => new Map());
  const [isLoadingPublicDocuments, setIsLoadingPublicDocuments] = useState(true);
  const [hasPublicDocumentsError, setHasPublicDocumentsError] = useState(false);
  const [openingDocumentKey, setOpeningDocumentKey] = useState<HistoricalDocumentSeriesKey | null>(null);
  const [documentOpenError, setDocumentOpenError] = useState<string | null>(null);
  const [readerCard, setReaderCard] = useState<PublicHistoricalDocumentCard | null>(null);

  useEffect(() => {
    let isActive = true;

    getPublicHistoricalDocuments()
      .then((documents) => {
        if (isActive) {
          setPublicDocuments(documents);
        }
      })
      .catch(() => {
        if (isActive) {
          setHasPublicDocumentsError(true);
        }
      })
      .finally(() => {
        if (isActive) {
          setIsLoadingPublicDocuments(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

  const handleOpenDocument = async (
    seriesKey: HistoricalDocumentSeriesKey,
    storagePath: string,
  ): Promise<void> => {
    const pdfWindow = window.open('about:blank', '_blank');

    if (!pdfWindow) {
      setDocumentOpenError('Please allow pop-ups to open the historical PDF.');
      return;
    }

    pdfWindow.opener = null;
    setOpeningDocumentKey(seriesKey);
    setDocumentOpenError(null);

    try {
      const signedUrl = await getHistoricalDocumentSignedUrl(storagePath, 'public');
      pdfWindow.location.replace(signedUrl);
    } catch {
      pdfWindow.close();
      setDocumentOpenError('The historical document could not be opened. Please try again later.');
    } finally {
      setOpeningDocumentKey(null);
    }
  };

  const renderHistoryCard = (
    seriesKey: HistoricalDocumentSeriesKey,
    anchorId: string,
    title: string,
    className: string,
  ) => {
    const publicDocumentCard = publicDocuments.get(seriesKey);
    const document = publicDocumentCard?.document;
    const isOpening = openingDocumentKey === seriesKey;

    const statusMessage = isLoadingPublicDocuments
      ? 'Checking the public archive...'
      : hasPublicDocumentsError
        ? 'The historical archive is temporarily unavailable. Please try again later.'
        : 'The historical document is being prepared for public presentation.';

    return (
      <article id={anchorId} className={className}>
        <div className="document-mark">
          <FileText size={25} strokeWidth={1.5} />
        </div>
        <div className="document-content">
          <p className="document-label">Historical Archive</p>
          <h3>{title}</h3>
          {document ? (
            <>
              <p>{document.public_change_summary}</p>
              <p className="document-meta">
                Version {document.version_number} · Revised{' '}
                {new Date(`${document.revision_date}T00:00:00`).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
              <span className="document-status">
                <Archive size={14} />
                {document.publication_status === 'ARCHIVED_PUBLIC'
                  ? 'Approved public archive'
                  : 'Published document'}
              </span>
              <button
                type="button"
                className="document-history-button"
                onClick={() => {
                  if (import.meta.env.DEV && publicDocumentCard) {
                    setReaderCard(publicDocumentCard);
                    return;
                  }

                  void handleOpenDocument(seriesKey, document.storage_path);
                }}
                disabled={openingDocumentKey !== null}
                aria-label={import.meta.env.DEV ? `Preview ${title} reader` : `Read ${title} PDF`}
                aria-busy={isOpening}
              >
                {import.meta.env.DEV ? 'Preview Reader' : isOpening ? 'Preparing PDF...' : 'Read History'}
              </button>
            </>
          ) : (
            <>
              <p role="status">{statusMessage}</p>
              <span className="document-status">
                <Archive size={14} />
                {isLoadingPublicDocuments
                  ? 'Checking public archive'
                  : hasPublicDocumentsError
                    ? 'Temporarily unavailable'
                    : 'Awaiting publication'}
              </span>
            </>
          )}
        </div>
      </article>
    );
  };

  return (
    <section id="legacy" className="legacy-section scroll-mt-24">
      <div className="legacy-container">
        <div className="legacy-intro">
          <p className="legacy-kicker">The archive begins here</p>
          <h2>Our Legacy</h2>
          <p>
            Preserving the records, stories, and people that carry USC Alpha
            forward.
          </p>
        </div>

        <div className="history-grid">
          {renderHistoryCard('usc-alpha-history', 'history', 'USC Alpha History', 'document-card scroll-mt-24')}
          {renderHistoryCard('akrho-cebu-history', 'akrho-history', 'AKRHO Cebu History', 'document-card document-card-blue scroll-mt-24')}
        </div>

        {documentOpenError ? (
          <p className="document-open-error" role="alert">{documentOpenError}</p>
        ) : null}

        <div id="pioneers" className="pioneers-block scroll-mt-24">
          <div className="pioneers-heading">
            <div>
              <p className="legacy-kicker pioneers-kicker">THE FIRST FOUR</p>
              <h2>Pioneers</h2>
            </div>
            <p>
              Honoring the four original USC Alpha Pioneers whose names and
              contributions remain part of our chapter's living legacy.
            </p>
          </div>

          <div className="pioneer-grid">
            {pioneers.map((pioneer) => (
              <article className="pioneer-card" key={pioneer.number}>
                <div className="pioneer-portrait">
                  {pioneer.portrait ? (
                    <img
                      src={pioneer.portrait}
                      alt={pioneer.alt}
                      loading="lazy"
                    />
                  ) : (
                    <>
                      <ImageIcon size={28} strokeWidth={1.4} />
                      <span>Portrait to be added</span>
                    </>
                  )}
                </div>
                <p>{pioneer.name}</p>
              </article>
            ))}
          </div>
        </div>
      </div>

      {import.meta.env.DEV && readerCard && (
        <PublicHistoricalDocumentReader
          historicalDocument={readerCard.document}
          series={readerCard.series}
          onClose={() => setReaderCard(null)}
        />
      )}
    </section>
  );
}

export default OurLegacySection;
