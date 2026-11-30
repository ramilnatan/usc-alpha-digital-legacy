import { CalendarDays, Clock, MapPin, RefreshCw } from 'lucide-react';
import EventDateBadge from '@/components/EventDateBadge';
import { type PublicEvent } from '@/data/events';
import { formatEventDate, formatEventTime } from '@/lib/events';
import { usePublicEvents } from '@/hooks/usePublicEvents';

function PublicEventCard({ event }: { event: PublicEvent }) {
  const description = event.summary.trim() || event.description.trim();

  return (
    <article className="event-card public-event-card">
      <div className="event-card-media">
        <img
          src={event.poster_url}
          alt={`${event.title} event poster`}
          loading="lazy"
          decoding="async"
          className="event-card-image"
        />
        {event.starts_at && (
          <EventDateBadge startsAt={event.starts_at} variant="upcoming" />
        )}
      </div>

      <div className="event-card-body">
        <p className="event-card-category">{event.event_type}</p>
        <h3 className="event-card-title">{event.title}</h3>

        <ul className="event-meta">
          {event.starts_at && (
            <>
              <li>
                <CalendarDays size={14} strokeWidth={1.8} aria-hidden="true" />
                <span>{formatEventDate(event.starts_at)}</span>
              </li>
              <li>
                <Clock size={14} strokeWidth={1.8} aria-hidden="true" />
                <span>{formatEventTime(event.starts_at)}</span>
              </li>
            </>
          )}
          {event.location && (
            <li>
              <MapPin size={14} strokeWidth={1.8} aria-hidden="true" />
              <span>{event.location}</span>
            </li>
          )}
        </ul>

        {description && <p className="event-card-summary">{description}</p>}
      </div>
    </article>
  );
}

function PublicEventsSection() {
  const { events, isLoading, loadError, refresh } = usePublicEvents();

  return (
    <section id="public-events" className="public-events-section">
      <div className="public-events-inner">
        <div className="public-events-heading">
          <p className="public-events-kicker">Chapter Gatherings</p>
          <h2>Events at USC Alpha</h2>
          <p>
            Moments of brotherhood, service, and remembrance that continue to shape the USC Alpha story.
          </p>
        </div>

        {loadError && (
          <div className="public-events-empty" role="alert">
            <h3>Upcoming events are temporarily unavailable.</h3>
            <p>Please try again in a moment.</p>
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

        {isLoading && events.length === 0 && !loadError && (
          <p className="public-events-empty" role="status" aria-live="polite">
            Loading upcoming USC Alpha events…
          </p>
        )}

        {!isLoading && !loadError && events.length === 0 && (
          <div className="public-events-empty" role="status">
            <div className="public-events-empty-icon" aria-hidden="true">
              <CalendarDays size={21} strokeWidth={1.5} />
            </div>
            <h3>There are currently no upcoming events for USC Alpha.</h3>
            <p>Published chapter gatherings will appear here with their event details and posters.</p>
          </div>
        )}

        {events.length > 0 && (
          <div className="public-events-grid">
            {events.map((event) => (
              <PublicEventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default PublicEventsSection;
