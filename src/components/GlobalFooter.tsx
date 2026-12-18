
import { ArrowUpRight } from 'lucide-react';

const exploreLinks = [
  { label: 'Our Legacy', href: '#history' },
  { label: 'Grand Skeptron', href: '#grand-skeptron' },
  { label: 'Events', href: '#events' },
  { label: 'Gallery', href: '#gallery' },
  { label: 'Milestones', href: '#milestones' },
  { label: 'About USC Alpha', href: '#about' },
];

function GlobalFooter({ onLoginClick }: { onLoginClick: () => void }) {
  return (
    <footer
      id="footer"
      className="relative overflow-hidden border-t border-white/10 bg-[#171918] text-white"
    >
      {/* Subtle heritage accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#ffd500]/70 to-transparent"
      />

      <div className="relative mx-auto max-w-[1440px] px-6 py-14 sm:px-10 sm:py-16 lg:px-16">
        {/* Main footer: three aligned columns */}
        <div className="grid grid-cols-1 items-start gap-12 border-b border-white/15 pb-12 md:grid-cols-[1.35fr_0.8fr_0.8fr] md:gap-10 lg:gap-16">

          {/* Column 1: USC Alpha identity */}
          <div className="min-w-0">
            <a
              href="#home"
              aria-label="USC Alpha home"
              className="group inline-flex items-center gap-4 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500] focus-visible:ring-offset-4 focus-visible:ring-offset-[#171918]"
            >
              <span className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center">
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-[#ffd500]/30 transition-all duration-500 group-hover:scale-105 group-hover:border-[#ffd500]/80 group-hover:shadow-[0_0_22px_rgba(255,213,0,0.14)]"
                />
                <img
                  src="/assets/images/USC_Alpha_LOGO_B.jpg"
                  alt="USC Alpha official crest"
                  className="relative h-[74px] w-[74px] rounded-full object-contain transition-transform duration-500 group-hover:scale-105"
                />
              </span>

              <span className="min-w-0">
                <span className="block font-['Playfair_Display',serif] text-2xl tracking-wide text-white sm:text-3xl">
                  USC Alpha
                </span>
                <span className="mt-1 block text-[10px] font-medium uppercase tracking-[0.2em] text-[#ffd500]">
                  A Digital Legacy
                </span>
              </span>
            </a>

            <div className="mt-8 space-y-2">
              <p className="font-['Playfair_Display',serif] text-base font-semibold tracking-wide text-white/90 sm:text-lg">
                University of San Carlos
              </p>
              <p className="text-sm leading-6 text-white/60">
                Alpha Chapter
                <span className="mx-2 text-[#ffd500]/60" aria-hidden="true">
                  ·
                </span>
                Mother Chapter of AKRHO Cebu
              </p>
              <p className="pt-1 text-xs tracking-wide text-white/60">
                Established September 12, 1990
                <span className="mx-2 text-[#ffd500]/50" aria-hidden="true">
                  ·
                </span>
                Cebu, Philippines
              </p>
            </div>

            <p className="mt-5 max-w-sm text-sm leading-7 text-white/60">
              Preserving the people, generations, leadership, traditions,
              memories, and history of USC Alpha for the next generation
              of Skeptrons.
            </p>
          </div>

          {/* Column 2: Explore */}
          <div>
            <h2 className="mb-6 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#ffd500]">
              Explore
            </h2>

            <nav
              className="flex flex-col items-start gap-4"
              aria-label="Explore footer links"
            >
              {exploreLinks.map(({ label, href }) => (
                <a
                  key={href}
                  href={href}
                  className="group inline-flex items-center gap-2 text-sm text-white/70 transition-colors duration-300 hover:text-[#ffd500] focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500] focus-visible:ring-offset-4 focus-visible:ring-offset-[#171918]"
                >
                  <span>{label}</span>
                  <ArrowUpRight
                    size={13}
                    aria-hidden="true"
                    className="opacity-0 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
                  />
                </a>
              ))}
            </nav>
          </div>

          {/* Column 3: Member access */}
          <div>
            <h2 className="mb-6 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#ffd500]">
              Member Access
            </h2>

            <a
              href="#login"
              onClick={(clickEvent) => { clickEvent.preventDefault(); onLoginClick(); }}
              className="group inline-flex items-center gap-2 text-sm text-white/70 transition-colors duration-300 hover:text-[#ffd500] focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500] focus-visible:ring-offset-4 focus-visible:ring-offset-[#171918]"
            >
              <span>Member Login</span>
              <ArrowUpRight
                size={13}
                aria-hidden="true"
                className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </a>

            <a
              href="#certificate-verification"
              className="group inline-flex items-center gap-2 text-sm text-white/70 transition-colors duration-300 hover:text-[#ffd500] focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500] focus-visible:ring-offset-4 focus-visible:ring-offset-[#171918]"
            >
              <span>Certificate Verification</span>
              <ArrowUpRight
                size={13}
                aria-hidden="true"
                className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </a>

            <a
              href="#memberID"
              className="group inline-flex items-center gap-2 text-sm text-white/70 transition-colors duration-300 hover:text-[#ffd500] focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500] focus-visible:ring-offset-4 focus-visible:ring-offset-[#171918]"
            >
              <span>Member ID Verification</span>
              <ArrowUpRight
                size={13}
                aria-hidden="true"
                className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </a>
            <div className="mt-8 border-l border-[#ffd500]/50 pl-4">
              <p className="text-sm leading-6 text-white/65">
                A lasting home for our chapter's history, leadership,
                traditions, and shared memories.
              </p>
            </div>
          </div>
        </div>

        {/* Centered closing and attribution */}
        <div className="flex flex-col items-center gap-4 pt-10 text-center">
          <p className="text-[10px] uppercase tracking-[0.2em] text-white/55">
            Brotherhood
            <span className="mx-2 text-[#ffd500]/70" aria-hidden="true">·</span>
            Sisterhood
            <span className="mx-2 text-[#ffd500]/70" aria-hidden="true">·</span>
            Service
            <span className="mx-2 text-[#ffd500]/70" aria-hidden="true">·</span>
            Legacy
          </p>

          <div className="space-y-2">
            <p className="text-xs text-white/65">
              Crafted and developed by{' '}
              <span className="font-medium text-white">
                Engr. Ramil Natan
              </span>
            </p>

            <p className="text-xs text-white/55">
              Powered by{' '}
              <span className="font-medium text-[#ffd500]">Salve</span>
            </p>

            <p className="pt-1 text-[10px] tracking-wide text-white/55">
              © USC Alpha — A Digital Legacy
            </p>
            {/* USC ALPHA OFFICIAL DIGITAL RELEASE DECEMBER 2026 */}
            <p className="pt-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#ffd500]">
              Digital Release <span aria-hidden="true">·</span> December 2026
            </p>

          </div>

          <a
            href="#home"
            className="mt-2 inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-[10px] uppercase tracking-[0.16em] text-white/55 transition-all duration-300 hover:border-[#ffd500]/60 hover:text-[#ffd500] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500]"
          >
            Back to top
            <span aria-hidden="true">↑</span>
          </a>
        </div>
      </div>
    </footer>
  );
}

export default GlobalFooter;
