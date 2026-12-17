import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ChevronDown, LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import { SHOW_PRIVATE_GRAND_SKEPTRON } from '@/lib/featureFlags';
import { scrollToEvents } from '@/lib/scrollToEvents';
import { scrollToAlumni } from '@/lib/scrollToAlumni';
import { scrollToGallery } from '@/lib/scrollToGallery';
import { scrollToResidence } from '@/lib/scrollToResidence';
import { scrollToLegacySection } from '@/lib/scrollToLegacy';
import { scrollToMemberDirectory } from '@/lib/scrollToMemberDirectory';
import { scrollToPrivateGrandSkeptron } from '@/lib/scrollToPrivateGrandSkeptron';
import { scrollToDigitalYearbook } from '@/lib/scrollToDigitalYearbook';
import { scrollToCertificate } from '@/lib/scrollToCertificate';

interface MemberNavbarProps {
  onSignOut: () => Promise<void>;
  isAuthorizedAdmin: boolean;
  onOpenAdminDashboard?: () => void;
  homeHref?: string;
  onOpenMyProfile?: () => void;
  onOpenBylaws?: () => void;
  onNavigateHome?: () => void;
}

function CommunityDirectoryLink({ mobile = false, onNavigate }: { mobile?: boolean; onNavigate: () => void }) {
  return (
    <button
      type="button"
      className={mobile ? 'mobile-nav-link' : 'member-nav-link'}
      onClick={onNavigate}
    >
      Member Directory
    </button>
  );
}

function ProfileLink({ mobile = false, onNavigate }: { mobile?: boolean; onNavigate: () => void }) {
  return (
    <button
      type="button"
      className={mobile ? 'mobile-nav-link' : 'member-nav-link'}
      onClick={onNavigate}
    >
      My Profile
    </button>
  );
}

