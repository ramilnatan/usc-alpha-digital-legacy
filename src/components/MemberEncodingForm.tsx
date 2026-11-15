import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldX, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export const MEMBERSHIP_TYPES = [
  'FOUNDER_ORGANIZER',
  'PIONEER',
  'SURVIVE',
  'WELCOME',
  'HONORARY',
] as const;

export type MembershipType = (typeof MEMBERSHIP_TYPES)[number];

export const MEMBERSHIP_TYPE_LABELS: Record<MembershipType, string> = {
  FOUNDER_ORGANIZER: 'Founder / Organizer',
  PIONEER: 'Pioneer',
  SURVIVE: 'SURVIVE',
  WELCOME: 'WELCOME',
  HONORARY: 'HONORARY',
};

export function isMembershipType(value: unknown): value is MembershipType {
  return (
    typeof value === 'string' &&
    (MEMBERSHIP_TYPES as readonly string[]).includes(value)
  );
}

export function requiresOriginalChapter(type: MembershipType): boolean {
  return (
    type === 'FOUNDER_ORGANIZER' ||
    type === 'WELCOME' ||
    type === 'HONORARY'
  );
}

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
export type AdminMemberEditRecord = {
  member_id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  date_of_birth: string | null;
  membership_type: MembershipType;
  membership_year: number;
  membership_month: number;
  original_chapter: string | null;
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
};

type MemberDraftErrors = Partial<Record<keyof MemberDraft, string>>;

type SubmissionState = 'idle' | 'submitting' | 'success' | 'reconciliation' | 'error';

type EditSubmissionState =
  | 'idle'
  | 'submitting'
  | 'success'
  | 'no_changes'
  | 'uncertain'
  | 'verifying'
  | 'verification_mismatch'
  | 'error';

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
  'â€” a retry when the member exists could create a duplicate.';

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
    primaryCommunicationChannel: '',
  };
}

function memberEditRecordToDraft(record: AdminMemberEditRecord): MemberDraft {
  return {
    firstName: record.first_name,
    middleName: record.middle_name ?? '',
    lastName: record.last_name,
    suffix: record.suffix ?? '',
    dateOfBirth: record.date_of_birth ?? '',
    membershipType: record.membership_type,
    membershipYear: String(record.membership_year),
    membershipMonth: String(record.membership_month),
    originalChapter: record.original_chapter ?? '',
    currentStreet: record.current_address_line1 ?? '',
    currentLine2: record.current_address_line2 ?? '',
    currentLocality: record.current_locality ?? '',
    currentCity: record.current_city_municipality ?? '',
    currentProvince: record.current_province_state ?? '',
    currentPostalCode: record.current_postal_code ?? '',
    currentCountry: record.current_country ?? '',
    permanentStreet: record.permanent_address_line1 ?? '',
    permanentLine2: record.permanent_address_line2 ?? '',
    permanentLocality: record.permanent_locality ?? '',
    permanentCity: record.permanent_city_municipality ?? '',
    permanentProvince: record.permanent_province_state ?? '',
    permanentPostalCode: record.permanent_postal_code ?? '',
    permanentCountry: record.permanent_country ?? '',
    mobileNumber: record.mobile_number ?? '',
    contactEmail: record.contact_email ?? '',
    primaryCommunicationChannel: record.primary_communication_channel ?? '',
  };
}
type EditUpdateRpcResult = {
  memberId: string;
  updatedFields: string[];
};

function isEditResponseObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableEditString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

/** Validates the single-row result returned by update_master_member_by_admin_1. */
function parseEditUpdateRpcResponse(
  data: unknown,
  expectedMemberId: string,
): EditUpdateRpcResult | null {
  if (!Array.isArray(data) || data.length !== 1) {
    return null;
  }

  const row: unknown = data[0];

  if (!isEditResponseObject(row)) {
    return null;
  }

  if (
    typeof row.member_id !== 'string' ||
    row.member_id.trim() !== expectedMemberId.trim() ||
    !Array.isArray(row.updated_fields) ||
    !row.updated_fields.every((field: unknown) => typeof field === 'string')
  ) {
    return null;
  }

  const updatedFields = row.updated_fields as string[];

  if (new Set(updatedFields).size !== updatedFields.length) {
    return null;
  }

  return {
    memberId: row.member_id,
    updatedFields,
  };
}

