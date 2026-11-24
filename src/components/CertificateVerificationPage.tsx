import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  FileQuestion,
  Loader2,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { isMembershipType, MEMBERSHIP_TYPE_LABELS } from '@/components/MemberEncodingForm';
import type { PublicCertificateVerificationRow } from '@/data/certificateServiceTypes';

const CERTIFICATE_ID_PATTERN =
  /^USC-ALPHA-CERT-[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjklmnpqrstuvwxyz23456789]{12}$/;


function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidTimestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    Number.isFinite(Date.parse(value))
  );
}

function getMembershipTypeLabel(value: unknown): string {
  return isMembershipType(value)
    ? MEMBERSHIP_TYPE_LABELS[value]
    : 'Unrecognized membership type';
}

function formatManilaDate(value: string): string {
  return new Intl.DateTimeFormat('en-PH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(new Date(value));
}

function validateVerificationResponse(
  data: unknown,
): PublicCertificateVerificationRow {
  if (!Array.isArray(data) || data.length !== 1 || !isRecord(data[0])) {
    throw new Error('The verification service returned an unexpected response.');
  }

  const row = data[0];

  if (typeof row.certificate_found !== 'boolean') {
    throw new Error('The verification result is incomplete.');
  }

  if (!row.certificate_found) {
    if (
      row.verification_status !== 'NOT_FOUND' ||
      row.certificate_id !== null ||
      row.member_id !== null ||
      row.member_name !== null ||
      row.membership_type !== null ||
      row.chapter !== null ||
      row.issued_at !== null
    ) {
      throw new Error('The not-found verification result is inconsistent.');
    }

    return row as unknown as PublicCertificateVerificationRow;
  }

  if (
    (row.verification_status !== 'VALID' &&
      row.verification_status !== 'REVOKED') ||
    !isNonEmptyString(row.certificate_id) ||
    !CERTIFICATE_ID_PATTERN.test(row.certificate_id) ||
    !isNonEmptyString(row.member_id) ||
    !isNonEmptyString(row.member_name) ||
    !isMembershipType(row.membership_type) ||
    !isNonEmptyString(row.chapter) ||
    !isValidTimestamp(row.issued_at)
  ) {
    throw new Error('The certificate verification record is incomplete or invalid.');
  }

  return row as unknown as PublicCertificateVerificationRow;
}

function CertificateVerificationPage() {
  const [certificateId, setCertificateId] = useState('');
  const [result, setResult] = useState<PublicCertificateVerificationRow | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [serviceError, setServiceError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      requestIdRef.current += 1;
    };
  }, []);

  const handleVerify = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();

    const normalizedId = certificateId.trim();

    setResult(null);
    setInputError(null);
    setServiceError(null);

    if (!normalizedId) {
      setInputError('Enter your Certificate ID to continue.');
      return;
    }

    if (!CERTIFICATE_ID_PATTERN.test(normalizedId)) {
      setInputError(
        'Enter a Certificate ID in the official USC-ALPHA-CERT format. Uppercase and lowercase characters must match exactly.',
      );
      return;
    }

    const requestId = ++requestIdRef.current;

    setIsVerifying(true);

    try {
      const { data, error } = await supabase.rpc(
        'verify_certificate',
        { p_certificate_id: normalizedId },
      );

      if (error) throw error;

      const verifiedResult = validateVerificationResponse(data);

      if (
        isMountedRef.current &&
        requestId === requestIdRef.current
      ) {
        setResult(verifiedResult);
      }
    } catch (cause) {
      console.error('Public certificate verification failed:', cause);

      if (
        isMountedRef.current &&
        requestId === requestIdRef.current
      ) {
        setServiceError(
          'The verification service is temporarily unavailable. No authenticity conclusion could be reached. Please try again.',
        );
      }
    } finally {
      if (
        isMountedRef.current &&
        requestId === requestIdRef.current
      ) {
        setIsVerifying(false);
      }
    }
  };

  const resultClass = result
    ? result.verification_status.toLowerCase()
    : '';

  return (
    <main className="certificate-verification-page">
      <div className="certificate-verification-shell">
        <a
          className="certificate-verification-back"
          href="#"
        >
          <ArrowLeft size={15} strokeWidth={1.8} />
          Back to USC Alpha
        </a>

        <div className="certificate-verification-mark" aria-hidden="true">
          <ShieldAlert size={27} strokeWidth={1.3} />
        </div>

        <p className="certificate-verification-kicker">
          USC Alpha &middot; Public Service
        </p>

        <h1>Certificate Verification</h1>

        <p className="certificate-verification-intro">
          Confirm the authenticity of an official USC Alpha membership
          certificate by entering its permanent Certificate ID.
        </p>

        <form
          className="certificate-verification-form"
          onSubmit={(event) => void handleVerify(event)}
        >
          <label htmlFor="certificate-id">Certificate ID</label>

          <div className="certificate-verification-input-row">
            <input
              id="certificate-id"
              name="certificate-id"
              type="text"
              value={certificateId}
              onChange={(event) => {
                setCertificateId(event.target.value);
                setResult(null);
                setInputError(null);
                setServiceError(null);
              }}
              placeholder="Enter Certificate ID"
              autoComplete="off"
              spellCheck={false}
              maxLength={27}
              aria-invalid={Boolean(inputError)}
              aria-describedby={inputError ? 'certificate-verification-input-error' : undefined}
              disabled={isVerifying}
              required
            />

            <button type="submit" disabled={isVerifying} aria-busy={isVerifying}>
              {isVerifying ? (
                <Loader2 size={16} className="encoding-busy-icon" />
              ) : (
                <Search size={16} strokeWidth={1.8} />
              )}
              {isVerifying ? 'Verifying...' : 'Verify'}
            </button>
          </div>

          {inputError && (
            <p
              id="certificate-verification-input-error"
              className="certificate-verification-input-error"
              role="alert"
            >
              {inputError}
            </p>
          )}
        </form>

        {isVerifying && (
          <div
            className="certificate-verification-result certificate-verification-result-neutral"
            role="status"
            aria-live="polite"
          >
            <Loader2 size={22} className="encoding-busy-icon" />
            <div>
              <h2>Checking certificate record</h2>
              <p>Contacting the secure USC Alpha verification service.</p>
            </div>
          </div>
        )}

        {serviceError && (
          <div
            className="certificate-verification-result certificate-verification-result-error"
            role="alert"
          >
            <AlertTriangle size={22} strokeWidth={1.5} />
            <div>
              <h2>Verification unavailable</h2>
              <p>{serviceError}</p>
            </div>
          </div>
        )}

        {result && (
          <div
            className={`certificate-verification-result certificate-verification-result-${resultClass}`}
            role="status"
            aria-live="polite"
          >
            {result.verification_status === 'VALID' ? (
              <BadgeCheck size={25} strokeWidth={1.5} />
            ) : result.verification_status === 'REVOKED' ? (
              <ShieldAlert size={25} strokeWidth={1.5} />
            ) : (
              <FileQuestion size={25} strokeWidth={1.5} />
            )}

            <div className="certificate-verification-result-content">
              <h2>
                {result.verification_status === 'VALID'
                  ? 'Valid Certificate'
                  : result.verification_status === 'REVOKED'
                    ? 'Certificate Revoked'
                    : 'Certificate Not Found'}
              </h2>

              <p>
                {result.verification_status === 'VALID'
                  ? 'The USC Alpha database confirms this as an officially issued and currently valid membership certificate.'
                  : result.verification_status === 'REVOKED'
                    ? 'This Certificate ID belongs to an official USC Alpha certificate, but the certificate has been permanently revoked and is no longer valid.'
                    : 'No issued USC Alpha certificate matches the Certificate ID entered. Check the exact characters and try again.'}
              </p>

              {result.certificate_found && (
                <dl className="certificate-verification-details">
                  <div>
                    <dt>Certificate ID</dt>
                    <dd><code>{result.certificate_id}</code></dd>
                  </div>
                  <div>
                    <dt>Permanent Member ID</dt>
                    <dd><code>{result.member_id}</code></dd>
                  </div>
                  <div>
                    <dt>Member Name</dt>
                    <dd>{result.member_name}</dd>
                  </div>
                  <div>
                    <dt>Membership Type</dt>
                    <dd>
                      {getMembershipTypeLabel(result.membership_type)}
                    </dd>
                  </div>
                  <div>
                    <dt>Chapter</dt>
                    <dd>{result.chapter}</dd>
                  </div>
                  <div>
                    <dt>Original Issue Date</dt>
                    <dd>{formatManilaDate(result.issued_at!)}</dd>
                  </div>
                </dl>
              )}
            </div>
          </div>
        )}

        {!result && !isVerifying && !serviceError && !inputError && (
          <div className="certificate-verification-result certificate-verification-result-neutral">
            <ShieldAlert size={22} strokeWidth={1.4} />
            <div>
              <h2>Secure public verification</h2>
              <p>
                Enter the permanent Certificate ID to check its authenticity.
                Only approved certificate information will be displayed.
              </p>
            </div>
          </div>
        )}

        <p className="certificate-verification-note">
          Certificate ID is separate from Member ID. This public service
          reveals only the minimum information required to confirm
          certificate authenticity. No private member directory or
          personal contact information is exposed.
        </p>
      </div>
    </main>
  );
}

export default CertificateVerificationPage;
