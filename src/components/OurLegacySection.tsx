import { Archive, FileText, ImageIcon, Quote } from 'lucide-react';

const pioneer4Message: string[] = [
  'To my fellow Skeptrons dinhi sa Cebu, when we planted the seeds of the Alpha Kappa Rho - University of San Carlos chapter back in 1990, we built it on an unbreakable foundation of brotherhood and loyalty. Standing as one of the five founding members and taking on the immense responsibility as your First Master Initiator remains one of the proudest chapters of my life. I will always honor Brod Ramil Natan for his vision in bringing this great fraternity to USC and recruiting us to spark that initial flame.',
  'Today, I look at the landscape of Akrho Cebu and see a brotherhood facing complex challenges that require serious, disciplined organization. We did not weather the early storms of our founding years just to see our unity fracture in the face of modern hurdles. Panahon na sa mga current generation to step up, realign the ranks, and remember the strict core principles of the Skeptron order. True leadership means confronting these internal and external challenges head-on.. not with division or reckless pride, but with the impenetrable solidarity that defined our early days.',
  'Awhagon ta mo to look back at our roots, honor the heavy legacy we forged in the halls of USC Alpha, and move forward as one cohesive force. The bloodline of Akrho is strong, but it demands your absolute commitment to keep the fire burning the right way.',
  'Long live Alpha Kappa Rho, and may we continue to conquer all challenges as one solid Cebu mother chapter.',
];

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

          <article className="pioneer-message-card" aria-labelledby="pioneer4-message-name">
            <div className="pioneer-message-mark"><Quote size={22} strokeWidth={1.5} /></div>
            <p className="pioneer-message-label">Pioneer Message</p>
            <h3 id="pioneer4-message-name">Neil Meting, Pioneer 4</h3>
            <div className="pioneer-message-body">
              {pioneer4Message.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
            <footer className="pioneer-message-signature">
              <p className="pioneer-message-signature-name">Neil Banzon Meting</p>
              <p>First Master Initiator &amp; Founding Member</p>
              <p>Alpha Kappa Rho – USC Chapter (1990)</p>
            </footer>
          </article>
        </div>
      </div>
    </section>
  );
}

export default OurLegacySection;
