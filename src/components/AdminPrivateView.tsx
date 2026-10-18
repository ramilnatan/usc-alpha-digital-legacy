import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import MemberHeroSection from '@/components/MemberHeroSection';
import MemberNavbar from '@/components/MemberNavbar';
import FounderPioneersSection from '@/components/FounderPioneersSection';
import PrivateGrandSkeptronSection from '@/components/PrivateGrandSkeptronSection';

interface AdminPrivateViewProps {
  onSignOut: () => Promise<void>;
  onBackToSite: () => void;
  isAuthorizedAdmin: boolean;
}

function AdminPrivateView({ onSignOut, onBackToSite, isAuthorizedAdmin }: AdminPrivateViewProps) {
  return (
    <section className="admin-view-section" aria-labelledby="admin-view-title">
      <MemberNavbar onSignOut={onSignOut} isAuthorizedAdmin={isAuthorizedAdmin} />
      <header className="admin-view-header">
        <div>
          <p className="admin-view-kicker">Private View &middot; Authorized Only</p>
          <p id="admin-view-title" className="admin-view-heading">USC Alpha &mdash; Admin #1</p>
        </div>
        <div className="admin-view-actions">
          <button className="admin-view-secondary" type="button" onClick={onBackToSite}>
            Public Site
          </button>
        </div>
      </header>

      <MemberHeroSection />

      <FounderPioneersSection />

      <PrivateGrandSkeptronSection />

      <div className="admin-view-body">
        <p className="admin-view-empty-title">Administrative modules coming soon</p>
        <p className="admin-view-empty-copy">
          The Master Member List and other administrative tools will appear here in a future update.
        </p>
      </div>
    </section>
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
