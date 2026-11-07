import { CalendarDays, ImageOff } from 'lucide-react';

type MilestoneRecord = {
  id: string;
  title: string;
  year: number;
  description: string;
  photo_path: string | null;
  created_at: string;
  updated_at: string;
};

const publishedMilestones: MilestoneRecord[] = [];

function MilestonesSection() {
  return (
    <section id="milestones" className="scroll-mt-24 bg-[#083f2b] text-white">
      <div className="relative isolate mx-auto max-w-[1440px] overflow-hidden px-6 py-24 sm:px-10 sm:py-32 lg:px-16">
        <div className="pointer-events-none absolute -right-48 top-32 h-[560px] w-[560px] rounded-full border border-[#ffd500]/10" aria-hidden="true" />
        <div className="relative mx-auto max-w-4xl text-center">
          <p className="inline-flex items-center gap-3 text-[11px] font-semibold tracking-[0.2em] text-[#ffd500]"><span className="h-px w-8 bg-[#ffd500]" aria-hidden="true" />OUR HISTORY <span className="text-white/35">•</span> OUR LEGACY<span className="h-px w-8 bg-[#ffd500]" aria-hidden="true" /></p>
          <h2 className="mt-6 font-serif text-5xl leading-[1.05] tracking-[-0.04em] sm:text-7xl">Milestones of USC Alpha</h2>
          <p className="mx-auto mt-6 max-w-2xl text-sm leading-7 text-white/70 sm:text-base">Honoring the moments, achievements, and memories that shaped our chapter across generations.</p>
        </div>

        {publishedMilestones.length > 0 ? (
          <div className="relative mx-auto mt-16 max-w-5xl before:absolute before:bottom-0 before:left-4 before:top-0 before:w-px before:bg-[#ffd500]/35 sm:mt-20 sm:before:left-1/2 sm:before:-translate-x-1/2">
            {publishedMilestones.map((milestone, index) => (
              <article key={milestone.id} className={`relative mb-12 pl-12 last:mb-0 sm:mb-20 sm:w-1/2 sm:pl-0 ${index % 2 === 0 ? 'sm:pr-16' : 'sm:ml-1/2 sm:pl-16'}`}>
                <span className={`absolute left-0 top-1 flex h-8 w-8 items-center justify-center rounded-full border border-[#ffd500] bg-[#083f2b] text-[#ffd500] sm:left-auto ${index % 2 === 0 ? 'sm:-right-4' : 'sm:-left-4'}`} aria-hidden="true"><CalendarDays size={14} /></span>
                <div className="rounded-2xl border border-white/15 bg-white/[0.05] p-6 transition duration-300 hover:border-[#ffd500]/60 hover:bg-white/[0.08] sm:p-8">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#ffd500]">{milestone.year}</p>
                  <h3 className="mt-3 font-serif text-2xl sm:text-3xl">{milestone.title}</h3>
                  <p className="mt-4 text-sm leading-7 text-white/70">{milestone.description}</p>
                  {milestone.photo_path && <div className="mt-6 flex items-center gap-2 text-xs text-white/50"><ImageOff size={14} />Photo reference pending approved access</div>}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="relative mx-auto mt-14 max-w-3xl rounded-2xl border border-dashed border-white/25 bg-white/[0.04] px-6 py-14 text-center sm:mt-20 sm:px-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#ffd500]/60 text-[#ffd500]"><CalendarDays size={20} strokeWidth={1.5} /></div>
            <h3 className="mt-6 font-serif text-2xl sm:text-3xl">The milestone archive is being prepared.</h3>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-white/65">Verified USC Alpha milestones will appear here when the public historical records are connected. No illustrative dates or achievements are shown.</p>
          </div>
        )}
      </div>
    </section>
  );
}

export default MilestonesSection;
