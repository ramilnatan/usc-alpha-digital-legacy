import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  BriefcaseBusiness,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import {
  toMemberProfileFormValues,
  toMemberProfessionalProfileFormValues,
  useMemberProfile,
  type MemberProfileFormValues,
  type MemberProfessionalProfileFormValues,
} from '@/hooks/useMemberProfile';
import { useMemberPhotoUrl } from '@/hooks/useMemberPhotoUrl';
import MemberYearbookStoryEditor from '@/components/MemberYearbookStoryEditor';
import { uploadMemberPhoto } from '@/lib/memberPhotos';

interface MemberProfileSectionProps {
  onBack: () => void;
}

type FieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'email' | 'tel' | 'date';
  placeholder?: string;
  maxLength?: number;
  autoComplete?: string;
};

function TextField({
  id, label, value, onChange, type = 'text', placeholder, maxLength, autoComplete,
}: FieldProps) {
  return (
    <div className="member-profile-field">
      <label className="member-profile-label" htmlFor={id}>{label}</label>
      <input
        id={id}
        className="member-profile-input"
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete={autoComplete}
      />
    </div>
  );
}

function SelectField({
  id, label, value, onChange, options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="member-profile-field">
      <label className="member-profile-label" htmlFor={id}>{label}</label>
      <select
        id={id}
        className="member-profile-input member-profile-select"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>
  );
}

