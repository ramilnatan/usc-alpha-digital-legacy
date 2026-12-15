import { ArrowRight, Sparkles } from 'lucide-react';
import EventMeta from '@/components/EventMeta';
import type { PrivateEvent } from '@/data/events';

interface FeaturedEventProps {
  event: PrivateEvent;
  onSelect: (event: PrivateEvent) => void;
}

function FeaturedEvent({ event, onSelect }: FeaturedEventProps) {
  return (
    <article className="featured-event" aria-labelledby="featured-event-title">
      <div className="featured-event-media">
        {event.poster_url && (
          <img
            src={event.poster_url}
            alt={`${event.title} event poster`}
            loading="lazy"
            decoding="async"
            className="featured-event-image"
          />
        )}
      </div>

      <div className="featured-event-body">
        <span className="featured-event-label">
          <Sparkles size={12} strokeWidth={2} aria-hidden="true" />
          Featured Event
        </span>
        <p className="event-card-category">{event.event_type}</p>
        <h3 id="featured-event-title" className="featured-event-title">{event.title}</h3>
        <EventMeta event={event} />
        {event.summary && <p className="featured-event-summary">{event.summary}</p>}
        <button type="button" className="featured-event-action" onClick={() => onSelect(event)}>
          View Event Details
          <ArrowRight size={15} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

export default FeaturedEvent;
