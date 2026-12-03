import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  isMembershipType,
  MEMBERSHIP_TYPE_LABELS,
  type MembershipType,
} from '@/components/MemberEncodingForm';
import { supabase } from '@/lib/supabase';

type MasterMemberRecord = {
  member_id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  membership_year: number;
  membership_month: number;
  membership_type: MembershipType;
  active: boolean;
};

type MonitoringReportRow = MasterMemberRecord & {
  account_linked: boolean;
};

interface AdminMemberMonitoringReportProps {
  onClose: () => void;
}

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

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function parseMasterMemberRecord(value: unknown): MasterMemberRecord {
  if (!isObjectRecord(value)) {
    throw new Error('The Master Member List contains an invalid record.');
  }

  const {
    member_id,
    first_name,
    middle_name,
    last_name,
    suffix,
    membership_year,
    membership_month,
    membership_type,
    active,
  } = value;

  if (
    typeof member_id !== 'string' ||
    !member_id.trim() ||
    typeof first_name !== 'string' ||
    !first_name.trim() ||
    (middle_name !== null && typeof middle_name !== 'string') ||
    typeof last_name !== 'string' ||
    !last_name.trim() ||
    (suffix !== null && typeof suffix !== 'string') ||
    typeof membership_year !== 'number' ||
    !Number.isInteger(membership_year) ||
    typeof membership_month !== 'number' ||
    !Number.isInteger(membership_month) ||
    membership_month < 1 ||
    membership_month > 12 ||
    !isMembershipType(membership_type) ||
    typeof active !== 'boolean'
  ) {
    throw new Error(
      'A Master Member record is incomplete or contains invalid membership information.',
    );
  }

  return {
    member_id,
    first_name,
    middle_name,
    last_name,
    suffix,
    membership_year,
    membership_month,
    membership_type,
    active,
  };
}

function getFullMemberName(record: MasterMemberRecord): string {
  return [
    record.first_name,
    record.middle_name,
    record.last_name,
    record.suffix,
  ]
    .filter((part): part is string =>
      Boolean(part && part.trim().length > 0),
    )
    .join(' ');
}

function formatMembershipDate(record: MasterMemberRecord): string {
  const month =
    MEMBERSHIP_MONTH_LABELS[record.membership_month - 1];

  return `${month} ${record.membership_year}`;
}

function getErrorMessage(cause: unknown): string {
  return cause instanceof Error
    ? cause.message
    : 'An unexpected error occurred while preparing the report.';
}

