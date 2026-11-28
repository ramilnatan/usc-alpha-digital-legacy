import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import {
  Briefcase,
  Building2,
  CalendarDays,
  Handshake,
  Home,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getMemberPhotoStoragePath } from '@/lib/memberPhotos';
import { useMemberPhotoUrl } from '@/hooks/useMemberPhotoUrl';

export type CommunityDirectoryClassification =
  | 'FOUNDER_ORGANIZER'
  | 'PIONEER'
  | 'SURVIVE'
  | 'WELCOME'
  | 'HONORARY';

export interface CommunityDirectoryMember {
  member_id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  membership_type: CommunityDirectoryClassification;
  membership_month: number | null;
  membership_year: number;
  original_chapter: string | null;
}

interface CommunityDirectoryMemberModalProps {
  member: CommunityDirectoryMember | null;
  onClose: () => void;
}

interface DirectoryMemberProfile {
  member_id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  membership_type: CommunityDirectoryClassification;
  membership_year: number;
  membership_month: number;
  original_chapter: string | null;
  date_of_birth: string | null;
  current_address_line1: string | null;
  current_address_line2: string | null;
  current_locality: string | null;
  current_city_municipality: string | null;
  current_province_state: string | null;
  current_postal_code: string | null;
  current_country: string | null;
  permanent_address_line1: string | null;
  permanent_address_line2: string | null;
  permanent_locality: string | null;
  permanent_city_municipality: string | null;
  permanent_province_state: string | null;
  permanent_postal_code: string | null;
  permanent_country: string | null;
  mobile_number: string | null;
  contact_email: string | null;
  primary_communication_channel: string | null;
  profession: string | null;
  company_organization: string | null;
  show_in_directory: boolean;
  willing_to_help_with_jobs: boolean;
  professional_profile_visible: boolean;
  can_manage_profile: boolean;
  is_own_profile: boolean;
}

type PersonalDraft = {
  date_of_birth: string;
  current_address_line1: string;
  current_address_line2: string;
  current_locality: string;
  current_city_municipality: string;
  current_province_state: string;
  current_postal_code: string;
  current_country: string;
  permanent_address_line1: string;
  permanent_address_line2: string;
  permanent_locality: string;
  permanent_city_municipality: string;
  permanent_province_state: string;
  permanent_postal_code: string;
  permanent_country: string;
  mobile_number: string;
  contact_email: string;
  primary_communication_channel: string;
};

interface CareerDraft {
  profession: string;
  company_organization: string;
}

type DirectoryPersonalUpdateResult = Pick<
  DirectoryMemberProfile,
  | 'member_id'
  | 'first_name'
  | 'middle_name'
  | 'last_name'
  | 'suffix'
  | 'membership_type'
  | 'membership_year'
  | 'membership_month'
  | 'original_chapter'
  | 'date_of_birth'
  | 'current_address_line1'
  | 'current_address_line2'
  | 'current_locality'
  | 'current_city_municipality'
  | 'current_province_state'
  | 'current_postal_code'
  | 'current_country'
  | 'permanent_address_line1'
  | 'permanent_address_line2'
  | 'permanent_locality'
  | 'permanent_city_municipality'
  | 'permanent_province_state'
  | 'permanent_postal_code'
  | 'permanent_country'
  | 'mobile_number'
  | 'contact_email'
  | 'primary_communication_channel'
> & { current_photo_storage_path: string | null };

const classificationLabels: Record<CommunityDirectoryClassification, string> = {
  FOUNDER_ORGANIZER: 'Founder / Organizer',
  PIONEER: 'Pioneer',
  SURVIVE: 'SURVIVE',
  WELCOME: 'WELCOME',
  HONORARY: 'HONORARY',
};

const communicationChannelLabels: Record<string, string> = {
  WHATSAPP: 'WhatsApp',
  EMAIL: 'Email',
  SMS: 'SMS',
  PHONE_CALL: 'Phone Call',
  OTHER: 'Other',
};

const emptyPersonalDraft: PersonalDraft = {
  date_of_birth: '',
  current_address_line1: '',
  current_address_line2: '',
  current_locality: '',
  current_city_municipality: '',
  current_province_state: '',
  current_postal_code: '',
  current_country: '',
  permanent_address_line1: '',
  permanent_address_line2: '',
  permanent_locality: '',
  permanent_city_municipality: '',
  permanent_province_state: '',
  permanent_postal_code: '',
  permanent_country: '',
  mobile_number: '',
  contact_email: '',
  primary_communication_channel: '',
};