/** Validates every field required by the Admin #1 edit-record verification RPC. */
function parseAdminMemberEditRecord(
  data: unknown,
  expectedMemberId: string,
): AdminMemberEditRecord | null {
  if (!Array.isArray(data) || data.length !== 1) {
    return null;
  }

  const row: unknown = data[0];

  if (!isEditResponseObject(row)) {
    return null;
  }

  const requiredStringFields = [
    'member_id',
    'first_name',
    'last_name',
  ] as const;

  if (!requiredStringFields.every(
    (field) => typeof row[field] === 'string',
  )) {
    return null;
  }

  if (row.member_id !== expectedMemberId.trim()) {
    return null;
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
    (field) => isNullableEditString(row[field]),
  )) {
    return null;
  }

  if (
    !isMembershipType(row.membership_type)
  ) {
    return null;
  }

  if (
    typeof row.membership_year !== 'number' ||
    !Number.isInteger(row.membership_year) ||
    typeof row.membership_month !== 'number' ||
    !Number.isInteger(row.membership_month)
  ) {
    return null;
  }

  return row as unknown as AdminMemberEditRecord;
}

/** Normalizes draft values using the same rules as the approved database update RPC. */
function normalizeEditDraftForComparison(draft: MemberDraft): MemberDraft {
  const normalized: MemberDraft = { ...draft };

  const textFields: Array<Exclude<keyof MemberDraft, 'membershipType' | 'membershipYear' | 'membershipMonth'>> = [
    'firstName',
    'middleName',
    'lastName',
    'suffix',
    'dateOfBirth',
    'originalChapter',
    'currentStreet',
    'currentLine2',
    'currentLocality',
    'currentCity',
    'currentProvince',
    'currentPostalCode',
    'currentCountry',
    'permanentStreet',
    'permanentLine2',
    'permanentLocality',
    'permanentCity',
    'permanentProvince',
    'permanentPostalCode',
    'permanentCountry',
    'mobileNumber',
    'contactEmail',
    'primaryCommunicationChannel',
  ];

  for (const field of textFields) {
    normalized[field] = draft[field].trim();
  }

  normalized.membershipType = draft.membershipType.trim().toUpperCase() as MembershipType;
  normalized.membershipYear = String(Number(draft.membershipYear));
  normalized.membershipMonth = String(Number(draft.membershipMonth));
  normalized.primaryCommunicationChannel =
    normalized.primaryCommunicationChannel.toUpperCase();

  if (!requiresOriginalChapter(normalized.membershipType)) {
    normalized.originalChapter = '';
  }

  return normalized;
}

/** Compares all editable fields after applying database-equivalent normalization. */
function editDraftMatchesDatabaseRecord(
  submittedDraft: MemberDraft,
  databaseRecord: AdminMemberEditRecord,
): boolean {
  const submitted = normalizeEditDraftForComparison(submittedDraft);
  const stored = normalizeEditDraftForComparison(
    memberEditRecordToDraft(databaseRecord),
  );

  const fields: Array<keyof MemberDraft> = [
    'firstName',
    'middleName',
    'lastName',
    'suffix',
    'dateOfBirth',
    'membershipType',
    'membershipYear',
    'membershipMonth',
    'originalChapter',
    'currentStreet',
    'currentLine2',
    'currentLocality',
    'currentCity',
    'currentProvince',
    'currentPostalCode',
    'currentCountry',
    'permanentStreet',
    'permanentLine2',
    'permanentLocality',
    'permanentCity',
    'permanentProvince',
    'permanentPostalCode',
    'permanentCountry',
    'mobileNumber',
    'contactEmail',
    'primaryCommunicationChannel',
  ];

  return fields.every((field) => submitted[field] === stored[field]);
}

