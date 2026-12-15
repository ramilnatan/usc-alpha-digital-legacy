import { ArrowRight } from 'lucide-react';
import EventDateBadge from '@/components/EventDateBadge';
import EventMeta from '@/components/EventMeta';
import type { PrivateEvent } from '@/data/events';

interface EventCardProps {
  event: PrivateEvent;
  variant: 'upcoming' | 'past';
  onSelect: (event: PrivateEvent) => void;
}

function EventCard({ event, variant, onSelect }: EventCardProps) {
  return (
    <article className={`event-card event-card-${variant}`}>
      <div className="event-card-media">
        {event.poster_url && (
          <img
            src={event.poster_url}
            alt={`${event.title} event poster`}
            loading="lazy"
            decoding="async"
            className="event-card-image"
          />
        )}
      </div>

      <div className="event-card-body">
        {event.starts_at && <EventDateBadge startsAt={event.starts_at} variant={variant} />}
        <p className="event-card-category">{event.event_type}</p>
        <h3 className="event-card-title">{event.title}</h3>
        <EventMeta event={event} />
        {event.summary && <p className="event-card-summary">{event.summary}</p>}
        <button type="button" className="event-card-action" onClick={() => onSelect(event)}>
          View Details
          <ArrowRight size={14} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

export default EventCard;
