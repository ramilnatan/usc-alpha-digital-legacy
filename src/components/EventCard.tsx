import { ArrowRight } from 'lucide-react';
import EventDateBadge from '@/components/EventDateBadge';
import EventMeta from '@/components/EventMeta';
import type { MemberEvent } from '@/data/memberEvents';

interface EventCardProps {
  event: MemberEvent;
  variant: 'upcoming' | 'past';
  onSelect: (event: MemberEvent) => void;
}

function EventCard({ event, variant, onSelect }: EventCardProps) {
  return (
    <article className={`event-card event-card-${variant}`}>
      <div className="event-card-media">
        <img
          src={event.coverImage.src}
          alt={event.coverImage.alt}
          loading="lazy"
          decoding="async"
          className="event-card-image"
        />
        <EventDateBadge startsAt={event.startsAt} variant={variant} />
      </div>

      <div className="event-card-body">
        <p className="event-card-category">{event.category}</p>
        <h3 className="event-card-title">{event.title}</h3>
        <EventMeta event={event} />
        <p className="event-card-summary">{event.summary}</p>
        <button type="button" className="event-card-action" onClick={() => onSelect(event)}>
          View Details
          <ArrowRight size={14} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

export default EventCard;
