import { getMemberEventDateParts } from '@/lib/memberEvents';

interface EventDateBadgeProps {
  startsAt: string;
  variant: 'upcoming' | 'past';
}

function EventDateBadge({ startsAt, variant }: EventDateBadgeProps) {
  const { month, day, year } = getMemberEventDateParts(startsAt);

  return (
    <div className={`event-date-badge event-date-badge-${variant}`} aria-hidden="true">
      <span className="event-date-badge-month">{month}</span>
      <span className="event-date-badge-day">{day}</span>
      <span className="event-date-badge-year">{year}</span>
    </div>
  );
}

export default EventDateBadge;
