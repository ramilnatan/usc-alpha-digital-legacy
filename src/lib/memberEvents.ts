import type { MemberEvent } from '@/data/memberEvents';

const EVENT_TIME_ZONE = 'Asia/Manila';

const monthFormatter = new Intl.DateTimeFormat('en-US', { timeZone: EVENT_TIME_ZONE, month: 'short' });
const dayFormatter = new Intl.DateTimeFormat('en-US', { timeZone: EVENT_TIME_ZONE, day: 'numeric' });
const yearFormatter = new Intl.DateTimeFormat('en-US', { timeZone: EVENT_TIME_ZONE, year: 'numeric' });
const longDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: EVENT_TIME_ZONE,
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});
const timeFormatter = new Intl.DateTimeFormat('en-US', { timeZone: EVENT_TIME_ZONE, hour: 'numeric', minute: '2-digit' });

export interface MemberEventDateParts {
  month: string;
  day: string;
  year: string;
}

export interface MemberEventGroups {
  featured: MemberEvent | null;
  upcoming: MemberEvent[];
  past: MemberEvent[];
}

function getStartTime(event: MemberEvent): number {
  return Date.parse(event.startsAt);
}

export function getMemberEventDateParts(startsAt: string): MemberEventDateParts {
  const date = new Date(startsAt);
  return {
    month: monthFormatter.format(date),
    day: dayFormatter.format(date),
    year: yearFormatter.format(date),
  };
}

export function formatMemberEventDate(startsAt: string): string {
  return longDateFormatter.format(new Date(startsAt));
}

export function formatMemberEventTime(startsAt: string): string {
  return `${timeFormatter.format(new Date(startsAt))} PHT`;
}

export function groupMemberEvents(events: readonly MemberEvent[], referenceTime: number): MemberEventGroups {
  const datedEvents = events.filter((event) => !Number.isNaN(getStartTime(event)));

  const upcoming = datedEvents
    .filter((event) => getStartTime(event) >= referenceTime)
    .sort((a, b) => getStartTime(a) - getStartTime(b));

  const past = datedEvents
    .filter((event) => getStartTime(event) < referenceTime)
    .sort((a, b) => getStartTime(b) - getStartTime(a));

  const featured = upcoming.find((event) => event.isFeatured) ?? null;

  return {
    featured,
    upcoming: upcoming.filter((event) => event !== featured),
    past,
  };
}
