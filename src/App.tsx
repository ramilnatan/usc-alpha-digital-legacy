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

export type AppRoute = 'public' | 'login' | 'private' | 'certificate-verification';

function getRouteFromHash(hash: string): AppRoute {
  const normalized = hash.replace(/^#/, '').split('?')[0].split('/')[0];
  if (normalized === 'login' || normalized === 'private' || normalized === 'certificate-verification') return normalized;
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
  const { status, errorMessage, signIn, signOut, retryAuthorization } = useAdminAuth();
  const navigateToSite = () => {
    window.location.hash = '';
  };

  switch (status) {
    case 'restoring-session':
    case 'checking-authorization':
      return <AdminGateScreen kind="loading" onBackToSite={navigateToSite} />;
    case 'authorized':
      return <AdminPrivateView onSignOut={signOut} isAuthorizedAdmin />;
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
  const [route, setRoute] = useState<AppRoute>(() => getRouteFromHash(window.location.hash));

  useEffect(() => {
    const handleHashChange = () => setRoute(getRouteFromHash(window.location.hash));
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  if (route === 'private') {
    return <AdminArea />;
  }

  if (route === 'certificate-verification') {
    return <CertificateVerificationPage />;
  }

  if (route === 'login') {
    return (
      <main className="min-h-screen overflow-hidden bg-usc-green text-white">
        <AdminArea />
      </main>
    );
  }

  return <PublicLandingPage onNavigateToLogin={() => { window.location.hash = 'login'; }} />;
}

export default App;
