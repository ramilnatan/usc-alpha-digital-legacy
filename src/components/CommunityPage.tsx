import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import MemberNavbar from '@/components/MemberNavbar';
import MemberHeroSection from '@/components/MemberHeroSection';
import FounderPioneersSection from '@/components/FounderPioneersSection';
import PrivateGrandSkeptronSection from '@/components/PrivateGrandSkeptronSection';
import MemberDirectorySection from '@/components/MemberDirectorySection';

interface CommunityPageProps {
  onSignOut: () => Promise<void>;
  onOpenAdminDashboard: () => void;
  isAuthorizedAdmin: boolean;
}

/**
 * The ordinary member experience. Administrators may preview this page through
 * the toggle; the preview changes nothing about their actual role.
 */
function CommunityPage({ onSignOut, onOpenAdminDashboard, isAuthorizedAdmin }: CommunityPageProps) {
  const [isPreviewing, setIsPreviewing] = useState(false);
  const showAdminToggle = isAuthorizedAdmin && !isPreviewing;

  return (
    <section className="admin-view-section" aria-labelledby="admin-view-title">
      <MemberNavbar onSignOut={onSignOut} isAuthorizedAdmin={isAuthorizedAdmin && !isPreviewing} />

      <header className="admin-view-header">
        <div>
          <p className="admin-view-kicker">Private View &middot; Authorized Only</p>
          <p id="admin-view-title" className="admin-view-heading">USC Alpha &mdash; Community</p>
        </div>
        <div className="admin-view-actions">
          {isAuthorizedAdmin && (
            <button
              type="button"
              className={showAdminToggle ? 'admin-view-secondary' : 'admin-view-secondary admin-preview-active'}
              onClick={() => setIsPreviewing((previewing) => !previewing)}
              title="UI preview only — your role and permissions are unchanged"
            >
              {isPreviewing ? <EyeOff size={14} strokeWidth={1.8} aria-hidden="true" /> : <Eye size={14} strokeWidth={1.8} aria-hidden="true" />}
              {isPreviewing ? 'Exit Member Preview' : 'Preview as Member'}
            </button>
          )}
          <button className="admin-view-secondary" type="button" onClick={onOpenAdminDashboard}>
            Admin Dashboard
          </button>
        </div>
      </header>

      <MemberHeroSection />

      <FounderPioneersSection />

      <PrivateGrandSkeptronSection />

      <MemberDirectorySection />

      {isAuthorizedAdmin && !isPreviewing && (
        <p className="directory-note community-admin-note">
          You are viewing the Community page with administrative tools available. Use the toggle above
          to preview the exact ordinary member experience — administrative panels are never part of
          this page.
        </p>
      )}
    </section>
  );
}

export default CommunityPage;
