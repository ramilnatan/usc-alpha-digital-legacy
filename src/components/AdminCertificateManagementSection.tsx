import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Clock3,
  FileCheck2,
  FilePenLine,
  Eye,
  History,
  Loader2,
  LockKeyhole,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import CertificateDocument from '@/components/CertificateDocument';
import type { AdminRole } from '@/hooks/useAdminAuth';
import type { CertificateMemberData } from '@/data/certificateTypes';
import {
  isMembershipType,
  MEMBERSHIP_TYPE_LABELS,
} from '@/components/MemberEncodingForm';
import type {
  AdminCertificateRequestRow,
  CertificateCorrectionResultRow,
  CertificateIssueResultRow,
  CertificateLifecycleHistoryRow,
  CertificateReinstateResultRow,
  CertificateRejectResultRow,
  CertificateRevokeResultRow,
} from '@/data/certificateServiceTypes';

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

const CERTIFICATE_ID_PATTERN =
  /^USC-ALPHA-CERT-[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjklmnpqrstuvwxyz23456789]{12}$/;

type CertificateActionKind = 'issue' | 'reject' | 'revoke' | 'reinstate' | 'correct';

interface CertificateActionTarget {
  kind: CertificateActionKind;
  request: AdminCertificateRequestRow;
}

interface InFlightAction {
  requestId: string;
  kind: CertificateActionKind;
}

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

function formatManilaDate(value: string): string {
  return new Intl.DateTimeFormat('en-PH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(new Date(value));
}
function formatManilaDateTime(value: string): string {
  return new Intl.DateTimeFormat('en-PH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Manila',
    timeZoneName: 'short',
  }).format(new Date(value));
}

function getLatestCorrectedHistoryRow(
  history: CertificateLifecycleHistoryRow[],
): CertificateLifecycleHistoryRow | null {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index].event_type === 'CORRECTED') {
      return history[index];
    }
  }

  return null;
}

function getMembershipTypeLabel(value: string): string {
  return isMembershipType(value) ? MEMBERSHIP_TYPE_LABELS[value] : value;
}

function formatMembershipMonth(month: number): string {
  return MEMBERSHIP_MONTH_LABELS[month - 1] ?? `Month ${month}`;
}

function getCurrentHistoryMemberName(
  history: CertificateLifecycleHistoryRow[],
): string {
  const original = history[0];

  if (!original) return 'Loading...';

  const latestCorrection = getLatestCorrectedHistoryRow(history);

  return latestCorrection?.revision_member_name ?? original.member_name_snapshot;
}

function getCurrentHistoryMembershipType(
  history: CertificateLifecycleHistoryRow[],
): string {
  const original = history[0];

  if (!original) return 'Loading...';

  const latestCorrection = getLatestCorrectedHistoryRow(history);

  return (
    latestCorrection?.revision_membership_type ??
    original.membership_type_snapshot
  );
}

function getCurrentHistoryMembershipDate(
  history: CertificateLifecycleHistoryRow[],
): string {
  const original = history[0];

  if (!original) return 'Loading...';

  const latestCorrection = getLatestCorrectedHistoryRow(history);
  const month =
    latestCorrection?.revision_membership_month ??
    original.membership_month_snapshot;
  const year =
    latestCorrection?.revision_membership_year ??
    original.membership_year_snapshot;

  return `${formatMembershipMonth(month)} ${year}`;
}
function validateQueueResponse(data: unknown): AdminCertificateRequestRow[] {
  if (!Array.isArray(data)) {
    throw new Error('The administrator queue did not return a record list.');
  }

  const seenRequestIds = new Set<string>();

  return data.map((value) => {
    if (!isRecord(value)) {
      throw new Error('The administrator queue contains an invalid record.');
    }

    const row = value;

    if (
      !isNonEmptyString(row.request_id) ||
      seenRequestIds.has(row.request_id) ||
      !isNonEmptyString(row.member_id) ||
      !isNonEmptyString(row.member_name) ||
      !isMembershipType(row.membership_type) ||
      !Number.isInteger(row.membership_month) ||
      (row.membership_month as number) < 1 ||
      (row.membership_month as number) > 12 ||
      !Number.isInteger(row.membership_year) ||
      (row.membership_year as number) < 1 ||
      typeof row.member_active !== 'boolean' ||
      (row.request_status !== 'PENDING' &&
        row.request_status !== 'REJECTED' &&
        row.request_status !== 'ISSUED') ||
      !isValidTimestamp(row.requested_at) ||
      !isNullableTimestamp(row.reviewed_at) ||
      !isNullableString(row.reviewed_by_name) ||
      !isNullableString(row.rejection_reason) ||
      !isNullableString(row.certificate_id) ||
      (row.certificate_status !== null &&
        row.certificate_status !== 'ISSUED' &&
        row.certificate_status !== 'REVOKED')
    ) {
      throw new Error('The administrator queue contains incomplete or invalid information.');
    }

    if (
      row.certificate_id !== null &&
      (!CERTIFICATE_ID_PATTERN.test(row.certificate_id) ||
        row.certificate_status === null)
    ) {
      throw new Error('The administrator queue contains an invalid certificate identity.');
    }

    if (
      row.certificate_id === null &&
      row.certificate_status !== null
    ) {
      throw new Error('The certificate identity and status do not match.');
    }

    if (
      row.request_status === 'ISSUED' &&
      row.certificate_id === null
    ) {
      throw new Error('An issued request is missing its permanent certificate record.');
    }

    if (
      row.request_status === 'REJECTED' &&
      !isNonEmptyString(row.rejection_reason)
    ) {
      throw new Error('A rejected request is missing its review reason.');
    }

    if (
      row.request_status === 'PENDING' &&
      (row.reviewed_at !== null || row.rejection_reason !== null)
    ) {
      throw new Error('A pending request contains unexpected review information.');
    }

    seenRequestIds.add(row.request_id);
    return row as unknown as AdminCertificateRequestRow;
  });
}

function validateIssueResponse(
  data: unknown,
  target: AdminCertificateRequestRow,
): CertificateIssueResultRow {
  if (!Array.isArray(data) || data.length !== 1 || !isRecord(data[0])) {
    throw new Error('Issuance did not return exactly one confirmation record.');
  }

  const row = data[0];

  if (
    row.request_id !== target.request_id ||
    !isNonEmptyString(row.certificate_id) ||
    !CERTIFICATE_ID_PATTERN.test(row.certificate_id) ||
    !isValidTimestamp(row.issued_at) ||
    row.member_id !== target.member_id ||
    row.member_name !== target.member_name ||
    row.membership_type !== target.membership_type ||
    row.membership_month !== target.membership_month ||
    row.membership_year !== target.membership_year
  ) {
    throw new Error('The issuance response did not match the selected member and request.');
  }

  return row as unknown as CertificateIssueResultRow;
}

function validateRejectResponse(
  data: unknown,
  requestId: string,
): CertificateRejectResultRow {
  if (!Array.isArray(data) || data.length !== 1 || !isRecord(data[0])) {
    throw new Error('Rejection did not return exactly one confirmation record.');
  }

  const row = data[0];

  if (
    row.request_id !== requestId ||
    row.request_status !== 'REJECTED' ||
    !isValidTimestamp(row.reviewed_at)
  ) {
    throw new Error('The rejection response did not match the selected request.');
  }

  return row as unknown as CertificateRejectResultRow;
}

function validateRevokeResponse(
  data: unknown,
  certificateId: string,
): CertificateRevokeResultRow {
  if (!Array.isArray(data) || data.length !== 1 || !isRecord(data[0])) {
    throw new Error('Revocation did not return exactly one confirmation record.');
  }

  const row = data[0];

  if (
    row.certificate_id !== certificateId ||
    row.certificate_status !== 'REVOKED' ||
    !isValidTimestamp(row.issued_at) ||
    !isValidTimestamp(row.revoked_at)
  ) {
    throw new Error('The revocation response did not match the selected certificate.');
  }

  return row as unknown as CertificateRevokeResultRow;
}


function isPositiveInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1
  );
}

function isNullablePositiveInteger(value: unknown): value is number | null {
  return value === null || isPositiveInteger(value);
}