function getFullName(member: CommunityDirectoryMember): string {
  return [
    member.first_name,
    member.middle_name,
    member.last_name,
    member.suffix,
  ]
    .filter((part): part is string => Boolean(part?.trim()))
    .map((part) => part.trim())
    .join(' ');
}

function getOriginalChapter(member: CommunityDirectoryMember): string {
  if (
    member.membership_type === 'PIONEER' ||
    member.membership_type === 'SURVIVE'
  ) {
    return 'Not applicable';
  }

  return member.original_chapter?.trim() || 'Not provided';
}

function firstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) {
    return (data[0] ?? null) as T | null;
  }

  if (data && typeof data === 'object') {
    return data as T;
  }

  return null;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'An unexpected error occurred. Please try again.';
}

function toPersonalDraft(profile: DirectoryMemberProfile): PersonalDraft {
  return {
    date_of_birth: profile.date_of_birth ?? '',
    current_address_line1: profile.current_address_line1 ?? '',
    current_address_line2: profile.current_address_line2 ?? '',
    current_locality: profile.current_locality ?? '',
    current_city_municipality: profile.current_city_municipality ?? '',
    current_province_state: profile.current_province_state ?? '',
    current_postal_code: profile.current_postal_code ?? '',
    current_country: profile.current_country ?? '',
    permanent_address_line1: profile.permanent_address_line1 ?? '',
    permanent_address_line2: profile.permanent_address_line2 ?? '',
    permanent_locality: profile.permanent_locality ?? '',
    permanent_city_municipality: profile.permanent_city_municipality ?? '',
    permanent_province_state: profile.permanent_province_state ?? '',
    permanent_postal_code: profile.permanent_postal_code ?? '',
    permanent_country: profile.permanent_country ?? '',
    mobile_number: profile.mobile_number ?? '',
    contact_email: profile.contact_email ?? '',
    primary_communication_channel: profile.primary_communication_channel ?? '',
  };
}

function formatDate(value: string | null): string {
  if (!value) return 'Not provided';

  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function formatAddress(parts: Array<string | null>): string {
  const formatted = parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));

  return formatted.length > 0 ? formatted.join(', ') : 'Not provided';
}

function formatCommunicationChannel(value: string | null): string {
  if (!value) return 'Not provided';
  return communicationChannelLabels[value] ?? value;
}

