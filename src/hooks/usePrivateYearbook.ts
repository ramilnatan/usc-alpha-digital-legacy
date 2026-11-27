import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { YearbookMember } from '@/data/yearbookRecords';

interface PrivateYearbookRpcRecord {
  master_member_id: string;
  member_id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  membership_type: string | null;
  membership_year: number;
  membership_month: number | null;
  photo_storage_path: string | null;
  biography: string | null;
  personal_reflections: string | null;
  message_to_future_generations: string | null;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'An unexpected error occurred while loading the Yearbook. Please try again.';
}

function toYearbookMember(record: PrivateYearbookRpcRecord): YearbookMember {
  if (!record.master_member_id || !record.member_id) {
    throw new Error('A Yearbook record is missing its Master Member identity.');
  }

  return {
    id: record.master_member_id,
    member_id: record.member_id,
    first_name: record.first_name,
    middle_name: record.middle_name,
    last_name: record.last_name,
    suffix: record.suffix,
    membership_type: record.membership_type,
    membership_year: record.membership_year,
    membership_month: record.membership_month,
    // Private storage paths are not browser image URLs.
    // Portraits remain on the designed placeholder until secure access is implemented.
    photo: null,
    biography: record.biography,
    personal_reflections: record.personal_reflections,
    message_to_future_generations: record.message_to_future_generations,
  };
}

export function usePrivateYearbook(enabled = true) {
  const [members, setMembers] = useState<YearbookMember[]>([]);
  const [isLoading, setIsLoading] = useState(enabled);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    if (!enabled) {
      setMembers([]);
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const { data, error } = await supabase.rpc('get_private_yearbook');

      if (error) {
        throw new Error(error.message);
      }

      if (!Array.isArray(data)) {
        throw new Error('The Yearbook returned an unexpected response. Please refresh and try again.');
      }

      const records = data as PrivateYearbookRpcRecord[];
      setMembers(records.map(toYearbookMember));
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    members,
    isLoading,
    loadError,
    refresh,
  };
}