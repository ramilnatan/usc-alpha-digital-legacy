export const EVENT_POSTERS_BUCKET = 'usc-alpha-event-posters';

export const PRIVATE_EVENT_SELECT = [
  'id',
  'title',
  'event_type',
  'event_date',
  'description',
  'location',
  'created_at',
  'updated_at',
  'starts_at',
  'ends_at',
  'summary',
  'poster_storage_path',
  'status',
  'is_featured',
  'additional_details',
].join(',');

// Keep this list explicit: anon has column-level SELECT grants only for these fields.
export const PUBLIC_EVENT_SELECT = [
  'id',
  'title',
  'event_type',
  'event_date',
  'description',
  'location',
  'starts_at',
  'ends_at',
  'summary',
  'poster_storage_path',
].join(',');

export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'CANCELLED' | 'POSTPONED';

export interface EventAdditionalDetail {
  label: string;
  value: string;
}

export interface PrivateEvent {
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
  poster_url: string | null;
  status: EventStatus;
  is_featured: boolean;
  additional_details: EventAdditionalDetail[];
}

export interface PublicEvent {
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
  poster_url: string;
}

export interface EventDateRange {
  starts_at: string | null;
  ends_at: string | null;
}

export interface PrivateEventGroups {
  featured: PrivateEvent | null;
  upcoming: PrivateEvent[];
  past: PrivateEvent[];
}