function AdminMemberMonitoringReport({
  onClose,
}: AdminMemberMonitoringReportProps) {
  const [reportRows, setReportRows] = useState<MonitoringReportRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<Date | null>(null);
  const requestSequenceRef = useRef(0);

  const loadReport = useCallback(async () => {
    const requestId = ++requestSequenceRef.current;

    setIsLoading(true);
    setLoadError(null);
    setReportRows([]);
    setGeneratedAt(null);

    try {
      const { data, error } = await supabase.rpc(
        'get_admin_master_member_list',
      );

      if (error) {
        throw error;
      }

      if (!Array.isArray(data)) {
        throw new Error(
          'The database did not return a valid Master Member List.',
        );
      }

      const members = data.map(parseMasterMemberRecord);
      const verifiedRows: MonitoringReportRow[] =
        new Array(members.length);

      // Limit concurrent requests while verifying every member account.
      let nextIndex = 0;
      const workerCount = Math.min(4, members.length);

      const workers = Array.from(
        { length: workerCount },
        async () => {
          while (true) {
            const index = nextIndex++;

            if (index >= members.length) {
              return;
            }

            const member = members[index];

            const { data: statusData, error: statusError } =
              await supabase.rpc(
                'get_admin_member_registration_status',
                { p_member_id: member.member_id },
              );

            if (statusError) {
              console.error(
                'Unable to verify account status for member:',
                member.member_id,
                statusError,
              );
              throw new Error(
                `Account status could not be verified for Member ID ${member.member_id}.`,
              );
            }

            if (
              !Array.isArray(statusData) ||
              statusData.length !== 1 ||
              !isObjectRecord(statusData[0])
            ) {
              throw new Error(
                `The account status response for Member ID ${member.member_id} was incomplete.`,
              );
            }

            const status = statusData[0];

            if (
              status.member_id !== member.member_id ||
              typeof status.member_active !== 'boolean' ||
              typeof status.account_linked !== 'boolean'
            ) {
              throw new Error(
                `The account status response for Member ID ${member.member_id} did not match the Master Member record.`,
              );
            }

            verifiedRows[index] = {
              ...member,
              account_linked: status.account_linked,
            };
          }
        },
      );

      await Promise.all(workers);

      if (requestId !== requestSequenceRef.current) {
        return;
      }

      setReportRows(verifiedRows);
      setGeneratedAt(new Date());
    } catch (cause) {
      console.error(
        'Unable to prepare the Master Member Monitoring Report:',
        cause,
      );

      if (requestId === requestSequenceRef.current) {
        setLoadError(
          `${getErrorMessage(cause)} No report has been prepared. Please retry verification before printing.`,
        );
      }
    } finally {
      if (requestId === requestSequenceRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadReport();

    return () => {
      requestSequenceRef.current += 1;
    };
  }, [loadReport]);

  const linkedCount = useMemo(
    () => reportRows.filter((record) => record.account_linked).length,
    [reportRows],
  );

  const notLinkedCount = reportRows.length - linkedCount;

  const generatedDateLabel = generatedAt
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(generatedAt)
    : '';

  return createPortal(
    <div
      className="admin-member-monitoring-print-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="admin-member-monitoring-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-member-monitoring-title"
        aria-describedby="admin-member-monitoring-description"
      >
        <div className="admin-member-monitoring-actions">
          <div className="admin-member-monitoring-action-status">
            {isLoading ? (
              <>
                <Loader2
                  size={15}
                  className="encoding-busy-icon"
                  aria-hidden="true"
                />
                Verifying all member accounts...
              </>
            ) : loadError ? (
              <>
                <AlertCircle size={15} aria-hidden="true" />
                Verification needs attention
              </>
            ) : (
              <>
                <CheckCircle2 size={15} aria-hidden="true" />
                All account statuses verified
              </>
            )}
          </div>

          <div className="admin-member-monitoring-action-buttons">
            <button
              type="button"
              className="admin-action-btn"
              onClick={() => void loadReport()}
              disabled={isLoading}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Retry / Refresh
            </button>

            <button
              type="button"
              className="admin-action-btn"
              onClick={() => window.print()}
              disabled={
                isLoading ||
                Boolean(loadError) ||
                reportRows.length === 0
              }
            >
              <Printer size={14} aria-hidden="true" />
              Print Report
            </button>

            <button
              type="button"
              className="admin-member-monitoring-close"
              onClick={onClose}
              aria-label="Close monitoring report"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="admin-member-monitoring-report">
          <header className="admin-member-monitoring-header">
            <p className="admin-member-monitoring-kicker">
              Administrative Copy
            </p>
            <h2 id="admin-member-monitoring-title">
              USC ALPHA
            </h2>
            <h3>Master Member &amp; Account Monitoring Report</h3>
            <p
              id="admin-member-monitoring-description"
              className="admin-member-monitoring-description"
            >
              Master Member records and verified online account connections.
            </p>

            {generatedAt && !loadError && (
              <p className="admin-member-monitoring-generated">
                Generated: {generatedDateLabel}
              </p>
            )}
          </header>

          {isLoading && (
            <div
              className="admin-member-monitoring-message"
              role="status"
              aria-live="polite"
            >
              <Loader2
                size={23}
                className="encoding-busy-icon"
                aria-hidden="true"
              />
              <strong>Preparing the monitoring report</strong>
              <span>
                Loading the Master Member List and verifying each account
                connection.
              </span>
            </div>
          )}

          {!isLoading && loadError && (
            <div
              className="admin-member-monitoring-message admin-member-monitoring-error"
              role="alert"
            >
              <AlertCircle size={23} aria-hidden="true" />
              <strong>Report verification was not completed</strong>
              <span>{loadError}</span>
              <span>
                Printing is disabled until every account status is verified.
              </span>
              <button
                type="button"
                className="admin-action-btn"
                onClick={() => void loadReport()}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Retry verification
              </button>
            </div>
          )}

          {!isLoading && !loadError && (
            <>
              <div className="admin-member-monitoring-summary">
                <div>
                  <span>Total Master Members</span>
                  <strong>{reportRows.length}</strong>
                </div>
                <div>
                  <span>Linked / Activated</span>
                  <strong>{linkedCount}</strong>
                </div>
                <div>
                  <span>Not Yet Linked</span>
                  <strong>{notLinkedCount}</strong>
                </div>
              </div>

              <div className="admin-member-monitoring-table-wrap">
                <table className="admin-member-monitoring-table">
                  <thead>
                    <tr>
                      <th scope="col">No.</th>
                      <th scope="col">Member ID #</th>
                      <th scope="col">Full Name</th>
                      <th scope="col">Membership Type</th>
                      <th scope="col">Membership Month / Year</th>
                      <th scope="col">Account Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportRows.map((record, index) => (
                      <tr key={record.member_id}>
                        <td>{index + 1}</td>
                        <td className="admin-member-monitoring-member-id">{record.member_id}</td>
                        <td className="admin-member-monitoring-name">
                          {getFullMemberName(record)}
                        </td>
                        <td>
                          {MEMBERSHIP_TYPE_LABELS[record.membership_type]}
                        </td>
                        <td>{formatMembershipDate(record)}</td>
                        <td>
                          <span
                            className={
                              record.account_linked
                                ? 'admin-member-monitoring-status is-linked'
                                : 'admin-member-monitoring-status is-not-linked'
                            }
                          >
                            {record.account_linked
                              ? 'LINKED / ACTIVATED'
                              : 'NOT YET LINKED'}
                          </span>
                        </td>
                      </tr>
                    ))}

                    {reportRows.length === 0 && (
                      <tr>
                        <td colSpan={6}>
                          No Master Member records found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <footer className="admin-member-monitoring-footer">
                <span>
                  USC Alpha — A Digital Directory &amp; Legacy
                </span>
                <span>
                  Account status is based on the verified Master Member account link.
                </span>
              </footer>
            </>
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
}

export default AdminMemberMonitoringReport;