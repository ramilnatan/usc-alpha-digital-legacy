import { useState } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import MemberNavbar from '@/components/MemberNavbar';
import MemberProfileSection from '@/components/MemberProfileSection';
import MemberBylawsPage from '@/components/MemberBylawsPage';
import type { AdminRole } from '@/hooks/useAdminAuth';
import MemberHeroSection from '@/components/MemberHeroSection';
import MemberGallerySection from '@/components/MemberGallerySection';
import ResidenceSection from '@/components/ResidenceSection';
import AlumniSection from '@/components/AlumniSection';
import FounderPioneersSection from '@/components/FounderPioneersSection';
import PrivateGrandSkeptronSection from '@/components/PrivateGrandSkeptronSection';
import { SHOW_PRIVATE_GRAND_SKEPTRON } from '@/lib/featureFlags';
import EventsSection from '@/components/EventsSection';
import MemberDirectorySection from '@/components/MemberDirectorySection';
import DigitalYearbookSection from '@/components/DigitalYearbookSection';
import CertificateSection from '@/components/CertificateSection';

interface CommunityPageProps {
  onSignOut: () => Promise<void>;
  onOpenAdminDashboard?: () => void;
  homeHref?: string;
  isAuthorizedAdmin: boolean;
  adminRole?: AdminRole | null;
}

/**
 * The ordinary member experience. Administrators may preview this page through
 * the toggle; the preview changes nothing about their actual role.
 */
function CommunityPage({ onSignOut, onOpenAdminDashboard, isAuthorizedAdmin, homeHref = '#private', adminRole }: CommunityPageProps) {
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [activeView, setActiveView] = useState<'community' | 'profile' | 'bylaws'>('community');
  const [eventsRefreshToken, setEventsRefreshToken] = useState(0);

  return (
    <section className="admin-view-section" aria-labelledby="admin-view-title">
      <MemberNavbar
        onSignOut={onSignOut}
        isAuthorizedAdmin={isAuthorizedAdmin && !isPreviewing}
        homeHref={homeHref}
        onOpenMyProfile={() => setActiveView('profile')}
        onOpenBylaws={() => setActiveView('bylaws')}
        onNavigateHome={() => setActiveView('community')}
      />

      {activeView === 'profile' ? (
        <MemberProfileSection onBack={() => setActiveView('community')} />
      ) : activeView === 'bylaws' ? (
        <MemberBylawsPage
          onBack={() => setActiveView('community')}
          canManage={Boolean(adminRole && !isPreviewing)}
        />
      ) : (
        <>

      {isAuthorizedAdmin && !isPreviewing && (
        <header className="admin-view-header">
          <div>
            <p className="admin-view-kicker">Private View &middot; Authorized Only</p>
            <p id="admin-view-title" className="admin-view-heading">USC Alpha &mdash; Community</p>
          </div>
          <div className="admin-view-actions">
            <button
              type="button"
              className="admin-view-secondary"
              onClick={() => setIsPreviewing(true)}
              title="UI preview only — your role and permissions are unchanged"
            >
              <Eye size={14} strokeWidth={1.8} aria-hidden="true" />
              Preview as Member
            </button>
            <button className="admin-view-secondary" type="button" onClick={onOpenAdminDashboard}>
              Admin Dashboard
            </button>
          </div>
        </header>
      )}

      {isPreviewing && (
        <button
          type="button"
          className="member-preview-exit"
          onClick={() => setIsPreviewing(false)}
          title="Exit preview and return to your administrator view"
        >
          <EyeOff size={14} strokeWidth={1.8} aria-hidden="true" />
          Exit Member Preview
        </button>
      )}

      <MemberHeroSection />

      <FounderPioneersSection />

      {SHOW_PRIVATE_GRAND_SKEPTRON && <PrivateGrandSkeptronSection />}

      <ResidenceSection />

      <AlumniSection />

      <EventsSection refreshToken={eventsRefreshToken} />

      <MemberGallerySection
        canManage={Boolean(isAuthorizedAdmin && adminRole && !isPreviewing)}
        onEventTitleChanged={() =>
          setEventsRefreshToken((current) => current + 1)
        }
      />

      <DigitalYearbookSection />

      <CertificateSection />

      <MemberDirectorySection />

      {isAuthorizedAdmin && !isPreviewing && (
        <p className="directory-note community-admin-note">
          <ShieldCheck size={14} strokeWidth={1.8} aria-hidden="true" />
          You are viewing the Community page with administrative tools available. Use the toggle above
          to preview the exact ordinary member experience — administrative panels are never part of
          this page.
        </p>
      )}
        </>
      )}
    </section>
  );
}

export default CommunityPage;