function MemberNavbar({ onSignOut, isAuthorizedAdmin, onOpenAdminDashboard, homeHref = '#private', onOpenMyProfile, onNavigateHome, onOpenBylaws }: MemberNavbarProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isCommunityOpen, setIsCommunityOpen] = useState(false);
  const communityRef = useRef<HTMLDivElement | null>(null);

  const handleOpenMyProfile = () => {
    setIsMenuOpen(false);
    setIsCommunityOpen(false);
    onOpenMyProfile?.();
  };

  const handleOpenBylaws = () => {
    setIsMenuOpen(false);
    setIsCommunityOpen(false);
    onOpenBylaws?.();
  };

  const handleHomeNavigation = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!onNavigateHome) return;

    event.preventDefault();
    setIsMenuOpen(false);
    setIsCommunityOpen(false);
    onNavigateHome();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 1280px)');
    const handleBreakpointChange = () => {
      setIsMenuOpen(false);
      setIsCommunityOpen(false);
    };
    mediaQuery.addEventListener('change', handleBreakpointChange);
    return () => mediaQuery.removeEventListener('change', handleBreakpointChange);
  }, []);

  useEffect(() => {
    if (!isCommunityOpen) return;
    const handlePointerDown = (pointerEvent: PointerEvent) => {
      if (communityRef.current && !communityRef.current.contains(pointerEvent.target as Node)) {
        setIsCommunityOpen(false);
      }
    };
    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === 'Escape') setIsCommunityOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCommunityOpen]);

  return (
    <div className="member-nav-shell">
      <nav className="nav-glass mx-auto flex max-w-[1600px] items-center justify-between rounded-[22px] px-4 py-3 sm:px-5 lg:px-7" aria-label="Private member navigation">
        <a href={homeHref} onClick={handleHomeNavigation} className="brand-group shrink-0" aria-label="USC Alpha private member home">
          <img
            src="/assets/images/USC_ALpha_LOGO.jpeg"
            alt="USC Alpha official crest"
            className="h-16 w-16 object-contain sm:h-[68px] sm:w-[68px]"
          />
          <span className="member-brand-text">
            <span className="brand-name">USC ALPHA</span>
            <span className="member-brand-tagline">A Digital Legacy</span>
          </span>
        </a>

        <div className="hidden items-center gap-1 xl:flex">
          <a href={homeHref} onClick={handleHomeNavigation} className="member-nav-link member-nav-link-active" aria-current="page">Home</a>
          <button
            type="button"
            className="member-nav-link"
            onClick={scrollToLegacySection}
          >
            Our Legacy
          </button>
          {SHOW_PRIVATE_GRAND_SKEPTRON && (
            <button
              type="button"
              className="member-nav-link"
              onClick={scrollToPrivateGrandSkeptron}
            >
              Grand Skeptron
            </button>
          )}
          <button type="button" className="member-nav-link" onClick={scrollToEvents}>Events</button>
          <button type="button" className="member-nav-link" onClick={scrollToGallery}>Gallery</button>
          <div className="relative" ref={communityRef}>
            <button
              type="button"
              className="member-nav-link inline-flex items-center gap-1"
              aria-expanded={isCommunityOpen}
              onClick={() => setIsCommunityOpen((open) => !open)}
            >
              Community <ChevronDown size={14} strokeWidth={1.8} className={isCommunityOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
            </button>
            {isCommunityOpen && (
              <div className="legacy-menu" role="menu">
                <CommunityDirectoryLink
                  onNavigate={() => {
                    setIsCommunityOpen(false);
                    scrollToMemberDirectory();
                  }}
                />
                <button
                  type="button"
                  role="menuitem"
                  className="member-nav-link block w-full rounded-[9px] px-[11px] py-[10px] text-left text-[13px]"
                  onClick={() => {
                    setIsCommunityOpen(false);
                    scrollToResidence();
                  }}
                >
                  USC Alpha Residents
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="member-nav-link block w-full rounded-[9px] px-[11px] py-[10px] text-left text-[13px]"
                  onClick={() => {
                    setIsCommunityOpen(false);
                    scrollToAlumni();
                  }}
                >
                  USC Alpha Alumni
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="member-nav-link-disabled block w-full rounded-[9px] px-[11px] py-[10px] text-left text-[13px]"
                  aria-disabled="true"
                  title="Coming soon"
                >
                  Announcements
                  <span className="sr-only"> (coming soon)</span>
                </button>
              </div>
            )}
          </div>
          <button type="button" className="member-nav-link" onClick={scrollToDigitalYearbook}>Digital Yearbook</button>
          <button type="button" className="member-nav-link" onClick={scrollToCertificate}>Certificate</button>
          <button type="button" className="member-nav-link" onClick={handleOpenBylaws}>By-Laws</button>
          <ProfileLink onNavigate={handleOpenMyProfile} />
          {isAuthorizedAdmin && onOpenAdminDashboard && (
            <button type="button" className="member-nav-admin" onClick={onOpenAdminDashboard}>
              <LayoutDashboard size={14} strokeWidth={1.8} /> Admin Dashboard
            </button>
          )}
          <button type="button" className="member-nav-logout" onClick={() => void onSignOut()}>
            <LogOut size={14} strokeWidth={1.8} /> Logout
          </button>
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

      <div className={`mobile-menu xl:hidden member-mobile-menu ${isMenuOpen ? 'member-mobile-menu-open mobile-menu-open' : ''}`}>
        <a href={homeHref} className="mobile-nav-link" aria-current="page" onClick={handleHomeNavigation}>Home</a>
        <button
          type="button"
          className="mobile-nav-link"
          onClick={() => {
            setIsMenuOpen(false);
            scrollToLegacySection();
          }}
        >
          Our Legacy
        </button>
        {SHOW_PRIVATE_GRAND_SKEPTRON && (
          <button
            type="button"
            className="mobile-nav-link"
            onClick={() => {
              setIsMenuOpen(false);
              scrollToPrivateGrandSkeptron();
            }}
          >
            Grand Skeptron
          </button>
        )}
        <button
          type="button"
          className="mobile-nav-link"
          onClick={() => {
            setIsMenuOpen(false);
            scrollToEvents();
          }}
        >
          Events
        </button>
        <button
          type="button"
          className="mobile-nav-link"
          onClick={() => {
            setIsMenuOpen(false);
            scrollToGallery();
          }}
        >
          Gallery
        </button>
        <button
          type="button"
          className="mobile-nav-link flex w-full items-center justify-between"
          onClick={() => setIsCommunityOpen((open) => !open)}
        >
          Community <ChevronDown size={16} className={isCommunityOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
        </button>
        {isCommunityOpen && (
          <div className="mobile-submenu">
            <CommunityDirectoryLink
              mobile
              onNavigate={() => {
                setIsMenuOpen(false);
                setIsCommunityOpen(false);
                scrollToMemberDirectory();
              }}
            />
            <button
              type="button"
              className="mobile-nav-link w-full text-left"
              onClick={() => {
                setIsMenuOpen(false);
                setIsCommunityOpen(false);
                scrollToResidence();
              }}
            >
              USC Alpha Residents
            </button>
            <button
              type="button"
              className="mobile-nav-link w-full text-left"
              onClick={() => {
                setIsMenuOpen(false);
                setIsCommunityOpen(false);
                scrollToAlumni();
              }}
            >
              USC Alpha Alumni
            </button>
            <button
              type="button"
              className="mobile-nav-link w-full text-left"
              aria-disabled="true"
              title="Coming soon"
            >
              Announcements
              <span className="sr-only"> (coming soon)</span>
            </button>
          </div>
        )}
        <button
          type="button"
          className="mobile-nav-link"
          onClick={() => {
            setIsMenuOpen(false);
            scrollToDigitalYearbook();
          }}
        >
          Digital Yearbook
        </button>
        <button
          type="button"
          className="mobile-nav-link"
          onClick={() => {
            setIsMenuOpen(false);
            scrollToCertificate();
          }}
        >
          Certificate
        </button>
        <button type="button" className="mobile-nav-link" onClick={handleOpenBylaws}>By-Laws</button>
        <ProfileLink mobile onNavigate={handleOpenMyProfile} />
        <div className="member-mobile-actions">
          {isAuthorizedAdmin && onOpenAdminDashboard && (
            <button
              type="button"
              className="member-mobile-admin"
              onClick={() => {
                setIsMenuOpen(false);
                onOpenAdminDashboard();
              }}
            >
              <LayoutDashboard size={15} strokeWidth={1.8} /> Admin Dashboard
            </button>
          )}
          <button
            type="button"
            className="member-mobile-logout"
            onClick={() => {
              setIsMenuOpen(false);
              void onSignOut();
            }}
          >
            <LogOut size={15} strokeWidth={1.8} /> Logout
          </button>
        </div>
      </div>
    </div>
  );
}

export default MemberNavbar;
