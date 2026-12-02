import { useEffect, useState } from 'react';
import AboutSection from '@/components/AboutSection';
import AdminLoginSection from '@/components/AdminLoginSection';
import AdminPrivateView, { AdminGateScreen } from '@/components/AdminPrivateView';
import GlobalFooter from '@/components/GlobalFooter';
import HeroSection from '@/components/HeroSection';
import MilestonesSection from '@/components/MilestonesSection';
import PublicGallerySection from '@/components/PublicGallerySection';
import GrandSkeptronSection from '@/components/GrandSkeptronSection';
import OurLegacySection from '@/components/OurLegacySection';
import PublicEventsSection from '@/components/PublicEventsSection';
import CertificateVerificationPage from '@/components/CertificateVerificationPage';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import MemberAccessFlow from '@/components/MemberAccessFlow';
import MemberPrivateView from '@/components/MemberPrivateView';
import MemberPasswordRecoveryPage from '@/components/MemberPasswordRecoveryPage';
import WelcomeMusicExperience from '@/components/WelcomeMusicExperience';

export type AppRoute = 'public' | 'login' | 'member' | 'private' | 'certificate-verification' | 'password-recovery';

function getRouteFromLocation(): AppRoute {
  const query = new URLSearchParams(window.location.search);

  if (query.get('auth') === 'reset-password') {
    return 'password-recovery';
  }

  const normalized = window.location.hash
    .replace(/^#/, '')
    .split('?')[0]
    .split('/')[0];

  if (
    normalized === 'login' ||
    normalized === 'member' ||
    normalized === 'private' ||
    normalized === 'certificate-verification'
  ) {
    return normalized;
  }

  return 'public';
}

function PublicLandingPage({ onNavigateToLogin }: { onNavigateToLogin: () => void }) {
  return (
    <main className="min-h-screen overflow-hidden bg-usc-green text-white">
      <HeroSection onLoginClick={onNavigateToLogin} />
      <OurLegacySection />
      <GrandSkeptronSection />
      <PublicEventsSection />
      <PublicGallerySection />
      <MilestonesSection />
      <AboutSection />
      <GlobalFooter onLoginClick={onNavigateToLogin} />
    </main>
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
  const [route, setRoute] = useState<AppRoute>(() => getRouteFromLocation());

  useEffect(() => {
    const handleLocationChange = () => setRoute(getRouteFromLocation());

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

  if (route === 'member') {
    return <MemberPrivateView />;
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
