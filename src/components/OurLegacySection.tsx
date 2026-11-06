
import { Archive, FileText, ImageIcon } from 'lucide-react';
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
          <article id="history" className="document-card scroll-mt-24">
            <div className="document-mark">
              <FileText size={25} strokeWidth={1.5} />
            </div>
            <div className="document-content">
              <p className="document-label">Historical Archive</p>
              <h3>USC Alpha History</h3>
              <p>
                The complete USC Alpha historical document will be presented
                here.
              </p>
              <span className="document-status">
                <Archive size={14} /> Document presentation holder
              </span>
            </div>
          </article>

          <article
            id="akrho-history"
            className="document-card document-card-blue scroll-mt-24"
          >
            <div className="document-mark">
              <FileText size={25} strokeWidth={1.5} />
            </div>
            <div className="document-content">
              <p className="document-label">Historical Archive</p>
              <h3>AKRHO Cebu History</h3>
              <p>
                The complete AKRHO Cebu historical document will be presented
                here.
              </p>
              <span className="document-status">
                <Archive size={14} /> Document presentation holder
              </span>
            </div>
          </article>
        </div>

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
    </section>
  );
}

export default OurLegacySection;