function CommunityDirectoryMemberModal({
  member,
  onClose,
}: CommunityDirectoryMemberModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const requestIdRef = useRef(0);

  const titleId = useId();
  const descriptionId = useId();
  const personalTitleId = useId();
  const careerTitleId = useId();

  const memberId = member?.member_id ?? null;

  const [photoStoragePath, setPhotoStoragePath] = useState<string | null>(null);
  const { photoUrl } = useMemberPhotoUrl(photoStoragePath);

  useEffect(() => {
    let isCurrent = true;
    setPhotoStoragePath(null);

    if (!memberId) return;

    void getMemberPhotoStoragePath(memberId)
      .then((path) => {
        if (isCurrent) setPhotoStoragePath(path);
      })
      .catch(() => {
        if (isCurrent) setPhotoStoragePath(null);
      });

    return () => {
      isCurrent = false;
    };
  }, [memberId]);

  const [directoryProfile, setDirectoryProfile] =
    useState<DirectoryMemberProfile | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);

  const [isEditingPersonal, setIsEditingPersonal] = useState(false);
  const [personalDraft, setPersonalDraft] =
    useState<PersonalDraft>(emptyPersonalDraft);
  const [isSavingPersonal, setIsSavingPersonal] = useState(false);
  const [personalSaveError, setPersonalSaveError] = useState<string | null>(null);
  const [personalSaveSuccess, setPersonalSaveSuccess] = useState(false);

  const [isEditingCareer, setIsEditingCareer] = useState(false);
  const [careerDraft, setCareerDraft] = useState<CareerDraft>({
    profession: '',
    company_organization: '',
  });
  const [isSavingCareer, setIsSavingCareer] = useState(false);
  const [careerSaveError, setCareerSaveError] = useState<string | null>(null);
  const [careerSaveSuccess, setCareerSaveSuccess] = useState(false);

  const loadDirectoryProfile = useCallback(async (): Promise<void> => {
    if (!memberId) return;

    const requestId = ++requestIdRef.current;

    setIsProfileLoading(true);
    setProfileLoadError(null);
    setDirectoryProfile(null);
    setIsEditingPersonal(false);
    setIsSavingPersonal(false);
    setPersonalSaveError(null);
    setPersonalSaveSuccess(false);
    setIsEditingCareer(false);
    setIsSavingCareer(false);
    setCareerSaveError(null);
    setCareerSaveSuccess(false);

    try {
      const { data, error } = await supabase.rpc(
        'get_member_directory_profile',
        { p_member_id: memberId },
      );

      if (requestId !== requestIdRef.current) return;

      if (error) {
        throw new Error(error.message);
      }

      const loadedProfile = firstRow<DirectoryMemberProfile>(data);

      if (!loadedProfile) {
        throw new Error(
          'This member profile is unavailable. Please refresh the directory and try again.',
        );
      }

      setDirectoryProfile(loadedProfile);
      setPersonalDraft(toPersonalDraft(loadedProfile));
      setCareerDraft({
        profession: loadedProfile.profession ?? '',
        company_organization: loadedProfile.company_organization ?? '',
      });
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      setProfileLoadError(getErrorMessage(error));
    } finally {
      if (requestId === requestIdRef.current) {
        setIsProfileLoading(false);
      }
    }
  }, [memberId]);

  useEffect(() => {
    if (!memberId) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    };
  }, [memberId]);

  useEffect(() => {
    if (!memberId) {
      requestIdRef.current += 1;
      return;
    }

    void loadDirectoryProfile();

    return () => {
      requestIdRef.current += 1;
    };
  }, [memberId, loadDirectoryProfile]);

  if (!member) return null;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== 'Tab') return;

    const dialog = dialogRef.current;
    if (!dialog) return;

    const focusableElements = dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );

    const firstElement = focusableElements.item(0);
    const lastElement = focusableElements.item(focusableElements.length - 1);
    const activeElement = document.activeElement;

    if (focusableElements.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    if (
      event.shiftKey &&
      (activeElement === firstElement || !dialog.contains(activeElement))
    ) {
      event.preventDefault();
      lastElement.focus();
    } else if (
      !event.shiftKey &&
      (activeElement === lastElement || !dialog.contains(activeElement))
    ) {
      event.preventDefault();
      firstElement.focus();
    }
  };

  const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  const canManageProfile = directoryProfile?.can_manage_profile === true;
  const canManageCareer = canManageProfile;

  const handleCancelPersonalEdit = () => {
    if (directoryProfile) {
      setPersonalDraft(toPersonalDraft(directoryProfile));
    }
    setPersonalSaveError(null);
    setPersonalSaveSuccess(false);
    setIsEditingPersonal(false);
  };

  const handleSavePersonal = async (): Promise<void> => {
    if (!memberId || !canManageProfile || isSavingPersonal) return;

    const requestId = requestIdRef.current;
    setIsSavingPersonal(true);
    setPersonalSaveError(null);
    setPersonalSaveSuccess(false);

    try {
      const { data, error } = await supabase.rpc(
        'update_member_personal_profile_by_admin_1',
        {
          p_member_id: memberId,
          p_date_of_birth: personalDraft.date_of_birth || null,
          p_current_address_line1: personalDraft.current_address_line1.trim() || null,
          p_current_address_line2: personalDraft.current_address_line2.trim() || null,
          p_current_locality: personalDraft.current_locality.trim() || null,
          p_current_city_municipality:
            personalDraft.current_city_municipality.trim() || null,
          p_current_province_state: personalDraft.current_province_state.trim() || null,
          p_current_postal_code: personalDraft.current_postal_code.trim() || null,
          p_current_country: personalDraft.current_country.trim() || null,
          p_permanent_address_line1:
            personalDraft.permanent_address_line1.trim() || null,
          p_permanent_address_line2:
            personalDraft.permanent_address_line2.trim() || null,
          p_permanent_locality: personalDraft.permanent_locality.trim() || null,
          p_permanent_city_municipality:
            personalDraft.permanent_city_municipality.trim() || null,
          p_permanent_province_state:
            personalDraft.permanent_province_state.trim() || null,
          p_permanent_postal_code:
            personalDraft.permanent_postal_code.trim() || null,
          p_permanent_country: personalDraft.permanent_country.trim() || null,
          p_mobile_number: personalDraft.mobile_number.trim() || null,
          p_contact_email: personalDraft.contact_email.trim() || null,
          p_primary_communication_channel:
            personalDraft.primary_communication_channel || null,
        },
      );

      if (requestId !== requestIdRef.current) return;

      if (error) {
        throw new Error(error.message);
      }

      const updatedProfile =
        firstRow<DirectoryPersonalUpdateResult>(data);

      if (!updatedProfile) {
        throw new Error(
          'The personal profile update did not return a record. Please refresh and verify the member.',
        );
      }

      setDirectoryProfile((current) =>
        current ? { ...current, ...updatedProfile } : current,
      );
      setPersonalDraft((current) => ({
        ...current,
        date_of_birth: updatedProfile.date_of_birth ?? '',
        current_address_line1: updatedProfile.current_address_line1 ?? '',
        current_address_line2: updatedProfile.current_address_line2 ?? '',
        current_locality: updatedProfile.current_locality ?? '',
        current_city_municipality: updatedProfile.current_city_municipality ?? '',
        current_province_state: updatedProfile.current_province_state ?? '',
        current_postal_code: updatedProfile.current_postal_code ?? '',
        current_country: updatedProfile.current_country ?? '',
        permanent_address_line1: updatedProfile.permanent_address_line1 ?? '',
        permanent_address_line2: updatedProfile.permanent_address_line2 ?? '',
        permanent_locality: updatedProfile.permanent_locality ?? '',
        permanent_city_municipality:
          updatedProfile.permanent_city_municipality ?? '',
        permanent_province_state: updatedProfile.permanent_province_state ?? '',
        permanent_postal_code: updatedProfile.permanent_postal_code ?? '',
        permanent_country: updatedProfile.permanent_country ?? '',
        mobile_number: updatedProfile.mobile_number ?? '',
        contact_email: updatedProfile.contact_email ?? '',
        primary_communication_channel:
          updatedProfile.primary_communication_channel ?? '',
      }));
      setIsEditingPersonal(false);
      setPersonalSaveSuccess(true);
    } catch (error) {
      if (requestId === requestIdRef.current) {
        setPersonalSaveError(getErrorMessage(error));
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsSavingPersonal(false);
      }
    }
  };

  const handleCancelCareerEdit = () => {
    setCareerDraft({
      profession: directoryProfile?.profession ?? '',
      company_organization: directoryProfile?.company_organization ?? '',
    });
    setCareerSaveError(null);
    setCareerSaveSuccess(false);
    setIsEditingCareer(false);
  };

  const handleSaveCareer = async (): Promise<void> => {
    if (!memberId || !canManageCareer || isSavingCareer) return;

    const requestId = requestIdRef.current;
    setIsSavingCareer(true);
    setCareerSaveError(null);
    setCareerSaveSuccess(false);

    try {
      const { data, error } = await supabase.rpc(
        'update_member_professional_profile_by_admin_1',
        {
          p_member_id: memberId,
          p_profession: careerDraft.profession,
          p_company_organization: careerDraft.company_organization,
        },
      );

      if (requestId !== requestIdRef.current) return;

      if (error) {
        throw new Error(error.message);
      }

      const updatedProfile = firstRow<
        Pick<
          DirectoryMemberProfile,
          | 'profession'
          | 'company_organization'
          | 'show_in_directory'
          | 'willing_to_help_with_jobs'
        >
      >(data);

      if (!updatedProfile) {
        throw new Error(
          'The career update did not return a profile. Please refresh and verify the record.',
        );
      }

      setDirectoryProfile((current) =>
        current
          ? {
              ...current,
              ...updatedProfile,
              professional_profile_visible: true,
              can_manage_profile: true,
            }
          : current,
      );
      setCareerDraft({
        profession: updatedProfile.profession ?? '',
        company_organization: updatedProfile.company_organization ?? '',
      });
      setIsEditingCareer(false);
      setCareerSaveSuccess(true);
    } catch (error) {
      if (requestId === requestIdRef.current) {
        setCareerSaveError(getErrorMessage(error));
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsSavingCareer(false);
      }
    }
  };

  const hasCareerInformation = Boolean(
    directoryProfile?.profession || directoryProfile?.company_organization,
  );

  const formatCurrentAddress = directoryProfile
    ? formatAddress([
        directoryProfile.current_address_line1,
        directoryProfile.current_address_line2,
        directoryProfile.current_locality,
        directoryProfile.current_city_municipality,
        directoryProfile.current_province_state,
        directoryProfile.current_postal_code,
        directoryProfile.current_country,
      ])
    : 'Not provided';

  const formatPermanentAddress = directoryProfile
    ? formatAddress([
        directoryProfile.permanent_address_line1,
        directoryProfile.permanent_address_line2,
        directoryProfile.permanent_locality,
        directoryProfile.permanent_city_municipality,
        directoryProfile.permanent_province_state,
        directoryProfile.permanent_postal_code,
        directoryProfile.permanent_country,
      ])
    : 'Not provided';

  const fullName = directoryProfile
    ? getFullName(directoryProfile)
    : getFullName(member);

  return (
    <div
      className="community-directory-modal-overlay"
      onMouseDown={handleBackdropMouseDown}
    >
      <div
        ref={dialogRef}
        className="community-directory-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        <div className="community-directory-modal-topline">
          <span className="community-directory-modal-kicker">
            USC Alpha &middot; Member Profile
          </span>

          <button
            ref={closeButtonRef}
            type="button"
            className="community-directory-modal-close"
            onClick={onClose}
            aria-label="Close member profile"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="community-directory-modal-heading">
          <div className="community-directory-modal-portrait-wrap">
            <div
              className="community-directory-modal-portrait"
              role={photoUrl ? undefined : 'img'}
              aria-label={photoUrl ? undefined : 'Member portrait placeholder'}
            >
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={fullName}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                  }}
                />
              ) : (
                <>
                  <div className="community-directory-modal-portrait-mark">
                    <UserRound size={42} strokeWidth={1.2} aria-hidden="true" />
                  </div>
                  <span>USC ALPHA</span>
                </>
              )}
            </div>
            <span className="community-directory-modal-portrait-caption">
              Member portrait
            </span>
          </div>

          <div className="community-directory-modal-identity">
            <span className="community-directory-modal-classification">
              <ShieldCheck size={14} aria-hidden="true" />
              {classificationLabels[member.membership_type]}
            </span>

            <h2 id={titleId}>{fullName}</h2>

            <p id={descriptionId}>
              A recognized member of the USC Alpha Chapter.
            </p>
          </div>
        </div>

        <div className="community-directory-modal-divider" />

        <dl className="community-directory-modal-details">
          <div className="community-directory-modal-detail">
            <dt>
              <span className="community-directory-modal-detail-icon">
                <ShieldCheck size={15} aria-hidden="true" />
              </span>
              Member ID
            </dt>
            <dd className="community-directory-modal-member-id">
              {member.member_id}
            </dd>
          </div>

          <div className="community-directory-modal-detail">
            <dt>
              <span className="community-directory-modal-detail-icon">
                <CalendarDays size={15} aria-hidden="true" />
              </span>
              Survival Year
            </dt>
            <dd>{directoryProfile?.membership_year ?? member.membership_year}</dd>
          </div>

          <div className="community-directory-modal-detail">
            <dt>
              <span className="community-directory-modal-detail-icon">
                <MapPin size={15} aria-hidden="true" />
              </span>
              Original Chapter
            </dt>
            <dd>
              {directoryProfile
                ? getOriginalChapter(directoryProfile)
                : getOriginalChapter(member)}
            </dd>
          </div>
        </dl>

        <section
          className="community-directory-personal"
          aria-labelledby={personalTitleId}
        >
          <div className="community-directory-career-heading">
            <div className="community-directory-career-heading-icon">
              <UserRound size={19} aria-hidden="true" />
            </div>
            <div>
              <p className="community-directory-career-kicker">
                Member Details
              </p>
              <h3 id={personalTitleId}>Personal &amp; Contact Information</h3>
            </div>
          </div>

          {isProfileLoading && (
            <div className="community-directory-career-status" role="status">
              <Loader2
                size={19}
                className="community-directory-career-spinner"
                aria-hidden="true"
              />
              Loading member profile...
            </div>
          )}

          {!isProfileLoading && profileLoadError && (
            <div className="community-directory-career-error" role="alert">
              <p>{profileLoadError}</p>
              <button
                type="button"
                className="community-directory-career-retry"
                onClick={() => void loadDirectoryProfile()}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {!isProfileLoading && !profileLoadError && directoryProfile && (
            <>
              {isEditingPersonal ? (
                <div className="community-directory-career-editor community-directory-personal-editor">
                  <div className="community-directory-personal-editor-group">
                    <h4>Personal Information</h4>
                    <div className="community-directory-personal-editor-grid">
                      <label className="community-directory-career-label">
                        Date of Birth
                        <input
                          className="community-directory-career-input"
                          type="date"
                          value={personalDraft.date_of_birth}
                          onChange={(event) =>
                            setPersonalDraft((current) => ({
                              ...current,
                              date_of_birth: event.target.value,
                            }))
                          }
                          disabled={isSavingPersonal}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="community-directory-personal-editor-group">
                    <h4>Current Address</h4>
                    <div className="community-directory-personal-editor-grid">
                      <label className="community-directory-career-label">
                        Address Line 1
                        <input className="community-directory-career-input" type="text" maxLength={200} value={personalDraft.current_address_line1} onChange={(event) => setPersonalDraft((current) => ({ ...current, current_address_line1: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Address Line 2
                        <input className="community-directory-career-input" type="text" maxLength={200} value={personalDraft.current_address_line2} onChange={(event) => setPersonalDraft((current) => ({ ...current, current_address_line2: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Locality / Barangay
                        <input className="community-directory-career-input" type="text" maxLength={120} value={personalDraft.current_locality} onChange={(event) => setPersonalDraft((current) => ({ ...current, current_locality: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        City / Municipality
                        <input className="community-directory-career-input" type="text" maxLength={120} value={personalDraft.current_city_municipality} onChange={(event) => setPersonalDraft((current) => ({ ...current, current_city_municipality: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Province / State
                        <input className="community-directory-career-input" type="text" maxLength={120} value={personalDraft.current_province_state} onChange={(event) => setPersonalDraft((current) => ({ ...current, current_province_state: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Postal Code
                        <input className="community-directory-career-input" type="text" maxLength={30} value={personalDraft.current_postal_code} onChange={(event) => setPersonalDraft((current) => ({ ...current, current_postal_code: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Country
                        <input className="community-directory-career-input" type="text" maxLength={100} value={personalDraft.current_country} onChange={(event) => setPersonalDraft((current) => ({ ...current, current_country: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                    </div>
                  </div>

                  <div className="community-directory-personal-editor-group">
                    <h4>Permanent Address</h4>
                    <div className="community-directory-personal-editor-grid">
                      <label className="community-directory-career-label">
                        Address Line 1
                        <input className="community-directory-career-input" type="text" maxLength={200} value={personalDraft.permanent_address_line1} onChange={(event) => setPersonalDraft((current) => ({ ...current, permanent_address_line1: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Address Line 2
                        <input className="community-directory-career-input" type="text" maxLength={200} value={personalDraft.permanent_address_line2} onChange={(event) => setPersonalDraft((current) => ({ ...current, permanent_address_line2: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Locality / Barangay
                        <input className="community-directory-career-input" type="text" maxLength={120} value={personalDraft.permanent_locality} onChange={(event) => setPersonalDraft((current) => ({ ...current, permanent_locality: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        City / Municipality
                        <input className="community-directory-career-input" type="text" maxLength={120} value={personalDraft.permanent_city_municipality} onChange={(event) => setPersonalDraft((current) => ({ ...current, permanent_city_municipality: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Province / State
                        <input className="community-directory-career-input" type="text" maxLength={120} value={personalDraft.permanent_province_state} onChange={(event) => setPersonalDraft((current) => ({ ...current, permanent_province_state: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Postal Code
                        <input className="community-directory-career-input" type="text" maxLength={30} value={personalDraft.permanent_postal_code} onChange={(event) => setPersonalDraft((current) => ({ ...current, permanent_postal_code: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Country
                        <input className="community-directory-career-input" type="text" maxLength={100} value={personalDraft.permanent_country} onChange={(event) => setPersonalDraft((current) => ({ ...current, permanent_country: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                    </div>
                  </div>

                  <div className="community-directory-personal-editor-group">
                    <h4>Contact Details</h4>
                    <div className="community-directory-personal-editor-grid">
                      <label className="community-directory-career-label">
                        Mobile Number
                        <input className="community-directory-career-input" type="tel" maxLength={40} value={personalDraft.mobile_number} onChange={(event) => setPersonalDraft((current) => ({ ...current, mobile_number: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Contact Email
                        <input className="community-directory-career-input" type="email" maxLength={254} value={personalDraft.contact_email} onChange={(event) => setPersonalDraft((current) => ({ ...current, contact_email: event.target.value }))} disabled={isSavingPersonal} />
                      </label>
                      <label className="community-directory-career-label">
                        Preferred Communication Channel
                        <select className="community-directory-career-input" value={personalDraft.primary_communication_channel} onChange={(event) => setPersonalDraft((current) => ({ ...current, primary_communication_channel: event.target.value }))} disabled={isSavingPersonal}>
                          <option value="">Not specified</option>
                          <option value="WHATSAPP">WhatsApp</option>
                          <option value="EMAIL">Email</option>
                          <option value="SMS">SMS</option>
                          <option value="PHONE_CALL">Phone Call</option>
                          <option value="OTHER">Other</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  <p className="community-directory-career-editor-note">
                    Admin #1 can maintain this member's personal and contact
                    information. Changes are recorded in the administrative audit log.
                  </p>

                  {personalSaveError && (
                    <p className="community-directory-career-error-message" role="alert">
                      {personalSaveError}
                    </p>
                  )}

                  <div className="community-directory-career-actions">
                    <button type="button" className="community-directory-career-cancel" onClick={handleCancelPersonalEdit} disabled={isSavingPersonal}>
                      Cancel
                    </button>
                    <button type="button" className="community-directory-career-save" onClick={() => void handleSavePersonal()} disabled={isSavingPersonal}>
                      {isSavingPersonal ? (
                        <Loader2 size={14} className="community-directory-career-spinner" aria-hidden="true" />
                      ) : (
                        <Save size={14} aria-hidden="true" />
                      )}
                      {isSavingPersonal ? 'Saving...' : 'Save Personal Details'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <dl className="community-directory-personal-details">
                    <div className="community-directory-personal-detail">
                      <dt>
                        <CalendarDays size={14} aria-hidden="true" />
                        Date of Birth
                      </dt>
                      <dd>{formatDate(directoryProfile.date_of_birth)}</dd>
                    </div>

                    <div className="community-directory-personal-detail community-directory-personal-detail-wide">
                      <dt>
                        <MapPin size={14} aria-hidden="true" />
                        Current Address
                      </dt>
                      <dd>{formatCurrentAddress}</dd>
                    </div>

                    <div className="community-directory-personal-detail community-directory-personal-detail-wide">
                      <dt>
                        <Home size={14} aria-hidden="true" />
                        Permanent Address
                      </dt>
                      <dd>{formatPermanentAddress}</dd>
                    </div>

                    <div className="community-directory-personal-detail">
                      <dt>
                        <Phone size={14} aria-hidden="true" />
                        Mobile Number
                      </dt>
                      <dd>
                        {directoryProfile.mobile_number ? (
                          <a href={`tel:${directoryProfile.mobile_number.replace(/[^+\d]/g, '')}`}>
                            {directoryProfile.mobile_number}
                          </a>
                        ) : (
                          'Not provided'
                        )}
                      </dd>
                    </div>

                    <div className="community-directory-personal-detail">
                      <dt>
                        <Mail size={14} aria-hidden="true" />
                        Contact Email
                      </dt>
                      <dd>
                        {directoryProfile.contact_email ? (
                          <a href={`mailto:${directoryProfile.contact_email}`}>
                            {directoryProfile.contact_email}
                          </a>
                        ) : (
                          'Not provided'
                        )}
                      </dd>
                    </div>

                    <div className="community-directory-personal-detail">
                      <dt>
                        <MessageCircle size={14} aria-hidden="true" />
                        Preferred Contact Method
                      </dt>
                      <dd>
                        {formatCommunicationChannel(
                          directoryProfile.primary_communication_channel,
                        )}
                      </dd>
                    </div>
                  </dl>

                  {personalSaveSuccess && (
                    <p className="community-directory-career-success" role="status">
                      Personal and contact information updated successfully.
                    </p>
                  )}

                  {canManageProfile && (
                    <div className="community-directory-career-actions">
                      <button
                        type="button"
                        className="community-directory-career-edit"
                        onClick={() => {
                          setPersonalDraft(toPersonalDraft(directoryProfile));
                          setPersonalSaveError(null);
                          setPersonalSaveSuccess(false);
                          setIsEditingPersonal(true);
                        }}
                      >
                        <UserRound size={14} aria-hidden="true" />
                        Edit Personal Information
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>

        {directoryProfile?.professional_profile_visible && (
          <section
            className="community-directory-career"
            aria-labelledby={careerTitleId}
          >
            <div className="community-directory-career-heading">
              <div className="community-directory-career-heading-icon">
                <Briefcase size={19} aria-hidden="true" />
              </div>
              <div>
                <p className="community-directory-career-kicker">
                  Professional Network
                </p>
                <h3 id={careerTitleId}>
                  Career &amp; Professional Information
                </h3>
              </div>
            </div>

            {canManageCareer && !directoryProfile.show_in_directory && (
              <p className="community-directory-career-admin-note">
                Admin #1 view: this member has chosen not to share career
                information with other members. The sharing preference remains
                under the member's control.
              </p>
            )}

            {isEditingCareer ? (
              <div className="community-directory-career-editor">
                <label className="community-directory-career-label">
                  Profession / Job Title
                  <input
                    className="community-directory-career-input"
                    type="text"
                    maxLength={160}
                    value={careerDraft.profession}
                    onChange={(event) =>
                      setCareerDraft((current) => ({
                        ...current,
                        profession: event.target.value,
                      }))
                    }
                    placeholder="e.g. Electronics Engineer"
                    disabled={isSavingCareer}
                  />
                </label>

                <label className="community-directory-career-label">
                  Company / Organization
                  <input
                    className="community-directory-career-input"
                    type="text"
                    maxLength={200}
                    value={careerDraft.company_organization}
                    onChange={(event) =>
                      setCareerDraft((current) => ({
                        ...current,
                        company_organization: event.target.value,
                      }))
                    }
                    placeholder="e.g. Company or organization name"
                    disabled={isSavingCareer}
                  />
                </label>

                <p className="community-directory-career-editor-note">
                  Admin #1 can update these career details. The member's
                  directory-sharing and job-assistance preferences remain under
                  the member's control.
                </p>

                {careerSaveError && (
                  <p className="community-directory-career-error-message" role="alert">
                    {careerSaveError}
                  </p>
                )}

                <div className="community-directory-career-actions">
                  <button
                    type="button"
                    className="community-directory-career-cancel"
                    onClick={handleCancelCareerEdit}
                    disabled={isSavingCareer}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="community-directory-career-save"
                    onClick={() => void handleSaveCareer()}
                    disabled={isSavingCareer}
                  >
                    {isSavingCareer ? (
                      <Loader2
                        size={14}
                        className="community-directory-career-spinner"
                        aria-hidden="true"
                      />
                    ) : (
                      <Save size={14} aria-hidden="true" />
                    )}
                    {isSavingCareer ? 'Saving...' : 'Save Career Details'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {hasCareerInformation ? (
                  <dl className="community-directory-career-details">
                    {directoryProfile.profession && (
                      <div>
                        <dt>
                          <Briefcase size={14} aria-hidden="true" />
                          Profession
                        </dt>
                        <dd>{directoryProfile.profession}</dd>
                      </div>
                    )}

                    {directoryProfile.company_organization && (
                      <div>
                        <dt>
                          <Building2 size={14} aria-hidden="true" />
                          Company / Organization
                        </dt>
                        <dd>{directoryProfile.company_organization}</dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className="community-directory-career-empty">
                    No profession or company information has been entered for
                    this member yet.
                  </p>
                )}

                {directoryProfile.willing_to_help_with_jobs && (
                  <div className="community-directory-career-volunteer">
                    <Handshake size={17} aria-hidden="true" />
                    <span>
                      Willing to help brothers and sisters with career and job
                      opportunities
                    </span>
                  </div>
                )}

                {careerSaveSuccess && (
                  <p className="community-directory-career-success" role="status">
                    Career information updated successfully.
                  </p>
                )}

                {canManageCareer && (
                  <div className="community-directory-career-actions">
                    <button
                      type="button"
                      className="community-directory-career-edit"
                      onClick={() => {
                        setCareerDraft({
                          profession: directoryProfile.profession ?? '',
                          company_organization:
                            directoryProfile.company_organization ?? '',
                        });
                        setCareerSaveError(null);
                        setCareerSaveSuccess(false);
                        setIsEditingCareer(true);
                      }}
                    >
                      <Briefcase size={14} aria-hidden="true" />
                      Edit Career Information
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        <div className="community-directory-modal-footer">
          <span>USC Alpha &middot; A Digital Legacy</span>
          <span className="community-directory-modal-footer-mark">
            Heritage &middot; Brotherhood &middot; Legacy
          </span>
        </div>
      </div>
    </div>
  );
}

export default CommunityDirectoryMemberModal;
