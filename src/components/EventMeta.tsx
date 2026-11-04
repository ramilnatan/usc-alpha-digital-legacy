import { CalendarDays, Clock, MapPin } from 'lucide-react';
import type { MemberEvent } from '@/data/memberEvents';
import { formatMemberEventDate, formatMemberEventTime } from '@/lib/memberEvents';

interface EventMetaProps {
  event: MemberEvent;
}

function EventMeta({ event }: EventMetaProps) {
  return (
    <ul className="event-meta">
      <li>
        <CalendarDays size={14} strokeWidth={1.8} aria-hidden="true" />
        <span>{formatMemberEventDate(event.startsAt)}</span>
      </li>
      <li>
        <Clock size={14} strokeWidth={1.8} aria-hidden="true" />
        <span>{formatMemberEventTime(event.startsAt)}</span>
      </li>
      <li>
        <MapPin size={14} strokeWidth={1.8} aria-hidden="true" />
        <span>{event.venue}</span>
      </li>
    </ul>
  );
}

export default EventMeta;