function MemberProfileSection({ onBack }: MemberProfileSectionProps) {
  const {
    profile,
    professionalProfile,
    isLoading,
    loadError,
    isSavingProfile,
    profileSaveError,
    isSavingProfessionalProfile,
    professionalSaveError,
    refresh,
    saveMemberProfile,
    saveProfessionalProfile,
  } = useMemberProfile();

  const [personalValues, setPersonalValues] = useState<MemberProfileFormValues | null>(null);
  const [professionalValues, setProfessionalValues] = useState<MemberProfessionalProfileFormValues | null>(null);
  const [personalSaveSuccess, setPersonalSaveSuccess] = useState(false);
  const [professionalSaveSuccess, setProfessionalSaveSuccess] = useState(false);
  const [photoStoragePath, setPhotoStoragePath] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [photoUploadNotice, setPhotoUploadNotice] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const {
    photoUrl,
    isLoading: isPhotoLoading,
    loadError: photoLoadError,
  } = useMemberPhotoUrl(photoStoragePath);

  useEffect(() => {
    if (profile) setPersonalValues(toMemberProfileFormValues(profile));
  }, [profile]);

  useEffect(() => {
    setProfessionalValues(toMemberProfessionalProfileFormValues(professionalProfile));
  }, [professionalProfile]);

  useEffect(() => {
    setPhotoStoragePath(profile?.current_photo_storage_path ?? null);
  }, [profile?.current_photo_storage_path]);

  const updatePersonalValue = <K extends keyof MemberProfileFormValues>(key: K, value: MemberProfileFormValues[K]) => {
    setPersonalValues((current) => current ? { ...current, [key]: value } : current);
    setPersonalSaveSuccess(false);
  };

  const updateProfessionalValue = <K extends keyof MemberProfessionalProfileFormValues>(key: K, value: MemberProfessionalProfileFormValues[K]) => {
    setProfessionalValues((current) => current ? { ...current, [key]: value } : current);
    setProfessionalSaveSuccess(false);
  };

  const handlePersonalSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (personalValues) setPersonalSaveSuccess(await saveMemberProfile(personalValues));
  };

  const handleProfessionalSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (professionalValues) setProfessionalSaveSuccess(await saveProfessionalProfile(professionalValues));
  };

  const handlePhotoUpload = async (file: File): Promise<void> => {
    if (!profile || isUploadingPhoto) return;

    setIsUploadingPhoto(true);
    setPhotoUploadError(null);
    setPhotoUploadNotice(null);

    try {
      const result = await uploadMemberPhoto(profile.member_id, file);

      setPhotoStoragePath(result.storagePath);

      setPhotoUploadNotice(
        result.previousPhotoCleanupFailed
          ? 'Your new photo is saved, but the previous image could not be removed automatically.'
          : 'Your member photo has been updated successfully.',
      );
    } catch (error) {
      setPhotoUploadError(
        error instanceof Error
          ? error.message
          : 'Unable to upload your member photo. Please try again.',
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const fullName = profile
    ? [profile.first_name, profile.middle_name, profile.last_name, profile.suffix]
        .filter((part): part is string => Boolean(part?.trim()))
        .map((part) => part.trim())
        .join(' ')
    : '';
  const membershipLabel = profile?.membership_type
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
  const originalChapter = profile && ['PIONEER', 'SURVIVE'].includes(profile.membership_type)
    ? 'Not applicable'
    : profile?.original_chapter?.trim() || 'Not provided';

  const personalField = (
    key: keyof MemberProfileFormValues,
    label: string,
    id: string,
    options: Omit<FieldProps, 'id' | 'label' | 'value' | 'onChange'> = {},
  ) => personalValues && (
    <TextField
      id={id}
      label={label}
      value={personalValues[key]}
      onChange={(value) => updatePersonalValue(key, value)}
      {...options}
    />
  );

  const professionalField = (
    key: 'profession' | 'company_organization',
    label: string,
    id: string,
    maxLength: number,
    placeholder: string,
  ) => professionalValues && (
    <TextField
      id={id}
      label={label}
      value={professionalValues[key]}
      onChange={(value) => updateProfessionalValue(key, value)}
      maxLength={maxLength}
      placeholder={placeholder}
    />
  );

  const hasLoadedProfile = Boolean(profile && personalValues && professionalValues);

  return (
    <section className="member-profile-section" aria-labelledby="member-profile-title">
      <div className="member-profile-shell">
        <button type="button" className="member-profile-back" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to Community
        </button>

        <header className="member-profile-header">
          <p className="member-profile-kicker">USC Alpha · Member Area</p>
          <h1 id="member-profile-title">My Profile</h1>
          <p>Keep your member information current and help brothers and sisters stay connected.</p>
        </header>

        {isLoading && (
          <div className="member-profile-status" role="status" aria-live="polite">
            <Loader2 className="member-profile-spinner" size={22} /> Loading your member profile...
          </div>
        )}

        {!isLoading && loadError && (
          <div className="member-profile-error" role="alert">
            <div><strong>Unable to load your profile</strong><p>{loadError}</p></div>
            <button type="button" className="member-profile-secondary-button" onClick={() => void refresh()}>
              <RefreshCw size={15} /> Retry
            </button>
          </div>
        )}

        {!isLoading && !loadError && hasLoadedProfile && profile && personalValues && professionalValues && (
          <div className="member-profile-content">
            <section className="member-profile-identity-card" aria-label="Verified membership identity">
              <div className="member-profile-identity-icon"><ShieldCheck size={24} aria-hidden="true" /></div>
              <div className="member-profile-identity-main">
                <p className="member-profile-card-kicker">Verified Master Member</p>
                <h2>{fullName}</h2>
                <p className="member-profile-member-id">{profile.member_id}</p>
              </div>
              <div className="member-profile-identity-meta">
                <span>{membershipLabel}</span>
                <span>Survival Year {profile.membership_year}</span>
                <span>Original Chapter: {originalChapter}</span>
              </div>
              <div
                className="member-profile-photo-column"
                aria-busy={isPhotoLoading || isUploadingPhoto}
              >
                <div className="member-profile-photo-frame">
                  {photoUrl ? (
                    <img src={photoUrl} alt={`${fullName} member portrait`} />
                  ) : isPhotoLoading ? (
                    <Loader2 className="member-profile-photo-loading" size={28} aria-label="Loading member portrait" />
                  ) : (
                    <div className="member-profile-photo-placeholder">
                      <UserRound size={36} strokeWidth={1.3} aria-hidden="true" />
                      <span>USC ALPHA</span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="member-profile-photo-button"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={isUploadingPhoto}
                >
                  {isUploadingPhoto ? (
                    <Loader2 size={15} className="member-profile-spinner" aria-hidden="true" />
                  ) : (
                    <Camera size={15} aria-hidden="true" />
                  )}
                  {isUploadingPhoto
                    ? 'Uploading...'
                    : photoStoragePath
                      ? 'Change Photo'
                      : 'Upload Photo'}
                </button>

                <input
                  ref={photoInputRef}
                  className="member-profile-photo-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Choose your member portrait"
                  disabled={isUploadingPhoto}
                  onChange={(event) => {
                    const selectedFile = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    if (selectedFile) void handlePhotoUpload(selectedFile);
                  }}
                />

                <p className="member-profile-photo-help">
                  JPEG, PNG or WebP · Max 5 MB
                </p>

                {photoLoadError && photoStoragePath && (
                  <p className="member-profile-photo-error" role="alert">
                    Portrait preview unavailable: {photoLoadError}
                  </p>
                )}

                {photoUploadError && (
                  <p className="member-profile-photo-error" role="alert">
                    {photoUploadError}
                  </p>
                )}

                {photoUploadNotice && (
                  <p className="member-profile-photo-notice" role="status">
                    {photoUploadNotice}
                  </p>
                )}
              </div>
              <p className="member-profile-readonly-note">
                Your name, Member ID, membership classification, and survival year are maintained in the Master Member record and cannot be changed here.
              </p>
            </section>

            <form className="member-profile-card" onSubmit={handlePersonalSubmit}>
              <div className="member-profile-card-heading">
                <span className="member-profile-section-icon"><UserRound size={19} aria-hidden="true" /></span>
                <div>
                  <p className="member-profile-card-kicker">Personal Information</p>
                  <h2>Personal & Contact Details</h2>
                  <p>Update your date of birth, addresses, and preferred contact details.</p>
                </div>
              </div>

              <div className="member-profile-fields-grid">
                {personalField('date_of_birth', 'Date of birth', 'member-profile-date-of-birth', { type: 'date' })}
              </div>

              <div className="member-profile-subsection">
                <h3>Current Address</h3>
                <div className="member-profile-fields-grid">
                  {personalField('current_address_line1', 'Address line 1', 'member-current-line1', { autoComplete: 'address-line1' })}
                  {personalField('current_address_line2', 'Address line 2', 'member-current-line2', { autoComplete: 'address-line2' })}
                  {personalField('current_locality', 'District / Locality', 'member-current-locality')}
                  {personalField('current_city_municipality', 'City / Municipality', 'member-current-city', { autoComplete: 'address-level2' })}
                  {personalField('current_province_state', 'Province / State', 'member-current-province', { autoComplete: 'address-level1' })}
                  {personalField('current_postal_code', 'Postal code', 'member-current-postal', { autoComplete: 'postal-code' })}
                  {personalField('current_country', 'Country', 'member-current-country', { autoComplete: 'country-name' })}
                </div>
              </div>

              <div className="member-profile-subsection">
                <h3>Permanent Address</h3>
                <div className="member-profile-fields-grid">
                  {personalField('permanent_address_line1', 'Address line 1', 'member-permanent-line1')}
                  {personalField('permanent_address_line2', 'Address line 2', 'member-permanent-line2')}
                  {personalField('permanent_locality', 'District / Locality', 'member-permanent-locality')}
                  {personalField('permanent_city_municipality', 'City / Municipality', 'member-permanent-city')}
                  {personalField('permanent_province_state', 'Province / State', 'member-permanent-province')}
                  {personalField('permanent_postal_code', 'Postal code', 'member-permanent-postal')}
                  {personalField('permanent_country', 'Country', 'member-permanent-country')}
                </div>
              </div>

              <div className="member-profile-subsection">
                <h3>Contact Details</h3>
                <div className="member-profile-fields-grid">
                  {personalField('mobile_number', 'Mobile number', 'member-profile-mobile', { type: 'tel', autoComplete: 'tel' })}
                  {personalField('contact_email', 'Contact email', 'member-profile-contact-email', { type: 'email', autoComplete: 'email' })}
                  <SelectField
                      id="member-profile-communication-channel"
                      label="Preferred communication channel"
                      value={personalValues.primary_communication_channel}
                      onChange={(value) => updatePersonalValue('primary_communication_channel', value)}
                      options={[
                        { value: '', label: 'Select a preferred channel' },
                        { value: 'WHATSAPP', label: 'WhatsApp' },
                        { value: 'EMAIL', label: 'Email' },
                        { value: 'SMS', label: 'SMS' },
                        { value: 'PHONE_CALL', label: 'Phone call' },
                        { value: 'OTHER', label: 'Other' },
                      ]}
                    />
                </div>
                <p className="member-profile-help">
                  Contact email is for member communication and is separate from the email address used to sign in to your account.
                </p>
              </div>

              {profileSaveError && <p className="member-profile-inline-error" role="alert">{profileSaveError}</p>}
              {personalSaveSuccess && (
                <p className="member-profile-success" role="status"><CheckCircle2 size={16} /> Personal and contact details saved successfully.</p>
              )}
              <div className="member-profile-form-actions">
                <button type="submit" className="member-profile-save-button" disabled={isSavingProfile}>
                  {isSavingProfile ? <Loader2 className="member-profile-spinner" size={16} /> : <Save size={16} />}
                  {isSavingProfile ? 'Saving details...' : 'Save Personal Details'}
                </button>
              </div>
            </form>

            <form className="member-profile-card" onSubmit={handleProfessionalSubmit}>
              <div className="member-profile-card-heading">
                <span className="member-profile-section-icon"><BriefcaseBusiness size={19} aria-hidden="true" /></span>
                <div>
                  <p className="member-profile-card-kicker">Professional Network</p>
                  <h2>Career & Professional Information</h2>
                  <p>Help brothers and sisters discover professional experience and possible career connections.</p>
                </div>
              </div>

              <div className="member-profile-fields-grid">
                {professionalField('profession', 'Current profession / job title', 'member-profile-profession', 160, 'e.g. Electronics Engineer')}
                {professionalField('company_organization', 'Current company / organization', 'member-profile-company', 200, 'e.g. Company or organization name')}
              </div>

              <div className="member-profile-consent-list">
                <label className="member-profile-consent-option">
                  <input
                    type="checkbox"
                    checked={professionalValues.show_in_directory}
                    onChange={(event) => updateProfessionalValue('show_in_directory', event.target.checked)}
                  />
                  <span>
                    <strong>Share my profession and company in the Member Directory</strong>
                    <small>When enabled, active USC Alpha members can see the professional details entered above.</small>
                  </span>
                </label>
                <label className="member-profile-consent-option">
                  <input
                    type="checkbox"
                    checked={professionalValues.willing_to_help_with_jobs}
                    onChange={(event) => updateProfessionalValue('willing_to_help_with_jobs', event.target.checked)}
                  />
                  <span>
                    <strong>I'm willing to help brothers and sisters with career opportunities</strong>
                    <small>This volunteer preference is separate from sharing your profession and company.</small>
                  </span>
                </label>
              </div>

              <p className="member-profile-privacy-note">
                Your profession and company are hidden from other members by default. You control directory sharing. Admin #1 may maintain professional details when needed, but cannot change these sharing or volunteer preferences on your behalf.
              </p>
              {professionalSaveError && <p className="member-profile-inline-error" role="alert">{professionalSaveError}</p>}
              {professionalSaveSuccess && (
                <p className="member-profile-success" role="status"><CheckCircle2 size={16} /> Career and sharing preferences saved successfully.</p>
              )}
              <div className="member-profile-form-actions">
                <button type="submit" className="member-profile-save-button" disabled={isSavingProfessionalProfile}>
                  {isSavingProfessionalProfile ? <Loader2 className="member-profile-spinner" size={16} /> : <Save size={16} />}
                  {isSavingProfessionalProfile ? 'Saving career information...' : 'Save Career Information'}
                </button>
              </div>
            </form>
            <MemberYearbookStoryEditor />
          </div>
        )}
      </div>
    </section>
  );
}

export default MemberProfileSection;
