import { useState } from 'react';
import { ArrowLeft, BadgeCheck, Search, ShieldCheck } from 'lucide-react';

function CertificateVerificationPage() {
  const [certificateId, setCertificateId] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);

  return (
    <main className="certificate-verification-page">
      <div className="certificate-verification-shell">
        <a className="certificate-verification-back" href="#"><ArrowLeft size={15} strokeWidth={1.8} /> Back to USC Alpha</a>
        <div className="certificate-verification-mark" aria-hidden="true"><ShieldCheck size={27} strokeWidth={1.3} /></div>
        <p className="certificate-verification-kicker">USC Alpha · Public Service</p>
        <h1>Certificate Verification</h1>
        <p className="certificate-verification-intro">Confirm the authenticity of an official USC Alpha membership certificate by entering its permanent Certificate ID.</p>

        <form
          className="certificate-verification-form"
          onSubmit={(event) => { event.preventDefault(); setHasSubmitted(true); }}
        >
          <label htmlFor="certificate-id">Certificate ID</label>
          <div className="certificate-verification-input-row">
            <input
              id="certificate-id"
              type="text"
              value={certificateId}
              onChange={(event) => { setCertificateId(event.target.value); setHasSubmitted(false); }}
              placeholder="Enter Certificate ID"
              autoComplete="off"
            />
            <button type="submit"><Search size={16} strokeWidth={1.8} /> Verify</button>
          </div>
        </form>

        {hasSubmitted ? (
          <div className="certificate-verification-result certificate-verification-result-pending" role="status">
            <BadgeCheck size={22} strokeWidth={1.4} />
            <div>
              <h2>Verification service not yet active</h2>
              <p>The secure certificate service will return an authenticity result here once the approved integration is connected. No certificate record was checked.</p>
            </div>
          </div>
        ) : (
          <div className="certificate-verification-result certificate-verification-result-neutral">
            <ShieldCheck size={22} strokeWidth={1.4} />
            <div>
              <h2>Secure verification is coming soon</h2>
              <p>Verification results will reveal only the minimum information needed to confirm certificate authenticity.</p>
            </div>
          </div>
        )}

        <p className="certificate-verification-note">Certificate ID is separate from Member ID. No private member directory or personal information is exposed through this service.</p>
      </div>
    </main>
  );
}

export default CertificateVerificationPage;
