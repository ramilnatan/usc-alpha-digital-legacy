import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, CalendarDays, ImageOff, MapPin } from 'lucide-react';

type EventRecord = {
  id: string;
  name: string;
  date: string;
  year: string;
  location: string;
  shortDescription: string;
  fullDescription: string;
  historicalNote?: string;
  photograph?: string;
};

const publishedEvents: EventRecord[] = [];

const noHistoricalRecordsMessage = 'No historical event records are available for this period yet. Records may be added as historical information is recovered and verified.';

function getEventIdFromHash(hash: string): string | null {
  return hash.startsWith('#events/') ? hash.slice('#events/'.length) : null;
}

function EventsSection() {
  const [selectedYear, setSelectedYear] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(() => getEventIdFromHash(window.location.hash));

  useEffect(() => {
    const handleHashChange = (): void => {
      setSelectedEventId(getEventIdFromHash(window.location.hash));
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const selectedEvent = publishedEvents.find((event) => event.id === selectedEventId) ?? null;
  const upcomingEvents = useMemo(() => publishedEvents.filter((event) => event.date >= new Date().toISOString().slice(0, 10)), []);
  const historicalYears = useMemo(() => Array.from(new Set(publishedEvents.map((event) => event.year))).sort((first, second) => Number(second) - Number(first)), []);
  const historicalEvents = selectedYear ? publishedEvents.filter((event) => event.year === selectedYear) : [];

  const openEventDetails = (event: EventRecord): void => {
    window.location.hash = `events/${event.id}`;
  };

  const returnToEvents = (): void => {
    window.location.hash = 'events';
  };

  if (selectedEvent) {
    return (
      <section id="events" className="scroll-mt-24 bg-[#f7f7f2] text-[#083f2b]">
        <div className="mx-auto max-w-[1120px] px-6 py-20 sm:px-10 sm:py-28 lg:px-16">
          <button
            type="button"
            className="group mb-12 inline-flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#083f2b]/65 transition hover:text-[#ed1c24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed1c24] focus-visible:ring-offset-4"
            onClick={returnToEvents}
          >
            <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
            Back to Events
          </button>
          <article>
            <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#967600]">Event detail</p>
            <h2 className="max-w-4xl font-serif text-4xl leading-[1.05] tracking-[-0.04em] sm:text-6xl">{selectedEvent.name}</h2>
            <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm text-[#083f2b]/70">
              <span className="inline-flex items-center gap-2"><CalendarDays size={16} />{selectedEvent.date}</span>
              <span className="inline-flex items-center gap-2"><MapPin size={16} />{selectedEvent.location}</span>
            </div>
            <div className="mt-12 grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="overflow-hidden rounded-2xl bg-[#083f2b]">
                {selectedEvent.photograph ? (
                  <img src={selectedEvent.photograph} alt={selectedEvent.name} className="aspect-[16/10] h-full w-full object-cover" />
                ) : (
                  <div className="flex aspect-[16/10] flex-col items-center justify-center gap-3 text-white/55"><ImageOff size={30} /><span className="text-[10px] uppercase tracking-[0.16em]">Photograph unavailable</span></div>
                )}
              </div>
              <div className="space-y-7 text-sm leading-7 text-[#083f2b]/75 sm:text-base">
                <p>{selectedEvent.fullDescription}</p>
                {selectedEvent.historicalNote && <p><strong className="text-[#083f2b]">Historical note:</strong> {selectedEvent.historicalNote}</p>}
              </div>
            </div>
          </article>
        </div>
      </section>
    );
  }

  return (
    <section id="events" className="scroll-mt-24 bg-[#f7f7f2] text-[#083f2b]">
      <div className="mx-auto max-w-[1440px] px-6 py-24 sm:px-10 sm:py-32 lg:px-16">
        <header className="max-w-3xl">
          <p className="mb-5 inline-flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#967600]"><span className="h-2 w-2 bg-[#ed1c24]" aria-hidden="true" />Public archive</p>
          <h2 className="font-serif text-5xl leading-[1.05] tracking-[-0.04em] sm:text-7xl">Events</h2>
          <p className="mt-6 font-serif text-2xl leading-tight text-[#083f2b]/80 sm:text-3xl">Every Gathering Becomes History.</p>
          <p className="mt-5 max-w-xl text-sm leading-7 text-[#083f2b]/65 sm:text-base">A public record of the gatherings that bring the USC Alpha community together.</p>
        </header>

        <section className="mt-20" aria-labelledby="upcoming-events-heading">
          <div className="flex items-end justify-between gap-5 border-b border-[#083f2b]/15 pb-5">
            <div>
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#967600]">What is next</p>
              <h3 id="upcoming-events-heading" className="font-serif text-3xl sm:text-4xl">Upcoming Events</h3>
            </div>
            <CalendarDays className="hidden text-[#ed1c24] sm:block" size={25} strokeWidth={1.5} />
          </div>
          {upcomingEvents.length > 0 ? (
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {upcomingEvents.map((event) => <EventCard key={event.id} event={event} onViewDetails={openEventDetails} />)}
            </div>
          ) : (
            <EmptyState title="No upcoming events are published yet." description="Published gatherings will appear here when approved event information is available." />
          )}
        </section>

        <section className="mt-24" aria-labelledby="historical-events-heading">
          <div className="flex flex-col justify-between gap-5 border-b border-[#083f2b]/15 pb-5 sm:flex-row sm:items-end">
            <div>
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#967600]">The archive</p>
              <h3 id="historical-events-heading" className="font-serif text-3xl sm:text-4xl">Historical Events Archive</h3>
            </div>
            {historicalYears.length > 0 && (
              <label className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#083f2b]/60">
                Year
                <select value={selectedYear ?? ''} onChange={(event) => setSelectedYear(event.target.value || null)} className="rounded-lg border border-[#083f2b]/20 bg-white px-4 py-3 text-sm normal-case tracking-normal text-[#083f2b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed1c24]">
                  <option value="">Select a year</option>
                  {historicalYears.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
            )}
          </div>
          {selectedYear && historicalEvents.length > 0 ? (
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {historicalEvents.map((event) => <EventCard key={event.id} event={event} onViewDetails={openEventDetails} />)}
            </div>
          ) : (
            <EmptyState title={noHistoricalRecordsMessage} description={historicalYears.length === 0 ? 'Published years will become available here as verified records are added.' : 'Choose a year with published records to browse the archive.'} />
          )}
        </section>
      </div>
    </section>
  );
}

type EventCardProps = {
  event: EventRecord;
  onViewDetails: (event: EventRecord) => void;
};

function EventCard({ event, onViewDetails }: EventCardProps) {
  return (
    <article className="overflow-hidden rounded-2xl border border-[#083f2b]/10 bg-white shadow-[0_14px_30px_rgba(8,63,43,0.06)]">
      {event.photograph ? <img src={event.photograph} alt={event.name} className="aspect-[16/10] w-full object-cover" /> : <div className="flex aspect-[16/10] flex-col items-center justify-center gap-3 bg-[#083f2b] text-white/55"><ImageOff size={28} /><span className="text-[10px] uppercase tracking-[0.16em]">Photograph unavailable</span></div>}
      <div className="p-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#967600]">{event.date}</p>
        <h4 className="mt-3 font-serif text-2xl leading-tight">{event.name}</h4>
        <p className="mt-3 flex items-center gap-2 text-xs text-[#083f2b]/60"><MapPin size={14} />{event.location}</p>
        <p className="mt-5 text-sm leading-6 text-[#083f2b]/70">{event.shortDescription}</p>
        <button type="button" className="mt-6 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#083f2b] transition hover:text-[#ed1c24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed1c24] focus-visible:ring-offset-4" onClick={() => onViewDetails(event)}>View Details <ArrowUpRight size={15} /></button>
      </div>
    </article>
  );
}

type EmptyStateProps = {
  title: string;
  description: string;
};

function EmptyState({ title, description }: EmptyStateProps) {
  return (
    <div className="mt-8 rounded-2xl border border-dashed border-[#083f2b]/20 bg-white/60 px-6 py-12 text-center sm:px-10">
      <CalendarDays className="mx-auto text-[#ed1c24]" size={26} strokeWidth={1.5} />
      <p className="mx-auto mt-5 max-w-2xl font-serif text-xl leading-snug text-[#083f2b]">{title}</p>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#083f2b]/60">{description}</p>
    </div>
  );
}

export default EventsSection;
