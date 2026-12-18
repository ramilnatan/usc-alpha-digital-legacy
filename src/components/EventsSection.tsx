import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import EventCard from '@/components/EventCard';
import EventDetailModal from '@/components/EventDetailModal';
import FeaturedEvent from '@/components/FeaturedEvent';
import type { PrivateEvent } from '@/data/events';
import { groupPrivateEvents } from '@/lib/events';
import { usePrivateEvents } from '@/hooks/usePrivateEvents';

interface EventsSectionProps {
  refreshToken?: number;
}

function EventsSection({ refreshToken = 0 }: EventsSectionProps) {
  const [selectedEvent, setSelectedEvent] = useState<PrivateEvent | null>(null);
  const { events, isLoading, loadError, refresh } = usePrivateEvents();
  const groups = useMemo(() => groupPrivateEvents(events, Date.now()), [events]);
  const handleCloseDetails = useCallback(() => setSelectedEvent(null), []);

  useEffect(() => {
    if (refreshToken > 0) {
      void refresh();
    }
  }, [refreshToken, refresh]);

  const hasPublishedEvents = Boolean(
    groups.featured || groups.upcoming.length > 0 || groups.past.length > 0,
  );

  return (
    <section id="events" className="events-section" aria-labelledby="events-title">
      <div className="events-inner">
        <header className="events-heading">
          <p className="events-kicker">Gatherings &amp; Traditions</p>
          <h2 id="events-title" className="events-title">Events &amp; Gatherings</h2>
          <p className="events-intro">
            Where brotherhood meets, memories are made, and our legacy continues.
          </p>
        </header>

        {isLoading && !hasPublishedEvents && !loadError && (
          <p className="events-empty" role="status" aria-live="polite">
            Loading USC Alpha gatherings…
          </p>
        )}

        {loadError && (
          <div className="directory-note" role="alert">
            <span>
              Events could not be refreshed. {hasPublishedEvents ? 'Previously loaded events remain visible. ' : ''}
              {loadError}
            </span>
            <button
              type="button"
              className="event-card-action"
              onClick={() => void refresh()}
              disabled={isLoading}
            >
              <RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" />
              {isLoading ? 'Refreshing…' : 'Try Again'}
            </button>
          </div>
        )}

        {!isLoading && !loadError && !hasPublishedEvents && (
          <p className="events-empty" role="status">
            There are no published gatherings to display yet.
          </p>
        )}

        {hasPublishedEvents && (
          <>
            {groups.featured && (
              <FeaturedEvent event={groups.featured} onSelect={setSelectedEvent} />
            )}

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
              ) : !groups.featured ? (
                <p className="events-empty">No upcoming gatherings are scheduled yet.</p>
              ) : null}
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
                <p className="events-empty">Past gatherings will appear here once an event has ended.</p>
              )}
            </div>
          </>
        )}
      </div>

      {selectedEvent && (
        <EventDetailModal event={selectedEvent} onClose={handleCloseDetails} />
      )}
    </section>
  );
}

export default EventsSection;
