import { useCallback, useEffect, useRef, useState } from 'react';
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

const MEMBER_ID_PATTERN = /^USC-ALPHA-[A-Za-z0-9]{8}$/;

const MEMBERSHIP_TYPES = [
  'FOUNDER_ORGANIZER',
  'PIONEER',
  'SURVIVE',
  'WELCOME',
  'HONORARY',
] as const;

type MembershipType = (typeof MEMBERSHIP_TYPES)[number];

const PUBLIC_MEMBERSHIP_TYPE_LABELS: Record<MembershipType, string> = {
  FOUNDER_ORGANIZER: 'Founder / Organizer',
  PIONEER: 'Pioneer',
  SURVIVE: 'Survive',
  WELCOME: 'Welcome',
  HONORARY: 'Honorary',
};

type VerificationStatus = 'VALID' | 'NOT_VALID' | 'NOT_FOUND';
type MembershipStatus = 'ACTIVE' | 'INACTIVE';

type PublicMemberVerificationRow = {
  member_found: boolean;
  verification_status: VerificationStatus;
  member_id: string | null;
  member_name: string | null;
  membership_type: MembershipType | null;
  membership_status: MembershipStatus | null;
};

type VerificationSource = 'qr' | 'manual';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isMembershipType(value: unknown): value is MembershipType {
  return (
    typeof value === 'string' &&
    MEMBERSHIP_TYPES.includes(value as MembershipType)
  );
}

function createNotFoundResult(): PublicMemberVerificationRow {
  return {
    member_found: false,
    verification_status: 'NOT_FOUND',
    member_id: null,
    member_name: null,
    membership_type: null,
    membership_status: null,
  };
}

function validateVerificationResponse(
  data: unknown,
): PublicMemberVerificationRow {
  if (!Array.isArray(data) || data.length !== 1 || !isRecord(data[0])) {
    throw new Error('The member verification service returned an unexpected response.');
  }

  const row = data[0];

  if (typeof row.member_found !== 'boolean') {
    throw new Error('The member verification result is incomplete.');
  }

  if (!row.member_found) {
    if (
      row.verification_status !== 'NOT_FOUND' ||
      row.member_id !== null ||
      row.member_name !== null ||
      row.membership_type !== null ||
      row.membership_status !== null
    ) {
      throw new Error('The not-found verification result is inconsistent.');
    }

    return row as unknown as PublicMemberVerificationRow;
  }

  if (row.verification_status === 'NOT_VALID') {
    if (
      row.member_id !== null ||
      row.member_name !== null ||
      row.membership_type !== null ||
      row.membership_status !== null
    ) {
      throw new Error('The inactive verification result exposed member details.');
    }

    return row as unknown as PublicMemberVerificationRow;
  }

  if (
    row.verification_status !== 'VALID' ||
    row.membership_status !== 'ACTIVE' ||
    !isNonEmptyString(row.member_id) ||
    !MEMBER_ID_PATTERN.test(row.member_id) ||
    !isNonEmptyString(row.member_name) ||
    !isMembershipType(row.membership_type)
  ) {
    throw new Error('The member verification record is incomplete or inconsistent.');
  }

  return row as unknown as PublicMemberVerificationRow;
}

function getMembershipTypeLabel(value: MembershipType): string {
  return PUBLIC_MEMBERSHIP_TYPE_LABELS[value];
}

