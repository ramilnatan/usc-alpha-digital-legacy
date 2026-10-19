import { Archive, FileText, ImageIcon } from 'lucide-react';

function OurLegacySection() {
  return (
    <section id="legacy" className="legacy-section scroll-mt-24">
      <div className="legacy-container">
        <div className="legacy-intro">
          <p className="legacy-kicker">The archive begins here</p>
          <h2>Our Legacy</h2>
          <p>Preserving the records, stories, and people that carry USC Alpha forward.</p>
        </div>

        <div className="history-grid">
          <article id="history" className="document-card scroll-mt-24">
            <div className="document-mark"><FileText size={25} strokeWidth={1.5} /></div>
            <div className="document-content">
              <p className="document-label">Historical Archive</p>
              <h3>USC Alpha History</h3>
              <p>The complete USC Alpha historical document will be presented here.</p>
              <span className="document-status"><Archive size={14} /> Document presentation holder</span>
            </div>
          </article>
          <article id="akrho-history" className="document-card document-card-blue scroll-mt-24">
            <div className="document-mark"><FileText size={25} strokeWidth={1.5} /></div>
            <div className="document-content">
              <p className="document-label">Historical Archive</p>
              <h3>AKRHO Cebu History</h3>
              <p>The complete AKRHO Cebu historical document will be presented here.</p>
              <span className="document-status"><Archive size={14} /> Document presentation holder</span>
            </div>
          </article>
        </div>

        <div id="pioneers" className="pioneers-block scroll-mt-24">
          <div className="pioneers-heading">
            <div>
              <p className="legacy-kicker">The first four</p>
              <h2>Pioneers</h2>
            </div>
            <p>This area presents the four original USC Alpha Pioneers. Authentic names and portraits will be added when the approved materials are available.</p>
          </div>
          <div className="pioneer-grid">
            {[1, 2, 3, 4].map((number) => (
              <article className="pioneer-card" key={number}>
                <div className="pioneer-portrait">
                  <ImageIcon size={28} strokeWidth={1.4} />
                  <span>Portrait holder</span>
                </div>
                <p>Pioneer {String(number).padStart(2, '0')}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default OurLegacySection;
