import { useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';

const foundingDate = new Date(1990, 8, 12);

const navigationItems = [
  'Grand Skeptron',
  'Events',
  'Gallery',
  'Milestones',
  'Anniversary',
  'About',
];

function getCompletedYears(date: Date): number {
  let years = date.getFullYear() - foundingDate.getFullYear();
  const anniversaryThisYear = new Date(
    date.getFullYear(),
    foundingDate.getMonth(),
    foundingDate.getDate(),
  );

  if (date < anniversaryThisYear) {
    years -= 1;
  }

  return years;
}

function HeroSection({ onLoginClick }: { onLoginClick: () => void }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLegacyOpen, setIsLegacyOpen] = useState(false);
  const completedYears = getCompletedYears(new Date());

  return (
    <section className="relative isolate z-30 flex min-h-screen flex-col pt-24 sm:pt-28 lg:pt-32">
      <div className="hero-background" aria-hidden="true" />
      <div className="hero-background-overlay" aria-hidden="true" />
      <div className="heritage-glow heritage-glow-left" aria-hidden="true" />
      <div className="heritage-glow heritage-glow-right" aria-hidden="true" />

      <header className="navbar-shell fixed inset-x-0 top-0 z-30 px-4 pt-4 sm:px-6 sm:pt-6 lg:px-10 lg:pt-8">
        <nav className="nav-glass mx-auto flex max-w-[1600px] items-center justify-between rounded-[22px] px-4 py-3 sm:px-5 lg:px-7" aria-label="Public navigation">
          <a href="#home" className="brand-group shrink-0" aria-label="USC Alpha home">
            <img
              src="/assets/images/USC_ALpha_LOGO.jpeg"
              alt="USC Alpha official crest"
              className="h-16 w-16 object-contain sm:h-[68px] sm:w-[68px]"
            />
            <span className="brand-name">USC ALPHA</span>
          </a>

          <div className="hidden items-center gap-1 xl:flex">
            <a href="#home" className="nav-link nav-link-active">Home</a>
            <div className="relative">
              <button
                type="button"
                className="nav-link inline-flex items-center gap-1"
                aria-expanded={isLegacyOpen}
                onClick={() => setIsLegacyOpen((open) => !open)}
              >
                Our Legacy <ChevronDown size={14} strokeWidth={1.8} className={isLegacyOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
              </button>
              {isLegacyOpen && (
                <div className="legacy-menu" role="menu">
                  <a href="#history" role="menuitem" onClick={() => setIsLegacyOpen(false)}>USC Alpha History</a>
                  <a href="#akrho-history" role="menuitem" onClick={() => setIsLegacyOpen(false)}>AKRHO Cebu History</a>
                  <a href="#pioneers" role="menuitem" onClick={() => setIsLegacyOpen(false)}>Pioneers</a>
                </div>
              )}
            </div>
            {navigationItems.map((item) => (
              <a href={`#${item === 'Events' ? 'public-events' : item.toLowerCase().replace(' ', '-')}`} className="nav-link" key={item}>{item}</a>
            ))}
            <a href="#login" onClick={(clickEvent) => { clickEvent.preventDefault(); onLoginClick(); }} className="login-link">Member Login</a>
          </div>

          <button
            type="button"
            className="mobile-menu-button xl:hidden"
            aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isMenuOpen}
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? <X size={23} /> : <Menu size={23} />}
          </button>
        </nav>

        <div className={`mobile-menu xl:hidden ${isMenuOpen ? 'mobile-menu-open' : ''}`}>
          <a href="#home" className="mobile-nav-link" onClick={() => setIsMenuOpen(false)}>Home</a>
          <button type="button" className="mobile-nav-link flex w-full items-center justify-between" onClick={() => setIsLegacyOpen((open) => !open)}>
            Our Legacy <ChevronDown size={16} className={isLegacyOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
          </button>
          {isLegacyOpen && (
            <div className="mobile-submenu">
              <a href="#history" onClick={() => { setIsLegacyOpen(false); setIsMenuOpen(false); }}>USC Alpha History</a>
              <a href="#akrho-history" onClick={() => { setIsLegacyOpen(false); setIsMenuOpen(false); }}>AKRHO Cebu History</a>
              <a href="#pioneers" onClick={() => { setIsLegacyOpen(false); setIsMenuOpen(false); }}>Pioneers</a>
            </div>
          )}
          {navigationItems.map((item) => (
            <a href={`#${item === 'Events' ? 'public-events' : item.toLowerCase().replace(' ', '-')}`} className="mobile-nav-link" key={item} onClick={() => setIsMenuOpen(false)}>{item}</a>
          ))}
          <a href="#login" className="mobile-login-link" onClick={(clickEvent) => { clickEvent.preventDefault(); onLoginClick(); setIsMenuOpen(false); }}>Member Login</a>
        </div>
      </header>

      <div id="home" className="scroll-my-16 relative z-10 flex flex-1 items-center px-6 pb-14 pt-10 sm:px-10 sm:pb-16 sm:pt-12 lg:px-16 lg:pb-20 lg:pt-4">
        <div className="mx-auto w-full max-w-[1440px]">
          <div className="hero-copy max-w-4xl">
            <p className="eyebrow"><span className="eyebrow-rule" />Mother Chapter of AKRHO Cebu</p>
            <h1>USC Alpha <span>— A Digital Directory & Legacy</span></h1>
            <p className="hero-statement">Preserving the people, generations, leadership, events, memories, and history of USC Alpha from September 12, 1990 onward.</p>
            <div className="legacy-years" aria-label={`${completedYears} Years of Brotherhood, Sisterhood, Service and Legacy`}>
              <span className="legacy-years-number">{completedYears}</span>
              <span className="legacy-years-copy">Years of Brotherhood, Sisterhood,<br className="hidden sm:block" /> Service &amp; Legacy</span>
            </div>
            <div className="hero-actions">
              <a href="#legacy" className="primary-action">Explore Our Legacy <span aria-hidden="true">→</span></a>
              <a href="#login" className="secondary-action" onClick={(clickEvent) => { clickEvent.preventDefault(); onLoginClick(); }}>Member Login</a>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-between px-6 pb-6 text-[10px] uppercase tracking-[0.24em] text-white/45 sm:px-10 lg:px-16">
        <span>Est. 1990 · Cebu, Philippines</span>
        <span className="hidden sm:block">Preserving what matters</span>
      </div>
    </section>
  );
}

export default HeroSection;
