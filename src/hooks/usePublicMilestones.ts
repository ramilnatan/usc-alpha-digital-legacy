import { useCallback, useEffect, useState } from 'react';

import {
  PUBLIC_MILESTONE_SELECT,
  type PublicMilestone,
} from '@/data/milestones';

import {
  getMilestonesErrorMessage,
  toPublicMilestone,
} from '@/lib/milestones';

import { publicSupabase } from '@/lib/publicSupabase';

interface PublicMilestoneRow {
  id: unknown;
  title: unknown;
  year: unknown;
  description: unknown;
  photo_path: unknown;
}

export function usePublicMilestones(enabled = true) {
  const [milestones, setMilestones] = useState<PublicMilestone[]>([]);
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
      const { data, error } = await publicSupabase
        .from('milestones')
        .select(PUBLIC_MILESTONE_SELECT)
        .order('year', { ascending: true })
        .order('title', { ascending: true });

      if (error) {
        throw new Error(error.message);
      }

      if (!Array.isArray(data)) {
        throw new Error(
          'Public Milestones returned an unexpected response. Please refresh and try again.',
        );
      }

      setMilestones(
        (data as unknown as PublicMilestoneRow[]).map(toPublicMilestone),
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