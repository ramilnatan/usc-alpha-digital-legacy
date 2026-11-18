import {
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import CommunityPage from '@/components/CommunityPage';
import { useMemberAuth } from '@/hooks/useMemberAuth';

type MemberGateKind = 'loading' | 'signed-out' | 'denied' | 'error';

interface MemberGateScreenProps {
  kind: MemberGateKind;
  errorMessage?: string | null;
  onRetry?: () => void;
  onMemberLogin: () => void;
  onBackToSite: () => void;
}

function MemberGateScreen({
  kind,
  errorMessage,
  onRetry,
  onMemberLogin,
  onBackToSite,
}: MemberGateScreenProps) {
  if (kind === 'loading') {
    return (
      <section
        className="admin-gate-section"
        role="status"
        aria-live="polite"
      >
        <div className="admin-gate-card">
          <Loader2
            className="admin-gate-spinner"
            size={26}
            strokeWidth={2}
          />
          <p className="admin-gate-title">
            Verifying your membership...
          </p>
          <p className="admin-gate-copy">
            Please wait while we securely verify your USC Alpha access.
          </p>
        </div>
      </section>
    );
  }

  const title =
    kind === 'signed-out'
      ? 'Member Login Required'
      : kind === 'denied'
        ? 'Membership Not Verified'
        : 'Membership Verification Unavailable';

  const description =
    kind === 'signed-out'
      ? errorMessage ?? 'Please sign in with your registered USC Alpha member account to access the private community.'
      : kind === 'denied'
        ? 'This account is not linked to an active USC Alpha membership. Please contact a chapter administrator.'
        : errorMessage ??
          'We could not verify your membership right now. For safety, access remains locked.';

  return (
    <section
      className="admin-gate-section"
      role={kind === 'signed-out' ? 'region' : 'alert'}
    >
      <div className="admin-gate-card">
        <ShieldAlert
          size={26}
          strokeWidth={1.6}
          className="admin-gate-icon-red"
        />

        <p className="admin-gate-title">{title}</p>

        <p className="admin-gate-copy">{description}</p>

        <div className="admin-gate-buttons">
          {kind === 'error' && onRetry && (
            <button
              className="admin-gate-retry"
              type="button"
              onClick={onRetry}
            >
              <RefreshCw size={14} strokeWidth={1.8} />
              Try Again
            </button>
          )}

          <button
            className="admin-gate-retry"
            type="button"
            onClick={onMemberLogin}
          >
            Member Login
          </button>

          <button
            className="admin-gate-back"
            type="button"
            onClick={onBackToSite}
          >
            Back to public site
          </button>
        </div>
      </div>
    </section>
  );
}

function MemberPrivateView() {
  const {
    status,
    errorMessage,
    signOut,
    retryAuthorization,
  } = useMemberAuth();

  const handleSignOut = async (): Promise<void> => {
    const signedOut = await signOut();
    if (signedOut) window.location.hash = '';
  };

  const handleMemberLogin = async (): Promise<void> => {
    const signedOut = await signOut();
    if (signedOut) window.location.hash = 'login';
  };

  const handleBackToSite = (): void => {
    window.location.hash = '';
  };

  if (
    status === 'restoring-session' ||
    status === 'checking-membership'
  ) {
    return (
      <MemberGateScreen
        kind="loading"
        onMemberLogin={handleMemberLogin}
        onBackToSite={handleBackToSite}
      />
    );
  }

  if (status === 'authorized') {
    return (
      <CommunityPage
        onSignOut={handleSignOut}
        isAuthorizedAdmin={false}
        homeHref="#member"
      />
    );
  }

  if (status === 'not-member') {
    return (
      <MemberGateScreen
        kind="denied"
        onMemberLogin={handleMemberLogin}
        onBackToSite={handleBackToSite}
      />
    );
  }

  if (status === 'session-error') {
    return (
      <MemberGateScreen
        kind="error"
        errorMessage={errorMessage}
        onRetry={retryAuthorization}
        onMemberLogin={handleMemberLogin}
        onBackToSite={handleBackToSite}
      />
    );
  }

  return (
    <MemberGateScreen
      kind="signed-out"
      onMemberLogin={handleMemberLogin}
      onBackToSite={handleBackToSite}
    />
  );
}

export default MemberPrivateView;