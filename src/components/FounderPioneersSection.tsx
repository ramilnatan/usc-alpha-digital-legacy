import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ImageIcon, Quote } from 'lucide-react';
import { founderProfile, pioneerProfiles, type ProfileContent } from '@/data/founderPioneers';

type ProfileLayoutProps = {
  profile: ProfileContent;
  variant: 'founder' | 'pioneer';
};

function getRevealStyle(delay: number, isVisible: boolean, reducedMotion: boolean): CSSProperties | undefined {
  if (!isVisible || reducedMotion) {
    return undefined;
  }

  return {
    animation: 'hero-in 620ms cubic-bezier(.2,.8,.2,1) both',
    animationDelay: `${delay}ms`,
    willChange: 'opacity, transform',
  };
}

function ProfilePortrait({ profile, large }: { profile: ProfileContent; large: boolean }) {
  return (
    <figure className={`profile-portrait ${large ? 'profile-portrait-large' : ''}`}>
      {profile.portraitPath ? (
        <img src={profile.portraitPath} alt={profile.portraitAlt} className="profile-portrait-img" />
      ) : (
        <div className="profile-portrait-placeholder" role="img" aria-label={profile.portraitAlt}>
          <ImageIcon size={large ? 30 : 24} strokeWidth={1.4} aria-hidden="true" />
          <span>Portrait pending</span>
          <small>Photograph to be supplied</small>
        </div>
      )}
    </figure>
  );
}

function ProfileLayout({ profile, variant }: ProfileLayoutProps) {
  return (
    <article
      className={`profile-layout ${variant === 'founder' ? 'profile-layout-founder' : ''}`}
      aria-labelledby={`${profile.id}-name`}
    >
      <ProfilePortrait profile={profile} large={variant === 'founder'} />

      <div className="profile-body">
        <p className="profile-role">{profile.roleLabel}</p>
        <h3 id={`${profile.id}-name`} className="profile-name">
          {profile.displayName}
          {profile.displayNameIsPlaceholder && <span className="profile-name-note"> (name to be supplied)</span>}
        </h3>
        {profile.foundingDetail && <p className="profile-detail">{profile.foundingDetail}</p>}

        <div className="profile-message">
          <p className="profile-message-heading">
            <Quote size={13} strokeWidth={2} aria-hidden="true" />
            {profile.messageHeading}
          </p>
          {profile.message ? (
            <p className="profile-message-text">{profile.message}</p>
          ) : (
            <p className="profile-message-text profile-message-pending">{profile.messagePlaceholder}</p>
          )}
        </div>
      </div>
    </article>
  );
}

function FounderPioneersSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);

    const section = sectionRef.current;
    if (!section || mediaQuery.matches || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.1 });

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="founder-pioneers"
      className="founder-pioneers"
      aria-labelledby="founder-pioneers-title"
    >
      <div className="founder-pioneers-inner">
        <header className="founder-pioneers-heading" style={getRevealStyle(0, isVisible, reducedMotion)}>
          <p className="founder-pioneers-kicker">
            <span aria-hidden="true" /> The people who began it all
          </p>
          <h2 id="founder-pioneers-title">Founder / Organizer &amp; Pioneers</h2>
          <p className="founder-pioneers-subtitle">
            Honoring the people who established USC Alpha and preserving their legacy for future
            generations of Skeptrons.
          </p>
        </header>

        <div style={getRevealStyle(120, isVisible, reducedMotion)}>
          <ProfileLayout profile={founderProfile} variant="founder" />
        </div>

        <div className="pioneers-profiles-block">
          <h3
            className="pioneers-profiles-title"
            style={getRevealStyle(160, isVisible, reducedMotion)}
          >
            Our Four Pioneers
          </h3>
          <div className="pioneers-profiles-list">
            {pioneerProfiles.map((profile, index) => (
              <div key={profile.id} style={getRevealStyle(240 + index * 110, isVisible, reducedMotion)}>
                <ProfileLayout profile={profile} variant="pioneer" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default FounderPioneersSection;