function validateReinstateResponse(
  data: unknown,
  certificateId: string,
): CertificateReinstateResultRow {
  if (!Array.isArray(data) || data.length !== 1 || !isRecord(data[0])) {
    throw new Error('Reinstatement did not return exactly one confirmation record.');
  }

  const row = data[0];

  if (
    row.certificate_id !== certificateId ||
    row.certificate_status !== 'ISSUED' ||
    !isValidTimestamp(row.issued_at) ||
    !isValidTimestamp(row.reinstated_at) ||
    !isPositiveInteger(row.current_document_revision)
  ) {
    throw new Error('The reinstatement response did not match the selected certificate.');
  }

  return row as unknown as CertificateReinstateResultRow;
}

function validateCorrectionResponse(
  data: unknown,
  certificateId: string,
): CertificateCorrectionResultRow {
  if (!Array.isArray(data) || data.length !== 1 || !isRecord(data[0])) {
    throw new Error('Document correction did not return exactly one confirmation record.');
  }

  const row = data[0];

  if (
    row.certificate_id !== certificateId ||
    !isPositiveInteger(row.document_revision) ||
    row.document_revision <= 1 ||
    !isValidTimestamp(row.corrected_at) ||
    !isNonEmptyString(row.member_name) ||
    !isMembershipType(row.membership_type) ||
    !isPositiveInteger(row.membership_month) ||
    row.membership_month > 12 ||
    !isPositiveInteger(row.membership_year)
  ) {
    throw new Error('The correction response contains invalid certificate document details.');
  }

  return row as unknown as CertificateCorrectionResultRow;
}

function buildCertificateDocumentData(
  history: CertificateLifecycleHistoryRow[],
): CertificateMemberData | null {
  const original = history[0];

  if (!original || original.event_type !== 'ISSUED') {
    return null;
  }

  const latestCorrection = getLatestCorrectedHistoryRow(history);

  const membershipType =
    latestCorrection?.revision_membership_type ??
    original.membership_type_snapshot;

  const membershipMonth =
    latestCorrection?.revision_membership_month ??
    original.membership_month_snapshot;

  const membershipYear =
    latestCorrection?.revision_membership_year ??
    original.membership_year_snapshot;

  return {
    fullName:
      latestCorrection?.revision_member_name ??
      original.member_name_snapshot,
    memberId: original.member_id_snapshot,
    certificateId: original.certificate_id,
    membershipType: getMembershipTypeLabel(membershipType),
    membershipMonth: formatMembershipMonth(membershipMonth),
    membershipYear: String(membershipYear),
    issueDate: formatManilaDate(original.issued_at),
  };
}
function validateLifecycleHistoryResponse(
  data: unknown,
  certificateId: string,
): CertificateLifecycleHistoryRow[] {
  if (!Array.isArray(data)) {
    throw new Error(
      `Lifecycle history for certificate ${certificateId} did not return a record list.`,
    );
  }

  if (data.length === 0) {
    throw new Error('Certificate lifecycle history is empty.');
  }
  if (
    !isRecord(data[0]) ||
    data[0].event_type !== 'ISSUED' ||
    data.filter(
      (value) => isRecord(value) && value.event_type === 'ISSUED',
    ).length !== 1
  ) {
    throw new Error(
      'Certificate history must contain exactly one original issuance event at the beginning.',
    );
  }

  const seenEventIds = new Set<string>();
  let previousEventNumber = 0;
  let firstCertificateMetadataKey: string | null = null;

  return data.map((value) => {
    if (!isRecord(value)) {
      throw new Error('Certificate lifecycle history contains an invalid record.');
    }

    const row = value;

    const validEventType =
      row.event_type === 'ISSUED' ||
      row.event_type === 'REVOKED' ||
      row.event_type === 'REINSTATED' ||
      row.event_type === 'CORRECTED';

    const validCertificateStatus =
      row.certificate_status === 'ISSUED' ||
      row.certificate_status === 'REVOKED';

    const validCertificateMetadata =
      isNonEmptyString(row.certificate_id) &&
      row.certificate_id === certificateId &&
      validCertificateStatus &&
      isValidTimestamp(row.issued_at) &&
      isPositiveInteger(row.current_document_revision) &&
      isNonEmptyString(row.issued_by_member_id) &&
      isNonEmptyString(row.issued_by_name) &&
      isNonEmptyString(row.member_id_snapshot) &&
      isNonEmptyString(row.member_name_snapshot) &&
      isMembershipType(row.membership_type_snapshot) &&
      isPositiveInteger(row.membership_month_snapshot) &&
      row.membership_month_snapshot <= 12 &&
      isPositiveInteger(row.membership_year_snapshot);

    const hasNoPartialRevisionSnapshot =
      (
        row.revision_member_name === null &&
        row.revision_membership_type === null &&
        row.revision_membership_month === null &&
        row.revision_membership_year === null
      ) ||
      (
        isNonEmptyString(row.revision_member_name) &&
        isMembershipType(row.revision_membership_type) &&
        isPositiveInteger(row.revision_membership_month) &&
        row.revision_membership_month <= 12 &&
        isPositiveInteger(row.revision_membership_year)
      );

    const validDocumentRevision =
      row.document_revision === null ||
      (
        isPositiveInteger(row.document_revision) &&
        isPositiveInteger(row.current_document_revision) &&
        row.document_revision <= row.current_document_revision
      );

    const validEventReason =
      row.event_type === 'ISSUED'
        ? row.reason === null
        : isNonEmptyString(row.reason) &&
          row.reason.trim().length <= 1000;

    if (
      !validCertificateMetadata ||
      !isNonEmptyString(row.event_id) ||
      seenEventIds.has(row.event_id) ||
      !isPositiveInteger(row.event_number) ||
      row.event_number <= previousEventNumber ||
      !validEventType ||
      !isValidTimestamp(row.occurred_at) ||
      !isNonEmptyString(row.actor_member_id) ||
      !isNonEmptyString(row.actor_name) ||
      !validEventReason ||
      !validDocumentRevision ||
      !hasNoPartialRevisionSnapshot ||
      (
        row.event_type === 'CORRECTED' &&
        (
          !isPositiveInteger(row.document_revision) ||
          row.document_revision <= 1 ||
          !isNonEmptyString(row.revision_member_name) ||
          !isMembershipType(row.revision_membership_type) ||
          !isPositiveInteger(row.revision_membership_month) ||
          row.revision_membership_month > 12 ||
          !isPositiveInteger(row.revision_membership_year)
        )
      )
    ) {
      throw new Error(
        'Certificate lifecycle history contains incomplete, duplicated, or invalid information.',
      );
    }

    const metadataKey = JSON.stringify([
      row.certificate_id,
      row.certificate_status,
      row.issued_at,
      row.current_document_revision,
      row.issued_by_member_id,
      row.issued_by_name,
      row.member_id_snapshot,
      row.member_name_snapshot,
      row.membership_type_snapshot,
      row.membership_month_snapshot,
      row.membership_year_snapshot,
    ]);

    if (typeof metadataKey !== 'string') {
      throw new Error('Certificate lifecycle history metadata could not be verified.');
    }

    if (firstCertificateMetadataKey === null) {
      firstCertificateMetadataKey = metadataKey;
    } else if (firstCertificateMetadataKey !== metadataKey) {
      throw new Error(
        'Certificate lifecycle history contains inconsistent certificate-level information.',
      );
    }

    seenEventIds.add(row.event_id);
    previousEventNumber = row.event_number;

    return row as unknown as CertificateLifecycleHistoryRow;
  });
}
function hasConfirmedLifecycleAction(
  history: CertificateLifecycleHistoryRow[],
  kind: 'reinstate' | 'correct',
  reason: string,
  previousEventNumber: number,
  previousDocumentRevision: number,
): boolean {
  const expectedEventType = kind === 'reinstate' ? 'REINSTATED' : 'CORRECTED';
  const newEvents = history.filter(
    (event) => event.event_number > previousEventNumber,
  );

  if (newEvents.length !== 1) return false;

  const matchingEvent = newEvents[0];
  const latestEvent = history[history.length - 1];

  if (
    matchingEvent !== latestEvent ||
    matchingEvent.event_type !== expectedEventType ||
    matchingEvent.reason !== reason
  ) {
    return false;
  }

  if (kind === 'reinstate') {
    return matchingEvent.document_revision === previousDocumentRevision;
  }

  return (
    matchingEvent.document_revision === previousDocumentRevision + 1 &&
    isNonEmptyString(matchingEvent.revision_member_name) &&
    isMembershipType(matchingEvent.revision_membership_type) &&
    isPositiveInteger(matchingEvent.revision_membership_month) &&
    matchingEvent.revision_membership_month <= 12 &&
    isPositiveInteger(matchingEvent.revision_membership_year)
  );
}

