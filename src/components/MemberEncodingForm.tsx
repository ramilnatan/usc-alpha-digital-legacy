import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Info, X } from 'lucide-react';

export type MembershipType = 'SURVIVE' | 'WELCOME';

export type MemberDraft = {
  firstName: string;
  middleName: string;
  lastName: string;
  suffix: string;
  dateOfBirth: string;
  membershipType: MembershipType;
  membershipYear: string;
  membershipMonth: string;
  originalChapter: string;
  currentStreet: string;
  currentLine2: string;
  currentLocality: string;
  currentCity: string;
  currentProvince: string;
  currentPostalCode: string;
  currentCountry: string;
  permanentStreet: string;
  permanentLine2: string;
  permanentLocality: string;
  permanentCity: string;
  permanentProvince: string;
  permanentPostalCode: string;
  permanentCountry: string;
  mobileNumber: string;
  contactEmail: string;
  primaryCommunicationChannel: string;
};

type MemberDraftErrors = Partial<Record<keyof MemberDraft, string>>;

const MONTH_OPTIONS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

const SUFFIX_OPTIONS = ['Jr.', 'Sr.', 'II', 'III', 'IV'] as const;
const COMMUNICATION_CHANNELS = ['MOBILE', 'EMAIL'] as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_PATTERN = /^\+?[0-9][0-9\s-]{5,18}$/;

function createEmptyDraft(): MemberDraft {
  return {
    firstName: '',
    middleName: '',
    lastName: '',
    suffix: '',
    dateOfBirth: '',
    membershipType: 'SURVIVE',
    membershipYear: '',
    membershipMonth: '',
    originalChapter: '',
    currentStreet: '',
    currentLine2: '',
    currentLocality: '',
    currentCity: '',
    currentProvince: '',
    currentPostalCode: '',
    currentCountry: '',
    permanentStreet: '',
    permanentLine2: '',
    permanentLocality: '',
    permanentCity: '',
    permanentProvince: '',
    permanentPostalCode: '',
    permanentCountry: '',
    mobileNumber: '',
    contactEmail: '',
    primaryCommunicationChannel: 'MOBILE',
  };
}

function validateDraft(draft: MemberDraft): MemberDraftErrors {
  const errors: MemberDraftErrors = {};

  if (draft.firstName.trim().length === 0) {
    errors.firstName = 'First name is required.';
  }
  if (draft.lastName.trim().length === 0) {
    errors.lastName = 'Last name is required.';
  }

  const year = Number(draft.membershipYear);
  if (draft.membershipYear.trim().length === 0 || Number.isNaN(year)) {
    errors.membershipYear = 'Membership year is required.';
  } else if (year < 1990) {
    errors.membershipYear = 'Membership year must be 1990 or later.';
  }

  const month = Number(draft.membershipMonth);
  if (draft.membershipMonth.length === 0 || Number.isNaN(month) || month < 1 || month > 12) {
    errors.membershipMonth = 'Membership month must be between 1 and 12.';
  }

  if (draft.membershipType === 'WELCOME' && draft.originalChapter.trim().length === 0) {
    errors.originalChapter = 'Original chapter is required for WELCOME members.';
  }

  if (draft.dateOfBirth.length > 0) {
    const birthDate = new Date(draft.dateOfBirth);
    if (Number.isNaN(birthDate.getTime()) || birthDate > new Date()) {
      errors.dateOfBirth = 'Date of birth must be a valid past date.';
    }
  }

  if (draft.mobileNumber.trim().length > 0 && !MOBILE_PATTERN.test(draft.mobileNumber.trim())) {
    errors.mobileNumber = 'Mobile number must be 6 to 19 digits, optionally starting with "+".';
  }

  if (draft.contactEmail.trim().length > 0 && !EMAIL_PATTERN.test(draft.contactEmail.trim())) {
    errors.contactEmail = 'Contact email must be a valid email address.';
  }

  return errors;
}

interface MemberEncodingFormProps {
  onClose: () => void;
}

