import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Copy, Loader2, LockKeyhole, PencilLine, Printer, RefreshCw, Search, UserCheck, UserPlus, UserX, X } from 'lucide-react';
import AdminMemberMonitoringReport from '@/components/AdminMemberMonitoringReport';
import AdminMemberPhotoEditor from '@/components/AdminMemberPhotoEditor';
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
import type { AdminRole } from '@/hooks/useAdminAuth';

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

type MemberActionMenuState = {
  memberId: string;
  top: number;
  left: number;
} | null;

type AdminMemberRegistrationStatus = {
  member_id: string;
  member_active: boolean;
  account_linked: boolean;
  registration_claim_status: RegistrationClaimStatus;
};

type AdminMemberAuthorizationStatus = {
  member_id: string;
  account_linked: boolean;
  authorization_role: 'MEMBER' | 'ADMIN_1' | 'ADMIN_2' | null;
};

type AdminRoleChangeTarget = {
  memberId: string;
  memberName: string;
  promoteToAdmin2: boolean;
  previousRole: 'MEMBER' | 'ADMIN_2';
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

interface AdminMemberManagementSectionProps {
  role: AdminRole | null;
}

function AdminMemberManagementSection({ role }: AdminMemberManagementSectionProps) {
  const isAdmin1 = role === 'ADMIN_1';
  const canEditMemberRecords = isAdmin1 || role === 'ADMIN_2';
  const [records, setRecords] = useState<AdminMasterMemberRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isMonitoringReportOpen, setIsMonitoringReportOpen] = useState(false);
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
  const [memberActionMenu, setMemberActionMenu] = useState<MemberActionMenuState>(null);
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
  const [adminAuthorizationStatus, setAdminAuthorizationStatus] =
    useState<AdminMemberAuthorizationStatus | null>(null);
  const [adminAuthorizationStatusLoading, setAdminAuthorizationStatusLoading] = useState(false);
  const [adminAuthorizationStatusError, setAdminAuthorizationStatusError] = useState<string | null>(null);
  const adminAuthorizationStatusRequestRef = useRef(0);
  const [adminRoleChangeTarget, setAdminRoleChangeTarget] =
    useState<AdminRoleChangeTarget | null>(null);
  const [adminRoleChangeBusy, setAdminRoleChangeBusy] = useState(false);
  const [adminRoleChangeError, setAdminRoleChangeError] = useState<string | null>(null);
  const [adminRoleChangeNotice, setAdminRoleChangeNotice] = useState<string | null>(null);
  const adminRoleChangeInFlightRef = useRef(false);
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
  const memberActionMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const memberActionMenuRef = useRef<HTMLDivElement | null>(null);
  const memberActionMenuFirstItemRef = useRef<HTMLButtonElement | null>(null);
  const selectedMemberDialogRef = useRef<HTMLElement | null>(null);
  const selectedMemberDialogCloseRef = useRef<HTMLButtonElement | null>(null);
  const closeSelectedMemberRef = useRef<() => void>(() => undefined);
  const editMemberDialogRef = useRef<HTMLDivElement | null>(null);
  const editFormTriggerRef = useRef<HTMLButtonElement | null>(null);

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

  const loadAdminAuthorizationStatus = useCallback(async (
    memberId: string,
  ): Promise<AdminMemberAuthorizationStatus | null> => {
    if (role !== 'ADMIN_1') return null;

    const requestId = ++adminAuthorizationStatusRequestRef.current;
    setAdminAuthorizationStatusLoading(true);
    setAdminAuthorizationStatusError(null);

    try {
      const { data, error } = await supabase.rpc(
        'get_admin_member_authorization_status',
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
        throw new Error('The administrator status RPC did not return exactly one record.');
      }

      const result = data[0] as Record<string, unknown>;
      const accountLinked = result.account_linked;
      const authorizationRole = result.authorization_role;

      const validAuthorizationRole =
        authorizationRole === null ||
        authorizationRole === 'MEMBER' ||
        authorizationRole === 'ADMIN_1' ||
        authorizationRole === 'ADMIN_2';

      if (
        result.member_id !== memberId ||
        typeof accountLinked !== 'boolean' ||
        !validAuthorizationRole
      ) {
        throw new Error('The administrator status RPC returned an incomplete or mismatched record.');
      }

      const validatedStatus: AdminMemberAuthorizationStatus = {
        member_id: memberId,
        account_linked: accountLinked,
        authorization_role: authorizationRole,
      };

      if (requestId !== adminAuthorizationStatusRequestRef.current) return null;

      setAdminAuthorizationStatus(validatedStatus);
      return validatedStatus;
    } catch (cause) {
      console.error('Unable to retrieve administrator role status:', cause);

      if (requestId === adminAuthorizationStatusRequestRef.current) {
        setAdminAuthorizationStatus(null);
        setAdminAuthorizationStatusError(
          'Administrator role status could not be loaded. Please refresh and try again.',
        );
      }

      return null;
    } finally {
      if (requestId === adminAuthorizationStatusRequestRef.current) {
        setAdminAuthorizationStatusLoading(false);
      }
    }
  }, [role]);

  useEffect(() => {
    if (!selectedMemberId || role !== 'ADMIN_1') {
      adminAuthorizationStatusRequestRef.current += 1;
      setAdminAuthorizationStatus(null);
      setAdminAuthorizationStatusLoading(false);
      setAdminAuthorizationStatusError(null);
      setAdminRoleChangeTarget(null);
      setAdminRoleChangeError(null);
      setAdminRoleChangeNotice(null);
      return;
    }

    void loadAdminAuthorizationStatus(selectedMemberId);

    return () => {
      adminAuthorizationStatusRequestRef.current += 1;
    };
  }, [selectedMemberId, role, loadAdminAuthorizationStatus]);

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
      !isAdmin1 ||
      lifecycleInFlightRef.current ||
      registrationActionInFlightRef.current ||
      loadingEditMemberId !== null ||
      isEncodingFormOpen ||
      adminRoleChangeTarget !== null ||
      adminRoleChangeInFlightRef.current ||
      adminRoleChangeBusy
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
    if (!isAdmin1 || !target || lifecycleInFlightRef.current || adminRoleChangeTarget !== null || adminRoleChangeInFlightRef.current || adminRoleChangeBusy) return;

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

  const reconcileAdminRoleChange = async (
    target: AdminRoleChangeTarget,
    nextRole: 'MEMBER' | 'ADMIN_2',
  ): Promise<boolean> => {
    const latestStatus = await loadAdminAuthorizationStatus(target.memberId);

    if (selectedMemberId !== target.memberId) return false;

    if (latestStatus?.authorization_role === nextRole) {
      setAdminRoleChangeTarget(null);
      setAdminRoleChangeError(null);
      setAdminRoleChangeNotice(
        `${target.memberName} (${target.memberId}) is confirmed as ${nextRole}. The refreshed administrator role status confirms the result.`,
      );
      return true;
    }

    setAdminRoleChangeError(
      'The role-change outcome could not be confirmed. Review the refreshed administrator role status before trying again.',
    );
    return false;
  };

  const handleOpenAdminRoleChange = (promoteToAdmin2: boolean): void => {
    if (
      !isAdmin1 ||
      !selectedMemberId ||
      adminRoleChangeInFlightRef.current ||
      adminRoleChangeTarget !== null ||
      revokeConfirmationOpen ||
      lifecycleTarget !== null ||
      lifecycleBusyMemberId !== null ||
      registrationActionInFlightRef.current ||
      registrationActionBusy !== null ||
      loadingEditMemberId !== null ||
      isEncodingFormOpen
    ) {
      return;
    }

    const currentRegistrationStatus =
      registrationStatus?.member_id === selectedMemberId
        ? registrationStatus
        : null;

    const currentAuthorizationStatus =
      adminAuthorizationStatus?.member_id === selectedMemberId
        ? adminAuthorizationStatus
        : null;

    if (!currentRegistrationStatus || !currentAuthorizationStatus) {
      setAdminRoleChangeError(
        'Load the latest member and administrator role status before continuing.',
      );
      return;
    }

    if (
      !currentRegistrationStatus.member_active ||
      !currentRegistrationStatus.account_linked ||
      !currentAuthorizationStatus.account_linked
    ) {
      setAdminRoleChangeError(
        'This operation requires an active Master Member with a linked online account.',
      );
      return;
    }

    const expectedRole = promoteToAdmin2 ? 'MEMBER' : 'ADMIN_2';

    if (currentAuthorizationStatus.authorization_role !== expectedRole) {
      setAdminRoleChangeError(
        'The administrator role has changed or does not match the requested action. Refresh the role status before continuing.',
      );
      void loadAdminAuthorizationStatus(selectedMemberId);
      return;
    }

    const selectedRecord = records.find(
      (record) => record.member_id === selectedMemberId,
    );

    if (!selectedRecord) {
      setAdminRoleChangeError(
        'The selected Master Member could not be found. Refresh the Master Member List.',
      );
      return;
    }

    setAdminRoleChangeError(null);
    setAdminRoleChangeNotice(null);

    setAdminRoleChangeTarget({
      memberId: selectedMemberId,
      memberName: getFullMemberName(selectedRecord),
      promoteToAdmin2,
      previousRole: currentAuthorizationStatus.authorization_role,
    });
  };

  const handleConfirmAdminRoleChange = async (): Promise<void> => {
    const target = adminRoleChangeTarget;

    if (!target || !isAdmin1 || adminRoleChangeInFlightRef.current) return;

    if (selectedMemberId !== target.memberId) {
      setAdminRoleChangeError(
        'The selected member has changed. Close this confirmation and review the current member.',
      );
      return;
    }

    const currentRegistrationStatus =
      registrationStatus?.member_id === target.memberId
        ? registrationStatus
        : null;

    const currentAuthorizationStatus =
      adminAuthorizationStatus?.member_id === target.memberId
        ? adminAuthorizationStatus
        : null;

    if (
      !currentRegistrationStatus ||
      !currentAuthorizationStatus ||
      !currentRegistrationStatus.member_active ||
      !currentRegistrationStatus.account_linked ||
      !currentAuthorizationStatus.account_linked ||
      currentAuthorizationStatus.authorization_role !== target.previousRole
    ) {
      setAdminRoleChangeError(
        'The member or administrator role status is no longer eligible for this operation. Refresh the status and review it before continuing.',
      );
      void loadRegistrationStatus(target.memberId);
      void loadAdminAuthorizationStatus(target.memberId);
      return;
    }

    adminRoleChangeInFlightRef.current = true;
    setAdminRoleChangeBusy(true);
    setAdminRoleChangeError(null);
    setAdminRoleChangeNotice(null);

    const nextRole: 'MEMBER' | 'ADMIN_2' =
      target.promoteToAdmin2 ? 'ADMIN_2' : 'MEMBER';

    try {
      const { data, error, status } = await supabase.rpc(
        'set_member_admin_2_by_admin_1',
        {
          p_member_id: target.memberId,
          p_promote_to_admin_2: target.promoteToAdmin2,
        },
      );

      if (error) {
        console.error('Admin #1 role-change RPC returned an error:', {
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
          await reconcileAdminRoleChange(target, nextRole);
        } else {
          setAdminRoleChangeError(
            'The database rejected this administrator role change. No successful change was confirmed. Review the member status before trying again.',
          );
        }

        return;
      }

      const resultRows = Array.isArray(data) ? data : [];
      const result =
        resultRows.length === 1 &&
        typeof resultRows[0] === 'object' &&
        resultRows[0] !== null &&
        !Array.isArray(resultRows[0])
          ? resultRows[0] as Record<string, unknown>
          : null;

      const validPreviousRole =
        result?.previous_authorization_role === 'MEMBER' ||
        result?.previous_authorization_role === 'ADMIN_2';

      const expectedPreviousRole =
        result?.changed === true
          ? result.previous_authorization_role === target.previousRole
          : result?.previous_authorization_role === nextRole;

      const validResult =
        result !== null &&
        result.member_id === target.memberId &&
        validPreviousRole &&
        result.new_authorization_role === nextRole &&
        typeof result.changed === 'boolean' &&
        expectedPreviousRole;

      if (!validResult) {
        console.error('Admin #1 role-change RPC returned an unexpected result:', data);
        await reconcileAdminRoleChange(target, nextRole);
        return;
      }

      const refreshedStatus = await loadAdminAuthorizationStatus(target.memberId);

      if (selectedMemberId !== target.memberId) return;

      if (refreshedStatus?.authorization_role === nextRole) {
        setAdminRoleChangeTarget(null);
        setAdminRoleChangeError(null);
        setAdminRoleChangeNotice(
          result.changed === true
            ? `${target.memberName} (${target.memberId}) is now ${nextRole}. The database response and refreshed role status agree.`
            : `${target.memberName} (${target.memberId}) already has the ${nextRole} role. The refreshed database status confirms it.`,
        );
      } else if (!refreshedStatus) {
        setAdminAuthorizationStatusError(null);
        setAdminAuthorizationStatus({
          ...currentAuthorizationStatus,
          authorization_role: nextRole,
        });
        setAdminRoleChangeTarget(null);
        setAdminRoleChangeNotice(
          `The database confirmed ${target.memberName} (${target.memberId}) as ${nextRole}. Automatic status refresh was unavailable; use Refresh status to verify again.`,
        );
      } else {
        setAdminRoleChangeTarget(null);
        setAdminRoleChangeError(
          `The database accepted the role-change request, but the refreshed status now shows ${refreshedStatus.authorization_role ?? 'no linked role'}. Review the current status before taking further action.`,
        );
      }
    } catch (cause) {
      console.error('Admin #1 role-change outcome could not be confirmed:', cause);
      await reconcileAdminRoleChange(target, nextRole);
    } finally {
      adminRoleChangeInFlightRef.current = false;
      setAdminRoleChangeBusy(false);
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
        registrationActionInFlightRef.current ||
      adminRoleChangeTarget !== null ||
      adminRoleChangeInFlightRef.current
    ) {
      return;
    }

    selectedMemberManageTriggerRef.current = trigger;
    if (selectedMemberId === record.member_id) {
      void loadRegistrationStatus(record.member_id);
      if (role === 'ADMIN_1') {
        void loadAdminAuthorizationStatus(record.member_id);
      }
      return;
    }
    setSelectedMemberId(record.member_id);
    adminAuthorizationStatusRequestRef.current += 1;
    setAdminAuthorizationStatus(null);
    setAdminAuthorizationStatusLoading(false);
    setAdminAuthorizationStatusError(null);
    setAdminRoleChangeTarget(null);
    setAdminRoleChangeError(null);
    setAdminRoleChangeNotice(null);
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
    if (registrationActionInFlightRef.current || adminRoleChangeInFlightRef.current) return;
    registrationStatusRequestRef.current += 1;
    adminAuthorizationStatusRequestRef.current += 1;
    setSelectedMemberId(null);
    setAdminAuthorizationStatus(null);
    setAdminAuthorizationStatusLoading(false);
    setAdminAuthorizationStatusError(null);
    setAdminRoleChangeTarget(null);
    setAdminRoleChangeError(null);
    setAdminRoleChangeNotice(null);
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
  closeSelectedMemberRef.current = handleCloseSelectedMember;

  const closeMemberActionMenu = (restoreFocus = false): void => {
    setMemberActionMenu(null);
    const trigger = memberActionMenuTriggerRef.current;
    memberActionMenuTriggerRef.current = null;

    if (restoreFocus && trigger?.isConnected) {
      trigger.focus();
    }
  };

  const handleToggleMemberActionMenu = (
    record: AdminMasterMemberRow,
    trigger: HTMLButtonElement,
  ): void => {
    if (memberActionMenu?.memberId === record.member_id) {
      closeMemberActionMenu(true);
      return;
    }

    const rect = trigger.getBoundingClientRect();
    const menuWidth = 196;
    const menuHeight = 100;
    const viewportPadding = 12;
    const left = Math.min(
      Math.max(viewportPadding, rect.right - menuWidth),
      Math.max(viewportPadding, window.innerWidth - menuWidth - viewportPadding),
    );
    const preferredTop = rect.bottom + 8;
    const top = preferredTop + menuHeight <= window.innerHeight - viewportPadding
      ? preferredTop
      : Math.max(viewportPadding, rect.top - menuHeight - 8);

    memberActionMenuTriggerRef.current = trigger;
    setMemberActionMenu({
      memberId: record.member_id,
      top,
      left,
    });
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
      registrationActionInFlightRef.current ||
      adminRoleChangeTarget !== null ||
      adminRoleChangeInFlightRef.current ||
      adminRoleChangeBusy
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
      registrationActionInFlightRef.current ||
      adminRoleChangeTarget !== null ||
      adminRoleChangeInFlightRef.current ||
      adminRoleChangeBusy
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

  const handleOpenEditMember = async (
    memberId: string,
    trigger?: HTMLButtonElement,
  ): Promise<void> => {
    if (
      !canEditMemberRecords ||
      editLoadInFlightRef.current ||
      registrationActionInFlightRef.current ||
      isEncodingFormOpen ||
      lifecycleTarget !== null ||
      lifecycleBusyMemberId !== null ||
      adminRoleChangeTarget !== null ||
      adminRoleChangeInFlightRef.current ||
      adminRoleChangeBusy
    ) {
      return;
    }

    editFormTriggerRef.current = trigger ?? selectedMemberManageTriggerRef.current;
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
  useEffect(() => {
    if (!memberActionMenu) return;

    memberActionMenuFirstItemRef.current?.focus();

    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;

      if (
        memberActionMenuRef.current?.contains(target) ||
        memberActionMenuTriggerRef.current?.contains(target)
      ) {
        return;
      }

      setMemberActionMenu(null);
      memberActionMenuTriggerRef.current = null;
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMemberActionMenu(true);
        return;
      }

      const menu = memberActionMenuRef.current;
      if (!menu) return;

      const items = Array.from(
        menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'),
      );
      if (items.length === 0) return;

      const activeIndex = items.indexOf(document.activeElement as HTMLButtonElement);

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        const nextIndex = activeIndex < 0
          ? 0
          : (activeIndex + direction + items.length) % items.length;
        items[nextIndex].focus();
      } else if (event.key === 'Home') {
        event.preventDefault();
        items[0].focus();
      } else if (event.key === 'End') {
        event.preventDefault();
        items[items.length - 1].focus();
      } else if (event.key === 'Tab') {
        setMemberActionMenu(null);
        memberActionMenuTriggerRef.current = null;
      }
    };

    const closeForViewportChange = (): void => {
      closeMemberActionMenu(true);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', closeForViewportChange);
    window.addEventListener('scroll', closeForViewportChange, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', closeForViewportChange);
      window.removeEventListener('scroll', closeForViewportChange, true);
    };
  }, [memberActionMenu]);

  // The management dialog remains the active dialog unless Edit Member or
  // the existing lifecycle confirmation dialog is displayed above it.
  useEffect(() => {
    if (
      !selectedMemberId ||
      (isEncodingFormOpen && editingMember !== null) ||
      lifecycleTarget !== null
    ) {
      return;
    }

    const dialog = selectedMemberDialogRef.current;
    if (!dialog) return;

    if (!dialog.contains(document.activeElement)) {
      selectedMemberDialogCloseRef.current?.focus();
    }

    const handleKeyDown = (keyboardEvent: KeyboardEvent): void => {
      if (keyboardEvent.key === 'Escape') {
        if (
          registrationActionInFlightRef.current ||
          adminRoleChangeInFlightRef.current ||
          lifecycleInFlightRef.current
        ) {
          return;
        }

        keyboardEvent.preventDefault();
        closeSelectedMemberRef.current();
        return;
      }

      if (keyboardEvent.key !== 'Tab') return;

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
  }, [selectedMemberId, isEncodingFormOpen, editingMember, lifecycleTarget]);

  // Edit Member has its own topmost dialog and focus trap. Escape is left to
  // the form's outcome-aware Close/Cancel handlers.
  useEffect(() => {
    if (!isEncodingFormOpen || !editingMember) return;

    const dialog = editMemberDialogRef.current;
    if (!dialog) return;

    dialog.querySelector<HTMLElement>('.encoding-close')?.focus();

    const handleKeyDown = (keyboardEvent: KeyboardEvent): void => {
      if (keyboardEvent.key !== 'Tab') return;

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
  }, [isEncodingFormOpen, editingMember]);

  // After the edit form closes, return focus to the control that opened it.
  useEffect(() => {
    if (isEncodingFormOpen) return;

    const trigger = editFormTriggerRef.current;
    if (trigger?.isConnected) trigger.focus();
    editFormTriggerRef.current = null;
  }, [isEncodingFormOpen]);

  // On an edit-load failure, restore focus only after the row action is enabled.
  useEffect(() => {
    if (loadingEditMemberId !== null || !editLoadError || isEncodingFormOpen) return;

    const trigger = editFormTriggerRef.current;
    if (trigger?.isConnected) trigger.focus();
    editFormTriggerRef.current = null;
  }, [loadingEditMemberId, editLoadError, isEncodingFormOpen]);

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
          disabled={isEncodingFormOpen || loadingEditMemberId !== null || lifecycleTarget !== null || lifecycleBusyMemberId !== null || registrationActionBusy !== null || adminRoleChangeTarget !== null || adminRoleChangeBusy}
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
        editingMember ? createPortal(
          <div className="admin-edit-member-overlay" role="presentation">
            <div
              ref={editMemberDialogRef}
              className="admin-edit-member-dialog"
              role="dialog"
              aria-modal="true"
              aria-label="Edit Master Member"
            >
              <MemberEncodingForm
                retainedSession={retainedSession}
                onRetainSession={setRetainedSession}
                onReleaseSession={handleReleaseSession}
                onRegisterSubmission={handleRegisterSubmission}
                reattachableSubmission={submissionRef.current}
                mode="edit"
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
            </div>
          </div>,
          document.body,
        ) : (
          <MemberEncodingForm
            retainedSession={retainedSession}
            onRetainSession={setRetainedSession}
            onReleaseSession={handleReleaseSession}
            onRegisterSubmission={handleRegisterSubmission}
            reattachableSubmission={submissionRef.current}
            mode="create"
            initialMember={null}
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
        )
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
          disabled={isLoading || lifecycleBusyMemberId !== null || lifecycleTarget !== null || registrationActionBusy !== null || adminRoleChangeTarget !== null || adminRoleChangeBusy}
          aria-busy={isLoading}
          title="Refresh the Master Member List"
        >
          <RefreshCw size={13} aria-hidden="true" />
          Refresh
        </button>
        <button
          type="button"
          className="admin-action-btn"
          onClick={() => setIsMonitoringReportOpen(true)}
          disabled={
            isLoading ||
            isEncodingFormOpen ||
            loadingEditMemberId !== null ||
            lifecycleBusyMemberId !== null ||
            lifecycleTarget !== null ||
            registrationActionBusy !== null ||
            adminRoleChangeTarget !== null ||
            adminRoleChangeBusy
          }
          title="Prepare and print the verified Master Member account report"
        >
          <Printer size={14} aria-hidden="true" />
          Print Monitoring Report
        </button>
      </div>

      {isMonitoringReportOpen && (
        <AdminMemberMonitoringReport
          onClose={() => setIsMonitoringReportOpen(false)}
        />
      )}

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
                      className={`admin-action-btn admin-manage-btn ${memberActionMenu?.memberId === record.member_id ? 'admin-manage-btn-selected' : ''}`}
                      onClick={(clickEvent) => handleToggleMemberActionMenu(record, clickEvent.currentTarget)}
                      disabled={loadingEditMemberId !== null || isEncodingFormOpen || lifecycleTarget !== null || lifecycleBusyMemberId !== null || registrationActionBusy !== null || adminRoleChangeTarget !== null || adminRoleChangeBusy}
                      aria-haspopup="menu"
                      aria-expanded={memberActionMenu?.memberId === record.member_id}
                      aria-controls={memberActionMenu?.memberId === record.member_id ? 'admin-member-action-menu' : undefined}
                      title={`Actions for ${getFullMemberName(record)}`}
                    >
                      Manage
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

      {memberActionMenu && (() => {
        const record = records.find(
          (candidate) => candidate.member_id === memberActionMenu.memberId,
        );

        if (!record) return null;

        return createPortal(
          <div
            ref={memberActionMenuRef}
            id="admin-member-action-menu"
            className="admin-member-action-menu"
            role="menu"
            aria-label={`Actions for ${getFullMemberName(record)}`}
            style={{ top: memberActionMenu.top, left: memberActionMenu.left }}
          >
            <button
              ref={memberActionMenuFirstItemRef}
              type="button"
              role="menuitem"
              onClick={() => {
                const trigger = memberActionMenuTriggerRef.current;
                closeMemberActionMenu(false);
                if (trigger) handleSelectMember(record, trigger);
              }}
            >
              <UserCheck size={14} aria-hidden="true" />
              Manage Member
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={
                !canEditMemberRecords ||
                loadingEditMemberId !== null ||
                isEncodingFormOpen ||
                lifecycleTarget !== null ||
                lifecycleBusyMemberId !== null ||
                registrationActionBusy !== null ||
                adminRoleChangeTarget !== null ||
                adminRoleChangeBusy
              }
              title={!canEditMemberRecords ? 'Admin #1 or Admin #2 only' : 'Edit this Master Member'}
              onClick={() => {
                const trigger = memberActionMenuTriggerRef.current;
                closeMemberActionMenu(false);
                void handleOpenEditMember(record.member_id, trigger ?? undefined);
              }}
            >
              {canEditMemberRecords ? (
                <PencilLine size={14} aria-hidden="true" />
              ) : (
                <LockKeyhole size={14} aria-hidden="true" />
              )}
              Edit Member
            </button>
          </div>,
          document.body,
        );
      })()}

      {selectedMember && createPortal(
        <div
          className="admin-selected-member-overlay"
          role="presentation"
          onMouseDown={(overlayEvent) => {
            if (
              overlayEvent.target === overlayEvent.currentTarget &&
              !registrationActionInFlightRef.current &&
              !adminRoleChangeInFlightRef.current &&
              !lifecycleInFlightRef.current
            ) {
              handleCloseSelectedMember();
            }
          }}
        >
          <section
            ref={selectedMemberDialogRef}
            id="admin-selected-member-panel"
            className="admin-selected-member-panel admin-selected-member-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-selected-member-title">
          <div className="admin-selected-member-head">
            <div>
              <p className="directory-kicker">Selected Master Member</p>
              <h3 id="admin-selected-member-title" className="admin-selected-member-title">
                {getFullMemberName(selectedMember)}
              </h3>
              <code className="admin-selected-member-id">{selectedMember.member_id}</code>
            </div>
            <button
              ref={selectedMemberDialogCloseRef}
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

          {isAdmin1 && (
            <AdminMemberPhotoEditor
              key={selectedMember.member_id}
              memberId={selectedMember.member_id}
              memberName={getFullMemberName(selectedMember)}
            />
          )}

          <div className="admin-selected-member-status-heading">
            <h4>Membership and Account Status</h4>
            <button
              type="button"
              className="admin-status-refresh"
              onClick={() => {
                void loadRegistrationStatus(selectedMember.member_id);
                if (isAdmin1) {
                  void loadAdminAuthorizationStatus(selectedMember.member_id);
                }
              }}
              disabled={
                registrationStatusLoading ||
                adminAuthorizationStatusLoading ||
                registrationActionBusy !== null ||
                adminRoleChangeTarget !== null ||
                adminRoleChangeBusy
              }
              aria-busy={registrationStatusLoading || adminAuthorizationStatusLoading}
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

              <div className="admin-selected-member-status-card admin-administrator-role-card">
                <span className="admin-selected-member-status-label">Administrator Role</span>

                {!isAdmin1 ? (
                  <>
                    <span className="admin-status-pill admin-status-pill-neutral">
                      <LockKeyhole size={12} aria-hidden="true" /> ADMIN #1 ONLY
                    </span>
                    <span className="admin-selected-member-status-hint">
                      Only Admin #1 can view, promote, or demote administrator roles.
                    </span>
                  </>
                ) : adminAuthorizationStatusLoading ? (
                  <>
                    <span className="admin-status-pill admin-status-pill-neutral">LOADING</span>
                    <span className="admin-selected-member-status-hint">
                      Checking the linked account's authorization role...
                    </span>
                  </>
                ) : adminAuthorizationStatusError ? (
                  <>
                    <span className="admin-status-pill admin-status-pill-inactive">UNAVAILABLE</span>
                    <span className="admin-selected-member-status-hint">
                      {adminAuthorizationStatusError}
                    </span>
                    <button
                      type="button"
                      className="admin-action-btn"
                      onClick={() => void loadAdminAuthorizationStatus(selectedMember.member_id)}
                      disabled={adminRoleChangeBusy}
                    >
                      <RefreshCw size={13} aria-hidden="true" />
                      Retry role status
                    </button>
                  </>
                ) : adminAuthorizationStatus?.member_id === selectedMember.member_id ? (
                  <>
                    <span className={`admin-status-pill ${
                      adminAuthorizationStatus.authorization_role === 'ADMIN_1' ||
                      adminAuthorizationStatus.authorization_role === 'ADMIN_2'
                        ? 'admin-status-pill-active'
                        : 'admin-status-pill-neutral'
                    }`}>
                      {adminAuthorizationStatus.authorization_role ?? 'NOT LINKED'}
                    </span>

                    <span className="admin-selected-member-status-hint">
                      Account authorization role
                    </span>

                    {adminAuthorizationStatus.authorization_role === 'ADMIN_1' ? (
                      <span className="admin-selected-member-status-hint">
                        <LockKeyhole size={12} aria-hidden="true" /> Founder / Admin #1 role is protected.
                      </span>
                    ) : !selectedRegistrationStatus.member_active ||
                      !selectedRegistrationStatus.account_linked ||
                      !adminAuthorizationStatus.account_linked ? (
                      <span className="admin-selected-member-status-hint">
                        An active Master Member with a linked online account is required for role changes.
                      </span>
                    ) : adminAuthorizationStatus.authorization_role === 'MEMBER' ? (
                      <button
                        type="button"
                        className="admin-action-btn admin-action-btn-success"
                        onClick={() => handleOpenAdminRoleChange(true)}
                        disabled={
                          adminRoleChangeBusy ||
                          adminRoleChangeTarget !== null ||
                          lifecycleTarget !== null ||
                          lifecycleBusyMemberId !== null ||
                          registrationActionBusy !== null ||
                          loadingEditMemberId !== null ||
                          isEncodingFormOpen
                        }
                        title="Promote this linked active member to Admin #2"
                      >
                        <UserCheck size={13} aria-hidden="true" />
                        Promote to Admin #2
                      </button>
                    ) : adminAuthorizationStatus.authorization_role === 'ADMIN_2' ? (
                      <button
                        type="button"
                        className="admin-action-btn admin-action-btn-danger"
                        onClick={() => handleOpenAdminRoleChange(false)}
                        disabled={
                          adminRoleChangeBusy ||
                          adminRoleChangeTarget !== null ||
                          lifecycleTarget !== null ||
                          lifecycleBusyMemberId !== null ||
                          registrationActionBusy !== null ||
                          loadingEditMemberId !== null ||
                          isEncodingFormOpen
                        }
                        title="Demote this administrator back to MEMBER"
                      >
                        <UserX size={13} aria-hidden="true" />
                        Demote to Member
                      </button>
                    ) : (
                      <span className="admin-selected-member-status-hint">
                        No eligible linked administrator role is available for this member.
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <span className="admin-status-pill admin-status-pill-neutral">NOT LOADED</span>
                    <span className="admin-selected-member-status-hint">
                      Administrator role status is not available yet.
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {adminRoleChangeTarget && (
            <div
              className="admin-role-change-confirmation"
              role="group"
              aria-labelledby="admin-role-change-title"
              aria-busy={adminRoleChangeBusy}
            >
              <div>
                <h4 id="admin-role-change-title">
                  {adminRoleChangeTarget.promoteToAdmin2
                    ? 'Promote this member to Admin #2?'
                    : 'Demote this Admin #2 to MEMBER?'}
                </h4>
                <p>
                  <strong>{adminRoleChangeTarget.memberName}</strong>
                  {' '}({adminRoleChangeTarget.memberId}) will change from{' '}
                  <strong>{adminRoleChangeTarget.previousRole}</strong> to{' '}
                  <strong>{adminRoleChangeTarget.promoteToAdmin2 ? 'ADMIN_2' : 'MEMBER'}</strong>.
                  The existing Auth account, email, password, and Master Member record will remain unchanged.
                  Only the authorization role will change.
                </p>
              </div>

              <div className="admin-role-change-actions">
                <button
                  type="button"
                  className="admin-lifecycle-cancel"
                  onClick={() => {
                    if (adminRoleChangeBusy) return;
                    setAdminRoleChangeTarget(null);
                    setAdminRoleChangeError(null);
                  }}
                  disabled={adminRoleChangeBusy}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`admin-lifecycle-confirm ${
                    adminRoleChangeTarget.promoteToAdmin2
                      ? 'admin-lifecycle-confirm-success'
                      : 'admin-lifecycle-confirm-danger'
                  }`}
                  onClick={() => void handleConfirmAdminRoleChange()}
                  disabled={adminRoleChangeBusy}
                >
                  {adminRoleChangeBusy ? (
                    <>
                      <Loader2 size={14} className="encoding-busy-icon" aria-hidden="true" />
                      Updating...
                    </>
                  ) : adminRoleChangeTarget.promoteToAdmin2 ? (
                    'Confirm Promotion'
                  ) : (
                    'Confirm Demotion'
                  )}
                </button>
              </div>
            </div>
          )}

          {adminRoleChangeError && (
            <p className="admin-registration-action-error" role="alert">
              <AlertTriangle size={15} aria-hidden="true" />
              {adminRoleChangeError}
            </p>
          )}

          {adminRoleChangeNotice && (
            <p className="admin-registration-action-notice" role="status">
              {adminRoleChangeNotice}
            </p>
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
              title={!canEditMemberRecords ? 'Admin #1 or Admin #2 only' : 'Edit this Master Member'}
              disabled={!canEditMemberRecords || loadingEditMemberId !== null || isEncodingFormOpen || lifecycleTarget !== null || lifecycleBusyMemberId !== null || registrationActionBusy !== null || adminRoleChangeTarget !== null || adminRoleChangeBusy}
            >
              {canEditMemberRecords ? (
                <PencilLine size={14} aria-hidden="true" />
              ) : (
                <LockKeyhole size={14} aria-hidden="true" />
              )}
              Edit Member
            </button>

            <button
              type="button"
              className="admin-action-btn admin-action-btn-success"
              onClick={() => void handleGenerateRegistrationCode()}
              disabled={!canGenerateRegistrationCode || registrationStatusLoading || registrationActionBusy !== null || lifecycleTarget !== null || lifecycleBusyMemberId !== null || adminRoleChangeTarget !== null || adminRoleChangeBusy}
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
                disabled={registrationStatusLoading || registrationActionBusy !== null || lifecycleTarget !== null || lifecycleBusyMemberId !== null || adminRoleChangeTarget !== null || adminRoleChangeBusy}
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
              disabled={!isAdmin1 || !selectedRegistrationStatus || registrationStatusLoading || loadingEditMemberId !== null || isEncodingFormOpen || registrationActionBusy !== null || lifecycleTarget !== null || lifecycleBusyMemberId !== null || adminRoleChangeTarget !== null || adminRoleChangeBusy}
              title={!isAdmin1 ? 'Admin #1 only' : selectedRegistrationStatus?.member_active ? 'Deactivate this Master Member' : 'Reactivate this Master Member'}
            >
              {!isAdmin1 ? (
                <LockKeyhole size={14} aria-hidden="true" />
              ) : selectedRegistrationStatus?.member_active ? (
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
        </div>,
        document.body,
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