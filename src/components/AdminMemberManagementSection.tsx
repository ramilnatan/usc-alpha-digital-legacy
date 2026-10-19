import { useMemo, useRef, useState } from 'react';
import { PencilLine, Power, Search, UserPlus } from 'lucide-react';
import MemberEncodingForm, {
  applyOutcomeToSession,
  type EncodingSession,
  type RegisteredSubmission,
  type SubmissionOutcome,
} from '@/components/MemberEncodingForm';
import MemberDetailModal from '@/components/MemberDetailModal';
import type { MemberRecord, MemberActiveStatus } from '@/data/memberRecords';
import { formatMembershipLabel, getMockMemberTable, memberSortKey, originalChapterLabel } from '@/data/memberRecords';

function AdminMemberManagementSection() {
  const [records] = useState<MemberRecord[]>(getMockMemberTable);
  const [isEncodingFormOpen, setIsEncodingFormOpen] = useState(false);
  // A submission whose fate is unknown keeps its session (draft + submission key) across close/reopen.
  const [retainedSession, setRetainedSession] = useState<EncodingSession | null>(null);
  // The in-flight create_master_member request, registered by the form at submit
  // time with the exact submission key it was sent with. Its settled outcome
  // survives the panel closing and unmounting.
  const submissionRef = useRef<RegisteredSubmission | null>(null);

  const handleRegisterSubmission = (request: RegisteredSubmission): void => {
    submissionRef.current = request;
    void request.outcome.then((outcome) => {
      // The response arrived after panel closure (or before a reopen consumed
      // it): fold it into the retained session so it is never dropped with the
      // unmounted form. The request-identity guard applies it only when the
      // retained session still holds this exact submission key and is still
      // awaiting this request, so an older promise can never update a newer
      // encoding session or overwrite a more recent result.
      setRetainedSession((current) =>
        current &&
        current.submission === 'submitting' &&
        current.submissionKey === request.submissionKey
          ? applyOutcomeToSession(current, outcome)
          : current,
      );
    });
  };

  const handleReleaseSession = (): void => {
    submissionRef.current = null;
    setRetainedSession(null);
  };
  const [detailRecordId, setDetailRecordId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [pendingStatusChanges, setPendingStatusChanges] = useState<Record<string, MemberActiveStatus>>({});

  const filteredRecords = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase();
    const matches = needle.length === 0
      ? records
      : records.filter((record) =>
          [record.memberId, record.firstName, record.middleName ?? '', record.lastName]
            .join(' ')
            .toLowerCase()
            .includes(needle));
    return [...matches].sort((a, b) => memberSortKey(a).localeCompare(memberSortKey(b)));
  }, [records, searchTerm]);

  const requestedStatus = (record: MemberRecord): MemberActiveStatus =>
    pendingStatusChanges[record.memberId] ?? record.activeStatus;

  const requestStatusChange = (record: MemberRecord): void => {
    const nextStatus: MemberActiveStatus =
      requestedStatus(record) === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setPendingStatusChanges((current) => ({ ...current, [record.memberId]: nextStatus }));
  };

  const detailRecord = useMemo(
    () => records.find((record) => record.memberId === detailRecordId) ?? null,
    [records, detailRecordId],
  );

  const openDetailFor = (record: MemberRecord): void => setDetailRecordId(record.memberId);
  const closeDetail = (): void => setDetailRecordId(null);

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
          onClick={() => setIsEncodingFormOpen((open) => !open)}
        >
          <UserPlus size={15} strokeWidth={1.8} aria-hidden="true" />
          Encode New Member
        </button>
      </div>

      <p className="directory-note admin-management-note">
        Admin-only view backed by sample data until secure integration is approved. Status changes here
        are saved locally for this preview only — they do not affect database records or login access.
      </p>

      {isEncodingFormOpen && (
        <MemberEncodingForm
          retainedSession={retainedSession}
          onRetainSession={setRetainedSession}
          onReleaseSession={handleReleaseSession}
          onRegisterSubmission={handleRegisterSubmission}
          reattachableSubmission={submissionRef.current}
          onClose={() => setIsEncodingFormOpen(false)}
        />
      )}

      <div className="admin-management-toolbar">
        <div className="directory-field directory-field-grow">
          <label className="directory-label" htmlFor="admin-member-search">
            Search the master list
            <span className="directory-label-hint"> &middot; Member ID or name</span>
          </label>
          <div className="directory-search-shell">
            <Search size={15} className="directory-search-icon" aria-hidden="true" />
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
      </div>

      <div className="directory-table-wrap">
        <table className="directory-table">
          <caption className="sr-only">
            Master member list for administrators. Includes active status and record actions.
          </caption>
          <thead>
            <tr>
              <th scope="col">Member ID</th>
              <th scope="col">Full Name</th>
              <th scope="col">Membership Type</th>
              <th scope="col">Membership Year</th>
              <th scope="col">Original Chapter</th>
              <th scope="col">Active Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredRecords.map((record) => (
              <tr key={record.memberId}>
                <td className="admin-cell-mono">{record.memberId}</td>
                <td>
                  <button
                    type="button"
                    className="admin-name-link"
                    onClick={() => openDetailFor(record)}
                  >
                    {[record.firstName, record.middleName, record.lastName, record.suffix]
                      .filter((part): part is string => Boolean(part && part.trim().length > 0))
                      .join(' ')}
                  </button>
                </td>
                <td>{record.membershipType}</td>
                <td>{formatMembershipLabel(record)}</td>
                <td>{originalChapterLabel(record)}</td>
                <td>
                  <span className={`admin-status-pill ${requestedStatus(record) === 'ACTIVE' ? 'admin-status-pill-active' : 'admin-status-pill-inactive'}`}>
                    {requestedStatus(record)}
                  </span>
                </td>
                <td>
                  <div className="admin-actions-cell">
                    <button
                      type="button"
                      className="admin-action-btn"
                      title="View or edit this member record"
                      onClick={() => openDetailFor(record)}
                    >
                      <PencilLine size={13} strokeWidth={1.8} aria-hidden="true" />
                      View / Edit
                    </button>
                    <button
                      type="button"
                      className={`admin-action-btn ${requestedStatus(record) === 'ACTIVE' ? 'admin-action-btn-danger' : 'admin-action-btn-success'}`}
                      title="Stage an Active Status change (preview only)"
                      onClick={() => requestStatusChange(record)}
                    >
                      <Power size={13} strokeWidth={1.8} aria-hidden="true" />
                      {requestedStatus(record) === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filteredRecords.length === 0 && (
              <tr>
                <td colSpan={7}>
                  <div className="directory-empty directory-empty-compact">
                    <p className="directory-empty-copy">
                      No members match “{searchTerm.trim()}”. Clear the search to see the full list.
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {detailRecord && (
        <MemberProfileDialog
          record={detailRecord}
          onClose={closeDetail}
        />
      )}
    </div>
  );
}

interface MemberProfileDialogProps {
  record: MemberRecord;
  onClose: () => void;
}

function MemberProfileDialog({ record, onClose }: MemberProfileDialogProps) {
  return (
    <MemberDetailModal
      profile={{
        memberId: record.memberId,
        photoUrl: record.photoUrl,
        firstName: record.firstName,
        middleName: record.middleName,
        lastName: record.lastName,
        suffix: record.suffix,
        dateOfBirth: record.dateOfBirth,
        membershipType: record.membershipType,
        membershipMonth: record.membershipMonth,
        membershipYear: record.membershipYear,
        originalChapter: record.originalChapter,
        mobileNumber: record.mobileNumber,
        contactEmail: record.contactEmail,
        primaryCommunicationChannel: record.primaryCommunicationChannel,
        currentAddress: record.currentAddress,
        permanentAddress: record.permanentAddress,
        isOwnProfile: true,
      }}
      onClose={onClose}
    />
  );
}

export default AdminMemberManagementSection;
