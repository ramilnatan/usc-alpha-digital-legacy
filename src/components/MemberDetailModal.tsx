import { PencilLine, UserRound, X } from 'lucide-react';

export type MemberAddress = {
  street: string | null;
  city: string | null;
  province: string | null;
  postalCode: string | null;
};

export type MemberDirectoryProfile = {
  memberId: string;
  photoUrl: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
  suffix: string | null;
  dateOfBirth: string | null;
  membershipType: 'SURVIVE' | 'WELCOME';
  membershipMonth: number | null;
  membershipYear: number | null;
  originalChapter: string | null;
  mobileNumber: string | null;
  contactEmail: string | null;
  primaryCommunicationChannel: string | null;
  currentAddress: MemberAddress | null;
  permanentAddress: MemberAddress | null;
  isOwnProfile: boolean;
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatMembershipDate(month: number | null, year: number | null): string {
  if (year === null) return '—';
  const monthLabel = month !== null && month >= 1 && month <= 12 ? MONTH_NAMES[month - 1] : null;
  return monthLabel ? `${monthLabel} ${year}` : String(year);
}

function formatAddress(address: MemberAddress | null): string {
  if (!address) return 'Not provided';
  return [address.street, address.city, address.province, address.postalCode]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(', ') || 'Not provided';
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="member-detail-row">
      <dt className="member-detail-label">{label}</dt>
      <dd className="member-detail-value">{value}</dd>
    </div>
  );
}

function DetailGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="member-detail-group">
      <h4 className="member-detail-group-title">{title}</h4>
      <dl className="member-detail-list">{children}</dl>
    </section>
  );
}

interface MemberDetailModalProps {
  profile: MemberDirectoryProfile;
  onClose: () => void;
}

function MemberDetailModal({ profile, onClose }: MemberDetailModalProps) {
  const fullName = [profile.firstName, profile.middleName, profile.lastName, profile.suffix]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(' ');

  const originalChapter = profile.membershipType === 'SURVIVE'
    ? 'Not applicable'
    : (profile.originalChapter && profile.originalChapter.trim().length > 0
      ? profile.originalChapter
      : 'Pending verification');

  return (
    <div
      className="member-modal-overlay"
      role="presentation"
      onMouseDown={(overlayEvent) => {
        if (overlayEvent.target === overlayEvent.currentTarget) onClose();
      }}
    >
      <div
        className="member-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-detail-title"
      >
        <button
          type="button"
          className="member-modal-close"
          aria-label="Close member profile"
          onClick={onClose}
        >
          <X size={18} />
        </button>

        <div className="member-modal-head">
          {profile.photoUrl ? (
            <img
              src={profile.photoUrl}
              alt={`Portrait of ${fullName}`}
              className="member-modal-photo"
            />
          ) : (
            <div className="member-modal-photo member-modal-photo-default" aria-hidden="true">
              <UserRound size={40} strokeWidth={1.2} />
            </div>
          )}
          <div>
            <p className="member-modal-kicker">Member profile</p>
            <h3 id="member-detail-title" className="member-modal-name">{fullName}</h3>
            <p className="member-modal-id">
              Member ID <strong>{profile.memberId}</strong>
            </p>
          </div>
        </div>

        <div className="member-modal-body">
          <DetailGroup title="Membership Information">
            <DetailRow label="Membership Type" value={profile.membershipType} />
            <DetailRow label="Membership Year" value={formatMembershipDate(profile.membershipMonth, profile.membershipYear)} />
            <DetailRow label="Original Chapter" value={originalChapter} />
          </DetailGroup>

          <DetailGroup title="Personal Information">
            <DetailRow label="First Name" value={profile.firstName} />
            <DetailRow label="Middle Name" value={profile.middleName ?? 'Not provided'} />
            <DetailRow label="Last Name" value={profile.lastName} />
            <DetailRow label="Suffix" value={profile.suffix ?? 'None'} />
            <DetailRow label="Date of Birth" value={profile.dateOfBirth ?? 'Not provided'} />
          </DetailGroup>

          <DetailGroup title="Contact Information">
            <DetailRow label="Mobile Number" value={profile.mobileNumber ?? 'Not provided'} />
            <DetailRow label="Contact Email" value={profile.contactEmail ?? 'Not provided'} />
            <DetailRow label="Primary Communication Channel" value={profile.primaryCommunicationChannel ?? 'Not provided'} />
          </DetailGroup>

          <DetailGroup title="Address Information">
            <DetailRow label="Current Address" value={formatAddress(profile.currentAddress)} />
            <DetailRow label="Permanent Address" value={formatAddress(profile.permanentAddress)} />
          </DetailGroup>
        </div>

        <div className="member-modal-foot">
          {profile.isOwnProfile ? (
            <>
              <button type="button" className="member-modal-edit" disabled aria-disabled="true"
                title="Profile editing opens after secure integration is approved">
                <PencilLine size={14} strokeWidth={1.8} aria-hidden="true" />
                Edit My Profile
              </button>
              <p className="member-modal-foot-note">
                Editing is available only on your own profile and is pending secure integration.
              </p>
            </>
          ) : (
            <p className="member-modal-foot-note">
              You are viewing another member&rsquo;s profile. Editing is permitted only on your own
              approved information.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default MemberDetailModal;
