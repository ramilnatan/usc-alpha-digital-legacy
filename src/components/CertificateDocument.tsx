import { QrCode } from 'lucide-react';
import signatureImage from '@/assets/images/mydigitalsignature.png';
import type { CertificateMemberData, CertificateDocumentProps } from '@/data/certificateTypes';

const previewData: CertificateMemberData = {
  fullName: '[MEMBER FULL NAME]',
  memberId: '[MEMBER ID]',
  certificateId: '[CERTIFICATE ID]',
  membershipType: '[MEMBERSHIP TYPE]',
  membershipMonth: '[MONTH]',
  membershipYear: '[YEAR]',
  issueDate: '[ISSUE DATE]',
};

function CertificateDocument({ data, isDesignPreview = false, verificationUrl }: CertificateDocumentProps) {
  const certificate = data ?? previewData;
  const isPreview = isDesignPreview || !data;

  return (
    <article className={`certificate-document ${isPreview ? 'certificate-document-preview' : ''}`} aria-label="USC Alpha membership certificate">
      <div className="certificate-border certificate-border-outer" aria-hidden="true" />
      <div className="certificate-border certificate-border-inner" aria-hidden="true" />
      <div className="certificate-document-content">
        <header className="certificate-header">
          <img className="certificate-logo" src="/assets/images/USC_ALpha_LOGO.jpeg" alt="USC Alpha official crest" />
          <div className="certificate-branding">
            <p className="certificate-order-name">ALPHA KAPPA RHO</p>
            <p className="certificate-chapter-name">USC ALPHA</p>
          </div>
          <div className="certificate-identification">
            <p><span>Certificate ID</span><strong>{certificate.certificateId}</strong></p>
            <p><span>Member ID</span><strong>{certificate.memberId}</strong></p>
          </div>
        </header>

        <div className="certificate-rule" aria-hidden="true"><span /></div>

        <main className="certificate-body">
          {isPreview && <p className="certificate-preview-stamp">DESIGN PREVIEW — NOT AN ISSUED CERTIFICATE</p>}
          <p className="certificate-title-kicker">Official Membership Document</p>
          <h1>Certificate of Membership</h1>
          <p className="certificate-statement">This is to certify that</p>
          <p className="certificate-member-name">{certificate.fullName}</p>
          <p className="certificate-member-statement">is an official member of USC Alpha, the Mother Chapter of AKRHO Cebu,</p>
          <p className="certificate-supporting-statement">with the following membership details.</p>

          <dl className="certificate-details">
            <div><dt>Membership Type</dt><dd>{certificate.membershipType}</dd></div>
            <div><dt>Membership Month</dt><dd>{certificate.membershipMonth}</dd></div>
            <div><dt>Membership Year</dt><dd>{certificate.membershipYear}</dd></div>
            <div><dt>Chapter</dt><dd>USC Alpha</dd></div>
            <div><dt>Issue Date</dt><dd>{certificate.issueDate}</dd></div>
          </dl>
        </main>

        <footer className="certificate-footer">
          <div className="certificate-qr-area" aria-label="Optional certificate verification area">
            {verificationUrl ? <QrCode size={54} strokeWidth={1.3} aria-label="Certificate verification QR code" /> : <div className="certificate-qr-placeholder"><QrCode size={28} strokeWidth={1.2} aria-hidden="true" /><span>Verification QR<br />reserved</span></div>}
          </div>
          <div className="certificate-footer-note">Issued under the authority of USC Alpha, the Mother Chapter of AKRHO Cebu.</div>
          <div className="certificate-signature-area">
            <img src={signatureImage} alt="Founder electronic signature" />
            <p className="certificate-signatory">Brod. Engr. Ramil Villegas Natan</p>
            <p>Founder / Organizer, USC Alpha</p>
          </div>
        </footer>
      </div>
    </article>
  );
}

export default CertificateDocument;
