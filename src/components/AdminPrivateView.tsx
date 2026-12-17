import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import CommunityPage from '@/components/CommunityPage';
import AdminDashboardPage from '@/components/AdminDashboardPage';
import type { AdminRole } from '@/hooks/useAdminAuth';

type AdminAreaRoute = 'community' | 'dashboard';

function getAdminAreaRouteFromHash(): AdminAreaRoute {
  return window.location.hash.startsWith('#private/dashboard') ? 'dashboard' : 'community';
}


interface AdminPrivateViewProps {
  onSignOut: () => Promise<void>;
  isAuthorizedAdmin: boolean;
  role: AdminRole | null;
}

function AdminPrivateView({ onSignOut, isAuthorizedAdmin, role }: AdminPrivateViewProps) {
  const [adminRoute, setAdminRoute] = useState<AdminAreaRoute>(getAdminAreaRouteFromHash);

  useEffect(() => {
    const handleHashChange = () => setAdminRoute(getAdminAreaRouteFromHash());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  if (adminRoute === 'dashboard') {
    return (
      <AdminDashboardPage
        onSignOut={onSignOut}
        role={role}
        onBackToCommunity={() => {
          window.location.hash = '#private';
        }}
      />
    );
  }

  return (
    <CommunityPage
      onSignOut={onSignOut}
      isAuthorizedAdmin={isAuthorizedAdmin}
      adminRole={role}
      onOpenAdminDashboard={() => {
        window.location.hash = '#private/dashboard';
      }}
    />
  );
}

interface AdminGateScreenProps {
  kind: 'loading' | 'denied' | 'error';
  errorMessage?: string | null;
  onRetry?: () => void;
  onBackToSite: () => void;
}

export function AdminGateScreen({ kind, errorMessage, onRetry, onBackToSite }: AdminGateScreenProps) {
  if (kind === 'loading') {
    return (
      <section className="admin-gate-section" role="status" aria-live="polite">
        <div className="admin-gate-card">
          <Loader2 className="admin-gate-spinner" size={26} strokeWidth={2} />
          <p className="admin-gate-title">Verifying your authorization&hellip;</p>
          <p className="admin-gate-copy">This will only take a moment.</p>
        </div>
      </section>
    );
  }

  if (kind === 'denied') {
    return (
      <section className="admin-gate-section" role="alert">
        <div className="admin-gate-card">
          <ShieldAlert size={26} strokeWidth={1.6} className="admin-gate-icon-red" />
          <p className="admin-gate-title">Access denied</p>
          <p className="admin-gate-copy">
            This signed-in account is not authorized for the Private View. If you believe this is a
            mistake, contact the chapter administrator.
          </p>
          <button className="admin-gate-back" type="button" onClick={onBackToSite}>
            &larr; Back to public site
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="admin-gate-section" role="alert">
      <div className="admin-gate-card">
        <ShieldAlert size={26} strokeWidth={1.6} className="admin-gate-icon-red" />
        <p className="admin-gate-title">Verification unavailable</p>
        <p className="admin-gate-copy">
          {errorMessage ?? 'We could not verify your authorization right now. For safety, access stays locked.'}
        </p>
        <div className="admin-gate-buttons">
          {onRetry && (
            <button className="admin-gate-retry" type="button" onClick={onRetry}>
              <RefreshCw size={14} strokeWidth={1.8} /> Try Again
            </button>
          )}
          <button className="admin-gate-back" type="button" onClick={onBackToSite}>
            Back to public site
          </button>
        </div>
      </div>
    </section>
  );
}

export default AdminPrivateView;
