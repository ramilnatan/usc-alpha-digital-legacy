import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, CalendarDays, ImageOff, MapPin } from 'lucide-react';
import { supabase } from '@/lib/supabase';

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

type EventRow = {
  id: string;
  title: string | null;
  event_type: string | null;
  event_date: string | null;
  description: string | null;
  location: string | null;
};

const noHistoricalRecordsMessage = 'No historical event records are available for this period yet. Records may be added as historical information is recovered and verified.';

// en-CA formats as YYYY-MM-DD; Asia/Manila pins "today" to the Philippine calendar
// so the upcoming/historical split is identical for visitors in any timezone.
const today = (): string => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());

function toEventRecord(row: EventRow): EventRecord {
  const date = row.event_date ? row.event_date.slice(0, 10) : '';
  const description = row.description ?? '';
  const excerpt = description.length > 180
    ? `${description.slice(0, 180).replace(/\s+\S*$/, '')}…`
    : description;

  return {
    id: row.id,
    name: row.title ?? 'Untitled event',
    date,
    year: date ? date.slice(0, 4) : '',
    location: row.location ?? '',
    shortDescription: excerpt,
    fullDescription: description,
  };
}

function getEventIdFromHash(hash: string): string | null {
  return hash.startsWith('#events/') ? hash.slice('#events/'.length) : null;
}

type FetchState = {
  status: 'loading' | 'error' | 'ready';
  events: EventRecord[];
};

function EventsSection() {
  const [fetchState, setFetchState] = useState<FetchState>({ status: 'loading', events: [] });
  const [retryCount, setRetryCount] = useState(0);
  const [selectedYear, setSelectedYear] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(() => getEventIdFromHash(window.location.hash));

  useEffect(() => {
    const handleHashChange = (): void => {
      setSelectedEventId(getEventIdFromHash(window.location.hash));
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadEvents = async (): Promise<void> => {
      const { data, error } = await supabase
        .from('events')
        .select('id, title, event_type, event_date, description, location')
        .order('event_date', { ascending: false });

      if (cancelled) return;

      if (error) {
        setFetchState({ status: 'error', events: [] });
        return;
      }

      setFetchState({ status: 'ready', events: (data as EventRow[]).map(toEventRecord) });
    };

    void loadEvents();

    return () => {
      cancelled = true;
    };
  }, [retryCount]);

  const { status, events } = fetchState;
  const selectedEvent = events.find((event) => event.id === selectedEventId) ?? null;
  const upcomingEvents = useMemo(() => events.filter((event) => event.date >= today()), [events]);
  const historicalYears = useMemo(() => Array.from(new Set(events.map((event) => event.year))).sort((first, second) => Number(second) - Number(first)), [events]);
  const historicalEvents = selectedYear ? events.filter((event) => event.year === selectedYear) : [];

  const openEventDetails = (event: EventRecord): void => {
    window.location.hash = `events/${event.id}`;
  };

  const returnToEvents = (): void => {
    window.location.hash = 'events';
  };

  if (status === 'loading') {
    return (
      <section id="events" className="scroll-mt-24 bg-[#f7f7f2] text-[#083f2b]">
        <div className="mx-auto max-w-[1440px] px-6 py-24 sm:px-10 sm:py-32 lg:px-16">
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#083f2b]/20 border-t-[#ed1c24]" aria-hidden="true" />
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#083f2b]/60">Loading the event archive…</p>
          </div>
        </div>
      </section>
    );
  }

  if (status === 'error') {
    return (
      <section id="events" className="scroll-mt-24 bg-[#f7f7f2] text-[#083f2b]">
        <div className="mx-auto max-w-[1440px] px-6 py-24 sm:px-10 sm:py-32 lg:px-16">
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <CalendarDays className="text-[#ed1c24]" size={28} strokeWidth={1.5} />
            <p className="max-w-xl font-serif text-xl leading-snug text-[#083f2b]">The event archive could not be loaded right now.</p>
            <p className="max-w-md text-sm leading-6 text-[#083f2b]/60">Please try again in a moment. If the problem continues, the archive may be temporarily unavailable.</p>
            <button
              type="button"
              className="mt-2 inline-flex items-center gap-2 rounded-lg border border-[#083f2b]/20 bg-white px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#083f2b] transition hover:text-[#ed1c24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed1c24] focus-visible:ring-offset-4"
              onClick={() => setRetryCount((count) => count + 1)}
            >
              Try again
            </button>
          </div>
        </div>
      </section>
    );
  }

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
              {selectedEvent.location && (
                <span className="inline-flex items-center gap-2"><MapPin size={16} />{selectedEvent.location}</span>
              )}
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
        {event.location && <p className="mt-3 flex items-center gap-2 text-xs text-[#083f2b]/60"><MapPin size={14} />{event.location}</p>}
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
