import { useCallback, useEffect, useState } from 'react';

import {
  PRIVATE_MILESTONE_SELECT,
  type PrivateMilestone,
} from '@/data/milestones';

import {
  getMilestonesErrorMessage,
  toPrivateMilestone,
} from '@/lib/milestones';

import { supabase } from '@/lib/supabase';

interface PrivateMilestoneRow {
  id: unknown;
  title: unknown;
  year: unknown;
  description: unknown;
  photo_path: unknown;
  publication_status: unknown;
  created_at: unknown;
  updated_at: unknown;
}

export function usePrivateMilestones(enabled = true) {
  const [milestones, setMilestones] = useState<PrivateMilestone[]>([]);
  const [isLoading, setIsLoading] = useState(enabled);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    if (!enabled) {
      setMilestones([]);
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const { data, error } = await supabase
        .from('milestones')
        .select(PRIVATE_MILESTONE_SELECT)
        .order('year', { ascending: true })
        .order('created_at', { ascending: true });

      if (error) {
        throw new Error(error.message);
      }

      if (!Array.isArray(data)) {
        throw new Error(
          'Milestones returned an unexpected response. Please refresh and try again.',
        );
      }

      setMilestones(
        (data as unknown as PrivateMilestoneRow[]).map(toPrivateMilestone),
      );
    } catch (error) {
      setLoadError(getMilestonesErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    milestones,
    isLoading,
    loadError,
    refresh,
  };
}