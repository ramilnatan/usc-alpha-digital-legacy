import { useEffect, useState } from 'react';
import AboutSection from '@/components/AboutSection';
import AdminLoginSection from '@/components/AdminLoginSection';
import AdminPrivateView, { AdminGateScreen } from '@/components/AdminPrivateView';
import GlobalFooter from '@/components/GlobalFooter';
import HeroSection from '@/components/HeroSection';
import LineageSection from '@/components/LineageSection';
import MilestonesSection from '@/components/MilestonesSection';
import MilestonesPreviewSection from '@/components/MilestonesPreviewSection';
import PublicGallerySection from '@/components/PublicGallerySection';
import GrandSkeptronSection from '@/components/GrandSkeptronSection';
import OurLegacySection from '@/components/OurLegacySection';
import PublicEventsSection from '@/components/PublicEventsSection';
import CertificateVerificationPage from '@/components/CertificateVerificationPage';
import MemberIdVerificationPage from '@/components/MemberIdVerificationPage';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import MemberAccessFlow from '@/components/MemberAccessFlow';
import MemberPrivateView from '@/components/MemberPrivateView';
import MemberPasswordRecoveryPage from '@/components/MemberPasswordRecoveryPage';
import WelcomeMusicExperience from '@/components/WelcomeMusicExperience';

export type AppRoute = 'public' | 'login' | 'member' | 'private' | 'certificate-verification' | 'member-id-verification' | 'password-recovery' | 'milestones' | 'lineage';

