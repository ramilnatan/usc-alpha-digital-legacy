import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BookOpen, Eye, Gavel, HeartHandshake, LogIn } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type AboutContent = {
  mission: string;
  values: string;
  vision: string;
  governing_law: string;
};

type AboutCategory = {
  key: keyof AboutContent;
  label: string;
  icon: LucideIcon;
  accent: string;
};

const aboutContent: AboutContent = {
  mission: "Our mission is to establish an academic excellence among all Alpha Kappa Rho Fraternity and Sorority members, under one USC Alpha Chapter with the purpose of empowering and molding a Skeptron that is studying in the University of San Carlos. In addition, a USC Alpha Skeptron is sworn to serve the essence of academic affairs, meet humanitarian needs, encourage peace and promote understanding within and outside the institution. With this, every USC Alpha Skeptron will also serve as the role model amongst fellow Collegiate Alpha brothers and sisters, as well as the bridging brilliance of its surrounding community chapters.",
  values: "A USC Alpha Skeptron is committed to the representation as a good student to the University of San Carlos together with the highest standards of humanitarian services, ethics and integrity that are guided with insurmountable faith to the values of the Alpha Kappa Rho Doctrine, hierarchy of purpose and the Alpha Kappa Rho Constitution and Bylaws. A value to be considered as an achievement, this will be one of the requirements to join the USC Alpha Alumni body after successfully graduating to his/her academic course.",
  vision: "A USC Alpha Skeptron’s vision is to primarily graduate with distinguished grades in the field of its academic course. Alongside with fellow USC Alpha Skeptrons, everyone is guided to work towards the recognition of Alpha Kappa Rho Fraternity and Sorority as a respected and the premier humanitarian service fraternity and sorority in the Philippines and throughout the Filipino communities in the world. It is the highest prestige of every USC Alpha Skeptron to belong in this Chapter and make a contribution to both the Collegiate and Community Chapters.",
  governing_law: "USC Alpha is guided by its official By-Laws. The complete governing document is available to authorized members through Private View.",
};

const aboutCategories: AboutCategory[] = [
  { key: 'mission', label: 'Mission', icon: HeartHandshake, accent: 'border-[#ffd500]' },
  { key: 'vision', label: 'Vision', icon: Eye, accent: 'border-[#ed1c24]' },
  { key: 'values', label: 'Core Values', icon: BookOpen, accent: 'border-[#ffd500]' },
  { key: 'governing_law', label: 'Our Governing Document', icon: Gavel, accent: 'border-[#ed1c24]' },
];

function getRevealStyle(delay: number, isVisible: boolean, reducedMotion: boolean): CSSProperties | undefined {
  if (!isVisible || reducedMotion) {
    return undefined;
  }

  return {
    animation: 'about-reveal 900ms cubic-bezier(.16,1,.3,1) both',
    animationDelay: `${delay}ms`,
    willChange: 'opacity, translate',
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
              <article style={getRevealStyle(460 + index * 170, isVisible, reducedMotion)} key={key} className={`rounded-2xl border border-[#083f2b]/10 border-t-4 ${accent} bg-white p-6 shadow-[0_14px_30px_rgba(8,63,43,0.06)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_38px_rgba(8,63,43,0.12)] sm:p-7`}>
                <div className="flex items-center justify-between gap-4"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#083f2b]/[0.07] text-[#083f2b]"><Icon size={21} strokeWidth={1.5} /></span><span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#967600]">{key === 'governing_law' ? 'Member access' : 'Public foundation'}</span></div>
                <h3 className="mt-7 font-serif text-2xl">{label}</h3>
                <p className="mt-4 text-sm leading-7 text-[#083f2b]/70">{aboutContent[key]}</p>
                {key === 'governing_law' && (
                  <a
                    href="#login"
                    className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[#083f2b]/15 bg-[#083f2b] px-4 py-2.5 text-xs font-semibold tracking-wide text-white transition duration-300 hover:border-[#ffd500] hover:bg-[#967600] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500] focus-visible:ring-offset-2"
                  >
                    <span>Log in to read the By-Laws</span>
                    <LogIn size={15} aria-hidden="true" />
                  </a>
                )}
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default AboutSection;
