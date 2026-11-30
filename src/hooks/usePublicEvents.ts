import { useCallback, useEffect, useState } from 'react';

import { PUBLIC_EVENT_SELECT, type PublicEvent } from '@/data/events';

import {
  getEventsErrorMessage,
  getNextEventExpiryTimestamp,
  toPublicEvent,
} from '@/lib/events';

import { publicSupabase } from '@/lib/publicSupabase';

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

// Browsers clamp or overflow timer delays above the signed 32-bit limit.
const MAX_TIMEOUT_DELAY_MS = 2_147_483_647;
const EXPIRY_REFRESH_BUFFER_MS = 250;

export function usePublicEvents(enabled = true) {
  const [events, setEvents] = useState<PublicEvent[]>([]);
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
      const currentTime = new Date().toISOString();
      const { data, error } = await publicSupabase
        .from('events')
        // Keep this explicit select aligned with the anon column grants.
        .select(PUBLIC_EVENT_SELECT)
        .gt('ends_at', currentTime)
        .not('poster_storage_path', 'is', null)
        .order('starts_at', { ascending: true, nullsFirst: false });

      if (error) {
        throw new Error(error.message);
      }

      if (!Array.isArray(data)) {
        throw new Error('Public Events returned an unexpected response. Please refresh and try again.');
      }

      setEvents((data as unknown as PublicEventRow[]).map(toPublicEvent));
    } catch (error) {
      setLoadError(getEventsErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // The RLS policy also checks ends_at. Refresh removes expired cards from an
  // already-open public page without requiring the visitor to reload it.
  useEffect(() => {
    const nextExpiry = getNextEventExpiryTimestamp(events);

    if (nextExpiry === null) {
      return;
    }

    const remainingDelay = nextExpiry - Date.now() + EXPIRY_REFRESH_BUFFER_MS;
    const timeoutDelay = Math.min(
      Math.max(remainingDelay, EXPIRY_REFRESH_BUFFER_MS),
      MAX_TIMEOUT_DELAY_MS,
    );

    // For distant Events, refresh at a safe checkpoint and schedule the
    // remaining interval again instead of passing an oversized timer delay.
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
