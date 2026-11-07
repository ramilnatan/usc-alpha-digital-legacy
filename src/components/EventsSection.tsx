import { useCallback, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import EventCard from '@/components/EventCard';
import EventDetailModal from '@/components/EventDetailModal';
import FeaturedEvent from '@/components/FeaturedEvent';
import { MEMBER_EVENTS_SAMPLE_NOTICE, memberEvents, type MemberEvent } from '@/data/memberEvents';
import { groupMemberEvents } from '@/lib/memberEvents';

function EventsSection() {
  const [selectedEvent, setSelectedEvent] = useState<MemberEvent | null>(null);
  const groups = useMemo(() => groupMemberEvents(memberEvents, Date.now()), []);
  const handleCloseDetails = useCallback(() => setSelectedEvent(null), []);

  return (
    <section id="events" className="events-section" aria-labelledby="events-title">
      <div className="events-inner">
        <header className="events-heading">
          <p className="events-kicker">Gatherings &amp; Traditions</p>
          <h2 id="events-title" className="events-title">Events &amp; Gatherings</h2>
          <p className="events-intro">
            Where brotherhood meets, memories are made, and our legacy continues.
          </p>
          <p className="events-sample-notice">
            <Info size={14} strokeWidth={1.8} aria-hidden="true" />
            {MEMBER_EVENTS_SAMPLE_NOTICE}
          </p>
        </header>

        {groups.featured && <FeaturedEvent event={groups.featured} onSelect={setSelectedEvent} />}

        <div className="events-subsection">
          <div className="events-subsection-head">
            <h3 className="events-subsection-title">Upcoming Events</h3>
            <p className="events-subsection-copy">
              Gatherings on the calendar, listed in the order they take place.
            </p>
          </div>

          {groups.upcoming.length > 0 ? (
            <div className="events-grid">
              {groups.upcoming.map((event) => (
                <EventCard key={event.id} event={event} variant="upcoming" onSelect={setSelectedEvent} />
              ))}
            </div>
          ) : (
            <p className="events-empty">No upcoming gatherings are scheduled yet.</p>
          )}
        </div>

        <div className="events-subsection events-archive" aria-labelledby="past-events-title">
          <div className="events-subsection-head">
            <p className="events-kicker">The Archive</p>
            <h3 id="past-events-title" className="events-subsection-title">Past Events</h3>
            <p className="events-subsection-copy">
              A keepsake of the gatherings that shaped us, preserved for the next generation.
            </p>
          </div>

          {groups.past.length > 0 ? (
            <div className="events-grid">
              {groups.past.map((event) => (
                <EventCard key={event.id} event={event} variant="past" onSelect={setSelectedEvent} />
              ))}
            </div>
          ) : (
            <p className="events-empty">Past gatherings will appear here once they are archived.</p>
          )}
        </div>
      </div>

      {selectedEvent && <EventDetailModal event={selectedEvent} onClose={handleCloseDetails} />}
    </section>
  );
}

export default EventsSection;
