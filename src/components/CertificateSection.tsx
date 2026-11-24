import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Clock3,
  ExternalLink,
  FileCheck2,
  Loader2,
  Printer,
  RefreshCw,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import CertificateDocument from '@/components/CertificateDocument';
import {
  isMembershipType,
  MEMBERSHIP_TYPE_LABELS,
} from '@/components/MemberEncodingForm';
import { supabase } from '@/lib/supabase';
import type {
  CertificateRequestResultRow,
  CertificateRequestStatus,
  MyCertificateOverviewRow,
  OfficialCertificateStatus,
} from '@/data/certificateServiceTypes';
import type { CertificateMemberData } from '@/data/certificateTypes';

const MEMBERSHIP_MONTH_LABELS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isValidTimestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    Number.isFinite(Date.parse(value))
  );
}

function isNullableTimestamp(value: unknown): value is string | null {
  return value === null || isValidTimestamp(value);
}

function isRequestStatus(value: unknown): value is CertificateRequestStatus {
  return value === 'PENDING' || value === 'REJECTED' || value === 'ISSUED';
}

function isCertificateStatus(value: unknown): value is OfficialCertificateStatus {
  return value === 'ISSUED' || value === 'REVOKED';
}

function formatManilaDate(value: string): string {
  return new Intl.DateTimeFormat('en-PH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(new Date(value));
}

function getMembershipMonthLabel(month: number): string {
  return MEMBERSHIP_MONTH_LABELS[month - 1] ?? `Month ${month}`;
}

function validateOverviewResponse(data: unknown): MyCertificateOverviewRow {
  if (!Array.isArray(data) || data.length !== 1 || !isRecord(data[0])) {
    throw new Error('The certificate overview did not return exactly one record.');
  }

  const row = data[0];

  if (
    !isNonEmptyString(row.member_id) ||
    !isNonEmptyString(row.member_name) ||
    !isMembershipType(row.membership_type) ||
    !Number.isInteger(row.membership_month) ||
    (row.membership_month as number) < 1 ||
    (row.membership_month as number) > 12 ||
    !Number.isInteger(row.membership_year) ||
    (row.membership_year as number) < 1
  ) {
    throw new Error('The member certificate overview contains invalid membership information.');
  }

  if (row.latest_request_id === null) {
    if (
      row.latest_request_status !== null ||
      row.latest_request_at !== null ||
      row.rejection_reason !== null
    ) {
      throw new Error('The certificate request information is inconsistent.');
    }
  } else if (
    !isNonEmptyString(row.latest_request_id) ||
    !isRequestStatus(row.latest_request_status) ||
    !isValidTimestamp(row.latest_request_at) ||
    !isNullableString(row.rejection_reason)
  ) {
    throw new Error('The certificate request information is incomplete.');
  } else {
    if (
      row.latest_request_status === 'REJECTED' &&
      !isNonEmptyString(row.rejection_reason)
    ) {
      throw new Error('The rejected request has no valid rejection reason.');
    }

    if (
      row.latest_request_status !== 'REJECTED' &&
      row.rejection_reason !== null
    ) {
      throw new Error('The certificate request contains an unexpected rejection reason.');
    }
  }

  if (row.certificate_id === null) {
    if (
      row.certificate_status !== null ||
      row.issued_at !== null ||
      row.revoked_at !== null ||
      row.certificate_member_id !== null ||
      row.certificate_member_name !== null ||
      row.certificate_membership_type !== null ||
      row.certificate_membership_month !== null ||
      row.certificate_membership_year !== null
    ) {
      throw new Error('The certificate snapshot is inconsistent with its certificate ID.');
    }
  } else {
    if (
      !isNonEmptyString(row.certificate_id) ||
      !isCertificateStatus(row.certificate_status) ||
      !isValidTimestamp(row.issued_at) ||
      !isNonEmptyString(row.certificate_member_id) ||
      !isNonEmptyString(row.certificate_member_name) ||
      !isMembershipType(row.certificate_membership_type) ||
      !Number.isInteger(row.certificate_membership_month) ||
      (row.certificate_membership_month as number) < 1 ||
      (row.certificate_membership_month as number) > 12 ||
      !Number.isInteger(row.certificate_membership_year) ||
      (row.certificate_membership_year as number) < 1 ||
      !isNullableTimestamp(row.revoked_at)
    ) {
      throw new Error('The permanent certificate snapshot is incomplete or invalid.');
    }

    if (
      (row.certificate_status === 'REVOKED' && row.revoked_at === null) ||
      (row.certificate_status === 'ISSUED' && row.revoked_at !== null)
    ) {
      throw new Error('The certificate status and revocation date are inconsistent.');
    }
  }

  return row as unknown as MyCertificateOverviewRow;
}

function validateRequestResponse(data: unknown): CertificateRequestResultRow {
  if (!Array.isArray(data) || data.length !== 1 || !isRecord(data[0])) {
    throw new Error('The certificate request did not return exactly one record.');
  }

  const row = data[0];

  if (
    !isNonEmptyString(row.request_id) ||
    row.request_status !== 'PENDING' ||
    !isValidTimestamp(row.requested_at)
  ) {
    throw new Error('The certificate request response is incomplete or invalid.');
  }

  return row as unknown as CertificateRequestResultRow;
}

function buildCertificateData(
  overview: MyCertificateOverviewRow | null,
): CertificateMemberData | null {
  if (
    !overview ||
    overview.certificate_status !== 'ISSUED' ||
    !overview.certificate_id ||
    !overview.issued_at ||
    !overview.certificate_member_id ||
    !overview.certificate_member_name ||
    !overview.certificate_membership_type ||
    overview.certificate_membership_month === null ||
    overview.certificate_membership_year === null ||
    !isMembershipType(overview.certificate_membership_type)
  ) {
    return null;
  }

  return {
    fullName: overview.certificate_member_name,
    memberId: overview.certificate_member_id,
    certificateId: overview.certificate_id,
    membershipType: MEMBERSHIP_TYPE_LABELS[overview.certificate_membership_type],
    membershipMonth: getMembershipMonthLabel(overview.certificate_membership_month),
    membershipYear: String(overview.certificate_membership_year),
    issueDate: formatManilaDate(overview.issued_at),
  };
}

function CertificateSection() {
  const [overview, setOverview] = useState<MyCertificateOverviewRow | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const isMountedRef = useRef(true);
  const overviewRequestRef = useRef(0);
  const requestInFlightRef = useRef(false);

  const refreshOverview = useCallback(async (): Promise<MyCertificateOverviewRow | null> => {
    const requestId = ++overviewRequestRef.current;

    if (isMountedRef.current) {
      setIsLoading(true);
      setLoadError(null);
    }

    try {
      const { data, error } = await supabase.rpc('get_my_certificate_overview');

      if (error) throw error;

      const result = validateOverviewResponse(data);

      if (
        isMountedRef.current &&
        requestId === overviewRequestRef.current
      ) {
        setOverview(result);

        if (result.certificate_status === 'REVOKED') {
          setShowPreview(false);
        }
      }

      return result;
    } catch (cause) {
      console.error('Unable to load the member certificate overview:', cause);

      if (
        isMountedRef.current &&
        requestId === overviewRequestRef.current
      ) {
        setLoadError(
          'Your certificate information could not be loaded. Please refresh and try again.',
        );
      }

      return null;
    } finally {
      if (
        isMountedRef.current &&
        requestId === overviewRequestRef.current
      ) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    void refreshOverview();

    return () => {
      isMountedRef.current = false;
      overviewRequestRef.current += 1;
    };
  }, [refreshOverview]);

  const certificateData = useMemo(
    () => buildCertificateData(overview),
    [overview],
  );

  const isIssued = overview?.certificate_status === 'ISSUED';
  const isRevoked = overview?.certificate_status === 'REVOKED';
  const isPending = overview?.latest_request_status === 'PENDING';
  const isRejected = overview?.latest_request_status === 'REJECTED';

  const canRequest = Boolean(
    overview &&
    overview.certificate_status === null &&
    (overview.latest_request_status === null ||
      overview.latest_request_status === 'REJECTED'),
  );

  const handleRequestCertificate = async (): Promise<void> => {
    if (
      !overview ||
      !canRequest ||
      isRequesting ||
      requestInFlightRef.current
    ) {
      return;
    }

    requestInFlightRef.current = true;
    setIsRequesting(true);
    setActionError(null);
    setActionNotice(null);

    try {
      const { data, error } = await supabase.rpc('request_my_certificate');

      if (error) throw error;

      const result = validateRequestResponse(data);
      const refreshed = await refreshOverview();

      if (!isMountedRef.current) return;

      if (refreshed?.latest_request_status === 'PENDING') {
        setActionNotice(
          refreshed.latest_request_id === result.request_id
            ? 'Your certificate request has been successfully submitted and is awaiting administrator review.'
            : 'A pending certificate request is now active for your membership.',
        );
        setActionError(null);
      } else if (!refreshed) {
        setActionNotice(
          'The request was accepted by the database, but the latest status could not be refreshed. Please refresh before taking another action.',
        );
      } else {
        setActionError(
          'The request response was received, but the refreshed status does not show a pending request. Please contact an administrator before trying again.',
        );
      }
    } catch (cause) {
      console.error('Certificate request outcome could not be confirmed:', cause);

      const refreshed = await refreshOverview();

      if (!isMountedRef.current) return;

      if (refreshed?.latest_request_status === 'PENDING') {
        setActionNotice(
          'A pending certificate request is recorded for your membership. No duplicate request was submitted.',
        );
        setActionError(null);
      } else {
        setActionError(
          'We could not confirm the request outcome. Please refresh your certificate status before trying again.',
        );
      }
    } finally {
      requestInFlightRef.current = false;

      if (isMountedRef.current) {
        setIsRequesting(false);
      }
    }
  };

  const statusClass = isIssued
    ? 'certificate-status-card-issued'
    : isRevoked
      ? 'certificate-status-card-revoked'
      : isPending
        ? 'certificate-status-card-pending'
        : isRejected
          ? 'certificate-status-card-rejected'
          : '';

  const statusTitle = isIssued
    ? 'Certificate Issued'
    : isRevoked
      ? 'Certificate Revoked'
      : isPending
        ? 'Request Pending'
        : isRejected
          ? 'Request Rejected'
          : 'No certificate issued yet';

  const statusDescription = isIssued
    ? 'Your official membership certificate has been issued. Its Certificate ID, membership details, and issue date are permanently preserved for future viewing and reprinting.'
    : isRevoked
      ? 'This permanent certificate has been revoked and is no longer valid. It remains part of your official membership record and cannot be replaced with another certificate.'
      : isPending
        ? `Your request was submitted on ${formatManilaDate(overview!.latest_request_at!)} and is awaiting administrator review. You do not need to submit another request.`
        : isRejected
          ? 'Your previous certificate request was rejected. Review the administrator reason below before submitting a new request.'
          : 'Your official certificate has not yet been issued. You may submit a request for administrator review. No Certificate ID or issue date is generated until issuance.';

  return (
    <section
      id="membership-certificate"
      className="certificate-section"
      aria-labelledby="certificate-section-title"
    >
      <div className="certificate-section-inner">
        <div className="certificate-section-copy">
          <p className="certificate-section-kicker">Permanent Membership Record</p>
          <h2 id="certificate-section-title">My Membership Certificate</h2>
          <p>
            Your official certificate is based on your verified membership
            information and retains one permanent Certificate ID for every
            future view or reprint.
          </p>
        </div>

        {isLoading && !overview && (
          <div className="certificate-status-card" role="status" aria-live="polite">
            <div className="certificate-status-icon">
              <Loader2 size={22} className="encoding-busy-icon" />
            </div>
            <div>
              <p className="certificate-status-label">Certificate status</p>
              <h3>Loading your certificate record</h3>
              <p className="certificate-status-copy">
                Securely retrieving your membership certificate information.
              </p>
            </div>
          </div>
        )}

        {loadError && !overview && (
          <div className="certificate-service-message certificate-service-message-error" role="alert">
            <AlertTriangle size={18} aria-hidden="true" />
            <div>
              <p>{loadError}</p>
              <button
                type="button"
                className="certificate-refresh-button"
                onClick={() => void refreshOverview()}
                disabled={isLoading}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Try Again
              </button>
            </div>
          </div>
        )}

        {loadError && overview && (
          <p className="certificate-service-message certificate-service-message-error" role="alert">
            {loadError} The information below is the last successfully retrieved status.
          </p>
        )}

        {overview && (
          <div className={`certificate-status-card ${statusClass}`}>
            <div className="certificate-status-icon">
              {isIssued ? (
                <BadgeCheck size={22} strokeWidth={1.5} />
              ) : isRevoked ? (
                <ShieldAlert size={22} strokeWidth={1.5} />
              ) : isPending ? (
                <Clock3 size={22} strokeWidth={1.5} />
              ) : isRejected ? (
                <AlertTriangle size={22} strokeWidth={1.5} />
              ) : (
                <FileCheck2 size={22} strokeWidth={1.5} />
              )}
            </div>

            <div>
              <p className="certificate-status-label">Certificate status</p>
              <h3>{statusTitle}</h3>
              <p className="certificate-status-copy">{statusDescription}</p>

              {isIssued && certificateData && (
                <div className="certificate-member-status-details">
                  <p>
                    <span>Permanent Certificate ID</span>
                    <code>{certificateData.certificateId}</code>
                  </p>
                  <p>
                    <span>Official issue date</span>
                    <strong>{certificateData.issueDate}</strong>
                  </p>
                </div>
              )}

              {isRevoked && overview.certificate_id && (
                <div className="certificate-member-status-details">
                  <p>
                    <span>Permanent Certificate ID</span>
                    <code>{overview.certificate_id}</code>
                  </p>
                  {overview.issued_at && (
                    <p>
                      <span>Original issue date</span>
                      <strong>{formatManilaDate(overview.issued_at)}</strong>
                    </p>
                  )}
                  {overview.revoked_at && (
                    <p>
                      <span>Revocation date</span>
                      <strong>{formatManilaDate(overview.revoked_at)}</strong>
                    </p>
                  )}
                </div>
              )}

              {isRejected && overview.rejection_reason && (
                <div className="certificate-rejection-reason">
                  <strong>Administrator's reason</strong>
                  <p>{overview.rejection_reason}</p>
                </div>
              )}

              {actionNotice && (
                <p className="certificate-service-message certificate-service-message-success" role="status">
                  {actionNotice}
                </p>
              )}

              {actionError && (
                <p className="certificate-service-message certificate-service-message-error" role="alert">
                  {actionError}
                </p>
              )}
            </div>

            <div className="certificate-status-actions">
              {canRequest && (
                <button
                  type="button"
                  className="certificate-preview-button"
                  onClick={() => void handleRequestCertificate()}
                  disabled={isRequesting || isLoading}
                  aria-busy={isRequesting}
                >
                  {isRequesting ? (
                    <Loader2 size={15} className="encoding-busy-icon" />
                  ) : (
                    <Send size={15} />
                  )}
                  {isRequesting
                    ? 'Submitting...'
                    : isRejected
                      ? 'Request Again'
                      : 'Request My Certificate'}
                </button>
              )}

              {isIssued && certificateData && (
                <button
                  type="button"
                  className="certificate-preview-button"
                  onClick={() => setShowPreview(true)}
                >
                  <FileCheck2 size={15} />
                  View / Print Certificate
                </button>
              )}

              {!isIssued && !isRevoked && (
                <button
                  type="button"
                  className="certificate-preview-button"
                  onClick={() => setShowPreview(true)}
                >
                  <FileCheck2 size={15} />
                  View Design Preview
                </button>
              )}

              <button
                type="button"
                className="certificate-refresh-button"
                onClick={() => {
                  setActionError(null);
                  setActionNotice(null);
                  void refreshOverview();
                }}
                disabled={isLoading || isRequesting}
                aria-busy={isLoading}
              >
                {isLoading ? (
                  <Loader2 size={14} className="encoding-busy-icon" aria-hidden="true" />
                ) : (
                  <RefreshCw size={14} aria-hidden="true" />
                )}
                {isLoading ? 'Refreshing...' : 'Refresh Status'}
              </button>
            </div>
          </div>
        )}

        <div className="certificate-section-links">
          <a href="#certificate-verification">
            <ExternalLink size={14} strokeWidth={1.8} />
            Public certificate verification
          </a>

          {!isRevoked && (
            <button type="button" onClick={() => setShowPreview(true)}>
              <Printer size={14} strokeWidth={1.8} />
              {isIssued ? 'Print Certificate' : 'Print Design Preview'}
            </button>
          )}
        </div>
      </div>

      {showPreview && createPortal((
        <div
          className="certificate-preview-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowPreview(false);
          }}
        >
          <div
            className="certificate-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="certificate-preview-title"
          >
            <div className="certificate-preview-dialog-head">
              <div>
                <p className="certificate-section-kicker">
                  {isIssued ? 'Official issued record' : 'Template inspection'}
                </p>
                <h2 id="certificate-preview-title">
                  {isIssued ? 'Your Membership Certificate' : 'Official Certificate Design'}
                </h2>
              </div>

              <div className="certificate-preview-dialog-actions">
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={isRevoked || (isIssued && !certificateData)}
                >
                  <Printer size={14} strokeWidth={1.7} />
                  {isIssued ? 'Print Certificate' : 'Print Preview'}
                </button>
              </div>

              <button
                type="button"
                className="certificate-preview-close"
                onClick={() => setShowPreview(false)}
                aria-label="Close certificate preview"
              >
                <X size={18} />
              </button>
            </div>

            <div className="certificate-print-root">
              {isIssued && certificateData ? (
                <CertificateDocument data={certificateData} />
              ) : (
                <CertificateDocument isDesignPreview />
              )}
            </div>
          </div>
        </div>
      ), document.body)}
    </section>
  );
}

export default CertificateSection;