function MemberEncodingForm({ onClose }: MemberEncodingFormProps) {
  const [draft, setDraft] = useState<MemberDraft>(createEmptyDraft);
  const [touched, setTouched] = useState<Partial<Record<keyof MemberDraft, boolean>>>({});

  const errors = useMemo(() => validateDraft(draft), [draft]);
  const visibleErrors = useMemo(() => {
    const shown: MemberDraftErrors = {};
    (Object.keys(errors) as (keyof MemberDraft)[]).forEach((field) => {
      if (touched[field]) shown[field] = errors[field];
    });
    return shown;
  }, [errors, touched]);

  const updateField = (field: keyof MemberDraft, value: string): void => {
    setDraft((current) => {
      if (field === 'membershipType') {
        const membershipType = value as MembershipType;
        return {
          ...current,
          membershipType,
          originalChapter: membershipType === 'SURVIVE' ? '' : current.originalChapter,
        };
      }
      return { ...current, [field]: value };
    });
  };

  const markTouched = (field: keyof MemberDraft): void => {
    setTouched((current) => ({ ...current, [field]: true }));
  };

  const handleCancel = (): void => {
    setDraft(createEmptyDraft());
    setTouched({});
    onClose();
  };

  const handleSubmit = (formEvent: FormEvent<HTMLFormElement>): void => {
    formEvent.preventDefault();
    setTouched(
      Object.keys(draft).reduce<Partial<Record<keyof MemberDraft, boolean>>>((all, field) => {
        all[field as keyof MemberDraft] = true;
        return all;
      }, {}),
    );
  };

  const renderTextField = (
    field: keyof MemberDraft,
    label: string,
    options: { required?: boolean; type?: string; maxLength?: number; autoComplete?: string } = {},
  ): React.ReactNode => (
    <div className="directory-field">
      <label className="directory-label" htmlFor={`encoding-${field}`}>
        {label}
        {options.required ? <span className="directory-required"> (required)</span> : null}
      </label>
      <input
        id={`encoding-${field}`}
        className="directory-input"
        type={options.type ?? 'text'}
        value={draft[field]}
        maxLength={options.maxLength}
        autoComplete={options.autoComplete ?? 'off'}
        required={options.required}
        onChange={(changeEvent: ChangeEvent<HTMLInputElement>) => updateField(field, changeEvent.target.value)}
        onBlur={() => markTouched(field)}
        aria-invalid={Boolean(visibleErrors[field])}
        aria-describedby={visibleErrors[field] ? `encoding-${field}-error` : undefined}
      />
      {visibleErrors[field] && (
        <p className="directory-error" id={`encoding-${field}-error`} role="alert">
          {visibleErrors[field]}
        </p>
      )}
    </div>
  );

  const renderSelectField = (
    field: keyof MemberDraft,
    label: string,
    values: readonly string[],
    options: { required?: boolean; includeBlank?: boolean; valueLabels?: Record<string, string> } = {},
  ): React.ReactNode => (
    <div className="directory-field">
      <label className="directory-label" htmlFor={`encoding-${field}`}>
        {label}
        {options.required ? <span className="directory-required"> (required)</span> : null}
      </label>
      <select
        id={`encoding-${field}`}
        className="directory-select"
        value={draft[field]}
        required={options.required}
        onChange={(changeEvent: ChangeEvent<HTMLSelectElement>) => updateField(field, changeEvent.target.value)}
        onBlur={() => markTouched(field)}
        aria-invalid={Boolean(visibleErrors[field])}
        aria-describedby={visibleErrors[field] ? `encoding-${field}-error` : undefined}
      >
        {options.includeBlank && <option value="">Select…</option>}
        {values.map((value) => (
          <option key={value} value={value}>
            {options.valueLabels?.[value] ?? value}
          </option>
        ))}
      </select>
      {visibleErrors[field] && (
        <p className="directory-error" id={`encoding-${field}-error`} role="alert">
          {visibleErrors[field]}
        </p>
      )}
    </div>
  );

  return (
    <div className="encoding-panel">
      <button type="button" className="encoding-close" aria-label="Close the member encoding form" onClick={handleCancel}>
        <X size={18} />
      </button>

      <p className="directory-kicker">Member encoding</p>
      <h3 className="encoding-title">Encode New Member</h3>

      <div className="encoding-banner" role="status">
        <Info size={15} aria-hidden="true" />
        <span>
          Not connected &mdash; this form validates locally only. Nothing is sent to the database, and no
          member is created.
        </span>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <fieldset className="encoding-group">
          <legend className="encoding-group-title">Identity</legend>
          <div className="directory-field">
            <label className="directory-label" htmlFor="encoding-member-id">Member ID</label>
            <input
              id="encoding-member-id"
              className="directory-input directory-input-readonly"
              type="text"
              value="Generated after secure integration"
              readOnly
              disabled
            />
            <p className="directory-note">
              Member IDs are generated by the approved database mechanism. They are immutable, permanent,
              and never entered or reused manually.
            </p>
          </div>
          <div className="encoding-grid">
            {renderTextField('firstName', 'First Name', { required: true, maxLength: 60 })}
            {renderTextField('middleName', 'Middle Name', { maxLength: 60 })}
            {renderTextField('lastName', 'Last Name', { required: true, maxLength: 60 })}
            {renderSelectField('suffix', 'Suffix', SUFFIX_OPTIONS, { includeBlank: true })}
            {renderTextField('dateOfBirth', 'Date of Birth', { type: 'date' })}
          </div>
        </fieldset>

        <fieldset className="encoding-group">
          <legend className="encoding-group-title">Membership</legend>
          <div className="encoding-grid">
            {renderSelectField('membershipType', 'Membership Type', ['SURVIVE', 'WELCOME'], { required: true })}
            {renderTextField('membershipYear', 'Membership Year', { required: true, type: 'number' })}
            {renderSelectField(
              'membershipMonth',
              'Membership Month',
              MONTH_OPTIONS.map((_, index) => String(index + 1)),
              {
                required: true,
                includeBlank: true,
                valueLabels: MONTH_OPTIONS.reduce<Record<string, string>>((labels, name, index) => {
                  labels[String(index + 1)] = name;
                  return labels;
                }, {}),
              },
            )}
            {draft.membershipType === 'WELCOME'
              ? renderTextField('originalChapter', 'Original Chapter', { required: true, maxLength: 120 })
              : (
                <div className="directory-field">
                  <span className="directory-label">Original Chapter</span>
                  <input className="directory-input" type="text" value="" disabled aria-disabled="true" />
                  <p className="directory-note">Not applicable &mdash; SURVIVE members have no original chapter.</p>
                </div>
              )}
          </div>
        </fieldset>

        <fieldset className="encoding-group">
          <legend className="encoding-group-title">Current Address</legend>
          <div className="encoding-grid">
            {renderTextField('currentStreet', 'Address Line 1 (Street / Barangay)', { maxLength: 160 })}
            {renderTextField('currentLine2', 'Address Line 2', { maxLength: 160 })}
            {renderTextField('currentLocality', 'Locality / Barangay', { maxLength: 80 })}
            {renderTextField('currentCity', 'City / Municipality', { maxLength: 80 })}
            {renderTextField('currentProvince', 'Province / State', { maxLength: 80 })}
            {renderTextField('currentPostalCode', 'Postal Code', { maxLength: 10 })}
            {renderTextField('currentCountry', 'Country', { maxLength: 60 })}
          </div>
        </fieldset>

        <fieldset className="encoding-group">
          <legend className="encoding-group-title">Permanent Address</legend>
          <div className="encoding-grid">
            {renderTextField('permanentStreet', 'Address Line 1 (Street / Barangay)', { maxLength: 160 })}
            {renderTextField('permanentLine2', 'Address Line 2', { maxLength: 160 })}
            {renderTextField('permanentLocality', 'Locality / Barangay', { maxLength: 80 })}
            {renderTextField('permanentCity', 'City / Municipality', { maxLength: 80 })}
            {renderTextField('permanentProvince', 'Province / State', { maxLength: 80 })}
            {renderTextField('permanentPostalCode', 'Postal Code', { maxLength: 10 })}
            {renderTextField('permanentCountry', 'Country', { maxLength: 60 })}
          </div>
        </fieldset>

        <fieldset className="encoding-group">
          <legend className="encoding-group-title">Contact Details</legend>
          <div className="encoding-grid">
            {renderTextField('mobileNumber', 'Mobile Number', { type: 'tel', maxLength: 20 })}
            {renderTextField('contactEmail', 'Contact Email', { type: 'email', maxLength: 120 })}
            {renderSelectField('primaryCommunicationChannel', 'Primary Communication Channel', COMMUNICATION_CHANNELS)}
          </div>
        </fieldset>

        <div className="encoding-actions">
          <button type="submit" className="encoding-submit" disabled aria-disabled="true"
            title="Secure database integration is pending">
            Encode New Member
          </button>
          <button type="button" className="encoding-cancel" onClick={handleCancel}>
            Cancel
          </button>
          <p className="directory-note encoding-submit-note">
            Submission is disabled because secure database integration has not been approved yet. No data
            leaves this screen.
          </p>
        </div>
      </form>
    </div>
  );
}

export default MemberEncodingForm;
