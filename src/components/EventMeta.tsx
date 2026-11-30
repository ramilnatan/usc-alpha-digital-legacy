import { CalendarDays, Clock, MapPin } from 'lucide-react';
import type { PrivateEvent } from '@/data/events';
import { formatEventDate, formatEventTime } from '@/lib/events';

interface EventMetaProps {
  event: PrivateEvent;
}

function EventMeta({ event }: EventMetaProps) {
  return (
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
      <li>
        <MapPin size={14} strokeWidth={1.8} aria-hidden="true" />
        <span>{event.location || 'Location to be announced'}</span>
      </li>
    </ul>
  );
}

export default EventMeta;
