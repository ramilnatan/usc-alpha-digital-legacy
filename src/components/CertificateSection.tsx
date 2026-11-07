import { useState } from 'react';
import { Download, ExternalLink, FileCheck2, LockKeyhole, Printer } from 'lucide-react';
import CertificateDocument from '@/components/CertificateDocument';

function CertificateSection() {
  const [showPreview, setShowPreview] = useState(false);

  return (
    <section id="membership-certificate" className="certificate-section" aria-labelledby="certificate-section-title">
      <div className="certificate-section-inner">
        <div className="certificate-section-copy">
          <p className="certificate-section-kicker">Permanent Membership Record</p>
          <h2 id="certificate-section-title">My Membership Certificate</h2>
          <p>Your official certificate will be created from verified membership information and retain one permanent Certificate ID for every future view or reprint.</p>
        </div>

        <div className="certificate-status-card">
          <div className="certificate-status-icon"><FileCheck2 size={22} strokeWidth={1.4} /></div>
          <div>
            <p className="certificate-status-label">Certificate status</p>
            <h3>No certificate issued yet</h3>
            <p className="certificate-status-copy">Certificate issuance is awaiting the approved secure certificate service. No identity, number, or date has been generated.</p>
          </div>
          <div className="certificate-status-actions">
            <button type="button" className="certificate-preview-button" onClick={() => setShowPreview(true)}><FileCheck2 size={15} strokeWidth={1.8} /> View design preview</button>
            <button type="button" className="certificate-inactive-button" disabled><LockKeyhole size={14} strokeWidth={1.8} /> Generate My Certificate</button>
          </div>
        </div>

        <div className="certificate-section-links">
          <a href="#certificate-verification"><ExternalLink size={14} strokeWidth={1.8} /> Public certificate verification</a>
          <button type="button" onClick={() => setShowPreview(true)}><Printer size={14} strokeWidth={1.8} /> Print preview</button>
        </div>
      </div>

      {showPreview && (
        <div className="certificate-preview-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowPreview(false); }}>
          <div className="certificate-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="certificate-preview-title">
            <div className="certificate-preview-dialog-head">
              <div>
                <p className="certificate-section-kicker">Template inspection</p>
                <h2 id="certificate-preview-title">Official Certificate Design</h2>
              </div>
              <div className="certificate-preview-dialog-actions">
                <button type="button" onClick={() => window.print()}><Printer size={14} strokeWidth={1.7} /> Print preview</button>
                <button type="button" disabled><Download size={14} strokeWidth={1.7} /> Download awaits issuance</button>
              </div>
              <button type="button" className="certificate-preview-close" onClick={() => setShowPreview(false)} aria-label="Close certificate preview">×</button>
            </div>
            <div className="certificate-print-root"><CertificateDocument isDesignPreview /></div>
          </div>
        </div>
      )}
    </section>
  );
}

export default CertificateSection;
