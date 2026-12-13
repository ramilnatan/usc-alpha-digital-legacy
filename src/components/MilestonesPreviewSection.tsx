import { ArrowUpRight } from 'lucide-react';

import {
  DEFAULT_FOUNDATION_TEASER_DESCRIPTION,
  DEFAULT_FOUNDATION_TEASER_TITLE,
} from '@/data/foundation';
import { usePublicFoundationTeaser } from '@/hooks/usePublicFoundationTeaser';
import foundationLogo1 from '@/assets/images/usc-alpha-foundation-logo-1.jpeg';

function MilestonesPreviewSection() {
  const { teaser, logoUrl, posterUrl } = usePublicFoundationTeaser();
  return (
    <section
      id="milestones-preview"
      className="bg-[#f7f7f2] px-5 py-16 text-[#083f2b] sm:px-8 sm:py-20 lg:px-12"
      aria-labelledby="milestones-section-title"
    >
      <div className="mx-auto mb-10 max-w-3xl text-center">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#967600]">
          USC ALPHA LEGACY
        </p>
        <h2
          id="milestones-section-title"
          className="mt-3 font-serif text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-4xl lg:text-5xl"
        >
          Milestones
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-[#083f2b]/70 sm:text-base sm:leading-8">
          Honoring the achievements, defining moments, and continuing story of USC Alpha across generations.
        </p>
      </div>

      <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-8 rounded-3xl border-2 border-[#083f2b]/30 bg-white p-6 shadow-[0_18px_45px_rgba(8,63,43,0.07)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#967600] hover:shadow-[0_24px_55px_rgba(8,63,43,0.14)] motion-reduce:transform-none motion-reduce:transition-none sm:p-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12 lg:p-12">
        <div
          className="group flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-[#083f2b]/10 bg-white px-6 py-9 text-center shadow-sm transition duration-300 ease-out hover:-translate-y-1 hover:border-[#967600] hover:shadow-[0_22px_50px_rgba(8,63,43,0.12)] motion-reduce:transform-none motion-reduce:transition-none"
          aria-label="Official USC Alpha Skeptron Foundation logo"
        >
          <div className="flex h-44 w-44 items-center justify-center overflow-hidden rounded-2xl border border-[#083f2b]/10 bg-white p-2 shadow-sm">
            <img
              src={logoUrl ?? foundationLogo1}
              alt="USC Alpha Skeptron Foundation official logo"
              loading="lazy"
              decoding="async"
              className="h-full w-full rounded-xl object-contain transition-transform duration-500 ease-out group-hover:scale-105 group-hover:-rotate-1 motion-reduce:transform-none motion-reduce:transition-none"
            />
          </div>
          <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#967600]">
            USC Alpha Skeptron Foundation
          </p>
          <span className="mt-2 text-xs text-[#083f2b]/60">
            Official Foundation Identity · LOGO 1
          </span>

          {posterUrl && (
            <div className="mt-5 w-full max-w-[260px] overflow-hidden rounded-xl border border-[#083f2b]/10 bg-white p-2 shadow-sm">
              <img
                src={posterUrl}
                alt="USC Alpha promotional poster"
                loading="lazy"
                decoding="async"
                className="block max-h-[280px] w-full rounded-lg object-contain"
              />
            </div>
          )}
        </div>

        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.19em] text-[#967600]">
            OUR HISTORY · OUR ACHIEVEMENTS
          </p>

          <h2
            id="milestones-preview-teaser-title"
            className="mt-4 font-serif text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-4xl lg:text-5xl"
          >
            {teaser?.title?.trim() || DEFAULT_FOUNDATION_TEASER_TITLE}
          </h2>

          <p className="mt-5 max-w-2xl text-sm leading-7 text-[#083f2b]/70 sm:text-base sm:leading-8">
            {teaser?.intro_text?.trim() || DEFAULT_FOUNDATION_TEASER_DESCRIPTION}
          </p>

          <a
            href="#milestones"
            className="mt-7 inline-flex min-h-12 items-center justify-center gap-3 rounded-full border border-[#ffd500] bg-[#ffd500] px-6 py-3 text-sm font-semibold text-[#083f2b] transition duration-200 hover:-translate-y-0.5 hover:bg-[#ffe45b] hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#083f2b] focus-visible:ring-offset-4"
          >
            Explore Our Milestones
            <ArrowUpRight size={17} aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

export default MilestonesPreviewSection;
