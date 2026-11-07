import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldX, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';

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

type SubmissionState = 'idle' | 'submitting' | 'success' | 'reconciliation' | 'error';

const MONTH_OPTIONS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

const SUFFIX_OPTIONS = ['Jr.', 'Sr.', 'II', 'III', 'IV'] as const;
/** Values allowed by the verified master_members communication-channel constraint. */
const COMMUNICATION_CHANNELS = ['WHATSAPP', 'EMAIL', 'SMS', 'PHONE_CALL', 'OTHER'] as const;

const COMMUNICATION_CHANNEL_LABELS: Record<(typeof COMMUNICATION_CHANNELS)[number], string> = {
  WHATSAPP: 'WhatsApp',
  EMAIL: 'Email',
  SMS: 'SMS',
  PHONE_CALL: 'Phone Call',
  OTHER: 'Other',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_PATTERN = /^\+?[0-9][0-9\s-]{5,18}$/;

const RPC_NOT_FOUND_MESSAGE =
  'The database operation create_master_member is not available in the approved Supabase project yet. ' +
  'Nothing was saved and no member was created. The form stays at this boundary until the database ' +
  'function is approved and created.';

const DB_REJECTED_MESSAGE =
  'The database could not create the member. Please review the entries and try again. ' +
  'If the problem continues, contact the chapter administrator.';

const NETWORK_UNCONFIRMED_MESSAGE =
  'The creation request could not be delivered, so the database result could not be confirmed. ' +
  'Before trying again, check the master member list to verify whether the member was already created ' +
  '— a retry when the member exists could create a duplicate.';

const OUTCOME_UNKNOWN_FALLBACK_MESSAGE =
  'The creation did not complete on this screen, and the database result is not known here.';

/** Stable key for one encoding submission: stable across retries, rotated on success and panel close. */
function newSubmissionKey(): string {
  return crypto.randomUUID();
}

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
    primaryCommunicationChannel: 'WHATSAPP',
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

  if (
    (draft.primaryCommunicationChannel === 'WHATSAPP' ||
      draft.primaryCommunicationChannel === 'SMS' ||
      draft.primaryCommunicationChannel === 'PHONE_CALL') &&
    draft.mobileNumber.trim().length === 0
  ) {
    errors.mobileNumber = 'Mobile number is required for WhatsApp, SMS, or Phone Call contact.';
  }

  if (draft.contactEmail.trim().length > 0 && !EMAIL_PATTERN.test(draft.contactEmail.trim())) {
    errors.contactEmail = 'Contact email must be a valid email address.';
  }

  if (draft.primaryCommunicationChannel === 'EMAIL' && draft.contactEmail.trim().length === 0) {
    errors.contactEmail = 'Contact email is required for Email contact.';
  }

  return errors;
}

