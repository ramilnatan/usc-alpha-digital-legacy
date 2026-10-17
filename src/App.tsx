import AboutSection from '@/components/AboutSection';
import EventsSection from '@/components/EventsSection';
import GlobalFooter from '@/components/GlobalFooter';
import HeroSection from '@/components/HeroSection';
import MilestonesSection from '@/components/MilestonesSection';
import PublicGallerySection from '@/components/PublicGallerySection';
import GrandSkeptronSection from '@/components/GrandSkeptronSection';
import OurLegacySection from '@/components/OurLegacySection';

function App() {
  return (
    <main className="min-h-screen overflow-hidden bg-usc-green text-white">
      <HeroSection />

      <OurLegacySection />
      <GrandSkeptronSection />
      <EventsSection />
      <PublicGallerySection />
      <MilestonesSection />
      <AboutSection />
      <GlobalFooter />
    </main>
  );
}

export default App;