function getAppLocationFromLocation(): { route: AppRoute; memberId: string | null } {
  const query = new URLSearchParams(window.location.search);

  if (query.get('auth') === 'reset-password') {
    return { route: 'password-recovery', memberId: null };
  }

  const hashPath = window.location.hash
    .replace(/^#/, '')
    .split('?')[0];

  const segments = hashPath.split('/');
  const normalized = segments[0] ?? '';

  if (normalized.toLowerCase() === 'memberid') {
    const rawMemberId = segments.length > 1
      ? segments.slice(1).join('/')
      : '';

    let memberId: string | null = null;

    if (rawMemberId.length > 0) {
      try {
        memberId = decodeURIComponent(rawMemberId);
      } catch {
        memberId = rawMemberId;
      }
    }

    return { route: 'member-id-verification', memberId };
  }

  if (
    normalized === 'login' ||
    normalized === 'member' ||
    normalized === 'private' ||
    normalized === 'certificate-verification' ||
    normalized === 'milestones' ||
    normalized === 'lineage'
  ) {
    return { route: normalized, memberId: null };
  }

  return { route: 'public', memberId: null };
}

function PublicLandingPage({ onNavigateToLogin }: { onNavigateToLogin: () => void }) {
  return (
    <main className="min-h-screen overflow-hidden bg-usc-green text-white">
      <HeroSection onLoginClick={onNavigateToLogin} />
      <OurLegacySection />
      <GrandSkeptronSection />
      <PublicEventsSection />
      <PublicGallerySection />
      <MilestonesPreviewSection />
      <AboutSection />
      <GlobalFooter onLoginClick={onNavigateToLogin} />
    </main>
  );
}

function MilestonesExhibitionPage({
  onNavigateToLogin,
}: {
  onNavigateToLogin: () => void;
}) {
  const navigateHome = (clickEvent: React.MouseEvent<HTMLAnchorElement>) => {
    clickEvent.preventDefault();
    window.location.hash = '';
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <>
      <main className="min-h-screen bg-[#f7f7f2] text-[#083f2b]">
        <header className="sticky top-0 z-40 border-b border-[#083f2b]/10 bg-white/95 px-5 py-4 shadow-sm backdrop-blur">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
            <a
              href="#home"
              onClick={navigateHome}
              className="flex min-w-0 flex-col rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#967600] focus-visible:ring-offset-4"
              aria-label="Return to USC Alpha homepage"
            >
              <span className="font-['Playfair_Display',serif] text-lg font-semibold sm:text-xl">
                USC Alpha
              </span>
              <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#967600]">
                A Digital Legacy
              </span>
            </a>

            <div className="flex shrink-0 items-center gap-3">
              <a
                href="#home"
                onClick={navigateHome}
                className="text-xs font-semibold text-[#083f2b]/75 transition-colors hover:text-[#967600] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#967600] focus-visible:ring-offset-4 sm:text-sm"
              >
                <span aria-hidden="true">← </span>
                Back to USC Alpha
              </a>

              <button
                type="button"
                onClick={onNavigateToLogin}
                className="rounded-full border border-[#083f2b]/15 bg-[#083f2b] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#12563d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#967600] focus-visible:ring-offset-4 sm:text-sm"
              >
                Member Login
              </button>
            </div>
          </div>
        </header>

        <MilestonesSection />
      </main>

      <GlobalFooter onLoginClick={onNavigateToLogin} />
    </>
  );
}
function LineageExhibitionPage({
  onNavigateToLogin,
}: {
  onNavigateToLogin: () => void;
}) {
  const navigateHome = (clickEvent: React.MouseEvent<HTMLAnchorElement>) => {
    clickEvent.preventDefault();
    window.location.hash = '';
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <>
      <main className="min-h-screen bg-[#f7f7f2] text-[#083f2b]">
        <header className="sticky top-0 z-40 border-b border-[#083f2b]/10 bg-white/95 px-5 py-4 shadow-sm backdrop-blur">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
            <a
              href="#home"
              onClick={navigateHome}
              className="flex min-w-0 flex-col rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500] focus-visible:ring-offset-4"
              aria-label="Return to USC Alpha homepage"
            >
              <span className="font-['Playfair_Display',serif] text-lg font-semibold sm:text-xl">
                USC Alpha
              </span>
              <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#083f2b]/65">
                A Digital Legacy
              </span>
            </a>

            <div className="flex shrink-0 items-center gap-3">
              <a
                href="#home"
                onClick={navigateHome}
                className="text-xs font-semibold text-[#083f2b]/75 transition-colors hover:text-[#083f2b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500] focus-visible:ring-offset-4 sm:text-sm"
              >
                Back to USC Alpha
              </a>

              <button
                type="button"
                onClick={onNavigateToLogin}
                className="rounded-full border border-[#083f2b] bg-[#083f2b] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#12563d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500] focus-visible:ring-offset-4 sm:text-sm"
              >
                Member Login
              </button>
            </div>
          </div>
        </header>

        <LineageSection />
      </main>

      <GlobalFooter onLoginClick={onNavigateToLogin} />
    </>
  );
}

function AdminArea() {
  const { status, role, errorMessage, signIn, signOut, retryAuthorization } = useAdminAuth();
  const navigateToSite = () => {
    window.location.hash = '';
  };

  switch (status) {
    case 'restoring-session':
    case 'checking-authorization':
      return <AdminGateScreen kind="loading" onBackToSite={navigateToSite} />;
    case 'authorized':
      return <AdminPrivateView onSignOut={signOut} isAuthorizedAdmin role={role} />;
    case 'not-authorized':
      return <AdminGateScreen kind="denied" onBackToSite={navigateToSite} />;
    case 'session-error':
      return (
        <AdminGateScreen
          kind="error"
          errorMessage={errorMessage}
          onRetry={retryAuthorization}
          onBackToSite={navigateToSite}
        />
      );
    case 'signed-out':
      return (
        <AdminLoginSection onSignIn={signIn} onBackToSite={navigateToSite} initialError={errorMessage} />
      );
  }
}

function App() {
  const [location, setLocation] = useState(() => getAppLocationFromLocation());
  const { route, memberId } = location;

  useEffect(() => {
    const handleLocationChange = () => setLocation(getAppLocationFromLocation());

    window.addEventListener('hashchange', handleLocationChange);
    window.addEventListener('popstate', handleLocationChange);

    return () => {
      window.removeEventListener('hashchange', handleLocationChange);
      window.removeEventListener('popstate', handleLocationChange);
    };
  }, []);

  if (route === 'password-recovery') {
    return <MemberPasswordRecoveryPage />;
  }

  if (route === 'private') {
    return <AdminArea />;
  }

  if (route === 'certificate-verification') {
    return <CertificateVerificationPage />;
  }

  if (route === 'member-id-verification') {
    return (
      <MemberIdVerificationPage
        key={memberId ?? 'manual'}
        memberId={memberId}
      />
    );
  }

  if (route === 'member') {
    return <MemberPrivateView />;
  }

  if (route === 'lineage') {
    return (
      <LineageExhibitionPage
        onNavigateToLogin={() => { window.location.hash = 'login'; }}
      />
    );
  }
  if (route === 'milestones') {
    return (
      <MilestonesExhibitionPage
        onNavigateToLogin={() => { window.location.hash = 'login'; }}
      />
    );
  }

  if (route === 'public' || route === 'login') {
    return (
      <>
        <PublicLandingPage onNavigateToLogin={() => { window.location.hash = 'login'; }} />
        <WelcomeMusicExperience />
        {route === 'login' && <MemberAccessFlow />}
      </>
    );
  }

  return <PublicLandingPage onNavigateToLogin={() => { window.location.hash = 'login'; }} />;
}

export default App;
