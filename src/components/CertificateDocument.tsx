import signatureImage from '@/assets/images/usc-alpha-founder-signature-clean.png';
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

function CertificateDocument({ data, isDesignPreview = false }: CertificateDocumentProps) {
  const certificate = data ?? previewData;
  const isPreview = isDesignPreview || !data;

  return (
    <article
      className={`certificate-document ${isPreview ? 'certificate-document-preview' : ''}`}
      aria-label="USC Alpha membership certificate"
    >
      <div className="certificate-border certificate-border-outer" aria-hidden="true" />
      <div className="certificate-border certificate-border-inner" aria-hidden="true" />

            <svg
        className="certificate-ornament-layer"
        viewBox="0 0 1200 800"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="uscAlphaCertificateGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f7e5b1" />
            <stop offset="35%" stopColor="#b58a3d" />
            <stop offset="65%" stopColor="#f0d38b" />
            <stop offset="100%" stopColor="#96702c" />
          </linearGradient>
          <linearGradient id="uscAlphaCertificateGoldFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f3d999" stopOpacity=".32" />
            <stop offset="100%" stopColor="#96702c" stopOpacity=".08" />
          </linearGradient>
          <linearGradient id="uscAlphaCertificateGreen" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#28764d" />
            <stop offset="45%" stopColor="#0b5038" />
            <stop offset="100%" stopColor="#083f2b" />
          </linearGradient>
          <linearGradient id="uscAlphaCertificateGreenFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#28764d" stopOpacity=".32" />
            <stop offset="100%" stopColor="#083f2b" stopOpacity=".18" />
          </linearGradient>

          <g id="uscAlphaRoyalCorner"
             fill="none"
             stroke="url(#uscAlphaCertificateGreen)"
             strokeWidth="2.2"
             strokeLinecap="round"
             strokeLinejoin="round">

            <path d="M4 158 C28 141 23 111 42 85 C60 60 95 57 119 36 C137 20 143 7 139 -5" />
            <path d="M12 148 C39 125 35 103 55 81 C77 58 108 53 128 27" />
            <path d="M28 128 C12 109 17 87 34 72 C50 91 48 111 28 128Z"
                  fill="url(#uscAlphaCertificateGreenFill)" />
            <path d="M49 91 C34 71 42 47 62 35 C76 55 70 78 49 91Z"
                  fill="url(#uscAlphaCertificateGreenFill)" />
            <path d="M83 62 C76 39 94 18 117 16 C116 39 103 57 83 62Z"
                  fill="url(#uscAlphaCertificateGreenFill)" />
            <path d="M117 38 C121 17 145 3 165 10 C157 32 138 45 117 38Z"
                  fill="url(#uscAlphaCertificateGreenFill)" />
            <path d="M51 145 C59 119 87 110 108 124 C93 148 69 158 51 145Z"
                  fill="url(#uscAlphaCertificateGreenFill)" />
            <path d="M10 158 C31 165 45 184 44 204 C21 196 10 178 10 158Z"
                  fill="url(#uscAlphaCertificateGreenFill)" />
            <path d="M20 153 C42 145 57 128 67 107" />
            <path d="M42 85 C59 91 71 106 73 124" />
            <path d="M80 62 C95 67 108 80 111 96" />
            <path d="M82 108 C65 89 73 65 93 61 C111 59 120 74 110 86 C103 94 92 87 97 78" />
            <path d="M4 158 C-5 146 -2 134 8 127" />
            <path d="M5 166 C18 179 30 191 31 209" />
            <path d="M142 17 C160 12 174 22 178 37 C160 42 147 34 142 17Z" />
            <path d="M128 38 C149 41 162 54 161 72 C141 68 131 56 128 38Z" />
            <path d="M16 43 C32 23 53 13 73 14" />
            <path d="M11 31 C32 10 58 1 81 5" />

            <circle cx="5" cy="158" r="4" fill="#d8b15a" />
            <circle cx="139" cy="8" r="4" fill="#d8b15a" />
            <circle cx="83" cy="62" r="3" fill="#e7c77d" />
            <circle cx="117" cy="38" r="2.5" fill="#e7c77d" />
          </g>

          <g id="uscAlphaSideFiligree"
             fill="none"
             stroke="url(#uscAlphaCertificateGreen)"
             strokeWidth="1.8"
             strokeLinecap="round"
             strokeLinejoin="round">
            <path d="M8 0 C29 29 -6 58 9 88 C25 119 25 145 8 176 C-8 207 1 236 13 264 C25 292 25 320 8 350" />
            <path d="M11 49 C30 35 45 42 49 57 C32 68 18 64 11 49Z"
                  fill="url(#uscAlphaCertificateGreenFill)" />
            <path d="M8 88 C-5 76 -5 60 7 50" />
            <path d="M10 136 C30 122 45 130 48 147 C31 159 17 154 10 136Z"
                  fill="url(#uscAlphaCertificateGreenFill)" />
            <path d="M9 177 C-5 165 -4 149 7 138" />
            <path d="M10 225 C30 211 45 220 48 236 C31 248 17 243 10 225Z"
                  fill="url(#uscAlphaCertificateGreenFill)" />
            <path d="M9 265 C-5 253 -4 237 7 226" />
            <path d="M10 314 C30 300 45 309 48 326 C31 337 17 332 10 314Z"
                  fill="url(#uscAlphaCertificateGreenFill)" />
            <path d="M7 350 C-2 340 -3 327 7 316" />
            <circle cx="8" cy="177" r="3" fill="#d8b15a" />
          </g>

          <g id="uscAlphaRoyalMedallion"
             fill="none"
             stroke="url(#uscAlphaCertificateGold)"
             strokeWidth="2"
             strokeLinecap="round"
             strokeLinejoin="round">
            <path d="M-170 0 C-137 -2 -128 -19 -100 -17 C-74 -15 -72 8 -48 11 C-27 13 -18 -10 0 -17 C18 -10 27 13 48 11 C72 8 74 -15 100 -17 C128 -19 137 -2 170 0" />
            <path d="M-113 0 C-88 26 -52 26 -25 0 C-52 -26 -88 -26 -113 0Z"
                  fill="url(#uscAlphaCertificateGoldFill)" />
            <path d="M113 0 C88 26 52 26 25 0 C52 -26 88 -26 113 0Z"
                  fill="url(#uscAlphaCertificateGoldFill)" />
            <path d="M-50 0 C-32 -21 -17 -24 0 -9 C17 -24 32 -21 50 0 C32 21 17 24 0 9 C-17 24 -32 21 -50 0Z" />
            <path d="M-18 0 C-11 -13 -5 -17 0 -21 C5 -17 11 -13 18 0 C11 13 5 17 0 21 C-5 17 -11 13 -18 0Z"
                  fill="url(#uscAlphaCertificateGoldFill)" />
            <circle cx="0" cy="0" r="7" fill="#d8b15a" />
            <circle cx="-124" cy="0" r="3" fill="#d8b15a" />
            <circle cx="124" cy="0" r="3" fill="#d8b15a" />
          </g>
        </defs>

        <rect x="12" y="12" width="1176" height="776" rx="10"
              fill="none" stroke="url(#uscAlphaCertificateGold)" strokeWidth="3" />
        <rect x="20" y="20" width="1160" height="760" rx="7"
              fill="none" stroke="#f0d99e" strokeWidth="1.2" />
        <rect x="27" y="27" width="1146" height="746" rx="5"
              fill="none" stroke="#b58a3d" strokeWidth="1.4" strokeDasharray="1 8" />
        <rect x="34" y="34" width="1132" height="732" rx="3"
              fill="none" stroke="#96702c" strokeWidth="0.8" />

        <use href="#uscAlphaRoyalCorner" transform="translate(28 28)" />
        <use href="#uscAlphaRoyalCorner" transform="translate(1172 28) scale(-1 1)" />
        <use href="#uscAlphaRoyalCorner" transform="translate(28 772) scale(1 -1)" />
        <use href="#uscAlphaRoyalCorner" transform="translate(1172 772) scale(-1 -1)" />

        <use href="#uscAlphaSideFiligree" transform="translate(13 225)" />
        <use href="#uscAlphaSideFiligree" transform="translate(1187 225) scale(-1 1)" />

        <use href="#uscAlphaRoyalMedallion" transform="translate(600 20)" />
        <use href="#uscAlphaRoyalMedallion" transform="translate(600 780) scale(1 -1)" />

        <g fill="none" stroke="#e7ca87" strokeWidth="1" opacity=".95">
          <path d="M185 16 C255 12 320 22 390 16" />
          <path d="M810 16 C880 22 945 12 1015 16" />


          <path d="M16 390 C12 430 22 470 16 510" />
          <path d="M1184 390 C1188 430 1178 470 1184 510" />
        </g>
      </svg>

      <div className="certificate-document-content">
        <header className="certificate-header">
          <div className="certificate-crest">
            <img
              className="certificate-logo"
              src="/assets/images/USC_Alpha_LOGO_B_circle.png"
              alt="USC Alpha official circular crest"
            />
          </div>

          <div className="certificate-branding">

            <p className="certificate-chapter-name">USC ALPHA</p>
            <p className="certificate-chapter-motto">CEBU MOTHER CHAPTER</p>
            <p className="certificate-established">ESTABLISHED SEPTEMBER 12, 1990</p>
          </div>

          <div className="certificate-identification">
            <p>
              <span>Certificate ID</span>
              <strong>{certificate.certificateId}</strong>
            </p>
            <p>
              <span>Permanent Member ID</span>
              <strong>{certificate.memberId}</strong>
            </p>
          </div>
        </header>

        <div className="certificate-rule" aria-hidden="true">
          <span />
        </div>

        <main className="certificate-body">
          {isPreview && (
            <p className="certificate-preview-stamp">
              DESIGN PREVIEW - NOT AN ISSUED CERTIFICATE
            </p>
          )}

          <p className="certificate-title-kicker">OFFICIAL BROTHERHOOD RECORD</p>
          <h1>Certificate of Membership</h1>
          <p className="certificate-statement">This is to certify that</p>
          <p className="certificate-member-name">{certificate.fullName}</p>
          <p className="certificate-member-statement">
            is an official member of USC Alpha, the Mother Chapter of AKRHO Cebu,
          </p>
          <p className="certificate-supporting-statement">
            with the following membership details.
          </p>

          <dl className="certificate-details">
            <div>
              <dt>Membership Type</dt>
              <dd>{certificate.membershipType}</dd>
            </div>
            <div>
              <dt>Membership Month</dt>
              <dd>{certificate.membershipMonth}</dd>
            </div>
            <div>
              <dt>Membership Year</dt>
              <dd>{certificate.membershipYear}</dd>
            </div>
            <div>
              <dt>Chapter</dt>
              <dd>USC Alpha</dd>
            </div>
            <div>
              <dt>Issue Date</dt>
              <dd>{certificate.issueDate}</dd>
            </div>
          </dl>
        </main>

        <footer className="certificate-footer">
          <div className="certificate-footer-origin">
            <p className="certificate-footer-order">ALPHA KAPPA RHO</p>
            <p className="certificate-footer-chapter">USC ALPHA</p>
            <p>CEBU MOTHER CHAPTER</p>
            <p>ESTABLISHED SEPTEMBER 12, 1990</p>
          </div>

          <div className="certificate-footer-note">
            Issued under the authority of USC Alpha,
            the Mother Chapter of AKRHO Cebu, Philippines.
          </div>

          <div className="certificate-signature-area">
            <img src={signatureImage} alt="Founder handwritten signature" />
            <span className="certificate-signature-line" />
            <p className="certificate-signatory">Brod. Engr. Ramil Villegas Natan</p>
            <p>Founder / Organizer, USC Alpha</p>
          </div>
        </footer>
      </div>
    </article>
  );
}

export default CertificateDocument;