/** Optional draft values travel as SQL NULL, never as empty strings. */
function nullIfBlank(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** One confirmed master_members field to one create_master_member argument. */
function toRpcArguments(draft: MemberDraft, submissionKey: string): Record<string, unknown> {
  const chapter = draft.membershipType === 'WELCOME' ? nullIfBlank(draft.originalChapter) : null;
  return {
    p_submission_key: submissionKey,
    p_first_name: nullIfBlank(draft.firstName),
    p_middle_name: nullIfBlank(draft.middleName),
    p_last_name: nullIfBlank(draft.lastName),
    p_suffix: nullIfBlank(draft.suffix),
    p_date_of_birth: nullIfBlank(draft.dateOfBirth),
    p_membership_type: draft.membershipType,
    p_membership_year: Number(draft.membershipYear),
    p_membership_month: Number(draft.membershipMonth),
    p_original_chapter: chapter,
    p_current_line1: nullIfBlank(draft.currentStreet),
    p_current_line2: nullIfBlank(draft.currentLine2),
    p_current_locality: nullIfBlank(draft.currentLocality),
    p_current_city: nullIfBlank(draft.currentCity),
    p_current_province: nullIfBlank(draft.currentProvince),
    p_current_postal_code: nullIfBlank(draft.currentPostalCode),
    p_current_country: nullIfBlank(draft.currentCountry),
    p_permanent_line1: nullIfBlank(draft.permanentStreet),
    p_permanent_line2: nullIfBlank(draft.permanentLine2),
    p_permanent_locality: nullIfBlank(draft.permanentLocality),
    p_permanent_city: nullIfBlank(draft.permanentCity),
    p_permanent_province: nullIfBlank(draft.permanentProvince),
    p_permanent_postal_code: nullIfBlank(draft.permanentPostalCode),
    p_permanent_country: nullIfBlank(draft.permanentCountry),
    p_mobile_number: nullIfBlank(draft.mobileNumber),
    p_contact_email: nullIfBlank(draft.contactEmail),
    p_primary_channel: draft.primaryCommunicationChannel,
  };
}

/** Classified result of one create_master_member request; the wrapping promise never rejects. */
export type SubmissionOutcome =
  | { status: 'rpc_not_found' }
  | { status: 'db_rejected' }
  | { status: 'created'; memberId: string | null }
  | { status: 'transport_error' };

type RpcErrorShape = { code: string; message: string };

function classifyRpcOutcome(data: unknown, error: RpcErrorShape | null): SubmissionOutcome {
  if (error) {
    // PGRST202: the RPC does not exist in the approved project yet.
    if (error.code === 'PGRST202') {
      return { status: 'rpc_not_found' };
    }
    console.error('create_master_member rejected by the database', {
      code: error.code,
      message: error.message,
    });
    return { status: 'db_rejected' };
  }
  const createdRow = Array.isArray(data) ? data[0] : data;
  const rawMemberId =
    createdRow && typeof createdRow === 'object' && 'member_id' in createdRow
      ? (createdRow as { member_id: unknown }).member_id
      : undefined;
  const generatedMemberId =
    typeof rawMemberId === 'string' && rawMemberId.trim().length > 0
      ? rawMemberId.trim()
      : typeof rawMemberId === 'number' && Number.isFinite(rawMemberId)
        ? String(rawMemberId)
        : null;
  return { status: 'created', memberId: generatedMemberId };
}

/**
 * Pure outcome mapping shared by the mounted form and the parent: the same
 * result produces the same session whether it arrives while the panel is open
 * or after the panel has been closed and its session retained.
 */
export function applyOutcomeToSession(
  session: EncodingSession,
  outcome: SubmissionOutcome,
): EncodingSession {
  switch (outcome.status) {
    case 'rpc_not_found':
      return { ...session, submission: 'error', rpcErrorMessage: RPC_NOT_FOUND_MESSAGE };
    case 'db_rejected':
      return { ...session, submission: 'error', rpcErrorMessage: DB_REJECTED_MESSAGE };
    case 'created':
      if (outcome.memberId === null) {
        return { ...session, submission: 'reconciliation' };
      }
      return {
        ...session,
        submission: 'success',
        createdMemberId: outcome.memberId,
        submissionKey: newSubmissionKey(),
        draft: createEmptyDraft(),
      };
    case 'transport_error':
      return {
        ...session,
        submission: 'error',
        rpcErrorMessage: NETWORK_UNCONFIRMED_MESSAGE,
        networkOutcomeUnconfirmed: true,
      };
  }
}

interface MemberEncodingFormProps {
  onClose: () => void;
  /** A submission whose fate is unknown keeps its session open. Null = fresh encoding. */
  retainedSession: EncodingSession | null;
  /** Outcome-aware close: retains the session while the previous submission's fate is unknown. */
  onRetainSession: (session: EncodingSession) => void;
  /** Confirmed success or safe reconciliation: release the session and start fresh. */
  onReleaseSession: () => void;
  /** Registers the in-flight request so its settled outcome survives a panel close. */
  onRegisterSubmission: (request: RegisteredSubmission) => void;
  /** The request still in flight from this or a previous mount, if any. */
  reattachableSubmission: RegisteredSubmission | null;
}

export type EncodingSession = {
  submissionKey: string;
  draft: MemberDraft;
  submission: SubmissionState;
  rpcErrorMessage: string | null;
  createdMemberId: string | null;
  networkOutcomeUnconfirmed: boolean;
};

/** One in-flight request, identified by the exact submission key it was sent with. */
export type RegisteredSubmission = {
  submissionKey: string;
  outcome: Promise<SubmissionOutcome>;
};

function MemberEncodingForm({ onClose, retainedSession, onRetainSession, onReleaseSession, onRegisterSubmission, reattachableSubmission }: MemberEncodingFormProps) {
  const [draft, setDraft] = useState<MemberDraft>(retainedSession ? retainedSession.draft : createEmptyDraft);
  const [touched, setTouched] = useState<Partial<Record<keyof MemberDraft, boolean>>>({});
  const [submission, setSubmission] = useState<SubmissionState>(retainedSession ? retainedSession.submission : 'idle');
  const [rpcErrorMessage, setRpcErrorMessage] = useState<string | null>(retainedSession ? retainedSession.rpcErrorMessage : null);
  const [createdMemberId, setCreatedMemberId] = useState<string | null>(retainedSession ? retainedSession.createdMemberId : null);
  const [networkOutcomeUnconfirmed, setNetworkOutcomeUnconfirmed] = useState(retainedSession ? retainedSession.networkOutcomeUnconfirmed : false);
  const [submissionKey, setSubmissionKey] = useState(retainedSession ? retainedSession.submissionKey : newSubmissionKey);
  const isMountedRef = useRef(true);
  // Unlike submission state, visible to a second submit event in the same tick.
  const inFlightRef = useRef(false);
  // Consumed once per mount: only a mount that OPENS mid-flight reattaches to
  // the registered request; the mount that started the request uses its own await.
  const reattachOnMountRef = useRef(retainedSession?.submission === 'submitting');

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // A panel reopened while the previous mount's request is still in flight
  // reattaches to the registered request: the settled outcome reaches this
  // mount instead of leaving the session stuck on "submitting". An
  // already-settled promise still fires .then on the next microtask after
  // mount, so a settled outcome is applied on reopen as well.
  useEffect(() => {
    if (!reattachOnMountRef.current || !reattachableSubmission) {
      return;
    }
    // Reattach only if the registered request is the one this session is awaiting.
    if (reattachableSubmission.submissionKey !== submissionKey) {
      return;
    }
    reattachOnMountRef.current = false;
    let active = true;
    void reattachableSubmission.outcome.then((outcome) => {
      if (active && isMountedRef.current) {
        applyOutcomeToState(outcome);
      }
    });
    return () => {
      active = false;
    };
    // applyOutcomeToState is recreated each render but reads only state that is
    // current at settlement time; submissionKey guards against a key change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reattachableSubmission, submissionKey]);

  const errors = useMemo(() => validateDraft(draft), [draft]);
  const visibleErrors = useMemo(() => {
    const shown: MemberDraftErrors = {};
    (Object.keys(errors) as (keyof MemberDraft)[]).forEach((field) => {
      if (touched[field]) shown[field] = errors[field];
    });
    return shown;
  }, [errors, touched]);
  const isDraftValid = Object.keys(errors).length === 0;

  const updateField = (field: keyof MemberDraft, value: string): void => {
    if (submission === 'success') {
      setSubmission('idle');
      setCreatedMemberId(null);
    }
    if (submission === 'error' && !networkOutcomeUnconfirmed) {
      setSubmission('idle');
      setRpcErrorMessage(null);
    }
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

  /** A submission whose fate is unknown keeps its submission key: it may already be committed. */
  const previousOutcomeUnresolved =
    networkOutcomeUnconfirmed || submission === 'submitting' || submission === 'reconciliation';

  /** Outcome-aware close: retains session + key while the previous submission's fate is unknown. */
  const handleClose = (): void => {
    if (previousOutcomeUnresolved) {
      onRetainSession({
        submissionKey,
        draft,
        submission,
        rpcErrorMessage,
        createdMemberId,
        networkOutcomeUnconfirmed,
      });
    } else {
      onReleaseSession();
    }
    onClose();
  };

  const handleCancel = (): void => {
    // Ambiguous-outcome lock: the encoding cannot be reset while the previous
    // submission's fate is unknown, and editing cannot clear the lock either.
    if (previousOutcomeUnresolved) {
      return;
    }
    setDraft(createEmptyDraft());
    setTouched({});
    setSubmission('idle');
    setRpcErrorMessage(null);
    setCreatedMemberId(null);
    setNetworkOutcomeUnconfirmed(false);
    setSubmissionKey(newSubmissionKey());
  };

  const applyOutcomeToState = (outcome: SubmissionOutcome): void => {
    const next = applyOutcomeToSession(
      { submissionKey, draft, submission, rpcErrorMessage, createdMemberId, networkOutcomeUnconfirmed },
      outcome,
    );
    setDraft(next.draft);
    setSubmission(next.submission);
    setRpcErrorMessage(next.rpcErrorMessage);
    setCreatedMemberId(next.createdMemberId);
    setNetworkOutcomeUnconfirmed(next.networkOutcomeUnconfirmed);
    setSubmissionKey(next.submissionKey);
    if (next.submission === 'success') {
      setTouched({});
    }
  };

  const handleSubmit = async (formEvent: FormEvent<HTMLFormElement>): Promise<void> => {
    formEvent.preventDefault();
    setTouched(
      Object.keys(draft).reduce<Partial<Record<keyof MemberDraft, boolean>>>((all, field) => {
        all[field as keyof MemberDraft] = true;
        return all;
      }, {}),
    );
    // Enter-key submits bypass a disabled button: the handler also blocks
    // retrying while the outcome is uncertain.
    if (!isDraftValid || inFlightRef.current || submission === 'reconciliation' || networkOutcomeUnconfirmed) {
      return;
    }

    // Set before the await: a second submit event in the same tick cannot
    // start another RPC before React re-renders.
    inFlightRef.current = true;
    setSubmission('submitting');
    setRpcErrorMessage(null);
    // Retained at the parent the moment submission starts: even if the panel
    // closes before React re-renders, the parent already holds this request's
    // key, draft, and "submitting" status, so parent and child cannot disagree.
    onRetainSession({
      submissionKey,
      draft,
      submission: 'submitting',
      rpcErrorMessage: null,
      createdMemberId,
      networkOutcomeUnconfirmed,
    });
    // Registered with the parent before the await: if the panel closes while
    // the request is in flight, the settled outcome is folded into the
    // retained session by the parent instead of being dropped with this mount.
    const submissionPromise = supabase
      .rpc('create_master_member', toRpcArguments(draft, submissionKey))
      .then(
        ({ data, error }) => classifyRpcOutcome(data, error),
        (cause: unknown) => {
          console.error('create_master_member request could not be delivered', cause);
          return { status: 'transport_error' } as SubmissionOutcome;
        },
      );
    onRegisterSubmission({
      submissionKey,
      outcome: Promise.resolve(submissionPromise),
    });
    try {
      const outcome = await submissionPromise;
      // A response arriving after panel closure lands here as an unmounted
      // no-op: the parent's registered handler already updated the retained
      // session, so reopening shows the settled result.
      if (!isMountedRef.current) {
        return;
      }
      applyOutcomeToState(outcome);
    } finally {
      inFlightRef.current = false;
    }
  };

  const renderTextField = (
    field: keyof MemberDraft,
    label: string,
    options: { required?: boolean; type?: string; maxLength?: number; autoComplete?: string } = {},
  ): ReactNode => (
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
        disabled={submission === 'submitting'}
        aria-busy={submission === 'submitting'}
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
  ): ReactNode => (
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
        disabled={submission === 'submitting'}
        aria-busy={submission === 'submitting'}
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

  const renderStatusBanner = (): ReactNode => {
    if (submission === 'success') {
      return (
        <div className="encoding-banner encoding-banner-success" role="status">
          <CheckCircle2 size={15} aria-hidden="true" />
          <span>
            Member created by the database. Generated Member ID:{' '}
            <strong className="encoding-result">{createdMemberId ?? 'returned by the database'}</strong>.
            Registration-claim generation remains a separate, approved operation.
          </span>
        </div>
      );
    }
    if (submission === 'reconciliation') {
      return (
        <div className="encoding-banner encoding-banner-warn" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            The database confirmed the creation, but the generated Member ID was missing or unreadable in
            the response. The entries were preserved and no ID was guessed. Read the Member ID from the
            master member list before further changes — resubmitting now could create a duplicate member.
          </span>
        </div>
      );
    }
    if (submission === 'error') {
      return (
        <div className="encoding-banner encoding-banner-error" role="alert">
          <ShieldX size={15} aria-hidden="true" />
          <span>{rpcErrorMessage ?? OUTCOME_UNKNOWN_FALLBACK_MESSAGE}</span>
        </div>
      );
    }
    return (
      <div className="encoding-banner" role="status">
        <span>
          Connected &mdash; submission calls the approved database operation{' '}
          <strong className="encoding-result">create_master_member</strong>. The database independently
          verifies Admin #1 authorization, enforces the membership constraints, generates the UUID, the
          Member ID, and the timestamps, and writes the audit record.
        </span>
      </div>
    );
  };

  return (
    <div className="encoding-panel">
      <button type="button" className="encoding-close" aria-label="Close the member encoding form" onClick={handleClose}>
        <X size={18} />
      </button>

      <p className="directory-kicker">Member encoding</p>
      <h3 className="encoding-title">Encode New Member</h3>

      {renderStatusBanner()}

      <form onSubmit={handleSubmit} noValidate>
        <fieldset className="encoding-group">
          <legend className="encoding-group-title">Identity</legend>
          <div className="directory-field">
            <label className="directory-label" htmlFor="encoding-member-id">Member ID</label>
            <input
              id="encoding-member-id"
              className="directory-input directory-input-readonly"
              type="text"
              value="Generated by the database upon creation"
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
            {renderSelectField('primaryCommunicationChannel', 'Primary Communication Channel', COMMUNICATION_CHANNELS, {
              valueLabels: COMMUNICATION_CHANNEL_LABELS,
            })}
          </div>
        </fieldset>

        <div className="encoding-actions">
          <button
            type="submit"
            className={`encoding-submit ${submission !== 'submitting' && submission !== 'reconciliation' && !networkOutcomeUnconfirmed && isDraftValid ? 'encoding-submit-ready' : ''}`}
            disabled={
              submission === 'submitting' ||
              submission === 'reconciliation' ||
              networkOutcomeUnconfirmed ||
              !isDraftValid
            }
            aria-busy={submission === 'submitting'}
            aria-disabled={networkOutcomeUnconfirmed || undefined}
            title={
              submission === 'submitting'
                ? 'Creation in progress'
                : submission === 'reconciliation'
                  ? 'Creation confirmed — verify the Member ID before further changes'
                  : networkOutcomeUnconfirmed
                  ? 'Creation result uncertain — verify the master member list first'
                  : isDraftValid
                  ? 'Create the Master Member through the approved database operation'
                  : 'Complete the required fields to enable submission'
            }
          >
            {submission === 'submitting'
              ? (
                <>
                  <Loader2 size={13} strokeWidth={2} className="encoding-busy-icon" aria-hidden="true" />
                  Creating&hellip;
                </>
              )
              : 'Encode New Member'}
          </button>
          <button
            type="button"
            className="encoding-cancel"
            onClick={handleCancel}
            disabled={previousOutcomeUnresolved}
            aria-disabled={previousOutcomeUnresolved || undefined}
            title={previousOutcomeUnresolved ? 'Locked while the creation outcome is uncertain' : undefined}
          >
            Cancel
          </button>
          <p className="directory-note encoding-submit-note">
            {submission === 'submitting'
              ? 'The database is verifying Admin #1 authorization and creating the member. Submission is locked until the database responds; verify creation before retrying an uncertain outcome.'
              : networkOutcomeUnconfirmed
              ? 'Submission stays locked while the result is uncertain. Check the master member list first; closing the panel now keeps this encoding session and its submission key, so reopening it continues the same encoding.'
              : submission === 'success'
                ? 'Creation confirmed by the database. The form has been cleared for the next member. No registration claim was generated.'
                : submission === 'reconciliation'
                  ? 'Creation confirmed by the database. The entries were preserved; read the generated Member ID from the master member list before further changes.'
                  : isDraftValid
                    ? 'Ready — the database will independently verify Admin #1 authorization before creating anything.'
                    : 'Submission stays disabled until every required field passes validation.'}
          </p>
        </div>
      </form>
    </div>
  );
}

export default MemberEncodingForm;
