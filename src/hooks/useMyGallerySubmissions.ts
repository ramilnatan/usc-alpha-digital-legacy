import { useCallback, useEffect, useRef, useState } from 'react';

import {
  GALLERY_SUBMISSION_SELECT,
  type GallerySubmissionRecord,
} from '@/data/gallery';

import { toGallerySubmissionRecord } from '@/lib/gallery';

import { supabase } from '@/lib/supabase';

const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred while loading your Gallery contributions. Please try again.';
}

export function useMyGallerySubmissions(enabled = true) {
  const [submissions, setSubmissions] = useState<GallerySubmissionRecord[]>([]);
  const [hasMemberIdentity, setHasMemberIdentity] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestSequenceRef = useRef(0);
  const masterMemberIdRef = useRef<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    const requestId = ++requestSequenceRef.current;

    if (!enabled) {
      setSubmissions([]);
      setHasMemberIdentity(null);
      masterMemberIdRef.current = null;
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      // Resolve the current user's permanent Master Member identity.
      const { data: identityData, error: identityError } = await supabase.rpc(
        'get_my_member_yearbook_story',
      );

      if (requestId !== requestSequenceRef.current) return;

      if (identityError) {
        throw new Error(identityError.message);
      }

      const identityRow = Array.isArray(identityData)
        ? identityData[0]
        : identityData;

      // An account without an active linked Master Member has no
      // member-specific Gallery contribution history.
      if (identityRow === null || identityRow === undefined) {
        setSubmissions([]);
        setHasMemberIdentity(false);
        masterMemberIdRef.current = null;
        return;
      }

      if (
        typeof identityRow !== 'object'
        || !('master_member_id' in identityRow)
        || typeof identityRow.master_member_id !== 'string'
        || !UUID_PATTERN.test(identityRow.master_member_id)
      ) {
        setSubmissions([]);
        setHasMemberIdentity(false);
        masterMemberIdRef.current = null;
        throw new Error(
          'Your active Master Member identity could not be verified. Please refresh your account and try again.',
        );
      }

      const masterMemberId = identityRow.master_member_id;

      if (
        masterMemberIdRef.current !== null
        && masterMemberIdRef.current !== masterMemberId
      ) {
        setSubmissions([]);
      }

      masterMemberIdRef.current = masterMemberId;
      setHasMemberIdentity(true);

      // Always restrict the requested history to this authenticated identity.
      // RLS remains the database authorization boundary.
      const { data, error } = await supabase
        .from('gallery_submissions')
        .select(GALLERY_SUBMISSION_SELECT)
        .eq('contributor_master_member_id', masterMemberId)
        .order('created_at', { ascending: false });

      if (requestId !== requestSequenceRef.current) return;

      if (error) {
        throw new Error(error.message);
      }

      if (!Array.isArray(data)) {
        throw new Error(
          'Your Gallery contributions returned an unexpected response. Please refresh and try again.',
        );
      }

      const loadedSubmissions = data.map(toGallerySubmissionRecord);

      // Defense in depth: never display a record belonging to another member.
      if (
        loadedSubmissions.some(
          (submission) =>
            submission.contributor_master_member_id !== masterMemberId,
        )
      ) {
        throw new Error(
          'A Gallery contribution could not be verified as belonging to your account. Please refresh or contact an administrator.',
        );
      }

      setSubmissions(loadedSubmissions);
    } catch (error) {
      if (requestId !== requestSequenceRef.current) return;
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
    hasMemberIdentity,
    isLoading,
    loadError,
    refresh,
  };
}