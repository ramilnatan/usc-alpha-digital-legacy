import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ImageIcon, Quote } from 'lucide-react';
import { founderProfile, pioneerProfiles, type ProfileContent } from '@/data/founderPioneers';

type ProfileLayoutProps = {
  profile: ProfileContent;
  variant: 'founder' | 'pioneer';
};

type RevealTargetProps = {
  delay: number;
  isVisible: boolean;
  reducedMotion: boolean;
  className?: string;
  children: ReactNode;
};

function RevealTarget({ delay, isVisible, reducedMotion, className, children }: RevealTargetProps) {
  const style: CSSProperties | undefined =
    !isVisible || reducedMotion
      ? undefined
      : {
          animation: 'legacy-rise 780ms cubic-bezier(.22,.9,.28,1) both',
          animationDelay: `${delay}ms`,
          willChange: 'opacity, transform',
        };

  return (
    <div className={`reveal-target ${className ?? ''}`} style={style}>
      {children}
    </div>
  );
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
        <p className="profile-role font-black uppercase tracking-widest" style={{ color: '#FEDF00' }}>{profile.roleLabel}</p>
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
            profile.message.split('\n\n').map((paragraph, index) => (
              <p key={index} className="profile-message-text"
                style={{ whiteSpace: 'pre-line' }}
               >
                {paragraph}
              </p>
            ))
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
        <RevealTarget delay={0} isVisible={isVisible} reducedMotion={reducedMotion}>
          <header className="founder-pioneers-heading">
            <p className="founder-pioneers-kicker text-lg md:text-xl font-black tracking-widest uppercase" style={{ color: '#FEDF00' }}>
  <span aria-hidden="true" /> The people who began it all
            </p>
            <h2 id="founder-pioneers-title">Founder / Organizer &amp; Pioneers</h2>
            <p className="founder-pioneers-subtitle">
              Honoring the people who established USC Alpha and preserving their legacy for future
              generations of Skeptrons.
            </p>
          </header>
        </RevealTarget>

        <RevealTarget delay={160} isVisible={isVisible} reducedMotion={reducedMotion}>
          <ProfileLayout profile={founderProfile} variant="founder" />
        </RevealTarget>

        <div className="pioneers-profiles-block">
          <RevealTarget delay={240} isVisible={isVisible} reducedMotion={reducedMotion}>
            <h3 className="pioneers-profiles-title">Our Four Pioneers</h3>
          </RevealTarget>
          <div className="pioneers-profiles-list">
            {pioneerProfiles.map((profile, index) => (
              <RevealTarget
                key={profile.id}
                delay={360 + index * 130}
                isVisible={isVisible}
                reducedMotion={reducedMotion}
              >
                <ProfileLayout profile={profile} variant="pioneer" />
              </RevealTarget>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default FounderPioneersSection;
