import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Copy, Loader2, PencilLine, RefreshCw, Search, UserCheck, UserPlus, UserX, X } from 'lucide-react';
import MemberEncodingForm, {
  applyOutcomeToSession,
  isMembershipType,
  MEMBERSHIP_TYPE_LABELS,
  type MembershipType,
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
  membership_type: MembershipType;
  active: boolean;
};

type LifecycleChangeTarget = {
  memberId: string;
  memberName: string;
  currentActive: boolean;
  nextActive: boolean;
};
type RegistrationClaimStatus = 'NONE' | 'ACTIVE' | 'CONSUMED' | 'REVOKED';

type AdminMemberRegistrationStatus = {
  member_id: string;
  member_active: boolean;
  account_linked: boolean;
  registration_claim_status: RegistrationClaimStatus;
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

function formatMembershipMonth(record: AdminMasterMemberRow): string {
  const monthLabel =
    MEMBERSHIP_MONTH_LABELS[record.membership_month - 1]
    ?? `Month ${record.membership_month}`;

  return monthLabel;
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
  const [lifecycleTarget, setLifecycleTarget] = useState<LifecycleChangeTarget | null>(null);
  const [lifecycleBusyMemberId, setLifecycleBusyMemberId] = useState<string | null>(null);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);
  const [lifecycleNotice, setLifecycleNotice] = useState<string | null>(null);
  const lifecycleInFlightRef = useRef(false);
  const lifecycleCancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const lifecycleDialogRef = useRef<HTMLDivElement | null>(null);
  const lifecycleTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [registrationStatus, setRegistrationStatus] = useState<AdminMemberRegistrationStatus | null>(null);
  const [registrationStatusLoading, setRegistrationStatusLoading] = useState(false);
  const [registrationStatusError, setRegistrationStatusError] = useState<string | null>(null);
  const [registrationActionBusy, setRegistrationActionBusy] = useState<'generate' | 'revoke' | null>(null);
  const [registrationActionError, setRegistrationActionError] = useState<string | null>(null);
  const [registrationActionNotice, setRegistrationActionNotice] = useState<string | null>(null);
  const [generatedRegistrationCode, setGeneratedRegistrationCode] = useState<string | null>(null);
  const [registrationCodeCopied, setRegistrationCodeCopied] = useState(false);
  const [revokeConfirmationOpen, setRevokeConfirmationOpen] = useState(false);
  const registrationStatusRequestRef = useRef(0);
  const registrationActionInFlightRef = useRef(false);
  const selectedMemberManageTriggerRef = useRef<HTMLButtonElement | null>(null);

  const refreshMembers = useCallback(async (): Promise<AdminMasterMemberRow[] | null> => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const { data, error } = await supabase.rpc(
        'get_admin_master_member_list',
      );

      if (error) {
        throw error;
      }

      const refreshedRecords = (data ?? []) as AdminMasterMemberRow[];
      setRecords(refreshedRecords);
      return refreshedRecords;
    } catch (cause) {
      console.error('Unable to load the Admin Master Member List:', cause);
      setLoadError(
        'The Master Member List could not be loaded. Please refresh and try again.',
      );
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMembers();
  }, [refreshMembers]);
  const loadRegistrationStatus = useCallback(async (
    memberId: string,
  ): Promise<AdminMemberRegistrationStatus | null> => {
    const requestId = ++registrationStatusRequestRef.current;
    setRegistrationStatusLoading(true);
    setRegistrationStatusError(null);

    try {
      const { data, error } = await supabase.rpc(
        'get_admin_member_registration_status',
        { p_member_id: memberId },
      );

      if (error) throw error;

      if (
        !Array.isArray(data) ||
        data.length !== 1 ||
        typeof data[0] !== 'object' ||
        data[0] === null ||
        Array.isArray(data[0])
      ) {
        throw new Error('The status RPC did not return exactly one record.');
      }

      const result = data[0] as Record<string, unknown>;
      if (
        result.member_id !== memberId ||
        typeof result.member_active !== 'boolean' ||
        typeof result.account_linked !== 'boolean' ||
        (result.registration_claim_status !== 'NONE' &&
          result.registration_claim_status !== 'ACTIVE' &&
          result.registration_claim_status !== 'CONSUMED' &&
          result.registration_claim_status !== 'REVOKED')
      ) {
        throw new Error('The status RPC returned an incomplete or mismatched record.');
      }

      const validatedStatus: AdminMemberRegistrationStatus = {
        member_id: result.member_id,
        member_active: result.member_active,
        account_linked: result.account_linked,
        registration_claim_status: result.registration_claim_status,
      };

      if (requestId !== registrationStatusRequestRef.current) return null;
      setRegistrationStatus(validatedStatus);
      if (selectedMemberId === memberId && validatedStatus.registration_claim_status !== 'ACTIVE') {
        setGeneratedRegistrationCode(null);
        setRegistrationCodeCopied(false);
        setRevokeConfirmationOpen(false);
      }
      return validatedStatus;
    } catch (cause) {
      console.error('Unable to retrieve member registration status:', cause);
      if (requestId === registrationStatusRequestRef.current) {
        setRegistrationStatus(null);
        setRegistrationStatusError(
          'Membership, account, and registration status could not be loaded. Please refresh and try again.',
        );
      }
      return null;
    } finally {
      if (requestId === registrationStatusRequestRef.current) {
        setRegistrationStatusLoading(false);
      }
    }
  }, [selectedMemberId]);

  useEffect(() => {
    if (!selectedMemberId) return;

    void loadRegistrationStatus(selectedMemberId);
    return () => {
      registrationStatusRequestRef.current += 1;
    };
  }, [selectedMemberId, loadRegistrationStatus]);

  useEffect(() => {
    if (!lifecycleTarget) {
      // Wait until the row action is enabled again before restoring focus.
      if (lifecycleBusyMemberId !== null) return;
      if (lifecycleTriggerRef.current?.isConnected) {
        lifecycleTriggerRef.current.focus();
      }
      lifecycleTriggerRef.current = null;
      return;
    }

    lifecycleCancelButtonRef.current?.focus();

    const handleKeyDown = (keyboardEvent: KeyboardEvent): void => {
      if (keyboardEvent.key === 'Escape' && !lifecycleInFlightRef.current) {
        keyboardEvent.preventDefault();
        setLifecycleTarget(null);
        setLifecycleError(null);
        return;
      }

      if (keyboardEvent.key !== 'Tab') return;
      const dialog = lifecycleDialogRef.current;
      if (!dialog) return;

      const focusableElements = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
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
  }, [lifecycleTarget, lifecycleBusyMemberId]);

  const handleOpenLifecycleConfirmation = (
    record: AdminMasterMemberRow,
    nextActive: boolean,
    trigger: HTMLButtonElement,
  ): void => {
    if (
      lifecycleInFlightRef.current ||
      registrationActionInFlightRef.current ||
      loadingEditMemberId !== null ||
      isEncodingFormOpen
    ) {
      return;
    }

    lifecycleTriggerRef.current = trigger;
    setLifecycleError(null);
    setLifecycleNotice(null);
    setLifecycleTarget({
      memberId: record.member_id,
      memberName: getFullMemberName(record),
      currentActive: record.active,
      nextActive,
    });
  };

  const handleCloseLifecycleConfirmation = (): void => {
    if (lifecycleInFlightRef.current) return;
    setLifecycleTarget(null);
    setLifecycleError(null);
  };

  const reconcileLifecycleChange = async (
    target: LifecycleChangeTarget,
  ): Promise<boolean> => {
    const latestRecords = await refreshMembers();
    if (selectedMemberId === target.memberId) {
      await loadRegistrationStatus(target.memberId);
    }
    const latestRecord = latestRecords?.find(
      (record) => record.member_id === target.memberId,
    );

    if (latestRecord && latestRecord.active === target.nextActive) {
      setLifecycleError(null);
      setLifecycleNotice(
        `${target.memberName} (${target.memberId}) is now ${target.nextActive ? 'ACTIVE' : 'INACTIVE'}. The refreshed Master Member List confirms the requested status.`,
      );
      setLifecycleTarget(null);
      return true;
    }

    setLifecycleError(
      latestRecord
        ? `The request outcome could not be confirmed. The refreshed list still shows ${latestRecord.active ? 'ACTIVE' : 'INACTIVE'}. Review the current record before trying again.`
        : 'The request outcome could not be confirmed. Refresh the Master Member List and verify this member before attempting the operation again.',
    );
    return false;
  };

  const handleConfirmLifecycleChange = async (): Promise<void> => {
    const target = lifecycleTarget;
    if (!target || lifecycleInFlightRef.current) return;

    lifecycleInFlightRef.current = true;
    setLifecycleBusyMemberId(target.memberId);
    setLifecycleError(null);
    setLifecycleNotice(null);

    try {
      const { data, error, status } = await supabase.rpc(
        'set_master_member_active_by_admin_1',
        {
          p_member_id: target.memberId,
          p_active: target.nextActive,
        },
      );

      if (error) {
        console.error('Admin #1 lifecycle RPC returned an error:', {
          code: error.code,
          message: error.message,
          status,
        });

        const uncertainResponse =
          !Number.isInteger(status) ||
          status < 400 ||
          status >= 500 ||
          status === 408 ||
          status === 425 ||
          status === 429;

        if (uncertainResponse) {
          await reconcileLifecycleChange(target);
        } else {
          setLifecycleError(
            'The database rejected this status change. The requested change was not confirmed. Review the member record and try again only after checking its current status.',
          );
        }
        return;
      }

      const resultRows = Array.isArray(data) ? data : [];
      const result = resultRows.length === 1 ? resultRows[0] : null;
      const validResult =
        result !== null &&
        typeof result === 'object' &&
        !Array.isArray(result) &&
        'member_id' in result &&
        'active' in result &&
        result.member_id === target.memberId &&
        result.active === target.nextActive;

      if (!validResult) {
        console.error('Admin #1 lifecycle RPC returned an unexpected result:', data);
        await reconcileLifecycleChange(target);
        return;
      }

      // Apply the status locally only after the RPC returned the exact expected row.
      setRecords((current) => current.map((record) =>
        record.member_id === target.memberId
          ? { ...record, active: target.nextActive }
          : record,
      ));

      const refreshedRecords = await refreshMembers();
      if (selectedMemberId === target.memberId) {
        await loadRegistrationStatus(target.memberId);
      }
      const refreshedRecord = refreshedRecords?.find(
        (record) => record.member_id === target.memberId,
      );

      if (refreshedRecords === null) {
        setLifecycleNotice(
          `The database confirmed ${target.memberName} (${target.memberId}) as ${target.nextActive ? 'ACTIVE' : 'INACTIVE'}. The displayed row reflects the confirmed result, but the list could not refresh. Use Refresh when the connection is available.`,
        );
      } else if (refreshedRecord?.active === target.nextActive) {
        setLifecycleNotice(
          `${target.memberName} (${target.memberId}) is now ${target.nextActive ? 'ACTIVE' : 'INACTIVE'}. The database response and refreshed Master Member List agree.`,
        );
      } else {
        setLifecycleNotice(
          `The database confirmed the requested status change for ${target.memberId}, but the refreshed list now shows a different state. Review the current record before taking another action.`,
        );
      }

      setLifecycleTarget(null);
    } catch (cause) {
      console.error('Admin #1 lifecycle request outcome could not be confirmed:', cause);
      await reconcileLifecycleChange(target);
    } finally {
      lifecycleInFlightRef.current = false;
      setLifecycleBusyMemberId(null);
    }
  };

  const handleSelectMember = (
    record: AdminMasterMemberRow,
    trigger: HTMLButtonElement,
  ): void => {
    if (
      isEncodingFormOpen ||
      loadingEditMemberId !== null ||
      lifecycleTarget !== null ||
      lifecycleBusyMemberId !== null ||
      registrationActionInFlightRef.current
    ) {
      return;
    }

    selectedMemberManageTriggerRef.current = trigger;
    if (selectedMemberId === record.member_id) {
      void loadRegistrationStatus(record.member_id);
      return;
    }
    setSelectedMemberId(record.member_id);
    setRegistrationStatus(null);
    setRegistrationStatusLoading(false);
    setRegistrationStatusError(null);
    setRegistrationActionError(null);
    setRegistrationActionNotice(null);
    setGeneratedRegistrationCode(null);
    setRegistrationCodeCopied(false);
    setRevokeConfirmationOpen(false);
  };

  const handleCloseSelectedMember = (): void => {
    if (registrationActionInFlightRef.current) return;
    registrationStatusRequestRef.current += 1;
    setSelectedMemberId(null);
    setRegistrationStatus(null);
    setRegistrationStatusLoading(false);
    setRegistrationStatusError(null);
    setRegistrationActionError(null);
    setRegistrationActionNotice(null);
    setGeneratedRegistrationCode(null);
    setRegistrationCodeCopied(false);
    setRevokeConfirmationOpen(false);
    if (selectedMemberManageTriggerRef.current?.isConnected) {
      selectedMemberManageTriggerRef.current.focus();
    }
    selectedMemberManageTriggerRef.current = null;
  };

  const handleGenerateRegistrationCode = async (): Promise<void> => {
    const memberId = selectedMemberId;
    const currentStatus = registrationStatus;
    if (
      !memberId ||
      !currentStatus ||
      currentStatus.member_id !== memberId ||
      !currentStatus.member_active ||
      currentStatus.account_linked ||
      currentStatus.registration_claim_status === 'ACTIVE' ||
      currentStatus.registration_claim_status === 'CONSUMED' ||
      registrationActionInFlightRef.current
    ) {
      return;
    }

    registrationActionInFlightRef.current = true;
    setRegistrationActionBusy('generate');
    setRegistrationActionError(null);
    setRegistrationActionNotice(null);
    setGeneratedRegistrationCode(null);
    setRegistrationCodeCopied(false);

    try {
      const { data, error, status } = await supabase.rpc(
        'generate_member_registration_claim_by_member_id',
        { p_member_id: memberId },
      );

      if (error) {
        console.error('Registration claim generation RPC returned an error:', {
          code: error.code,
          message: error.message,
          status,
        });
        const refreshedStatus = await loadRegistrationStatus(memberId);
        const uncertainResponse =
          !Number.isInteger(status) ||
          status < 400 ||
          status >= 500 ||
          status === 408 ||
          status === 425 ||
          status === 429;

        if (uncertainResponse || refreshedStatus?.registration_claim_status === 'ACTIVE') {
          setRegistrationActionError(
            refreshedStatus?.registration_claim_status === 'ACTIVE'
              ? 'An ACTIVE registration claim now exists, but the one-time code was not received by this browser. Do not generate another code. Revoke this claim first if a replacement is needed.'
              : 'The generation outcome could not be confirmed. Refresh the status before trying again. If an ACTIVE claim appears, revoke it before requesting a replacement.',
          );
        } else {
          setRegistrationActionError(
            'The database rejected the registration-code request. No new code was confirmed. Review the current status before trying again.',
          );
        }
        return;
      }

      const resultRows = Array.isArray(data) ? data : [];
      const result = resultRows.length === 1 ? resultRows[0] : null;
      const validResult =
        result !== null &&
        typeof result === 'object' &&
        !Array.isArray(result) &&
        'member_id' in result &&
        'registration_code' in result &&
        result.member_id === memberId &&
        typeof result.registration_code === 'string' &&
        /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/.test(result.registration_code);

      if (!validResult) {
        console.error('Registration claim generation RPC returned an unexpected result shape.');
        const refreshedStatus = await loadRegistrationStatus(memberId);
        setRegistrationActionError(
          refreshedStatus?.registration_claim_status === 'ACTIVE'
            ? 'The database reports an ACTIVE claim, but the one-time code could not be safely read. Do not generate another code. Revoke this claim before requesting a replacement.'
            : 'The generation response was incomplete or unexpected. Refresh the status before attempting another request.',
        );
        return;
      }

      setGeneratedRegistrationCode(result.registration_code);
      setRegistrationCodeCopied(false);
      setRegistrationActionNotice(
        'Registration code generated. Copy it and deliver it securely. This plaintext code is shown only once and cannot be retrieved again from the database.',
      );
      await loadRegistrationStatus(memberId);
    } catch (cause) {
      console.error('Registration claim generation outcome could not be confirmed:', cause);
      const refreshedStatus = await loadRegistrationStatus(memberId);
      setRegistrationActionError(
        refreshedStatus?.registration_claim_status === 'ACTIVE'
          ? 'An ACTIVE registration claim exists, but the one-time code was not received. Do not generate another code. Revoke this claim before requesting a replacement.'
          : 'The generation outcome could not be confirmed. Refresh the status and check for an ACTIVE claim before retrying.',
      );
    } finally {
      registrationActionInFlightRef.current = false;
      setRegistrationActionBusy(null);
    }
  };

  const handleCopyRegistrationCode = async (): Promise<void> => {
    if (!generatedRegistrationCode) return;
    try {
      await navigator.clipboard.writeText(generatedRegistrationCode);
      setRegistrationCodeCopied(true);
      setRegistrationActionError(null);
    } catch (cause) {
      console.error('Registration code could not be copied:', cause);
      setRegistrationActionError(
        'Clipboard access was unavailable. Select the displayed code and copy it manually.',
      );
    }
  };

  const handleRevokeRegistrationClaim = async (): Promise<void> => {
    const memberId = selectedMemberId;
    if (
      !memberId ||
      registrationStatusLoading ||
      registrationStatus?.member_id !== memberId ||
      registrationStatus.registration_claim_status !== 'ACTIVE' ||
      registrationActionInFlightRef.current
    ) {
      return;
    }

    registrationActionInFlightRef.current = true;
    setRegistrationActionBusy('revoke');
    setRegistrationActionError(null);
    setRegistrationActionNotice(null);

    try {
      const { data, error } = await supabase.rpc(
        'revoke_member_registration_claim_by_member_id',
        { p_member_id: memberId },
      );

      if (error) {
        console.error('Registration claim revocation RPC returned an error:', {
          code: error.code,
          message: error.message,
        });
        const refreshedStatus = await loadRegistrationStatus(memberId);
        if (refreshedStatus?.registration_claim_status === 'REVOKED') {
          setGeneratedRegistrationCode(null);
          setRegistrationCodeCopied(false);
          setRevokeConfirmationOpen(false);
          setRegistrationActionNotice(
            'The latest registration claim is REVOKED. The code cannot be reused. Refresh the status to confirm before issuing a replacement.',
          );
        } else {
          setRegistrationActionError(
            'The revocation outcome could not be confirmed. Check the latest claim status before trying again.',
          );
        }
        return;
      }

      const resultRows = Array.isArray(data) ? data : [];
      const result = resultRows.length === 1 ? resultRows[0] : null;
      const validResult =
        result !== null &&
        typeof result === 'object' &&
        !Array.isArray(result) &&
        'member_id' in result &&
        'claim_status' in result &&
        result.member_id === memberId &&
        result.claim_status === 'REVOKED';

      if (!validResult) {
        console.error('Registration claim revocation RPC returned an unexpected result shape.');
        const refreshedStatus = await loadRegistrationStatus(memberId);
        if (refreshedStatus?.registration_claim_status === 'REVOKED') {
          setGeneratedRegistrationCode(null);
          setRegistrationCodeCopied(false);
          setRevokeConfirmationOpen(false);
          setRegistrationActionNotice('The latest registration claim is REVOKED.');
        } else {
          setRegistrationActionError(
            'The revocation response was unexpected. Refresh the claim status before attempting another action.',
          );
        }
        return;
      }

      setGeneratedRegistrationCode(null);
      setRegistrationCodeCopied(false);
      setRevokeConfirmationOpen(false);
      setRegistrationActionNotice(
        'Registration claim successfully revoked. The old code is permanently invalid. An administrator may generate a fresh code when appropriate.',
      );
      await loadRegistrationStatus(memberId);
    } catch (cause) {
      console.error('Registration claim revocation outcome could not be confirmed:', cause);
      const refreshedStatus = await loadRegistrationStatus(memberId);
      if (refreshedStatus?.registration_claim_status === 'REVOKED') {
        setGeneratedRegistrationCode(null);
        setRegistrationCodeCopied(false);
        setRevokeConfirmationOpen(false);
        setRegistrationActionNotice('The latest registration claim is REVOKED.');
      } else {
        setRegistrationActionError(
          'The revocation outcome could not be confirmed. Refresh the claim status before retrying.',
        );
      }
    } finally {
      registrationActionInFlightRef.current = false;
      setRegistrationActionBusy(null);
    }
  };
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
    if (editLoadInFlightRef.current || registrationActionInFlightRef.current || isEncodingFormOpen || lifecycleTarget !== null || lifecycleBusyMemberId !== null) {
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
        !isMembershipType(record.membership_type) ||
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
            record.membership_type,
            MEMBERSHIP_TYPE_LABELS[record.membership_type],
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


  const selectedMember = records.find(
    (record) => record.member_id === selectedMemberId,
  ) ?? null;
  const selectedRegistrationStatus =
    registrationStatus?.member_id === selectedMemberId ? registrationStatus : null;
  const canGenerateRegistrationCode = Boolean(
    selectedMember &&
    selectedRegistrationStatus &&
    selectedRegistrationStatus.member_active &&
    !selectedRegistrationStatus.account_linked &&
    selectedRegistrationStatus.registration_claim_status !== 'ACTIVE' &&
    selectedRegistrationStatus.registration_claim_status !== 'CONSUMED'
  );  return (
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
          disabled={isEncodingFormOpen || loadingEditMemberId !== null || lifecycleTarget !== null || lifecycleBusyMemberId !== null || registrationActionBusy !== null}
          onClick={() => {
            setEditingMember(null);
            setEditLoadError(null);
            setSelectedMemberId(null);
            setRegistrationStatus(null);
            setRegistrationStatusLoading(false);
            setGeneratedRegistrationCode(null);
            setRegistrationActionError(null);
            setRegistrationActionNotice(null);
            setRevokeConfirmationOpen(false);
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
            void refreshMembers().then(() => {
              if (selectedMemberId) void loadRegistrationStatus(selectedMemberId);
            });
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
          onClick={() => {
            void refreshMembers().then(() => {
              if (selectedMemberId) void loadRegistrationStatus(selectedMemberId);
            });
          }}
          disabled={isLoading || lifecycleBusyMemberId !== null || lifecycleTarget !== null || registrationActionBusy !== null}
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

      {lifecycleNotice && (
        <p className="encoding-banner encoding-banner-success" role="status">
          {lifecycleNotice}
        </p>
      )}

      <div className="directory-table-wrap">
        <table className="directory-table">
          <caption className="sr-only">
            Master Member List containing Member ID, full name, member classification, survival month, survival year, member status and a management action.
          </caption>

          <thead>
            <tr>
              <th scope="col">Member ID</th>
              <th scope="col">Full Name</th>
              <th scope="col">Member Classification</th>
              <th scope="col">Survival Month</th>
              <th scope="col">Survival Year</th>
              <th scope="col">Member Status</th>
              <th scope="col">Manage</th>
            </tr>
          </thead>

          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={7}>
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
              <tr key={record.member_id} className={selectedMemberId === record.member_id ? 'admin-member-row-selected' : undefined}>
                <td className="admin-cell-mono">{record.member_id}</td>
                <td>{getFullMemberName(record)}</td>
                <td>{MEMBERSHIP_TYPE_LABELS[record.membership_type]}</td>
                <td>{formatMembershipMonth(record)}</td>
                <td>{record.membership_year}</td>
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
                      className={`admin-action-btn admin-manage-btn ${selectedMemberId === record.member_id ? 'admin-manage-btn-selected' : ''}`}
                      onClick={(clickEvent) => handleSelectMember(record, clickEvent.currentTarget)}
                      disabled={loadingEditMemberId !== null || isEncodingFormOpen || lifecycleTarget !== null || lifecycleBusyMemberId !== null || registrationActionBusy !== null}
                      aria-pressed={selectedMemberId === record.member_id}
                      aria-expanded={selectedMemberId === record.member_id}
                      aria-controls={selectedMemberId === record.member_id ? 'admin-selected-member-panel' : undefined}
                      title={`Manage ${getFullMemberName(record)}`}
                    >
                      {selectedMemberId === record.member_id ? 'Selected' : 'Manage'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {!isLoading && !loadError && filteredRecords.length === 0 && (
              <tr>
                <td colSpan={7}>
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

      {selectedMember && (
        <section id="admin-selected-member-panel" className="admin-selected-member-panel" aria-labelledby="admin-selected-member-title">
          <div className="admin-selected-member-head">
            <div>
              <p className="directory-kicker">Selected Master Member</p>
              <h3 id="admin-selected-member-title" className="admin-selected-member-title">
                {getFullMemberName(selectedMember)}
              </h3>
              <code className="admin-selected-member-id">{selectedMember.member_id}</code>
            </div>
            <button
              type="button"
              className="admin-selected-member-close"
              onClick={handleCloseSelectedMember}
              disabled={registrationActionBusy !== null || lifecycleBusyMemberId !== null}
              aria-label="Close selected member management panel"
            >
              <X size={16} aria-hidden="true" />
              Close
            </button>
          </div>

          <div className="admin-selected-member-status-heading">
            <h4>Membership and Account Status</h4>
            <button
              type="button"
              className="admin-status-refresh"
              onClick={() => void loadRegistrationStatus(selectedMember.member_id)}
              disabled={registrationStatusLoading || registrationActionBusy !== null}
              aria-busy={registrationStatusLoading}
            >
              <RefreshCw size={13} aria-hidden="true" />
              Refresh status
            </button>
          </div>

          {registrationStatusLoading && !selectedRegistrationStatus && (
            <div className="admin-registration-status-loading" role="status">
              <Loader2 size={16} className="encoding-busy-icon" aria-hidden="true" />
              Loading membership, account, and registration status...
            </div>
          )}

          {registrationStatusError && (
            <div className="admin-registration-status-error" role="alert">
              <span>{registrationStatusError}</span>
              <button
                type="button"
                className="admin-action-btn"
                onClick={() => void loadRegistrationStatus(selectedMember.member_id)}
                disabled={registrationStatusLoading || registrationActionBusy !== null}
              >
                Try again
              </button>
            </div>
          )}

          {selectedRegistrationStatus && (
            <div className="admin-selected-member-status-grid" aria-live="polite">
              <div className="admin-selected-member-status-card">
                <span className="admin-selected-member-status-label">Member Status</span>
                <span className={`admin-status-pill ${selectedRegistrationStatus.member_active ? 'admin-status-pill-active' : 'admin-status-pill-inactive'}`}>
                  {selectedRegistrationStatus.member_active ? 'ACTIVE' : 'INACTIVE'}
                </span>
                <span className="admin-selected-member-status-hint">Master Member record authorization</span>
              </div>
              <div className="admin-selected-member-status-card">
                <span className="admin-selected-member-status-label">Account Status</span>
                <span className={`admin-status-pill ${selectedRegistrationStatus.account_linked ? 'admin-status-pill-active' : 'admin-status-pill-neutral'}`}>
                  {selectedRegistrationStatus.account_linked ? 'LINKED' : 'NOT REGISTERED'}
                </span>
                <span className="admin-selected-member-status-hint">Online Auth account connection</span>
              </div>
              <div className="admin-selected-member-status-card">
                <span className="admin-selected-member-status-label">Registration Claim</span>
                <span className={`admin-status-pill ${selectedRegistrationStatus.registration_claim_status === 'ACTIVE' ? 'admin-status-pill-active' : selectedRegistrationStatus.registration_claim_status === 'REVOKED' ? 'admin-status-pill-inactive' : selectedRegistrationStatus.registration_claim_status === 'CONSUMED' ? 'admin-status-pill-consumed' : 'admin-status-pill-neutral'}`}>
                  {selectedRegistrationStatus.registration_claim_status}
                </span>
                <span className="admin-selected-member-status-hint">One-time registration-code state</span>
              </div>
            </div>
          )}

          {selectedRegistrationStatus?.registration_claim_status === 'ACTIVE' && !generatedRegistrationCode && (
            <p className="admin-active-claim-note">
              An unused registration claim is active. The original plaintext code cannot be retrieved again. If the code was lost, revoke this claim before generating a replacement.
            </p>
          )}

          {registrationActionNotice && (
            <p className="admin-registration-action-notice" role="status">{registrationActionNotice}</p>
          )}
          {registrationActionError && (
            <p className="admin-registration-action-error" role="alert">{registrationActionError}</p>
          )}

          {generatedRegistrationCode && (
            <div className="admin-generated-registration-code">
              <div>
                <p className="admin-generated-code-label">New registration code - shown once</p>
                <code>{generatedRegistrationCode}</code>
                <p className="admin-generated-code-note">Copy this code and deliver it privately to the member. It cannot be recovered from the database later.</p>
              </div>
              <button
                type="button"
                className="admin-action-btn admin-action-btn-success"
                onClick={() => void handleCopyRegistrationCode()}
                disabled={registrationActionBusy !== null}
              >
                <Copy size={14} aria-hidden="true" />
                {registrationCodeCopied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
          )}

          <div className="admin-selected-member-actions">
            <button
              type="button"
              className="admin-action-btn"
              onClick={() => void handleOpenEditMember(selectedMember.member_id)}
              disabled={loadingEditMemberId !== null || isEncodingFormOpen || lifecycleTarget !== null || lifecycleBusyMemberId !== null || registrationActionBusy !== null}
            >
              <PencilLine size={14} aria-hidden="true" />
              Edit Member
            </button>

            <button
              type="button"
              className="admin-action-btn admin-action-btn-success"
              onClick={() => void handleGenerateRegistrationCode()}
              disabled={!canGenerateRegistrationCode || registrationStatusLoading || registrationActionBusy !== null || lifecycleTarget !== null || lifecycleBusyMemberId !== null}
              title={
                !selectedRegistrationStatus
                  ? 'Load the member status before generating a code.'
                  : !selectedRegistrationStatus.member_active
                    ? 'Reactivate this member before generating a code.'
                    : selectedRegistrationStatus.account_linked
                      ? 'This member already has a linked online account.'
                      : selectedRegistrationStatus.registration_claim_status === 'ACTIVE'
                        ? 'An ACTIVE registration claim already exists.'
                        : selectedRegistrationStatus.registration_claim_status === 'CONSUMED'
                          ? 'This registration claim was already consumed. Reconcile the account link before issuing another code.'
                          : 'Generate a one-time registration code.'
              }
            >
              {registrationActionBusy === 'generate' ? (
                <Loader2 size={14} className="encoding-busy-icon" aria-hidden="true" />
              ) : (
                <UserPlus size={14} aria-hidden="true" />
              )}
              {registrationActionBusy === 'generate' ? 'Generating...' : 'Generate Code'}
            </button>

            {selectedRegistrationStatus?.registration_claim_status === 'ACTIVE' && (
              <button
                type="button"
                className="admin-action-btn admin-action-btn-danger"
                onClick={() => {
                  setRegistrationActionError(null);
                  setRegistrationActionNotice(null);
                  setRevokeConfirmationOpen(true);
                }}
                disabled={registrationStatusLoading || registrationActionBusy !== null || lifecycleTarget !== null || lifecycleBusyMemberId !== null}
              >
                <X size={14} aria-hidden="true" />
                Revoke Code
              </button>
            )}

            <button
              type="button"
              className={`admin-action-btn ${selectedRegistrationStatus?.member_active ? 'admin-action-btn-danger' : 'admin-action-btn-success'}`}
              onClick={(clickEvent) => handleOpenLifecycleConfirmation(
                { ...selectedMember, active: selectedRegistrationStatus?.member_active ?? selectedMember.active },
                !(selectedRegistrationStatus?.member_active ?? selectedMember.active),
                clickEvent.currentTarget,
              )}
              disabled={!selectedRegistrationStatus || registrationStatusLoading || loadingEditMemberId !== null || isEncodingFormOpen || registrationActionBusy !== null || lifecycleTarget !== null || lifecycleBusyMemberId !== null}
              title={selectedRegistrationStatus?.member_active ? 'Deactivate this Master Member' : 'Reactivate this Master Member'}
            >
              {selectedRegistrationStatus?.member_active ? (
                <UserX size={14} aria-hidden="true" />
              ) : (
                <UserCheck size={14} aria-hidden="true" />
              )}
              {selectedRegistrationStatus?.member_active ? 'Deactivate Member' : 'Reactivate Member'}
            </button>
          </div>

          {revokeConfirmationOpen && (
            <div className="admin-claim-revoke-confirmation" role="group" aria-labelledby="admin-claim-revoke-title">
              <div>
                <h4 id="admin-claim-revoke-title">Revoke this unused registration code?</h4>
                <p>The code will become permanently invalid. It cannot be reactivated or reused. A replacement requires a fresh code generated by an administrator.</p>
              </div>
              <div className="admin-claim-revoke-actions">
                <button
                  type="button"
                  className="admin-lifecycle-cancel"
                  onClick={() => setRevokeConfirmationOpen(false)}
                  disabled={registrationActionBusy !== null}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="admin-lifecycle-confirm admin-lifecycle-confirm-danger"
                  onClick={() => void handleRevokeRegistrationClaim()}
                  disabled={registrationStatusLoading || registrationActionBusy !== null}
                  aria-busy={registrationActionBusy === 'revoke'}
                >
                  {registrationActionBusy === 'revoke' ? (
                    <Loader2 size={14} className="encoding-busy-icon" aria-hidden="true" />
                  ) : (
                    <X size={14} aria-hidden="true" />
                  )}
                  {registrationActionBusy === 'revoke' ? 'Revoking...' : 'Confirm Revoke'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}
      {lifecycleTarget && (
        <div
          className="admin-lifecycle-overlay"
          role="presentation"
          onMouseDown={(overlayEvent) => {
            if (
              overlayEvent.target === overlayEvent.currentTarget &&
              !lifecycleInFlightRef.current
            ) {
              handleCloseLifecycleConfirmation();
            }
          }}
        >
          <div
            ref={lifecycleDialogRef}
            className="admin-lifecycle-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-lifecycle-title"
            aria-describedby="admin-lifecycle-description"
          >
            <button
              type="button"
              className="admin-lifecycle-close"
              aria-label="Close status confirmation"
              onClick={handleCloseLifecycleConfirmation}
              disabled={lifecycleBusyMemberId !== null}
            >
              <X size={17} aria-hidden="true" />
            </button>

            <div className={`admin-lifecycle-symbol ${lifecycleTarget.nextActive ? 'admin-lifecycle-symbol-success' : 'admin-lifecycle-symbol-danger'}`}>
              {lifecycleTarget.nextActive
                ? <UserCheck size={23} strokeWidth={1.8} aria-hidden="true" />
                : <UserX size={23} strokeWidth={1.8} aria-hidden="true" />}
            </div>

            <p className="admin-lifecycle-kicker">Master Member Status</p>
            <h3 id="admin-lifecycle-title" className="admin-lifecycle-title">
              {lifecycleTarget.nextActive ? 'Reactivate this Master Member?' : 'Deactivate this Master Member?'}
            </h3>
            <p id="admin-lifecycle-description" className="admin-lifecycle-description">
              Review the member identity and the effects of this status change before confirming.
            </p>

            <div className="admin-lifecycle-member-summary">
              <span>Member</span>
              <strong>{lifecycleTarget.memberName}</strong>
              <span>Member ID</span>
              <code>{lifecycleTarget.memberId}</code>
              <span>Current status</span>
              <span>
                <span className={`admin-status-pill ${lifecycleTarget.currentActive ? 'admin-status-pill-active' : 'admin-status-pill-inactive'}`}>
                  {lifecycleTarget.currentActive ? 'ACTIVE' : 'INACTIVE'}
                </span>
              </span>
              <span>Requested status</span>
              <span>
                <span className={`admin-status-pill ${lifecycleTarget.nextActive ? 'admin-status-pill-active' : 'admin-status-pill-inactive'}`}>
                  {lifecycleTarget.nextActive ? 'ACTIVE' : 'INACTIVE'}
                </span>
              </span>
            </div>

            {lifecycleTarget.nextActive ? (
              <div className="admin-lifecycle-explanation">
                <p>
                  Reactivation restores this Master Member to ACTIVE. Any registration claim previously revoked during deactivation remains REVOKED and cannot be reused.
                </p>
                <p>
                  An existing linked Auth account can regain active-member authorization. If the member has no Auth account, an administrator must issue a fresh registration claim separately.
                </p>
              </div>
            ) : (
              <div className="admin-lifecycle-explanation">
                <p>Deactivation will:</p>
                <ul>
                  <li>Change the Master Member status to INACTIVE.</li>
                  <li>Revoke any unused ACTIVE registration claim. A revoked claim cannot be reused.</li>
                  <li>Keep any existing linked Auth account, while active-member authorization is denied until reactivation.</li>
                </ul>
                <p className="admin-lifecycle-caution">
                  The database will reject an attempt to deactivate the last active Admin #1.
                </p>
              </div>
            )}

            {lifecycleError && (
              <p className="admin-lifecycle-error" role="alert">
                <AlertTriangle size={15} aria-hidden="true" />
                <span>{lifecycleError}</span>
              </p>
            )}

            <div className="admin-lifecycle-actions">
              <button
                ref={lifecycleCancelButtonRef}
                type="button"
                className="admin-lifecycle-cancel"
                onClick={handleCloseLifecycleConfirmation}
                disabled={lifecycleBusyMemberId !== null}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`admin-lifecycle-confirm ${lifecycleTarget.nextActive ? 'admin-lifecycle-confirm-success' : 'admin-lifecycle-confirm-danger'}`}
                onClick={() => void handleConfirmLifecycleChange()}
                disabled={lifecycleBusyMemberId !== null}
                aria-busy={lifecycleBusyMemberId !== null}
              >
                {lifecycleBusyMemberId !== null ? (
                  <Loader2 size={14} className="encoding-busy-icon" aria-hidden="true" />
                ) : lifecycleTarget.nextActive ? (
                  <UserCheck size={14} aria-hidden="true" />
                ) : (
                  <UserX size={14} aria-hidden="true" />
                )}
                {lifecycleBusyMemberId !== null
                  ? 'Processing...'
                  : lifecycleTarget.nextActive ? 'Confirm Reactivation' : 'Confirm Deactivation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminMemberManagementSection;