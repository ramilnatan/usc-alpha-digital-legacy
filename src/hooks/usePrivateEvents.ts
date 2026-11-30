import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

import { PRIVATE_EVENT_SELECT, type PrivateEvent } from '@/data/events';

import {
  getEventsErrorMessage,
  getNextEventExpiryTimestamp,
  toPrivateEvent,
} from '@/lib/events';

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

// Browsers clamp or overflow timer delays above the signed 32-bit limit.
const MAX_TIMEOUT_DELAY_MS = 2_147_483_647;
const EXPIRY_REFRESH_BUFFER_MS = 250;

export function usePrivateEvents(enabled = true) {
  const [events, setEvents] = useState<PrivateEvent[]>([]);
  const [isLoading, setIsLoading] = useState(enabled);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    if (!enabled) {
      setEvents([]);
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const { data, error } = await supabase
        .from('events')
        .select(PRIVATE_EVENT_SELECT)
        .order('starts_at', { ascending: true, nullsFirst: false });

      if (error) {
        throw new Error(error.message);
      }

      if (!Array.isArray(data)) {
        throw new Error('Events returned an unexpected response. Please refresh and try again.');
      }

      setEvents((data as unknown as PrivateEventRow[]).map(toPrivateEvent));
    } catch (error) {
      setLoadError(getEventsErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Refresh at the next published Event end time so an already-open page
  // reclassifies it without treating drafts or cancelled Events as expiries.
  useEffect(() => {
    const publishedEvents = events.filter((event) => event.status === 'PUBLISHED');
    const nextExpiry = getNextEventExpiryTimestamp(publishedEvents);

    if (nextExpiry === null) {
      return;
    }

    const remainingDelay = nextExpiry - Date.now() + EXPIRY_REFRESH_BUFFER_MS;
    const timeoutDelay = Math.min(
      Math.max(remainingDelay, EXPIRY_REFRESH_BUFFER_MS),
      MAX_TIMEOUT_DELAY_MS,
    );

    // For distant Events, this is a safe checkpoint. When it fires, refresh()
    // reloads the records and this effect schedules the remaining interval.
    const timeout = window.setTimeout(() => {
      void refresh();
    }, timeoutDelay);

    return () => window.clearTimeout(timeout);
  }, [events, refresh]);

  return {
    events,
    isLoading,
    loadError,
    refresh,
  };
}
