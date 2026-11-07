import { ArrowRight, Sparkles } from 'lucide-react';
import EventMeta from '@/components/EventMeta';
import type { MemberEvent } from '@/data/memberEvents';

interface FeaturedEventProps {
  event: MemberEvent;
  onSelect: (event: MemberEvent) => void;
}

function FeaturedEvent({ event, onSelect }: FeaturedEventProps) {
  return (
    <article className="featured-event" aria-labelledby="featured-event-title">
      <div className="featured-event-media">
        <img
          src={event.coverImage.src}
          alt={event.coverImage.alt}
          loading="lazy"
          decoding="async"
          className="featured-event-image"
        />
        <span className="featured-event-label">
          <Sparkles size={12} strokeWidth={2} aria-hidden="true" />
          Featured Event
        </span>
      </div>

      <div className="featured-event-body">
        <p className="event-card-category">{event.category}</p>
        <h3 id="featured-event-title" className="featured-event-title">{event.title}</h3>
        <EventMeta event={event} />
        <p className="featured-event-summary">{event.summary}</p>
        <button type="button" className="featured-event-action" onClick={() => onSelect(event)}>
          View Event Details
          <ArrowRight size={15} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

export default FeaturedEvent;
