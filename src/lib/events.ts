import { publicSupabase } from '@/lib/publicSupabase';
import {
  EVENT_POSTERS_BUCKET,
  type EventAdditionalDetail,
  type EventDateRange,
  type EventStatus,
  type PrivateEvent,
  type PrivateEventGroups,
  type PublicEvent,
} from '@/data/events';

interface PrivateEventRow {
  id: string;
  title: string;
  event_type: string;
  event_date: string | null;
  description: string;
  location: string | null;
  created_at: string;
  updated_at: string;
  starts_at: string | null;
  ends_at: string | null;
  summary: string;
  poster_storage_path: string | null;
  status: string;
  is_featured: boolean;
  additional_details: unknown;
}

interface PublicEventRow {
  id: string;
  title: string;
  event_type: string;
  event_date: string | null;
  description: string;
  location: string | null;
  starts_at: string | null;
  ends_at: string | null;
  summary: string;
  poster_storage_path: string;
}

const EVENT_TIME_ZONE = 'Asia/Manila';

const monthFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: EVENT_TIME_ZONE,
  month: 'short',
});
const dayFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: EVENT_TIME_ZONE,
  day: 'numeric',
});
const yearFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: EVENT_TIME_ZONE,
  year: 'numeric',
});
const longDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: EVENT_TIME_ZONE,
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});
const timeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: EVENT_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
});

const EVENT_POSTER_PATH_PATTERN =
  /^events\/[0-9a-fA-F-]{36}\/[0-9a-fA-F-]{36}\.(jpg|jpeg|png|webp)$/;

function isEventStatus(value: string): value is EventStatus {
  return value === 'DRAFT'
    || value === 'PUBLISHED'
    || value === 'CANCELLED'
    || value === 'POSTPONED';
}

function readAdditionalDetails(value: unknown): EventAdditionalDetail[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item): EventAdditionalDetail[] => {
    if (
      typeof item === 'object'
      && item !== null
      && 'label' in item
      && 'value' in item
      && typeof item.label === 'string'
      && typeof item.value === 'string'
    ) {
      return [{ label: item.label, value: item.value }];
    }

    return [];
  });
}

function validateEventIdentity(id: string, title: string): void {
  if (!id || !title.trim()) {
    throw new Error('An Event record is missing its ID or title.');
  }
}

function validatePosterPath(storagePath: string, eventId: string): void {
  if (!EVENT_POSTER_PATH_PATTERN.test(storagePath)) {
    throw new Error('An Event poster has an invalid storage path.');
  }

  const pathEventId = storagePath.split('/')[1];
  if (pathEventId?.toLowerCase() !== eventId.toLowerCase()) {
    throw new Error('An Event poster path does not match its Event record.');
  }
}

export function getEventPosterPublicUrl(
  storagePath: string | null,
  eventId: string,
): string | null {
  if (!storagePath) {
    return null;
  }

  validatePosterPath(storagePath, eventId);

  const { data } = publicSupabase.storage
    .from(EVENT_POSTERS_BUCKET)
    .getPublicUrl(storagePath);

  if (!data.publicUrl) {
    throw new Error('A public Event poster URL could not be created.');
  }

  return data.publicUrl;
}

export function toPrivateEvent(row: PrivateEventRow): PrivateEvent {
  validateEventIdentity(row.id, row.title);

  if (!isEventStatus(row.status)) {
    throw new Error(`Event ${row.id} has an unrecognized publication status.`);
  }

  return {
    id: row.id,
    title: row.title,
    event_type: row.event_type,
    event_date: row.event_date,
    description: row.description,
    location: row.location,
    created_at: row.created_at,
    updated_at: row.updated_at,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
    summary: row.summary,
    poster_storage_path: row.poster_storage_path,
    poster_url: getEventPosterPublicUrl(row.poster_storage_path, row.id),
    status: row.status,
    is_featured: row.is_featured,
    additional_details: readAdditionalDetails(row.additional_details),
  };
}

export function toPublicEvent(row: PublicEventRow): PublicEvent {
  validateEventIdentity(row.id, row.title);
  validatePosterPath(row.poster_storage_path, row.id);

  const posterUrl = getEventPosterPublicUrl(row.poster_storage_path, row.id);
  if (!posterUrl) {
    throw new Error(`Published Event ${row.id} is missing its poster.`);
  }

  return {
    id: row.id,
    title: row.title,
    event_type: row.event_type,
    event_date: row.event_date,
    description: row.description,
    location: row.location,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
    summary: row.summary,
    poster_storage_path: row.poster_storage_path,
    poster_url: posterUrl,
  };
}

export interface EventDateParts {
  month: string;
  day: string;
  year: string;
}

function parseEventDateTime(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error('An Event contains an invalid date or time.');
  }
  return date;
}

export function getEventDateParts(startsAt: string): EventDateParts {
  const date = parseEventDateTime(startsAt);
  return {
    month: monthFormatter.format(date),
    day: dayFormatter.format(date),
    year: yearFormatter.format(date),
  };
}

export function formatEventDate(startsAt: string): string {
  return longDateFormatter.format(parseEventDateTime(startsAt));
}

export function formatEventTime(startsAt: string): string {
  return `${timeFormatter.format(parseEventDateTime(startsAt))} PHT`;
}

function getStartTimestamp(event: EventDateRange): number {
  return event.starts_at ? Date.parse(event.starts_at) : Number.NaN;
}

function getEndTimestamp(event: EventDateRange): number {
  return event.ends_at ? Date.parse(event.ends_at) : Number.NaN;
}

export function groupPrivateEvents(
  events: readonly PrivateEvent[],
  referenceTime = Date.now(),
): PrivateEventGroups {
  const published = events.filter((event) => event.status === 'PUBLISHED');

  const upcoming = published
    .filter((event) => getEndTimestamp(event) > referenceTime)
    .sort((a, b) => getStartTimestamp(a) - getStartTimestamp(b));

  const past = published
    .filter((event) => getEndTimestamp(event) <= referenceTime)
    .sort((a, b) => getEndTimestamp(b) - getEndTimestamp(a));

  const featured = upcoming.find((event) => event.is_featured) ?? null;

  return {
    featured,
    upcoming: upcoming.filter((event) => event.id !== featured?.id),
    past,
  };
}

export function getNextEventExpiryTimestamp(
  events: readonly EventDateRange[],
): number | null {
  const now = Date.now();
  const futureExpiries = events
    .map(getEndTimestamp)
    .filter((timestamp) => Number.isFinite(timestamp) && timestamp > now);

  return futureExpiries.length > 0 ? Math.min(...futureExpiries) : null;
}

export function getEventsErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return 'An unexpected error occurred while loading Events. Please try again.';
}
