import { useCallback, useEffect, useRef, useState } from 'react';

import {
  GALLERY_SUBMISSION_SELECT,
  type GallerySubmissionRecord,
} from '@/data/gallery';

import { toGallerySubmissionRecord } from '@/lib/gallery';

import { supabase } from '@/lib/supabase';

export interface AdminGalleryContributor {
  id: string;
  member_id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Unable to load Gallery contributions. Please refresh and try again.';
}

export function useAdminGallerySubmissions(enabled = true) {
  const [submissions, setSubmissions] =
    useState<GallerySubmissionRecord[]>([]);
  const [contributors, setContributors] =
    useState<Map<string, AdminGalleryContributor>>(() => new Map());
  const [isLoading, setIsLoading] = useState(enabled);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [contributorLookupError, setContributorLookupError] =
    useState<string | null>(null);

  const requestSequenceRef = useRef(0);

  const refresh = useCallback(async (): Promise<void> => {
    const requestId = ++requestSequenceRef.current;

    if (!enabled) {
      setSubmissions([]);
      setContributors(new Map());
      setLoadError(null);
      setContributorLookupError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    setContributorLookupError(null);

    try {
      const { data, error } = await supabase
        .from('gallery_submissions')
        .select(GALLERY_SUBMISSION_SELECT)
        .order('created_at', { ascending: false });

      if (requestId !== requestSequenceRef.current) return;

      if (error) {
        throw new Error(error.message);
      }

      if (!Array.isArray(data)) {
        throw new Error('The Gallery returned an unexpected response.');
      }

      const loadedSubmissions = data.map(toGallerySubmissionRecord);
      const contributorIds = Array.from(
        new Set(
          loadedSubmissions.map(
            (submission) => submission.contributor_master_member_id,
          ),
        ),
      );

      const contributorMap = new Map<string, AdminGalleryContributor>();
      let lookupMessage: string | null = null;

      if (contributorIds.length > 0) {
        const { data: contributorData, error: contributorError } =
          await supabase
            .from('master_members')
            .select('id, member_id, first_name, middle_name, last_name, suffix')
            .in('id', contributorIds);

        if (requestId !== requestSequenceRef.current) return;

        if (contributorError || !Array.isArray(contributorData)) {
          lookupMessage =
            'Some contributor profiles are unavailable under current member visibility rules.';
        } else {
          const loadedContributors =
            contributorData as unknown as AdminGalleryContributor[];

          for (const contributor of loadedContributors) {
            if (
              typeof contributor.id === 'string'
              && typeof contributor.member_id === 'string'
              && typeof contributor.first_name === 'string'
              && typeof contributor.last_name === 'string'
            ) {
              contributorMap.set(contributor.id, contributor);
            }
          }

          if (contributorMap.size < contributorIds.length) {
            lookupMessage =
              'Some contributor profiles are unavailable under current member visibility rules.';
          }
        }
      }

      if (requestId !== requestSequenceRef.current) return;

      setSubmissions(loadedSubmissions);
      setContributors(contributorMap);
      setContributorLookupError(lookupMessage);
    } catch (error) {
      if (requestId !== requestSequenceRef.current) return;

      setSubmissions([]);
      setContributors(new Map());
      setLoadError(getErrorMessage(error));
    } finally {
      if (requestId === requestSequenceRef.current) {
        setIsLoading(false);
      }
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();

    return () => {
      requestSequenceRef.current += 1;
    };
  }, [refresh]);

  return {
    submissions,
    contributors,
    isLoading,
    loadError,
    contributorLookupError,
    refresh,
  };
}