function validateDraft(draft: MemberDraft): MemberDraftErrors {
  const errors: MemberDraftErrors = {};

  if (draft.firstName.trim().length === 0) {
    errors.firstName = 'First name is required.';
  }
  if (draft.lastName.trim().length === 0) {
    errors.lastName = 'Last name is required.';
  }

  const yearText = draft.membershipYear.trim();
  const year = Number(yearText);
  const monthText = draft.membershipMonth.trim();
  const month = Number(monthText);

  const hasValidYear =
    yearText.length > 0 && Number.isInteger(year) && year >= 1;
  const hasValidMonth =
    monthText.length > 0 &&
    Number.isInteger(month) &&
    month >= 1 &&
    month <= 12;

  if (yearText.length === 0) {
    errors.membershipYear = 'Survival year is required.';
  } else if (!hasValidYear) {
    errors.membershipYear = 'Enter a valid whole survival year of 1 or later.';
  }

  if (!hasValidMonth) {
    errors.membershipMonth = 'Survival month must be a whole month between 1 and 12.';
  }

  if (hasValidYear && hasValidMonth) {
    const requiresUscAlphaStart =
      draft.membershipType === 'PIONEER' ||
      draft.membershipType === 'SURVIVE';

    if (requiresUscAlphaStart && year < 1990) {
      errors.membershipYear =
        'PIONEER and SURVIVE survival dates must be September 1990 or later.';
    } else if (requiresUscAlphaStart && year === 1990 && month < 9) {
      errors.membershipMonth =
        'PIONEER and SURVIVE survival dates must be September 1990 or later.';
    }

    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1;

    if (year > currentYear) {
      errors.membershipYear = 'Survival date cannot be in the future.';
    } else if (year === currentYear && month > currentMonth) {
      errors.membershipMonth = 'Survival month cannot be in the future.';
    }
  }

  if (
    requiresOriginalChapter(draft.membershipType) &&
    draft.originalChapter.trim().length === 0
  ) {
    errors.originalChapter =
      `Original chapter is required for ${MEMBERSHIP_TYPE_LABELS[draft.membershipType]} members.`;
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
  const chapter = requiresOriginalChapter(draft.membershipType) ? nullIfBlank(draft.originalChapter) : null;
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
    p_primary_channel: nullIfBlank(draft.primaryCommunicationChannel),
  };
}

/** Maps the existing Master Member identity and all editable fields to the Admin #1 update RPC. */
function toUpdateRpcArguments(
  draft: MemberDraft,
  memberId: string,
): Record<string, unknown> {
  const chapter = requiresOriginalChapter(draft.membershipType)
    ? nullIfBlank(draft.originalChapter)
    : null;

  return {
    p_member_id: memberId,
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
    p_primary_channel: nullIfBlank(draft.primaryCommunicationChannel),
  };
}
/** Classified result of one create_master_member request; the wrapping promise never rejects. */
export type SubmissionOutcome =
  | { status: 'rpc_not_found' }
  | { status: 'db_rejected' }
  | { status: 'created'; memberId: string | null }
  | { status: 'transport_error' };

type RpcErrorShape = { code: string; message: string };
type EditRpcOutcome =
  | { status: 'updated'; memberId: string; updatedFields: string[] }
  | { status: 'no_changes'; memberId: string }
  | { status: 'rejected'; message: string }
  | { status: 'uncertain'; message: string };

const EDIT_DB_REJECTED_MESSAGE =
  'The database rejected the update. No changes were applied. Review the entries and try again.';

const EDIT_OUTCOME_UNCERTAIN_MESSAGE =
  'The update result could not be confirmed. Your submitted values have been preserved. Verify the member record before attempting another update.';