type CertificateModalMode = 'history' | 'view';

interface AdminCertificateManagementSectionProps {
  role: AdminRole | null;
}

function AdminCertificateManagementSection({ role }: AdminCertificateManagementSectionProps) {
  const isAdmin1 = role === 'ADMIN_1';
  const [requests, setRequests] = useState<AdminCertificateRequestRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [actionTarget, setActionTarget] = useState<CertificateActionTarget | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<CertificateActionKind | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [historyTarget, setHistoryTarget] = useState<AdminCertificateRequestRow | null>(null);
  const [historyMode, setHistoryMode] = useState<CertificateModalMode>('history');
  const [historyRows, setHistoryRows] = useState<CertificateLifecycleHistoryRow[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const certificateDocumentData = useMemo(
    () => buildCertificateDocumentData(historyRows),
    [historyRows],
  );
  const isCertificateRevoked =
    historyRows.length > 0
      ? historyRows[0].certificate_status === 'REVOKED'
      : historyTarget?.certificate_status === 'REVOKED';

  const isMountedRef = useRef(true);
  const queueRequestRef = useRef(0);
  const actionInFlightRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const dialogCancelRef = useRef<HTMLButtonElement | null>(null);
  const actionTriggerRef = useRef<HTMLButtonElement | null>(null);
  const historyRequestRef = useRef(0);
  const historyDialogRef = useRef<HTMLDivElement | null>(null);
  const historyCloseRef = useRef<HTMLButtonElement | null>(null);
  const historyTriggerRef = useRef<HTMLButtonElement | null>(null);

  const refreshQueue = useCallback(async (): Promise<AdminCertificateRequestRow[] | null> => {
    const requestId = ++queueRequestRef.current;

    if (isMountedRef.current) {
      setIsLoading(true);
      setLoadError(null);
    }

    try {
      const { data, error } = await supabase.rpc(
        'get_certificate_requests_admin',
      );

      if (error) throw error;

      const result = validateQueueResponse(data);

      if (
        isMountedRef.current &&
        requestId === queueRequestRef.current
      ) {
        setRequests(result);
      }

      return result;
    } catch (cause) {
      console.error('Unable to load the administrator certificate queue:', cause);

      if (
        isMountedRef.current &&
        requestId === queueRequestRef.current
      ) {
        setLoadError(
          'Certificate requests could not be loaded. Please refresh and try again.',
        );
      }

      return null;
    } finally {
      if (
        isMountedRef.current &&
        requestId === queueRequestRef.current
      ) {
        setIsLoading(false);
      }
    }
  }, []);


  const loadHistory = useCallback(async (certificateId: string): Promise<void> => {
    const requestId = ++historyRequestRef.current;

    setIsHistoryLoading(true);
    setHistoryError(null);
    setHistoryRows([]);

    try {
      const { data, error } = await supabase.rpc(
        'get_certificate_lifecycle_admin_v2',
        { p_certificate_id: certificateId },
      );

      if (error) throw error;

      const result = validateLifecycleHistoryResponse(data, certificateId);

      if (
        isMountedRef.current &&
        requestId === historyRequestRef.current
      ) {
        setHistoryRows(result);
      }
    } catch (cause) {
      console.error('Unable to load certificate lifecycle history:', cause);

      if (
        isMountedRef.current &&
        requestId === historyRequestRef.current
      ) {
        setHistoryError(
          'Certificate lifecycle history could not be loaded. Close this window and try again.',
        );
      }
    } finally {
      if (
        isMountedRef.current &&
        requestId === historyRequestRef.current
      ) {
        setIsHistoryLoading(false);
      }
    }
  }, []);
  useEffect(() => {
    isMountedRef.current = true;
    void refreshQueue();

    return () => {
      isMountedRef.current = false;
      queueRequestRef.current += 1;
      historyRequestRef.current += 1;
    };
  }, [refreshQueue]);

  useEffect(() => {
    if (!actionTarget) {
      if (!actionInFlightRef.current && actionTriggerRef.current?.isConnected) {
        actionTriggerRef.current.focus();
      }

      actionTriggerRef.current = null;
      return;
    }

    dialogCancelRef.current?.focus();

    const handleKeyDown = (keyboardEvent: KeyboardEvent): void => {
      if (keyboardEvent.key === 'Escape' && !actionInFlightRef.current) {
        keyboardEvent.preventDefault();
        setActionTarget(null);
        setActionReason('');
        setActionError(null);
        return;
      }

      if (keyboardEvent.key !== 'Tab') return;

      const dialog = dialogRef.current;
      if (!dialog) return;

      const focusableElements = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      );

      if (focusableElements.length === 0) {
        keyboardEvent.preventDefault();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (
        keyboardEvent.shiftKey &&
        (document.activeElement === firstElement || !dialog.contains(document.activeElement))
      ) {
        keyboardEvent.preventDefault();
        lastElement.focus();
      } else if (
        !keyboardEvent.shiftKey &&
        (document.activeElement === lastElement || !dialog.contains(document.activeElement))
      ) {
        keyboardEvent.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [actionTarget]);


  useEffect(() => {
    if (!historyTarget) {
      if (historyTriggerRef.current?.isConnected) {
        historyTriggerRef.current.focus();
      }

      historyTriggerRef.current = null;
      return;
    }

    historyCloseRef.current?.focus();

    const handleKeyDown = (keyboardEvent: KeyboardEvent): void => {
      if (keyboardEvent.key === 'Escape') {
        keyboardEvent.preventDefault();
        historyRequestRef.current += 1;
        setHistoryTarget(null);
        setHistoryRows([]);
        setIsHistoryLoading(false);
        setHistoryError(null);
        return;
      }

      if (keyboardEvent.key !== 'Tab') return;

      const dialog = historyDialogRef.current;
      if (!dialog) return;

      const focusableElements = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      );

      if (focusableElements.length === 0) {
        keyboardEvent.preventDefault();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (
        keyboardEvent.shiftKey &&
        (document.activeElement === firstElement ||
          !dialog.contains(document.activeElement))
      ) {
        keyboardEvent.preventDefault();
        lastElement.focus();
      } else if (
        !keyboardEvent.shiftKey &&
        (document.activeElement === lastElement ||
          !dialog.contains(document.activeElement))
      ) {
        keyboardEvent.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [historyTarget]);
  const pendingCount = requests.filter(
    (request) => request.request_status === 'PENDING',
  ).length;

  const issuedCount = requests.filter(
    (request) =>
      request.request_status === 'ISSUED' &&
      request.certificate_status === 'ISSUED',
  ).length;

  const revokedCount = requests.filter(
    (request) =>
      request.request_status === 'ISSUED' &&
      request.certificate_status === 'REVOKED',
  ).length;

  const filteredRequests = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase();

    if (!needle) return requests;

    return requests.filter((request) => {
      return [
        request.member_id,
        request.member_name,
        request.request_id,
        request.certificate_id ?? '',
        request.request_status,
        getMembershipTypeLabel(request.membership_type),
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [requests, searchTerm]);

  const openAction = (
    kind: CertificateActionKind,
    request: AdminCertificateRequestRow,
    trigger: HTMLButtonElement,
  ): void => {
    if (actionTarget !== null || historyTarget !== null || actionInFlightRef.current || busyRequestId !== null) return;

    if (kind === 'issue' && (
      request.request_status !== 'PENDING' ||
      !request.member_active
    )) {
      return;
    }

    if (kind === 'reject' && request.request_status !== 'PENDING') {
      return;
    }

    if (
      kind === 'revoke' &&
      (
        request.request_status !== 'ISSUED' ||
        request.certificate_status !== 'ISSUED' ||
        !request.certificate_id
      )
    ) {
      return;
    }
    if (
      kind === 'reinstate' &&
      (
        request.request_status !== 'ISSUED' ||
        request.certificate_status !== 'REVOKED' ||
        !request.certificate_id
      )
    ) {
      return;
    }

    if (
      kind === 'correct' &&
      (
        request.request_status !== 'ISSUED' ||
        request.certificate_status !== 'ISSUED' ||
        !request.certificate_id
      )
    ) {
      return;
    }

    actionTriggerRef.current = trigger;
    setActionError(null);
    setNotice(null);
    setActionReason('');
    setActionTarget({ kind, request });
  };

  const closeAction = (): void => {
    if (actionInFlightRef.current) return;

    setActionTarget(null);
    setActionReason('');
    setActionError(null);
  };
  const closeHistory = (): void => {
    historyRequestRef.current += 1;
    setHistoryTarget(null);
    setHistoryRows([]);
    setIsHistoryLoading(false);
    setHistoryError(null);
  };

  const openHistory = (
    request: AdminCertificateRequestRow,
    trigger: HTMLButtonElement,
  ): void => {
    if (
      actionTarget !== null ||
      historyTarget !== null ||
      actionInFlightRef.current ||
      busyRequestId !== null
    ) {
      return;
    }

    if (
      request.request_status !== 'ISSUED' ||
      !request.certificate_id ||
      (
        request.certificate_status !== 'ISSUED' &&
        request.certificate_status !== 'REVOKED'
      )
    ) {
      return;
    }

    historyTriggerRef.current = trigger;
    setNotice(null);
    setHistoryMode('history');
    setHistoryError(null);
    setHistoryTarget(request);
    void loadHistory(request.certificate_id);
  };

  const openCertificateView = (
    request: AdminCertificateRequestRow,
    trigger: HTMLButtonElement,
  ): void => {
    if (
      actionTarget !== null ||
      historyTarget !== null ||
      actionInFlightRef.current ||
      busyRequestId !== null
    ) {
      return;
    }

    if (
      request.request_status !== 'ISSUED' ||
      !request.certificate_id ||
      (
        request.certificate_status !== 'ISSUED' &&
        request.certificate_status !== 'REVOKED'
      )
    ) {
      return;
    }

    historyTriggerRef.current = trigger;
    setNotice(null);
    setHistoryMode('view');
    setHistoryError(null);
    setHistoryTarget(request);
    void loadHistory(request.certificate_id);
  };
  const reconcileAction = (
    refreshed: AdminCertificateRequestRow[] | null,
    target: CertificateActionTarget,
    reason: string,
  ): boolean => {
    if (!refreshed) return false;

    const latest = refreshed.find(
      (request) => request.request_id === target.request.request_id,
    );

    if (!latest) return false;

    if (
      target.kind === 'issue' &&
      latest.request_status === 'ISSUED' &&
      latest.certificate_status === 'ISSUED' &&
      isNonEmptyString(latest.certificate_id)
    ) {
      return true;
    }

    if (
      target.kind === 'reject' &&
      latest.request_status === 'REJECTED' &&
      latest.rejection_reason === reason
    ) {
      return true;
    }

    if (
      target.kind === 'revoke' &&
      latest.request_status === 'ISSUED' &&
      latest.certificate_id === target.request.certificate_id &&
      latest.certificate_status === 'REVOKED'
    ) {
      return true;
    }

    return false;
  };

  const handleConfirmAction = async (): Promise<void> => {
    const target = actionTarget;

    if (
      !target ||
      actionInFlightRef.current ||
      busyRequestId !== null
    ) {
      return;
    }

    const reason = actionReason.trim();
    let mutationSubmitted = false;
    let previousLifecycleEventNumber: number | null = null;
    let previousDocumentRevision = 1;
    let previousIssuedAt: string | null = null;

    if (
      target.kind !== 'issue' &&
      (reason.length === 0 || reason.length > 1000)
    ) {
      setActionError('Enter a reason containing 1 to 1000 characters.');
      return;
    }

    actionInFlightRef.current = true;
    setBusyAction(target.kind);
    setBusyRequestId(target.request.request_id);
    setActionError(null);
    setNotice(null);

    try {
      if (target.kind === 'reinstate' || target.kind === 'correct') {
        const certificateId = target.request.certificate_id;

        if (!certificateId) {
          throw new Error('The selected request has no permanent Certificate ID.');
        }

        const { data, error } = await supabase.rpc(
          'get_certificate_lifecycle_admin_v2',
          { p_certificate_id: certificateId },
        );

        if (error) throw error;

        const previousHistory = validateLifecycleHistoryResponse(
          data,
          certificateId,
        );

        previousLifecycleEventNumber =
          previousHistory.length > 0
            ? previousHistory[previousHistory.length - 1].event_number
            : 0;

        const previousCorrection = [...previousHistory]
          .reverse()
          .find((event) => event.event_type === 'CORRECTED');

        previousDocumentRevision =
          previousCorrection?.document_revision ?? 1;
        const issuanceEvent = previousHistory.find(
          (event) => event.event_type === 'ISSUED',
        );

        if (!issuanceEvent) {
          throw new Error('The permanent issuance history event is missing.');
        }

        previousIssuedAt = issuanceEvent.occurred_at;
      }

      if (target.kind === 'issue') {
        mutationSubmitted = true;
        const { data, error } = await supabase.rpc(
          'issue_certificate_request',
          { p_request_id: target.request.request_id },
        );

        if (error) throw error;

        const result = validateIssueResponse(data, target.request);

        if (isMountedRef.current) {
          setRequests((current) =>
            current.map((request) =>
              request.request_id === target.request.request_id
                ? {
                    ...request,
                    request_status: 'ISSUED',
                    reviewed_at: result.issued_at,
                    rejection_reason: null,
                    certificate_id: result.certificate_id,
                    certificate_status: 'ISSUED',
                  }
                : request,
            ),
          );
        }

        setNotice(
          `Certificate ${result.certificate_id} was successfully issued to ${result.member_name}. The permanent issue date is ${formatManilaDate(result.issued_at)}.`,
        );
      } else if (target.kind === 'reject') {
        mutationSubmitted = true;
        const { data, error } = await supabase.rpc(
          'reject_certificate_request',
          {
            p_request_id: target.request.request_id,
            p_rejection_reason: reason,
          },
        );

        if (error) throw error;

        const result = validateRejectResponse(
          data,
          target.request.request_id,
        );

        if (isMountedRef.current) {
          setRequests((current) =>
            current.map((request) =>
              request.request_id === target.request.request_id
                ? {
                    ...request,
                    request_status: 'REJECTED',
                    reviewed_at: result.reviewed_at,
                    rejection_reason: reason,
                  }
                : request,
            ),
          );
        }

        setNotice(
          `The certificate request for ${target.request.member_name} was rejected. The member may submit a new request.`,
        );
      } else if (target.kind === 'revoke') {
        const certificateId = target.request.certificate_id;

        if (!certificateId) {
          throw new Error('The selected request has no permanent Certificate ID.');
        }

        mutationSubmitted = true;

        const { data, error } = await supabase.rpc(
          'revoke_certificate',
          {
            p_certificate_id: certificateId,
            p_revocation_reason: reason,
          },
        );

        if (error) throw error;

        const result = validateRevokeResponse(data, certificateId);

        if (isMountedRef.current) {
          setRequests((current) =>
            current.map((request) =>
              request.request_status === 'ISSUED' &&
              request.certificate_id === result.certificate_id
                ? { ...request, certificate_status: 'REVOKED' }
                : request,
            ),
          );
        }

        setNotice(
          `Certificate ${result.certificate_id} is now revoked. Its original issue date remains ${formatManilaDate(result.issued_at)}.`,
        );
      } else if (target.kind === 'reinstate') {
        const certificateId = target.request.certificate_id;

        if (!certificateId || previousIssuedAt === null) {
          throw new Error('The permanent certificate identity or original issue date could not be verified.');
        }

        mutationSubmitted = true;

        const { data, error } = await supabase.rpc(
          'reinstate_certificate',
          {
            p_certificate_id: certificateId,
            p_reinstatement_reason: reason,
          },
        );

        if (error) throw error;

        const result = validateReinstateResponse(data, certificateId);

        if (
          result.issued_at !== previousIssuedAt ||
          result.current_document_revision !== previousDocumentRevision
        ) {
          throw new Error('Reinstatement did not preserve the original issue date and current document revision.');
        }

        if (isMountedRef.current) {
          setRequests((current) =>
            current.map((request) =>
              request.request_status === 'ISSUED' &&
              request.certificate_id === certificateId
                ? { ...request, certificate_status: 'ISSUED' }
                : request,
            ),
          );
        }

        setNotice(
          `Certificate ${certificateId} was reinstated. Its original issue date remains ${formatManilaDate(result.issued_at)}. The permanent Certificate ID was preserved.`,
        );
      } else if (target.kind === 'correct') {
        const certificateId = target.request.certificate_id;

        if (!certificateId) {
          throw new Error('The selected request has no permanent Certificate ID.');
        }

        mutationSubmitted = true;

        const { data, error } = await supabase.rpc(
          'correct_certificate_document',
          {
            p_certificate_id: certificateId,
            p_correction_reason: reason,
          },
        );

        if (error) throw error;

        const result = validateCorrectionResponse(data, certificateId);

        if (result.document_revision !== previousDocumentRevision + 1) {
          throw new Error('The correction did not create exactly the next document revision.');
        }

        setNotice(
          `Certificate ${certificateId} was corrected as document revision ${result.document_revision}. The same permanent Certificate ID and original issue date are retained.`,
        );
      } else {
        throw new Error('Unsupported certificate action.');
      }

      setActionTarget(null);
      setActionReason('');
      setActionError(null);

      const refreshed = await refreshQueue();

      if (!refreshed && isMountedRef.current) {
        setNotice((current) =>
          current
            ? `${current} The database confirmed the action, but the queue could not refresh. Use Refresh to retrieve the latest status.`
            : null,
        );
      }
    } catch (cause) {
      console.error('Certificate administration outcome could not be confirmed:', cause);

      if (!mutationSubmitted) {
        if (isMountedRef.current) {
          setActionError(
            'The action was not submitted because preflight or validation failed. No certificate mutation was sent to the database. Review the error and current certificate state before trying again.',
          );
        }
        return;
      }

      const refreshed = await refreshQueue();

      if (!isMountedRef.current) return;

      if (target.kind === 'reinstate' || target.kind === 'correct') {
        const certificateId = target.request.certificate_id;

        if (
          !certificateId ||
          previousLifecycleEventNumber === null ||
          previousIssuedAt === null
        ) {
          setActionError(
            'The submitted operation cannot be safely reconciled. Do not retry until the permanent certificate history has been reviewed.',
          );
          return;
        }

        try {
          const { data, error } = await supabase.rpc(
            'get_certificate_lifecycle_admin_v2',
            { p_certificate_id: certificateId },
          );

          if (error) throw error;

          const currentHistory = validateLifecycleHistoryResponse(
            data,
            certificateId,
          );

          const issuanceEvent = currentHistory.find(
            (event) => event.event_type === 'ISSUED',
          );

          if (
            !issuanceEvent ||
            issuanceEvent.occurred_at !== previousIssuedAt
          ) {
            setActionError(
              'The original issuance history could not be verified. Do not retry this operation; review the permanent certificate record first.',
            );
            return;
          }

          const confirmed = hasConfirmedLifecycleAction(
            currentHistory,
            target.kind,
            reason,
            previousLifecycleEventNumber,
            previousDocumentRevision,
          );

          const refreshedCertificate = refreshed?.find(
            (request) =>
              request.request_status === 'ISSUED' &&
              request.certificate_id === certificateId,
          );

          if (
            confirmed &&
            refreshedCertificate?.certificate_status === 'ISSUED'
          ) {
            setNotice(
              target.kind === 'reinstate'
                ? `The database history confirms that certificate ${certificateId} was reinstated. Its original issue date and document revision remain preserved.`
                : `The database history confirms that certificate ${certificateId} was corrected as document revision ${previousDocumentRevision + 1}. Its permanent identity and original issue date remain preserved.`,
            );
            setActionTarget(null);
            setActionReason('');
            setActionError(null);
          } else {
            setActionError(
              'The mutation was submitted, but its matching immutable lifecycle event could not be confirmed. Do not submit it again until the certificate history has been reviewed.',
            );
          }
        } catch (historyCause) {
          console.error(
            'Unable to reconcile the submitted certificate lifecycle operation:',
            historyCause,
          );

          setActionError(
            'The operation may have been committed, but lifecycle history could not be verified. Do not retry until an administrator has checked the permanent certificate history.',
          );
        }

        return;
      }

      const confirmed = reconcileAction(refreshed, target, reason);

      if (confirmed) {
        setNotice(
          target.kind === 'issue'
            ? 'The database confirms that this request has been issued. The queue has been reconciled; no second certificate was created.'
            : target.kind === 'reject'
              ? 'The database confirms that this request was rejected. The latest queue status has been reconciled.'
              : 'The database confirms that this certificate is now revoked. Its permanent revocation history has been retained.',
        );
        setActionTarget(null);
        setActionReason('');
        setActionError(null);
      } else {
        setActionError(
          'The operation outcome could not be confirmed. Review the current certificate status before trying again.',
        );
      }
    } finally {
      actionInFlightRef.current = false;

      if (isMountedRef.current) {
        setBusyAction(null);
        setBusyRequestId(null);
      }
    }
  };

  const targetKind = actionTarget?.kind;
  const targetRequest = actionTarget?.request;

  return (
    <div className="admin-certificate-management">
      <div className="admin-management-head">
        <div>
          <p className="directory-kicker">Certificate Management</p>
          <h3 className="admin-management-title">Official Certificate Requests</h3>
        </div>

        <button
          type="button"
          className="admin-action-btn"
          onClick={() => {
            setNotice(null);
            setActionError(null);
            void refreshQueue();
          }}
          disabled={isLoading || busyRequestId !== null}
          aria-busy={isLoading}
          title="Refresh certificate requests"
        >
          <RefreshCw size={13} className={isLoading ? "encoding-busy-icon" : undefined} aria-hidden="true" />
          {isLoading ? "Refreshing..." : "Refresh Queue"}
        </button>
      </div>

      <p className="directory-note admin-certificate-note">
        Review official membership certificate requests. Issuance creates one permanent
        Certificate ID and freezes the approved membership details. Revocation is restricted
        to Admin #1 and cannot be reversed.
      </p>

      <div className="admin-certificate-summary" aria-live="polite">
        <div className="admin-certificate-summary-card">
          <span>All requests</span>
          <strong>{requests.length}</strong>
        </div>
        <div className="admin-certificate-summary-card">
          <span>Pending review</span>
          <strong>{pendingCount}</strong>
        </div>
        <div className="admin-certificate-summary-card">
          <span>Issued</span>
          <strong>{issuedCount}</strong>
        </div>
        <div className="admin-certificate-summary-card">
          <span>Revoked</span>
          <strong>{revokedCount}</strong>
        </div>
      </div>

      {notice && (
        <p className="encoding-banner encoding-banner-success" role="status">
          <BadgeCheck size={15} aria-hidden="true" />
          {notice}
        </p>
      )}

      {loadError && (
        <p className="encoding-banner encoding-banner-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          {loadError}
        </p>
      )}

      <div className="admin-certificate-toolbar">
        <div className="directory-field directory-field-grow">
          <label className="directory-label" htmlFor="admin-certificate-search">
            Search certificate requests
            <span className="directory-label-hint"> &middot; Member ID, name, Certificate ID</span>
          </label>
          <div className="directory-search-shell">
            <Search size={15} className="directory-search-icon" aria-hidden="true" />
            <input
              id="admin-certificate-search"
              className="directory-input directory-input-search"
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search requests"
            />
          </div>
        </div>
      </div>

      <div className="directory-table-wrap admin-certificate-table-wrap">
        <table className="directory-table admin-certificate-table">
          <caption className="sr-only">
            Official USC Alpha membership certificate requests and administrative actions.
          </caption>
          <thead>
            <tr>
              <th scope="col">Requested</th>
              <th scope="col">Member</th>
              <th scope="col">Membership</th>
              <th scope="col">Member Status</th>
              <th scope="col">Request Status</th>
              <th scope="col">Certificate</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && requests.length === 0 && (
              <tr>
                <td colSpan={7}>
                  <div className="directory-empty directory-empty-compact" role="status">
                    <Loader2 size={18} className="encoding-busy-icon" aria-hidden="true" />
                    <p className="directory-empty-copy">Loading certificate requests...</p>
                  </div>
                </td>
              </tr>
            )}

            {!isLoading && !loadError && filteredRequests.length === 0 && (
              <tr>
                <td colSpan={7}>
                  <div className="directory-empty directory-empty-compact">
                    <FileCheck2 size={21} className="directory-empty-icon" aria-hidden="true" />
                    <p className="directory-empty-title">No certificate requests found</p>
                    <p className="directory-empty-copy">
                      {searchTerm.trim()
                        ? 'No requests match your search.'
                        : 'New member certificate requests will appear here.'}
                    </p>
                  </div>
                </td>
              </tr>
            )}

            {filteredRequests.map((request) => {
              const isBusy = busyRequestId === request.request_id;
              const issuedRequest =
                request.request_status === 'ISSUED' &&
                request.certificate_id !== null;

              return (
                <tr key={request.request_id}>
                  <td>
                    <span className="admin-certificate-date">
                      {formatManilaDate(request.requested_at)}
                    </span>
                    {request.reviewed_at && (
                      <span className="admin-certificate-reviewed-date">
                        Reviewed {formatManilaDate(request.reviewed_at)}
                      </span>
                    )}
                  </td>

                  <td>
                    <strong className="admin-certificate-member-name">
                      {request.member_name}
                    </strong>
                    <code className="admin-certificate-member-id">
                      {request.member_id}
                    </code>
                    {request.reviewed_by_name && (
                      <span className="admin-certificate-reviewed-by">
                        Reviewed by {request.reviewed_by_name}
                      </span>
                    )}
                  </td>

                  <td>
                    <span>{getMembershipTypeLabel(request.membership_type)}</span>
                    <span className="admin-certificate-membership-date">
                      {formatMembershipMonth(request.membership_month)} {request.membership_year}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`admin-status-pill ${
                        request.member_active
                          ? 'admin-status-pill-active'
                          : 'admin-status-pill-inactive'
                      }`}
                    >
                      {request.member_active ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`admin-status-pill ${
                        request.request_status === 'PENDING'
                          ? 'admin-certificate-pill-pending'
                          : request.request_status === 'REJECTED'
                            ? 'admin-status-pill-inactive'
                            : request.certificate_status === 'REVOKED'
                              ? 'admin-certificate-pill-revoked'
                              : 'admin-status-pill-active'
                      }`}
                    >
                      {request.request_status === 'ISSUED' &&
                      request.certificate_status === 'REVOKED'
                        ? 'REVOKED'
                        : request.request_status}
                    </span>
                    {request.request_status === 'REJECTED' &&
                      request.rejection_reason && (
                        <span className="admin-certificate-rejection">
                          {request.rejection_reason}
                        </span>
                      )}
                  </td>

                  <td>
                    {issuedRequest ? (
                      <>
                        <code className="admin-certificate-id">
                          {request.certificate_id}
                        </code>
                        {request.certificate_status === 'REVOKED' && (
                          <span className="admin-certificate-revoked-note">
                            Currently revoked
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="admin-certificate-empty">Not issued</span>
                    )}
                  </td>

                  <td>
                    <div className="admin-certificate-actions">
                      {request.request_status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            className="admin-action-btn admin-action-btn-success"
                            onClick={(event) => openAction(
                              'issue',
                              request,
                              event.currentTarget,
                            )}
                            disabled={
                              !request.member_active ||
                              busyRequestId !== null ||
                              isBusy
                            }
                            title={
                              request.member_active
                                ? 'Review and issue this permanent certificate'
                                : 'Reactivate this member before issuance'
                            }
                          >
                            {isBusy && busyAction === 'issue' ? (
                              <Loader2 size={13} className="encoding-busy-icon" />
                            ) : (
                              <BadgeCheck size={13} />
                            )}
                            Issue
                          </button>
                          <button
                            type="button"
                            className="admin-action-btn admin-action-btn-danger"
                            onClick={(event) => openAction(
                              'reject',
                              request,
                              event.currentTarget,
                            )}
                            disabled={busyRequestId !== null || isBusy}
                          >
                            <X size={13} />
                            Reject
                          </button>
                        </>
                      )}

                      {issuedRequest &&
                        request.certificate_status === 'ISSUED' && (
                          <button
                            type="button"
                            className="admin-action-btn admin-action-btn-danger"
                            onClick={(event) => openAction(
                              'revoke',
                              request,
                              event.currentTarget,
                            )}
                            disabled={!isAdmin1 || busyRequestId !== null || isBusy} title={!isAdmin1 ? "Admin #1 only" : "Permanently revoke this certificate"}
                          >
                            {isAdmin1 ? <ShieldAlert size={13} /> : <LockKeyhole size={13} aria-hidden="true" />}
                            Revoke
                          </button>
                        )}

                      {issuedRequest &&
                        request.certificate_status === 'ISSUED' && (
                          <button
                            type="button"
                            className="admin-action-btn"
                            onClick={(event) => openAction(
                              'correct',
                              request,
                              event.currentTarget,
                            )}
                            disabled={!isAdmin1 || busyRequestId !== null || isBusy} title={!isAdmin1 ? "Admin #1 only" : "Create a corrected document revision"}
                          >
                            {isAdmin1 ? <FilePenLine size={13} /> : <LockKeyhole size={13} aria-hidden="true" />}
                            Correct
                          </button>
                        )}

                      {issuedRequest &&
                        request.certificate_status === 'REVOKED' && (
                          <button
                            type="button"
                            className="admin-action-btn admin-action-btn-success"
                            onClick={(event) => openAction(
                              'reinstate',
                              request,
                              event.currentTarget,
                            )}
                            disabled={!isAdmin1 || busyRequestId !== null || isBusy} title={!isAdmin1 ? "Admin #1 only" : "Reinstate this same permanent certificate"}
                          >
                            {isAdmin1 ? <RotateCcw size={13} /> : <LockKeyhole size={13} aria-hidden="true" />}
                            Reinstate
                          </button>
                        )}

                      {issuedRequest && (
                        <button
                          type="button"
                          className="admin-action-btn"
                          onClick={(event) => openCertificateView(
                            request,
                            event.currentTarget,
                          )}
                          disabled={busyRequestId !== null || isBusy || isHistoryLoading}
                          title="View official certificate (Admin #1 and Admin #2)"
                        >
                          <Eye size={13} />
                          View
                        </button>
                      )}
                      {issuedRequest && (
                        <button
                          type="button"
                          className="admin-action-btn"
                          onClick={(event) => openHistory(
                            request,
                            event.currentTarget,
                          )}
                          disabled={busyRequestId !== null || isBusy || isHistoryLoading}
                          title="View permanent certificate lifecycle history (Admin #1 and Admin #2)"
                        >
                          <History size={13} />
                          History
                        </button>
                      )}
                      {request.request_status === 'PENDING' &&
                        !request.member_active && (
                          <span className="admin-certificate-inactive-note">
                            Reactivate member before issuance.
                          </span>
                        )}

                      {request.request_status === 'REJECTED' && (
                        <span className="admin-certificate-empty">Reviewed</span>
                      )}

                      {issuedRequest &&
                        request.certificate_status === 'REVOKED' && (
                          <span className="admin-certificate-revoked-note">
                            Revoked
                          </span>
                        )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {requests.length > 0 && (
        <p className="directory-note admin-certificate-footnote">
          Historical requests are retained. A rejected request may be followed by a new
          request for the same member, but a member can have only one permanent certificate.
        </p>
      )}

      {actionTarget && targetRequest && (
        <div
          className="admin-lifecycle-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !actionInFlightRef.current
            ) {
              closeAction();
            }
          }}
        >
          <div
            ref={dialogRef}
            className="admin-lifecycle-dialog admin-certificate-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-certificate-action-title"
            aria-describedby="admin-certificate-action-description"
          >
            <button
              type="button"
              className="admin-lifecycle-close"
              aria-label="Close certificate action"
              onClick={closeAction}
              disabled={busyRequestId !== null}
            >
              <X size={17} aria-hidden="true" />
            </button>

            <div
              className={`admin-lifecycle-symbol ${
                targetKind === 'revoke'
                  ? 'admin-lifecycle-symbol-danger'
                  : 'admin-lifecycle-symbol-success'
              }`}
            >
              {targetKind === 'issue' ? (
                <BadgeCheck size={23} aria-hidden="true" />
              ) : targetKind === 'reject' ? (
                <X size={23} aria-hidden="true" />
              ) : targetKind === 'revoke' ? (
                <ShieldAlert size={23} aria-hidden="true" />
              ) : targetKind === 'reinstate' ? (
                <RotateCcw size={23} aria-hidden="true" />
              ) : (
                <FilePenLine size={23} aria-hidden="true" />
              )}
            </div>

            <p className="admin-lifecycle-kicker">Certificate Management</p>

            <h3 id="admin-certificate-action-title" className="admin-lifecycle-title">
              {targetKind === 'issue'
                ? 'Issue permanent membership certificate?'
                : targetKind === 'reject'
                  ? 'Reject this certificate request?'
                  : targetKind === 'revoke'
                    ? 'Revoke this certificate?'
                    : targetKind === 'reinstate'
                      ? 'Reinstate the same permanent certificate?'
                      : 'Create a corrected certificate document revision?'}
            </h3>

            <p id="admin-certificate-action-description" className="admin-lifecycle-description">
              {targetKind === 'issue'
                ? 'Review the member identity and membership snapshot. Issuance creates the member’s one permanent Certificate ID and freezes the approved details.'
                : targetKind === 'reject'
                  ? 'The member may submit a new certificate request after rejection. No certificate is issued by this action.'
                  : targetKind === 'revoke'
                    ? 'Admin #1 changes the certificate status to REVOKED. The revocation event and reason are permanently retained. The same Certificate ID and original issue date remain in the official record.'
                    : targetKind === 'reinstate'
                      ? 'Admin #1 restores this same permanent certificate to ISSUED status. Its Certificate ID, original issue date, and current document revision remain unchanged. The earlier revocation event remains in its permanent history.'
                      : 'Admin #1 creates a new immutable document revision using the current official Master Member details. The permanent Certificate ID and original issue date remain unchanged, and earlier document revisions are retained.'}
            </p>

            <div className="admin-lifecycle-member-summary">
              <span>Member</span>
              <strong>{targetRequest.member_name}</strong>
              <span>Member ID</span>
              <code>{targetRequest.member_id}</code>
              <span>Membership</span>
              <strong>{getMembershipTypeLabel(targetRequest.membership_type)}</strong>
              <span>Membership date</span>
              <strong>
                {formatMembershipMonth(targetRequest.membership_month)} {targetRequest.membership_year}
              </strong>
              <span>Member status</span>
              <strong>{targetRequest.member_active ? 'ACTIVE' : 'INACTIVE'}</strong>

              {(targetKind === 'revoke' || targetKind === 'reinstate' || targetKind === 'correct') && targetRequest.certificate_id && (
                <>
                  <span>Certificate ID</span>
                  <code>{targetRequest.certificate_id}</code>
                </>
              )}
            </div>

            {targetKind !== 'issue' && (
              <div className="admin-certificate-reason-field">
                <label htmlFor="admin-certificate-action-reason">
                  {targetKind === 'reject' ? 'Rejection reason' : targetKind === 'revoke' ? 'Revocation reason' : targetKind === 'reinstate' ? 'Reinstatement reason' : 'Correction reason'}
                  <span>Required · maximum 1000 characters</span>
                </label>
                <textarea
                  id="admin-certificate-action-reason"
                  value={actionReason}
                  onChange={(event) => {
                    setActionReason(event.target.value);
                    setActionError(null);
                  }}
                  maxLength={1000}
                  rows={4}
                  disabled={busyRequestId !== null}
                  placeholder={
                    targetKind === 'reject'
                      ? 'Explain why this certificate request is being rejected...'
                      : targetKind === 'revoke'
                        ? 'Record the official reason for revoking this certificate...'
                        : targetKind === 'reinstate'
                          ? 'Record why this permanent certificate is being reinstated...'
                          : 'Explain the official correction required for this certificate document...'
                  }
                />
                <span className="admin-certificate-reason-count">
                  {actionReason.trim().length}/1000 characters
                </span>
              </div>
            )}

            {targetKind === 'revoke' && (
              <p className="admin-certificate-revoke-warning">
                This revocation is restricted to Admin #1. It may be reversed only through authorized reinstatement; the revocation event and reason remain permanently recorded.
              </p>
            )}

            {actionError && (
              <p className="admin-lifecycle-error" role="alert">
                <AlertTriangle size={15} aria-hidden="true" />
                <span>{actionError}</span>
              </p>
            )}

            <div className="admin-lifecycle-actions">
              <button
                ref={dialogCancelRef}
                type="button"
                className="admin-lifecycle-cancel"
                onClick={closeAction}
                disabled={busyRequestId !== null}
              >
                Cancel
              </button>

              <button
                type="button"
                className={`admin-lifecycle-confirm ${
                  targetKind === 'reject' || targetKind === 'revoke'
                    ? 'admin-lifecycle-confirm-danger'
                    : 'admin-lifecycle-confirm-success'
                }`}
                onClick={() => void handleConfirmAction()}
                disabled={
                  busyRequestId !== null ||
                  (targetKind !== 'issue' &&
                    (actionReason.trim().length === 0 ||
                      actionReason.trim().length > 1000))
                }
                aria-busy={busyRequestId !== null}
              >
                {busyRequestId !== null ? (
                  <Loader2 size={14} className="encoding-busy-icon" />
                ) : targetKind === 'issue' ? (
                  <BadgeCheck size={14} />
                ) : targetKind === 'reject' ? (
                  <X size={14} />
                ) : targetKind === 'revoke' ? (
                  <ShieldAlert size={14} />
                ) : targetKind === 'reinstate' ? (
                  <RotateCcw size={14} />
                ) : (
                  <FilePenLine size={14} />
                )}

                {busyRequestId !== null
                  ? 'Processing...'
                  : targetKind === 'issue'
                    ? 'Confirm Issue'
                    : targetKind === 'reject'
                      ? 'Confirm Rejection'
                      : targetKind === 'revoke'
                        ? 'Confirm Revocation'
                        : targetKind === 'reinstate'
                          ? 'Confirm Reinstatement'
                          : 'Confirm Correction'}
              </button>
            </div>
          </div>
        </div>
      )}
      {historyTarget && historyMode === 'history' && (
        <div
          className="admin-lifecycle-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeHistory();
            }
          }}
        >
          <div
            ref={historyDialogRef}
            className="admin-lifecycle-dialog admin-certificate-history-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-certificate-history-title"
            aria-describedby="admin-certificate-history-description"
          >
            <button
              ref={historyCloseRef}
              type="button"
              className="admin-lifecycle-close"
              aria-label="Close certificate history"
              onClick={closeHistory}
            >
              <X size={17} aria-hidden="true" />
            </button>

            <div className="admin-lifecycle-symbol admin-lifecycle-symbol-success">
              <History size={23} aria-hidden="true" />
            </div>

            <p className="admin-lifecycle-kicker">
              Permanent Certificate Record
            </p>

            <h3
              id="admin-certificate-history-title"
              className="admin-lifecycle-title"
            >
              Certificate Lifecycle History
            </h3>

            <p
              id="admin-certificate-history-description"
              className="admin-lifecycle-description"
            >
              This is the permanent administrative history of this certificate.
              Original events and document revisions remain preserved. Recorded
              reasons are available only through authorized administrator access.
            </p>

            <p className="admin-certificate-history-section-title">
              Current document details
            </p>
            <div className="admin-lifecycle-member-summary admin-certificate-history-summary">
              <span>Member</span>
              <strong>{getCurrentHistoryMemberName(historyRows)}</strong>
              <span>Member ID</span>
              <code>{historyRows[0]?.member_id_snapshot ?? 'Loading...'}</code>
              <span>Membership</span>
              <strong>
                {getMembershipTypeLabel(
                  getCurrentHistoryMembershipType(historyRows),
                )}
              </strong>
              <span>Membership date</span>
              <strong>{getCurrentHistoryMembershipDate(historyRows)}</strong>
              <span>Certificate ID</span>
              <code>{historyRows[0]?.certificate_id ?? historyTarget.certificate_id}</code>
              <span>Certificate status</span>
              <strong
                className={`admin-certificate-history-status ${
                  historyRows[0]?.certificate_status === 'REVOKED'
                    ? 'admin-certificate-history-status-revoked'
                    : 'admin-certificate-history-status-issued'
                }`}
              >
                {historyRows[0]?.certificate_status ?? 'Loading...'}
              </strong>
              <span>Current document revision</span>
              <strong>
                {historyRows[0]
                  ? `Revision ${historyRows[0].current_document_revision}`
                  : 'Loading...'}
              </strong>
            </div>            <div className="admin-certificate-history-intro">
              <h4>Permanent event timeline</h4>
              <p>
                Events are shown in their original event order, oldest first.
                All timestamps use Philippine time (Asia/Manila).
              </p>
            </div>

            {isHistoryLoading && (
              <div
                className="admin-certificate-history-state"
                role="status"
                aria-live="polite"
              >
                <Loader2 size={19} className="encoding-busy-icon" />
                <span>Loading permanent certificate history...</span>
              </div>
            )}

            {historyError && (
              <div className="admin-certificate-history-error" role="alert">
                <AlertTriangle size={18} aria-hidden="true" />
                <div>
                  <p>{historyError}</p>
                  <button
                    type="button"
                    className="admin-certificate-history-retry"
                    onClick={() => {
                      if (historyTarget.certificate_id) {
                        void loadHistory(historyTarget.certificate_id);
                      }
                    }}
                    disabled={isHistoryLoading}
                  >
                    Retry history
                  </button>
                </div>
              </div>
            )}

            {!isHistoryLoading &&
              !historyError &&
              historyRows.length === 0 && (
                <div className="admin-certificate-history-empty" role="alert">
                  <AlertTriangle size={19} aria-hidden="true" />
                  <p>
                    No lifecycle events were returned. This certificate history
                    cannot be confirmed as complete. Contact Admin #1 before
                    making any certificate decision.
                  </p>
                </div>
              )}

            {!isHistoryLoading &&
              !historyError &&
              historyRows.length > 0 && (
                <ol className="admin-certificate-history-timeline">
                  {historyRows.map((row) => (
                    <li
                      key={row.event_id}
                      className={`admin-certificate-history-event admin-certificate-history-event-${row.event_type.toLowerCase()}`}
                    >
                      <div
                        className="admin-certificate-history-event-marker"
                        aria-hidden="true"
                      >
                        {row.event_type === 'ISSUED' ? (
                          <FileCheck2 size={17} />
                        ) : row.event_type === 'REVOKED' ? (
                          <ShieldAlert size={17} />
                        ) : row.event_type === 'REINSTATED' ? (
                          <RotateCcw size={17} />
                        ) : (
                          <FilePenLine size={17} />
                        )}
                      </div>

                      <article className="admin-certificate-history-event-card">
                        <div className="admin-certificate-history-event-heading">
                          <div className="admin-certificate-history-event-labels">
                            <span className="admin-certificate-history-event-type">
                              {row.event_type}
                            </span>
                            <span className="admin-certificate-history-event-number">
                              Event #{row.event_number}
                            </span>
                          </div>

                          {row.document_revision !== null && (
                            <span className="admin-certificate-history-revision">
                              Document revision {row.document_revision}
                            </span>
                          )}
                        </div>

                        <time
                          className="admin-certificate-history-time"
                          dateTime={row.occurred_at}
                        >
                          <Clock3 size={14} aria-hidden="true" />
                          {formatManilaDateTime(row.occurred_at)}
                        </time>

                        <p className="admin-certificate-history-actor">
                          Recorded by <strong>{row.actor_name}</strong>
                          <span>Member ID</span>
                          <code>{row.actor_member_id}</code>
                        </p>

                        <div className="admin-certificate-history-reason">
                          <strong>Recorded reason</strong>
                          <p>
                            {row.reason ??
                              (row.event_type === 'ISSUED'
                                ? 'Original issuance event. No separate administrative reason is recorded.'
                                : 'No separate reason was returned for this event.')}
                          </p>
                        </div>

                        {row.event_type === 'ISSUED' && (
                          <div className="admin-certificate-history-snapshot">
                            <p className="admin-certificate-history-snapshot-title">
                              Original issuance snapshot - Revision 1
                            </p>
                            <dl>
                              <dt>Member</dt>
                              <dd>{historyRows[0]?.member_name_snapshot ?? 'Unavailable'}</dd>
                              <dt>Member ID</dt>
                              <dd>{historyRows[0]?.member_id_snapshot ?? 'Unavailable'}</dd>
                              <dt>Membership</dt>
                              <dd>
                                {getMembershipTypeLabel(
                                  historyRows[0]?.membership_type_snapshot ?? 'Unavailable',
                                )}
                              </dd>
                              <dt>Membership date</dt>
                              <dd>
                                {historyRows[0]
                                  ? `${formatMembershipMonth(historyRows[0].membership_month_snapshot)} ${historyRows[0].membership_year_snapshot}`
                                  : 'Unavailable'}
                              </dd>
                            </dl>
                            <p className="admin-certificate-history-snapshot-note">
                              These are the immutable member and membership values
                              stored on the permanent certificate record at original
                              issuance. Later corrections create separate document
                              revision snapshots and do not overwrite Revision 1.
                            </p>
                          </div>
                        )}                        {row.revision_member_name !== null && (
                          <div className="admin-certificate-history-snapshot">
                            <p className="admin-certificate-history-snapshot-title">
                              Corrected document snapshot - Revision {row.document_revision}
                            </p>

                            <dl>
                              <dt>Member</dt>
                              <dd>{row.revision_member_name}</dd>

                              <dt>Membership</dt>
                              <dd>
                                {row.revision_membership_type !== null
  ? getMembershipTypeLabel(row.revision_membership_type)
  : 'Unavailable'}
                              </dd>

                              <dt>Membership date</dt>
                              <dd>
                                {row.revision_membership_month !== null ? formatMembershipMonth(row.revision_membership_month) : 'Unavailable'}{' '}
                                {row.revision_membership_year ?? 'Unavailable'}
                              </dd>
                            </dl>

                            <p className="admin-certificate-history-snapshot-note">
                              This is the immutable member and membership snapshot
                              preserved for this corrected document revision.
                            </p>
                          </div>
                        )}
                      </article>
                    </li>
                  ))}
                </ol>
              )}

            <div className="admin-certificate-history-footer">
              <button
                type="button"
                className="admin-lifecycle-cancel"
                onClick={closeHistory}
              >
                Close history
              </button>
            </div>
          </div>
        </div>
      )}
      {historyTarget && historyMode === 'view' && createPortal(
        <div
          className="certificate-preview-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeHistory();
            }
          }}
        >
          <div
            ref={historyDialogRef}
            className="certificate-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-certificate-view-title"
            aria-describedby="admin-certificate-view-description"
          >
            <div className="certificate-preview-dialog-head">
              <div>
                <p className="certificate-section-kicker">
                  {isCertificateRevoked
                    ? 'Revoked historical record'
                    : 'Official issued record'}
                </p>
                <h2 id="admin-certificate-view-title">
                  USC Alpha Membership Certificate
                </h2>
                <p
                  id="admin-certificate-view-description"
                  className="admin-lifecycle-description"
                >
                  Official certificate preview using the latest validated
                  document revision.
                </p>
                {historyRows[0] && (
                  <p>
                    Current document revision: {historyRows[0].current_document_revision}
                  </p>
                )}
              </div>

              <div className="certificate-preview-dialog-actions">
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={
                    isHistoryLoading ||
                    Boolean(historyError) ||
                    !certificateDocumentData ||
                    isCertificateRevoked
                  }
                  title={
                    isCertificateRevoked
                      ? 'Printing is disabled for revoked certificates'
                      : 'Print official membership certificate'
                  }
                >
                  <Printer size={14} strokeWidth={1.7} />
                  Print Certificate
                </button>
              </div>

              <button
                ref={historyCloseRef}
                type="button"
                className="certificate-preview-close"
                aria-label="Close certificate preview"
                onClick={closeHistory}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {!isHistoryLoading &&
              !historyError &&
              isCertificateRevoked && (
                <div
                  className="admin-certificate-history-error"
                  role="alert"
                >
                  <AlertTriangle size={18} aria-hidden="true" />
                  <div>
                    <p>
                      This certificate is REVOKED. It is displayed for
                      historical administrative reference only and is not
                      valid for presentation. Printing is disabled.
                    </p>
                  </div>
                </div>
              )}

            {isHistoryLoading && (
              <div
                className="admin-certificate-history-state"
                role="status"
                aria-live="polite"
              >
                <Loader2 size={19} className="encoding-busy-icon" />
                <span>Loading official certificate...</span>
              </div>
            )}

            {historyError && (
              <div className="admin-certificate-history-error" role="alert">
                <AlertTriangle size={18} aria-hidden="true" />
                <div>
                  <p>{historyError}</p>
                  <button
                    type="button"
                    className="admin-certificate-history-retry"
                    onClick={() => {
                      if (historyTarget.certificate_id) {
                        void loadHistory(historyTarget.certificate_id);
                      }
                    }}
                    disabled={isHistoryLoading}
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}

            {!isHistoryLoading &&
              !historyError &&
              !certificateDocumentData && (
                <div
                  className="admin-certificate-history-empty"
                  role="alert"
                >
                  <AlertTriangle size={19} aria-hidden="true" />
                  <p>
                    The official certificate cannot be displayed because
                    its original issuance or corrected document details
                    could not be verified. No design-preview certificate
                    will be substituted.
                  </p>
                </div>
              )}

            {!isHistoryLoading &&
              !historyError &&
              certificateDocumentData && (
                <div className="certificate-print-root">
                  <CertificateDocument data={certificateDocumentData} />
                </div>
              )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

export default AdminCertificateManagementSection;