function MemberIdVerificationPage({ memberId }: { memberId: string | null }) {
  const [memberIdInput, setMemberIdInput] = useState(memberId ?? '');
  const [result, setResult] = useState<PublicMemberVerificationRow | null>(null);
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

  const runVerification = useCallback(async (
    rawMemberId: string,
    source: VerificationSource,
  ): Promise<void> => {
    const requestId = ++requestIdRef.current;
    const normalizedId = rawMemberId.trim();

    setResult(null);
    setInputError(null);
    setServiceError(null);
    setIsVerifying(false);

    if (!normalizedId) {
      if (source === 'manual') {
        setInputError('Enter your permanent Member ID to continue.');
      }
      return;
    }

    if (!MEMBER_ID_PATTERN.test(normalizedId)) {
      if (source === 'qr') {
        setResult(createNotFoundResult());
      } else {
        setInputError(
          'Enter a Member ID in the official USC-ALPHA format. The eight-character suffix is case-sensitive.',
        );
      }
      return;
    }

    setIsVerifying(true);

    try {
      const { data, error } = await supabase.rpc(
        'verify_member_id',
        { p_member_id: normalizedId },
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
      console.error('Public Member ID verification failed:', cause);

      if (
        isMountedRef.current &&
        requestId === requestIdRef.current
      ) {
        setServiceError(
          'The Member ID verification service is temporarily unavailable. No verification conclusion could be reached. Please try again.',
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
  }, []);

  useEffect(() => {
    if (memberId === null) {
      requestIdRef.current += 1;
      setMemberIdInput('');
      setResult(null);
      setIsVerifying(false);
      setInputError(null);
      setServiceError(null);
      return;
    }

    setMemberIdInput(memberId);
    void runVerification(memberId, 'qr');
  }, [memberId, runVerification]);

  const handleVerify = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void runVerification(memberIdInput, 'manual');
  };

  const resultClass = result
    ? result.verification_status.toLowerCase()
    : '';

  const isValidMember = result?.verification_status === 'VALID';
  const isInactiveMember = result?.verification_status === 'NOT_VALID';

  return (
    <main className="member-id-verification-page">
      <div className="member-id-verification-shell">
        <a
          className="member-id-verification-back"
          href="#"
        >
          <ArrowLeft size={15} strokeWidth={1.8} />
          Back to USC Alpha
        </a>

        <div className="member-id-verification-mark" aria-hidden="true">
          <BadgeCheck size={27} strokeWidth={1.3} />
        </div>

        <p className="member-id-verification-kicker">
          USC Alpha &middot; Public Service
        </p>

        <h1>Member ID Verification</h1>

        <p className="member-id-verification-intro">
          Confirm the validity and current membership status of a permanent
          USC Alpha Member ID.
        </p>

        <form
          className="member-id-verification-form"
          onSubmit={handleVerify}
        >
          <label htmlFor="member-id-verification-input">
            Permanent Member ID
          </label>

          <div className="member-id-verification-input-row">
            <input
              id="member-id-verification-input"
              name="member-id"
              type="text"
              value={memberIdInput}
              onChange={(event) => {
                requestIdRef.current += 1;
                setMemberIdInput(event.target.value);
                setResult(null);
                setIsVerifying(false);
                setInputError(null);
                setServiceError(null);
              }}
              placeholder="USC-ALPHA-XXXXXXXX"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={18}
              aria-invalid={Boolean(inputError)}
              aria-describedby={
                inputError ? 'member-id-verification-input-error' : undefined
              }
              disabled={isVerifying}
              required
            />

            <button
              type="submit"
              disabled={isVerifying}
              aria-busy={isVerifying}
            >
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
              id="member-id-verification-input-error"
              className="member-id-verification-input-error"
              role="alert"
            >
              {inputError}
            </p>
          )}
        </form>

        {isVerifying && (
          <div
            className="member-id-verification-result member-id-verification-result-neutral"
            role="status"
            aria-live="polite"
          >
            <Loader2 size={22} className="encoding-busy-icon" />
            <div>
              <h2>Checking Member ID</h2>
              <p>Contacting the USC Alpha verification service.</p>
            </div>
          </div>
        )}

        {serviceError && (
          <div
            className="member-id-verification-result member-id-verification-result-error"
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
            className={`member-id-verification-result member-id-verification-result-${resultClass}`}
            role="status"
            aria-live="polite"
          >
            {isValidMember ? (
              <BadgeCheck size={25} strokeWidth={1.5} />
            ) : isInactiveMember ? (
              <ShieldAlert size={25} strokeWidth={1.5} />
            ) : (
              <FileQuestion size={25} strokeWidth={1.5} />
            )}

            <div className="member-id-verification-result-content">
              <h2>
                {isValidMember
                  ? 'Member ID Valid'
                  : isInactiveMember
                    ? 'Member ID Not Valid'
                    : 'Member ID Not Found'}
              </h2>

              {!isInactiveMember && (
                <p>
                  {isValidMember
                    ? 'The USC Alpha database confirms that this permanent Member ID belongs to a currently active member.'
                    : 'No USC Alpha member record matches the Member ID provided. Check the exact characters and try again.'}
                </p>
              )}

              {isValidMember && (
                <dl className="member-id-verification-details">
                  <div>
                    <dt>Full Name</dt>
                    <dd className="member-id-verification-full-name">{result.member_name}</dd>
                  </div>
                  <div>
                    <dt>Membership Type</dt>
                    <dd>{getMembershipTypeLabel(result.membership_type!)}</dd>
                  </div>
                  <div>
                    <dt>Membership Status</dt>
                    <dd>{result.membership_status}</dd>
                  </div>
                  <div>
                    <dt>Permanent Member ID</dt>
                    <dd><code>{result.member_id}</code></dd>
                  </div>
                </dl>
              )}
            </div>
          </div>
        )}

        {!result && !isVerifying && !serviceError && !inputError && (
          <div className="member-id-verification-result member-id-verification-result-neutral">
            <ShieldAlert size={22} strokeWidth={1.4} />
            <div>
              <h2>Secure public verification</h2>
              <p>
                Scan a member's QR code or enter the permanent Member ID to
                check current membership validity.
              </p>
            </div>
          </div>
        )}

        <p className="member-id-verification-note">
          Member ID is a permanent identity identifier and is separate from
          Certificate ID. An inactive membership is not valid for current
          member verification. This service displays only the Member ID,
          member name, membership status, and membership type. No date of
          birth, address, contact details, or private member information is
          exposed.
        </p>
      </div>
    </main>
  );
}

export default MemberIdVerificationPage;