/** Classifies update outcomes without treating an ambiguous response as rejection. */
function classifyEditRpcOutcome(
  data: unknown,
  error: RpcErrorShape | null,
  httpStatus: number,
  expectedMemberId: string,
): EditRpcOutcome {
  // Network failures, server failures, and timeout-like responses may occur
  // after the database has received or committed the update.
  if (
    !Number.isInteger(httpStatus) ||
    httpStatus === 0 ||
    httpStatus >= 500 ||
    httpStatus === 408 ||
    httpStatus === 425 ||
    httpStatus === 429 ||
    (httpStatus >= 200 && httpStatus < 300 && error !== null)
  ) {
    return {
      status: 'uncertain',
      message: EDIT_OUTCOME_UNCERTAIN_MESSAGE,
    };
  }

  // An explicit client/PostgREST rejection is distinct from a transport
  // failure. Preserve the submitted draft so the administrator can correct it.
  if (error && httpStatus >= 400 && httpStatus < 500) {
    console.error('update_master_member_by_admin_1 rejected by the database', {
      code: error.code,
      message: error.message,
      status: httpStatus,
    });

    return {
      status: 'rejected',
      message: EDIT_DB_REJECTED_MESSAGE,
    };
  }

  // Only a clean 2xx response with a valid matching result confirms an update.
  if (httpStatus < 200 || httpStatus >= 300 || error !== null) {
    return {
      status: 'uncertain',
      message: EDIT_OUTCOME_UNCERTAIN_MESSAGE,
    };
  }

  const result = parseEditUpdateRpcResponse(data, expectedMemberId);

  if (!result) {
    return {
      status: 'uncertain',
      message: EDIT_OUTCOME_UNCERTAIN_MESSAGE,
    };
  }

  if (result.updatedFields.length === 0) {
    return {
      status: 'no_changes',
      memberId: result.memberId,
    };
  }

  return {
    status: 'updated',
    memberId: result.memberId,
    updatedFields: result.updatedFields,
  };
}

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
  mode?: 'create' | 'edit';
  initialMember?: AdminMemberEditRecord | null;
  /** Called only after the database confirms an actual member update. */
  onEditSaved?: () => void;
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
function MemberEncodingForm({
  onClose,
  retainedSession,
  onRetainSession,
  onReleaseSession,
  onRegisterSubmission,
  reattachableSubmission,
  onEditSaved,
  mode = 'create',
  initialMember = null,
}: MemberEncodingFormProps) {

  const [draft, setDraft] = useState<MemberDraft>(
    mode === 'edit'
      ? initialMember
        ? memberEditRecordToDraft(initialMember)
        : createEmptyDraft()
      : retainedSession
        ? retainedSession.draft
        : createEmptyDraft(),
  );
  const [touched, setTouched] = useState<Partial<Record<keyof MemberDraft, boolean>>>({});
  const [submission, setSubmission] = useState<SubmissionState>(mode === 'create' && retainedSession ? retainedSession.submission : 'idle');
  const [rpcErrorMessage, setRpcErrorMessage] = useState<string | null>(mode === 'create' && retainedSession ? retainedSession.rpcErrorMessage : null);
  const [createdMemberId, setCreatedMemberId] = useState<string | null>(mode === 'create' && retainedSession ? retainedSession.createdMemberId : null);
  const [networkOutcomeUnconfirmed, setNetworkOutcomeUnconfirmed] = useState(mode === 'create' && retainedSession ? retainedSession.networkOutcomeUnconfirmed : false);
  const [submissionKey, setSubmissionKey] = useState(mode === 'create' && retainedSession ? retainedSession.submissionKey : newSubmissionKey);
  const [editSubmission, setEditSubmission] = useState<EditSubmissionState>('idle');
  const [editErrorMessage, setEditErrorMessage] = useState<string | null>(null);
  const [submittedEditDraft, setSubmittedEditDraft] = useState<MemberDraft | null>(null);
  const [editVerificationMessage, setEditVerificationMessage] = useState<string | null>(null);
  const [verifiedEditRecord, setVerifiedEditRecord] = useState<AdminMemberEditRecord | null>(null);
  const isMountedRef = useRef(true);
  // Unlike submission state, visible to a second submit event in the same tick.
  const inFlightRef = useRef(false);
  const editInFlightRef = useRef(false);
  const verificationInFlightRef = useRef(false);
  // Consumed once per mount: only a mount that OPENS mid-flight reattaches to
  // the registered request; the mount that started the request uses its own await.
  const reattachOnMountRef = useRef(mode === 'create' && retainedSession?.submission === 'submitting');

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
    if (mode !== 'create' || !reattachOnMountRef.current || !reattachableSubmission) {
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

  /** An ambiguous Edit remains locked until its database outcome is resolved. */
  const editOutcomeUnresolved =
    editSubmission === 'submitting' ||
    editSubmission === 'uncertain' ||
    editSubmission === 'verifying' ||
    editSubmission === 'verification_mismatch';
  const formFieldsLocked =
    mode === 'edit' ? editOutcomeUnresolved : submission === 'submitting';

  const formIsBusy =
    mode === 'edit'
      ? editSubmission === 'submitting' || editSubmission === 'verifying'
      : submission === 'submitting';

  const submitButtonReady =
    mode === 'edit'
      ? isDraftValid && editSubmission === 'idle'
      : submission !== 'submitting' &&
        submission !== 'reconciliation' &&
        !networkOutcomeUnconfirmed &&
        isDraftValid;

  const updateField = (field: keyof MemberDraft, value: string): void => {
    if (mode === 'edit') {
      if (editOutcomeUnresolved) return;

      if (
        editSubmission === 'error' ||
        editSubmission === 'success' ||
        editSubmission === 'no_changes'
      ) {
        setEditSubmission('idle');
        setEditErrorMessage(null);
        setEditVerificationMessage(null);
        setSubmittedEditDraft(null);
        setVerifiedEditRecord(null);
      }
    }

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
          originalChapter: requiresOriginalChapter(membershipType) ? current.originalChapter : '',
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
    if (mode === 'edit') {
      if (editOutcomeUnresolved) return;
      onClose();
      return;
    }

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
    if (mode === 'edit' && editOutcomeUnresolved) {
      return;
    }

    if (mode === 'create' && previousOutcomeUnresolved) {
      return;
    }

    // Edit Cancel returns to the member list without saving changes.
    if (mode === 'edit') {
      onClose();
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

  const handleEditSubmit = async (): Promise<void> => {
    if (mode !== 'edit' || !initialMember) {
      setEditSubmission('error');
      setEditErrorMessage('The selected member record is unavailable. No update was submitted.');
      return;
    }

    if (
      !isDraftValid ||
      editInFlightRef.current ||
      verificationInFlightRef.current ||
      editSubmission === 'submitting' ||
      editSubmission === 'uncertain' ||
      editSubmission === 'verifying' ||
      editSubmission === 'verification_mismatch'
    ) {
      return;
    }

    editInFlightRef.current = true;

    const submittedSnapshot: MemberDraft = { ...draft };

    setSubmittedEditDraft(submittedSnapshot);
    setEditSubmission('submitting');
    setEditErrorMessage(null);
    setEditVerificationMessage(null);
    setVerifiedEditRecord(null);

    try {
      const { data, error, status } = await supabase.rpc(
        'update_master_member_by_admin_1',
        toUpdateRpcArguments(submittedSnapshot, initialMember.member_id),
      );

      const outcome = classifyEditRpcOutcome(
        data,
        error,
        status,
        initialMember.member_id,
      );

      if (!isMountedRef.current) {
        return;
      }

      switch (outcome.status) {
        case 'updated': {
          setEditSubmission('success');
          setEditErrorMessage(null);
          setEditVerificationMessage(
            `The database confirmed the update for ${outcome.memberId}. Updated fields: ${outcome.updatedFields.join(', ')}.`,
          );
          setTouched({});

          // A list-refresh callback failure must never change the confirmed
          // database outcome into an uncertain update result.
          try {
            onEditSaved?.();
          } catch (callbackCause) {
            console.error('The member was updated, but the list refresh callback failed:', callbackCause);
          }
          return;
        }

        case 'no_changes':
          setEditSubmission('no_changes');
          setEditErrorMessage(null);
          setEditVerificationMessage(
            `No changes were necessary. Member ${outcome.memberId} already matches the submitted values.`,
          );
          setTouched({});
          return;

        case 'rejected':
          setEditSubmission('error');
          setEditErrorMessage(outcome.message);
          setEditVerificationMessage(null);
          return;

        case 'uncertain':
          setEditSubmission('uncertain');
          setEditErrorMessage(outcome.message);
          setEditVerificationMessage(
            'The submitted values have been preserved. Verify this same Member ID before another update.',
          );
          return;
      }
    } catch (cause) {
      console.error('update_master_member_by_admin_1 outcome could not be confirmed:', cause);

      if (isMountedRef.current) {
        setEditSubmission('uncertain');
        setEditErrorMessage(EDIT_OUTCOME_UNCERTAIN_MESSAGE);
        setEditVerificationMessage(
          'The request ended unexpectedly. Verify the existing member record before attempting another update.',
        );
      }
    } finally {
      editInFlightRef.current = false;
    }
  };
  const handleVerifyEdit = async (): Promise<void> => {
    if (
      mode !== 'edit' ||
      !initialMember ||
      !submittedEditDraft ||
      editSubmission !== 'uncertain' ||
      verificationInFlightRef.current ||
      editInFlightRef.current
    ) {
      return;
    }

    verificationInFlightRef.current = true;
    setEditSubmission('verifying');
    setEditErrorMessage(null);
    setEditVerificationMessage(
      `Checking the database record for ${initialMember.member_id} against the preserved submitted values...`,
    );

    try {
      const { data, error } = await supabase.rpc(
        'get_admin_member_for_edit',
        { p_member_id: initialMember.member_id },
      );

      if (error) {
        throw error;
      }

      const record = parseAdminMemberEditRecord(
        data,
        initialMember.member_id,
      );

      if (!isMountedRef.current) {
        return;
      }

      if (!record) {
        setEditSubmission('uncertain');
        setEditErrorMessage(
          'The database returned an incomplete or unexpected record. The update result remains unconfirmed.',
        );
        setEditVerificationMessage(
          'The form remains locked. Retry Verify Member Record before attempting another update.',
        );
        return;
      }

      setVerifiedEditRecord(record);

      if (editDraftMatchesDatabaseRecord(submittedEditDraft, record)) {
        setEditSubmission('success');
        setEditErrorMessage(null);
        setEditVerificationMessage(
          `Verified: database Member ${record.member_id} matches every submitted editable field. The update is confirmed.`,
        );
        setTouched({});

        try {
          onEditSaved?.();
        } catch (callbackCause) {
          console.error(
            'The update was verified, but the member-list refresh callback failed:',
            callbackCause,
          );
        }

        return;
      }

      setEditSubmission('verification_mismatch');
      setEditErrorMessage(
        'The current database record does not match the preserved submitted values. No second update was sent.',
      );
      setEditVerificationMessage(
        `Verification retrieved Member ${record.member_id}, but one or more editable fields differ from the submitted snapshot. Review the database record and explicitly decide how to proceed.`,
      );
    } catch (cause) {
      console.error('Unable to verify the Admin #1 member update:', cause);

      if (isMountedRef.current) {
        setEditSubmission('uncertain');
        setEditErrorMessage(
          'The member record could not be retrieved for verification. The update result remains unconfirmed.',
        );
        setEditVerificationMessage(
          'The form remains locked. Retry Verify Member Record when the database connection is available.',
        );
      }
    } finally {
      verificationInFlightRef.current = false;
    }
  };
  const handleUseVerifiedRecord = (): void => {
    if (
      mode !== 'edit' ||
      editSubmission !== 'verification_mismatch' ||
      !verifiedEditRecord ||
      editInFlightRef.current ||
      verificationInFlightRef.current
    ) {
      return;
    }

    const currentRecord = verifiedEditRecord;

    // Explicitly replace the stale submitted draft with the latest
    // database record. Any subsequent update requires fresh review.
    setDraft(memberEditRecordToDraft(currentRecord));
    setTouched({});
    setSubmittedEditDraft(null);
    setVerifiedEditRecord(null);
    setEditSubmission('idle');
    setEditErrorMessage(null);
    setEditVerificationMessage(
      `Loaded the latest database values for Member ${currentRecord.member_id}. Review the record and make any desired corrections before saving again.`,
    );
  };
  const handleSubmit = async (formEvent: FormEvent<HTMLFormElement>): Promise<void> => {
    formEvent.preventDefault();
    setTouched(
      Object.keys(draft).reduce<Partial<Record<keyof MemberDraft, boolean>>>((all, field) => {
        all[field as keyof MemberDraft] = true;
        return all;
      }, {}),
    );
    if (mode === 'edit') {
      await handleEditSubmit();
      return;
    }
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
        disabled={formFieldsLocked}
        aria-busy={formIsBusy}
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
        disabled={formFieldsLocked}
        aria-busy={formIsBusy}
        onChange={(changeEvent: ChangeEvent<HTMLSelectElement>) => updateField(field, changeEvent.target.value)}
        onBlur={() => markTouched(field)}
        aria-invalid={Boolean(visibleErrors[field])}
        aria-describedby={visibleErrors[field] ? `encoding-${field}-error` : undefined}
      >
        {options.includeBlank && <option value="">Selectâ€¦</option>}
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
    if (mode === 'edit') {
      if (editSubmission === 'submitting') {
        return (
          <div className="encoding-banner" role="status">
            <Loader2 size={15} className="encoding-busy-icon" aria-hidden="true" />
            <span>Saving changes to the existing Master Member record. Please do not close this form.</span>
          </div>
        );
      }

      if (editSubmission === 'verifying') {
        return (
          <div className="encoding-banner encoding-banner-warn" role="status">
            <Loader2 size={15} className="encoding-busy-icon" aria-hidden="true" />
            <span>Verifying the existing database record against the preserved submitted values.</span>
          </div>
        );
      }

      if (
        editSubmission === 'uncertain' ||
        editSubmission === 'verification_mismatch'
      ) {
        return (
          <div className="encoding-banner encoding-banner-warn" role="alert">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>
              <strong>Update requires verification.</strong>{' '}
              {editErrorMessage ?? EDIT_OUTCOME_UNCERTAIN_MESSAGE}{' '}
              {editVerificationMessage}
            </span>
          </div>
        );
      }

      if (editSubmission === 'success') {
        return (
          <div className="encoding-banner encoding-banner-success" role="status">
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>{editVerificationMessage ?? 'The database confirmed the member update.'}</span>
          </div>
        );
      }

      if (editSubmission === 'no_changes') {
        return (
          <div className="encoding-banner encoding-banner-success" role="status">
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>{editVerificationMessage ?? 'No changes were necessary.'}</span>
          </div>
        );
      }

      if (editSubmission === 'error') {
        return (
          <div className="encoding-banner encoding-banner-error" role="alert">
            <ShieldX size={15} aria-hidden="true" />
            <span>{editErrorMessage ?? 'The member update was rejected.'}</span>
          </div>
        );
      }

      return (
        <div className="encoding-banner" role="status">
          <span>
            Editing existing Master Member{' '}
            <strong className="encoding-result">
              {initialMember?.member_id ?? 'Member ID unavailable'}
            </strong>
            . Saving changes updates this record; it does not create another member.
          </span>
        </div>
      );
    }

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
            master member list before further changes â€” resubmitting now could create a duplicate member.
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

      <p className="directory-kicker">{mode === 'edit' ? 'Member management' : 'Member encoding'}</p>
      <h3 className="encoding-title">{mode === 'edit' ? 'Edit Master Member' : 'Encode New Member'}</h3>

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
              value={mode === 'edit' ? initialMember?.member_id ?? 'Member ID unavailable' : 'Generated by the database upon creation'}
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
            {renderSelectField('membershipType', 'Member Classification', MEMBERSHIP_TYPES, { required: true, valueLabels: MEMBERSHIP_TYPE_LABELS })}
            {renderTextField('membershipYear', 'Survival Year', { required: true, type: 'number' })}
            {renderSelectField(
              'membershipMonth',
              'Survival Month',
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
            {requiresOriginalChapter(draft.membershipType)
              ? renderTextField('originalChapter', 'Original Chapter', { required: true, maxLength: 120 })
              : (
                <div className="directory-field">
                  <span className="directory-label">Original Chapter</span>
                  <input className="directory-input" type="text" value="" disabled aria-disabled="true" />
                  <p className="directory-note">Not applicable for PIONEER and SURVIVE classifications.</p>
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
            className={`encoding-submit ${submitButtonReady ? 'encoding-submit-ready' : ''}`}
            disabled={!submitButtonReady}
            aria-busy={formIsBusy}
            aria-disabled={(mode === 'edit' ? editOutcomeUnresolved : networkOutcomeUnconfirmed) || undefined}
            title={mode === 'edit'
              ? (
                  editSubmission === 'submitting'
                    ? 'Saving changes to this existing member record'
                    : editSubmission === 'verifying'
                      ? 'Verifying the result of the previous update'
                      : editOutcomeUnresolved
                        ? 'Update locked until its outcome is resolved'
                        : isDraftValid
                          ? 'Save changes to this existing Master Member record'
                          : 'Complete required fields to enable saving'
                )
              : (
submission === 'submitting'
                ? 'Creation in progress'
                : submission === 'reconciliation'
                  ? 'Creation confirmed â€” verify the Member ID before further changes'
                  : networkOutcomeUnconfirmed
                  ? 'Creation result uncertain â€” verify the master member list first'
                  : isDraftValid
                  ? 'Create the Master Member through the approved database operation'
                  : 'Complete the required fields to enable submission'
                )}
          >
            {mode === 'edit' && editSubmission === 'submitting'
              ? (
                <>
                  <Loader2 size={13} strokeWidth={2} className="encoding-busy-icon" aria-hidden="true" />
                  Saving Changes&hellip;
                </>
              )
              : submission === 'submitting'
                ? (
                  <>
                    <Loader2 size={13} strokeWidth={2} className="encoding-busy-icon" aria-hidden="true" />
                    Creating&hellip;
                  </>
                )
                : (mode === 'edit' ? 'Save Changes' : 'Encode New Member')}
          </button>
          <button
            type="button"
            className="encoding-cancel"
            onClick={handleCancel}
            disabled={mode === 'edit' ? editOutcomeUnresolved : previousOutcomeUnresolved}
            aria-disabled={(mode === 'edit' ? editOutcomeUnresolved : previousOutcomeUnresolved) || undefined}
            title={(mode === 'edit' ? editOutcomeUnresolved : previousOutcomeUnresolved) ? (mode === 'edit' ? 'Locked while the member update outcome requires verification' : 'Locked while the creation outcome is uncertain') : undefined}
          >
            Cancel
          </button>
          {mode === 'edit' &&
            (editSubmission === 'uncertain' || editSubmission === 'verifying') && (
              <button
                type="button"
                className="encoding-submit encoding-submit-ready"
                onClick={handleVerifyEdit}
                disabled={editSubmission === 'verifying'}
                aria-busy={editSubmission === 'verifying'}
                title="Read the same Member ID to check whether the previous update was applied"
              >
                {editSubmission === 'verifying' ? 'Verifying Member Record…' : 'Verify Member Record'}
              </button>
            )}
          {mode === 'edit' &&
            editSubmission === 'verification_mismatch' &&
            verifiedEditRecord && (
              <button
                type="button"
                className="encoding-submit encoding-submit-ready"
                onClick={handleUseVerifiedRecord}
                title="Replace the draft with the current database values for review"
              >
                Load Current Database Values
              </button>
            )}
          <p className="directory-note encoding-submit-note">
            {mode === 'edit' ? (
              editSubmission === 'submitting'
                ? 'The database is saving changes to this existing member record. Keep the form open until the database responds.'
                : editSubmission === 'verifying'
                  ? 'Verification is reading the same Member ID. It does not send another update.'
                  : editSubmission === 'uncertain'
                    ? 'The update result is uncertain. Select Verify Member Record; do not submit another update yet.'
                    : editSubmission === 'verification_mismatch'
                      ? 'The database record differs from the submitted values. Load Current Database Values, review them, and correct anything needed before saving again.'
                      : editSubmission === 'success'
                        ? 'Update confirmed for this existing member. The same Member ID was retained; no new member record was created.'
                        : editSubmission === 'no_changes'
                          ? 'No changes were needed. The existing member record remains unchanged.'
                          : editSubmission === 'error'
                            ? 'The database rejected the update. Review the error, make any corrections, and try again.'
                            : isDraftValid
                              ? 'Ready to save changes to this existing member record.'
                              : 'Complete the required fields to enable saving.'
            ) : (submission === 'submitting'
              ? 'The database is verifying Admin #1 authorization and creating the member. Submission is locked until the database responds; verify creation before retrying an uncertain outcome.'
              : networkOutcomeUnconfirmed
              ? 'Submission stays locked while the result is uncertain. Check the master member list first; closing the panel now keeps this encoding session and its submission key, so reopening it continues the same encoding.'
              : submission === 'success'
                ? 'Creation confirmed by the database. The form has been cleared for the next member. No registration claim was generated.'
                : submission === 'reconciliation'
                  ? 'Creation confirmed by the database. The entries were preserved; read the generated Member ID from the master member list before further changes.'
                  : isDraftValid
                    ? 'Ready â€” the database will independently verify Admin #1 authorization before creating anything.'
                    : 'Submission stays disabled until every required field passes validation.')}
          </p>
        </div>
      </form>
    </div>
  );
}

export default MemberEncodingForm;
