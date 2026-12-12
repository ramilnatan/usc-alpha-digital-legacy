import {
  ArrowUpRight,
  CalendarDays,
  LoaderCircle,
  RefreshCw,
} from 'lucide-react';

import foundationLogo2 from '@/assets/images/usc-alpha-foundation-logo-2.jpeg';

import {
  DEFAULT_FOUNDATION_EXHIBITION_TITLE,
  DEFAULT_FOUNDATION_EXHIBITION_SUBTITLE,
  DEFAULT_FOUNDATION_EXHIBITION_INTRO,
  DEFAULT_FOUNDATION_EXHIBITION_BODY,
} from '@/data/foundation';

import { usePublicMilestones } from '@/hooks/usePublicMilestones';
import { usePublicFoundationExhibition } from '@/hooks/usePublicFoundationExhibition';

import PublicFoundationDocumentGallery from '@/components/PublicFoundationDocumentGallery';

function MilestonesSection() {
  const {
    milestones,
    isLoading,
    loadError,
    refresh,
  } = usePublicMilestones();

  const { exhibition, logoUrl } = usePublicFoundationExhibition();

  const exhibitionTitle =
    exhibition?.title.trim() || DEFAULT_FOUNDATION_EXHIBITION_TITLE;

  const exhibitionSubtitle =
    exhibition?.subtitle.trim() || DEFAULT_FOUNDATION_EXHIBITION_SUBTITLE;

  const exhibitionIntro =
    exhibition?.intro_text.trim() || DEFAULT_FOUNDATION_EXHIBITION_INTRO;

  const exhibitionParagraphs = (
    exhibition?.body_text.trim() || DEFAULT_FOUNDATION_EXHIBITION_BODY
  )
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  const logoDisplayName = exhibition?.logo_display_name?.trim() ?? '';
  const logoHeading = exhibition?.logo_heading?.trim() ?? '';
  const logoDescription = exhibition?.logo_description?.trim() ?? '';


  return (
    <section
      id="milestones"
      className="public-milestones-section scroll-mt-24"
      aria-labelledby="public-milestones-title"
    >
      <div className="public-milestones-container">
        <header className="public-milestones-hero">
          <p className="public-milestones-kicker">
            OUR HISTORY <span aria-hidden="true">·</span> OUR ACHIEVEMENTS
          </p>

          <h2 id="public-milestones-title">
            {exhibitionTitle}
          </h2>

          <p className="public-milestones-hero-copy">
            {exhibitionSubtitle}
          </p>

          <span className="public-milestones-hero-rule" aria-hidden="true" />
        </header>

        <div className="public-milestones-story">
          <div className="public-milestones-story-copy">
            <p className="public-milestones-eyebrow">
              A LEGACY THAT CONTINUES
            </p>

            <h3>{exhibitionIntro}</h3>

            {exhibitionParagraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>

          <aside
            className="public-milestones-logo-panel"
            aria-label="Featured Exhibition logo and captions"
          >
            <div className="public-milestones-logo-frame">
              <img
                alt="Featured Exhibition logo"
                className="public-milestones-logo-image"
                decoding="async"
                src={logoUrl ?? foundationLogo2}
              />
            </div>

            {logoDisplayName ? <p>{logoDisplayName}</p> : null}
            {logoHeading ? <h3>{logoHeading}</h3> : null}
            {logoDescription ? <span>{logoDescription}</span> : null}
          </aside>
        </div>

        <div className="public-milestones-first">
          <PublicFoundationDocumentGallery />
        </div>
        {(isLoading || Boolean(loadError) || milestones.length > 0) && (
          <section
            className="public-milestones-records"
            aria-labelledby="public-milestones-records-title"
          >
          <div className="public-milestones-records-heading">
            <p className="public-milestones-eyebrow">
              THE PUBLIC HISTORICAL RECORD
            </p>

            <h3 id="public-milestones-records-title">
              Milestones Through the Years
            </h3>

            <p>
              Verified achievements published by USC Alpha are preserved
              here as part of its continuing institutional history.
            </p>
          </div>

          {isLoading ? (
            <div className="public-milestones-state" role="status">
              <LoaderCircle
                className="public-milestones-spinner"
                size={24}
                aria-hidden="true"
              />
              <p>Loading published milestones...</p>
            </div>
          ) : loadError ? (
            <div className="public-milestones-state public-milestones-state-error" role="alert">
              <p>{loadError}</p>

              <button
                type="button"
                className="public-milestones-retry"
                onClick={() => void refresh()}
              >
                <RefreshCw size={15} aria-hidden="true" />
                Try again
              </button>
            </div>
          ) : milestones.length > 0 ? (
            <div className="public-milestones-timeline">
              {milestones.map((milestone) => (
                <article
                  className="public-milestones-item"
                  key={milestone.id}
                >
                  <div className="public-milestones-item-marker" aria-hidden="true">
                    <CalendarDays size={16} />
                  </div>

                  <div className="public-milestones-item-card">
                    <p className="public-milestones-item-year">
                      {milestone.year}
                    </p>

                    <h4>{milestone.title}</h4>

                    <p>{milestone.description}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : null}
          </section>
        )}

        <footer className="public-milestones-footer">
          <p className="public-milestones-eyebrow">
            CONTINUING THE LEGACY
          </p>

          <h3>Discover the Foundation</h3>

          <p>
            Learn more about the USC Alpha Alumni Association and its
            continuing institutional mission.
          </p>

          <a
            className="public-milestones-website-link"
            href="https://uscalphaalumni.org"
            target="_blank"
            rel="noopener noreferrer"
          >
            Visit uscalphaalumni.org
            <ArrowUpRight size={17} aria-hidden="true" />
          </a>
        </footer>
      </div>
    </section>
  );
}

export default MilestonesSection;
