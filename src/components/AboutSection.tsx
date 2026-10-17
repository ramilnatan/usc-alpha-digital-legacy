import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BookOpen, Eye, Gavel, HeartHandshake } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type AboutContent = {
  mission: string | null;
  values: string | null;
  vision: string | null;
  governing_law: string | null;
};

type AboutCategory = {
  key: keyof AboutContent;
  label: string;
  icon: LucideIcon;
  accent: string;
};

const aboutContent: AboutContent = {
  mission: null,
  values: null,
  vision: null,
  governing_law: null,
};

const aboutCategories: AboutCategory[] = [
  { key: 'mission', label: 'Mission', icon: HeartHandshake, accent: 'border-[#ffd500]' },
  { key: 'values', label: 'Values', icon: BookOpen, accent: 'border-[#ed1c24]' },
  { key: 'vision', label: 'Vision', icon: Eye, accent: 'border-[#ffd500]' },
  { key: 'governing_law', label: 'Governing Law', icon: Gavel, accent: 'border-[#ed1c24]' },
];

function getRevealStyle(delay: number, isVisible: boolean, reducedMotion: boolean): CSSProperties | undefined {
  if (!isVisible || reducedMotion) {
    return undefined;
  }

  return {
    animation: 'hero-in 640ms cubic-bezier(.2,.8,.2,1) both',
    animationDelay: `${delay}ms`,
    willChange: 'opacity, transform',
  };
}

function AboutSection() {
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
    }, { threshold: 0.16 });

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={sectionRef} id="about" className="scroll-mt-24 bg-[#f7f7f2] text-[#083f2b]">
      <div className="mx-auto max-w-[1440px] px-6 py-24 sm:px-10 sm:py-32 lg:px-16">
        <div className="grid gap-14 lg:grid-cols-[0.72fr_1.28fr] lg:gap-24">
          <header className="max-w-xl">
            <p style={getRevealStyle(0, isVisible, reducedMotion)} className="mb-5 inline-flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#967600]"><span className="h-2 w-2 bg-[#ed1c24]" aria-hidden="true" />The chapter at its core</p>
            <h2 style={getRevealStyle(90, isVisible, reducedMotion)} className="font-serif text-5xl leading-[1.05] tracking-[-0.04em] sm:text-7xl">About USC Alpha</h2>
            <div style={getRevealStyle(180, isVisible, reducedMotion)} className="mt-7 h-px w-20 bg-[#ffd500]" aria-hidden="true" />
            <p style={getRevealStyle(270, isVisible, reducedMotion)} className="mt-7 max-w-md text-sm leading-7 text-[#083f2b]/65 sm:text-base">A public foundation for the principles, purpose, and governing framework of USC Alpha.</p>
          </header>

          <div className="grid gap-4 sm:grid-cols-2">
            {aboutCategories.map(({ key, label, icon: Icon, accent }, index) => (
              <article style={getRevealStyle(60 + index * 70, isVisible, reducedMotion)} key={key} className={`rounded-2xl border border-[#083f2b]/10 border-t-4 ${accent} bg-white p-6 shadow-[0_14px_30px_rgba(8,63,43,0.06)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_38px_rgba(8,63,43,0.12)] sm:p-7`}>
                <div className="flex items-center justify-between gap-4"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#083f2b]/[0.07] text-[#083f2b]"><Icon size={21} strokeWidth={1.5} /></span><span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#967600]">Public foundation</span></div>
                <h3 className="mt-7 font-serif text-2xl">{label}</h3>
                {aboutContent[key] ? <p className="mt-4 text-sm leading-7 text-[#083f2b]/70">{aboutContent[key]}</p> : <p className="mt-4 text-sm leading-7 text-[#083f2b]/60">Official {label.toLowerCase()} content will appear here when the approved public content source is connected.</p>}
              </article>
            ))}
          </div>
        </div>

        <div className="mt-14 border-l-2 border-[#ed1c24] pl-5 text-sm leading-7 text-[#083f2b]/60 sm:ml-[calc(27.5%+3rem)] sm:max-w-2xl">
          <p>The Governing Law area is reserved for a concise public reference to the current By-Laws. It will not reproduce the full legal document.</p>
        </div>
      </div>
    </section>
  );
}

export default AboutSection;
