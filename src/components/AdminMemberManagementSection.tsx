import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, PencilLine, RefreshCw, Search, UserPlus } from 'lucide-react';
import MemberEncodingForm, {
  applyOutcomeToSession,
  type AdminMemberEditRecord,
  type EncodingSession,
  type RegisteredSubmission,
} from '@/components/MemberEncodingForm';
import { supabase } from '@/lib/supabase';

type AdminMasterMemberRow = {
  member_id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  membership_year: number;
  membership_month: number;
  membership_type: 'SURVIVE' | 'WELCOME';
  active: boolean;
};

const MEMBERSHIP_MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

function getFullMemberName(record: AdminMasterMemberRow): string {
  return [
    record.first_name,
    record.middle_name,
    record.last_name,
    record.suffix,
  ]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(' ');
}

function formatMembershipDate(record: AdminMasterMemberRow): string {
  const monthLabel =
    MEMBERSHIP_MONTH_LABELS[record.membership_month - 1]
    ?? `Month ${record.membership_month}`;

  return `${monthLabel} ${record.membership_year}`;
}

function AdminMemberManagementSection() {
  const [records, setRecords] = useState<AdminMasterMemberRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isEncodingFormOpen, setIsEncodingFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<AdminMemberEditRecord | null>(null);
  const [loadingEditMemberId, setLoadingEditMemberId] = useState<string | null>(null);
  const [editLoadError, setEditLoadError] = useState<string | null>(null);
  const editLoadInFlightRef = useRef(false);
  const [retainedSession, setRetainedSession] =
    useState<EncodingSession | null>(null);
  const submissionRef = useRef<RegisteredSubmission | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const refreshMembers = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const { data, error } = await supabase.rpc(
        'get_admin_master_member_list',
      );

      if (error) {
        throw error;
      }

      setRecords((data ?? []) as AdminMasterMemberRow[]);
    } catch (cause) {
      console.error('Unable to load the Admin Master Member List:', cause);
      setLoadError(
        'The Master Member List could not be loaded. Please refresh and try again.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMembers();
  }, [refreshMembers]);

  const handleRegisterSubmission = (
    request: RegisteredSubmission,
  ): void => {
    submissionRef.current = request;

    void request.outcome.then((outcome) => {
      // A confirmed database creation refreshes the live list.
      // This also refreshes when the returned Member ID needs reconciliation.
      if (outcome.status === 'created') {
        void refreshMembers();
      }

      // Preserve the existing close/reopen submission protection.
      setRetainedSession((current) =>
        current &&
        current.submission === 'submitting' &&
        current.submissionKey === request.submissionKey
          ? applyOutcomeToSession(current, outcome)
          : current,
      );
    }).catch((cause: unknown) => {
      console.error('Member encoding outcome handler failed:', cause);
    });
  };

  const handleReleaseSession = (): void => {
    submissionRef.current = null;
    setRetainedSession(null);
  };

  const handleOpenEditMember = async (memberId: string): Promise<void> => {
    if (editLoadInFlightRef.current || isEncodingFormOpen) {
      return;
    }

    editLoadInFlightRef.current = true;
    setLoadingEditMemberId(memberId);
    setEditLoadError(null);
    setEditingMember(null);

    try {
      const { data, error } = await supabase.rpc(
        'get_admin_member_for_edit',
        { p_member_id: memberId },
      );

      if (error) {
        throw error;
      }

      if (
        !Array.isArray(data) ||
        data.length !== 1 ||
        typeof data[0] !== 'object' ||
        data[0] === null ||
        Array.isArray(data[0])
      ) {
        throw new Error('The database did not return exactly one member record.');
      }

      const record = data[0] as AdminMemberEditRecord;

      if (
        record.member_id !== memberId ||
        typeof record.first_name !== 'string' ||
        typeof record.last_name !== 'string' ||
        (record.membership_type !== 'SURVIVE' &&
          record.membership_type !== 'WELCOME') ||
        !Number.isInteger(record.membership_year) ||
        !Number.isInteger(record.membership_month)
      ) {
        throw new Error('The returned member record is incomplete or does not match the selected Member ID.');
      }

      const nullableStringFields = [
        'middle_name',
        'suffix',
        'date_of_birth',
        'original_chapter',
        'current_address_line1',
        'current_address_line2',
        'current_locality',
        'current_city_municipality',
        'current_province_state',
        'current_postal_code',
        'current_country',
        'permanent_address_line1',
        'permanent_address_line2',
        'permanent_locality',
        'permanent_city_municipality',
        'permanent_province_state',
        'permanent_postal_code',
        'permanent_country',
        'mobile_number',
        'contact_email',
        'primary_communication_channel',
      ] as const;

      if (!nullableStringFields.every(
        (field) => record[field] === null || typeof record[field] === 'string',
      )) {
        throw new Error('The returned member record contains invalid optional fields.');
      }
      setEditingMember(record);
      setIsEncodingFormOpen(true);
    } catch (cause) {
      console.error('Unable to retrieve the selected member for editing:', cause);
      setEditLoadError(
        'The selected member record could not be retrieved. No changes were made. Please try again.',
      );
    } finally {
      editLoadInFlightRef.current = false;
      setLoadingEditMemberId(null);
    }
  };
  const filteredRecords = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase();

    const matches = needle.length === 0
      ? records
      : records.filter((record) => {
          const searchableText = [
            record.member_id,
            getFullMemberName(record),
          ]
            .join(' ')
            .toLowerCase();

          return searchableText.includes(needle);
        });

    return [...matches].sort((a, b) => {
      const nameA = `${a.last_name} ${a.first_name}`.toLowerCase();
      const nameB = `${b.last_name} ${b.first_name}`.toLowerCase();

      return nameA.localeCompare(nameB);
    });
  }, [records, searchTerm]);

  return (
    <div className="admin-member-management">
      <div className="admin-management-head">
        <div>
          <p className="directory-kicker">Member Management</p>
          <h3 className="admin-management-title">Master Member List</h3>
        </div>

        <button
          type="button"
          className="directory-encode-btn"
          aria-expanded={isEncodingFormOpen}
          disabled={isEncodingFormOpen || loadingEditMemberId !== null}
          onClick={() => {
            setEditingMember(null);
            setEditLoadError(null);
            setIsEncodingFormOpen(true);
          }}
        >
          <UserPlus size={15} strokeWidth={1.8} aria-hidden="true" />
          Encode New Member
        </button>
      </div>

      <p className="directory-note admin-management-note">
        Authorized administrator view. This list displays approved basic
        member information only. Private contact and address details are
        excluded.
      </p>

      {isEncodingFormOpen && (
        <MemberEncodingForm
          retainedSession={retainedSession}
          onRetainSession={setRetainedSession}
          onReleaseSession={handleReleaseSession}
          onRegisterSubmission={handleRegisterSubmission}
          reattachableSubmission={submissionRef.current}
          mode={editingMember ? 'edit' : 'create'}
          initialMember={editingMember}
          onEditSaved={() => {
            void refreshMembers();
          }}
          onClose={() => {
            setIsEncodingFormOpen(false);
            setEditingMember(null);
            setEditLoadError(null);
          }}
        />
      )}

      <div className="admin-management-toolbar">
        <div className="directory-field directory-field-grow">
          <label className="directory-label" htmlFor="admin-member-search">
            Search the master list
            <span className="directory-label-hint"> &middot; Member ID or name</span>
          </label>

          <div className="directory-search-shell">
            <Search
              size={15}
              className="directory-search-icon"
              aria-hidden="true"
            />
            <input
              id="admin-member-search"
              className="directory-input directory-input-search"
              type="search"
              value={searchTerm}
              onChange={(changeEvent) => setSearchTerm(changeEvent.target.value)}
              placeholder="Filter by Member ID or name"
            />
          </div>
        </div>

        <button
          type="button"
          className="admin-action-btn"
          onClick={() => void refreshMembers()}
          disabled={isLoading}
          aria-busy={isLoading}
          title="Refresh the Master Member List"
        >
          <RefreshCw size={13} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {loadError && (
        <p className="encoding-banner encoding-banner-error" role="alert">
          {loadError}
        </p>
      )}

      {editLoadError && (
        <p className="encoding-banner encoding-banner-error" role="alert">
          {editLoadError}
        </p>
      )}

      <div className="directory-table-wrap">
        <table className="directory-table">
          <caption className="sr-only">
            Master Member List containing Member ID, member name, membership
            type, membership date, active status and row actions.
          </caption>

          <thead>
            <tr>
              <th scope="col">Member ID</th>
              <th scope="col">Full Name</th>
              <th scope="col">Membership Type</th>
              <th scope="col">Membership Date</th>
              <th scope="col">Active Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>

          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={6}>
                  <div className="directory-empty directory-empty-compact">
                    <Loader2
                      size={17}
                      className="encoding-busy-icon"
                      aria-hidden="true"
                    />
                    <p className="directory-empty-copy">
                      Loading Master Member records...
                    </p>
                  </div>
                </td>
              </tr>
            )}

            {!isLoading && filteredRecords.map((record) => (
              <tr key={record.member_id}>
                <td className="admin-cell-mono">{record.member_id}</td>
                <td>{getFullMemberName(record)}</td>
                <td>{record.membership_type}</td>
                <td>{formatMembershipDate(record)}</td>
                <td>
                  <span
                    className={`admin-status-pill ${
                      record.active
                        ? 'admin-status-pill-active'
                        : 'admin-status-pill-inactive'
                    }`}
                  >
                    {record.active ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                </td>
                <td>
                  <div className="admin-actions-cell">
                    <button
                      type="button"
                      className="admin-action-btn"
                      onClick={() => void handleOpenEditMember(record.member_id)}
                      disabled={loadingEditMemberId !== null || isEncodingFormOpen}
                      aria-busy={loadingEditMemberId === record.member_id}
                      title={`Edit ${getFullMemberName(record)}`}
                    >
                      {loadingEditMemberId === record.member_id ? (
                        <Loader2
                          size={13}
                          className="encoding-busy-icon"
                          aria-hidden="true"
                        />
                      ) : (
                        <PencilLine size={13} strokeWidth={1.8} aria-hidden="true" />
                      )}
                      {loadingEditMemberId === record.member_id ? 'Loading...' : 'Edit'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {!isLoading && !loadError && filteredRecords.length === 0 && (
              <tr>
                <td colSpan={6}>
                  <div className="directory-empty directory-empty-compact">
                    <p className="directory-empty-copy">
                      {searchTerm.trim()
                        ? `No members match "${searchTerm.trim()}".`
                        : 'No Master Member records found.'}
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default AdminMemberManagementSection;