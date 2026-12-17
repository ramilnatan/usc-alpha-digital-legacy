import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export const MEMBER_YEARBOOK_STORY_MAX_LENGTH = 10_000;

export interface MemberYearbookStoryRecord {
  master_member_id: string;
  biography: string | null;
  personal_reflections: string | null;
  message_to_future_generations: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface MemberYearbookStoryFormValues {
  biography: string;
  personal_reflections: string;
  message_to_future_generations: string;
}

function firstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) {
    return (data[0] ?? null) as T | null;
  }

  if (data && typeof data === 'object') {
    return data as T;
  }

  return null;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;

  return 'An unexpected error occurred. Please try again.';
}

export function toMemberYearbookStoryFormValues(
  story: MemberYearbookStoryRecord,
): MemberYearbookStoryFormValues {
  return {
    biography: story.biography ?? '',
    personal_reflections: story.personal_reflections ?? '',
    message_to_future_generations:
      story.message_to_future_generations ?? '',
  };
}

export function useMemberYearbookStory() {
  const [story, setStory] = useState<MemberYearbookStoryRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const { data, error } = await supabase.rpc(
        'get_my_member_yearbook_story',
      );

      if (error) {
        throw new Error(error.message);
      }

      const loadedStory = firstRow<MemberYearbookStoryRecord>(data);

      if (!loadedStory) {
        throw new Error(
          'Your USC Alpha Yearbook story could not be found. Please refresh and try again.',
        );
      }

      setStory(loadedStory);
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveStory = useCallback(
    async (values: MemberYearbookStoryFormValues): Promise<boolean> => {
      setIsSaving(true);
      setSaveError(null);

      try {
        const sections = [
          values.biography,
          values.personal_reflections,
          values.message_to_future_generations,
        ];

        if (
          sections.some(
            (section) =>
              section.length > MEMBER_YEARBOOK_STORY_MAX_LENGTH,
          )
        ) {
          throw new Error(
            'Each Yearbook section must be 10,000 characters or fewer.',
          );
        }

        const { data, error } = await supabase.rpc(
          'save_my_member_yearbook_story',
          {
            p_biography: values.biography,
            p_personal_reflections: values.personal_reflections,
            p_message_to_future_generations:
              values.message_to_future_generations,
          },
        );

        if (error) {
          throw new Error(error.message);
        }

        const savedStory = firstRow<MemberYearbookStoryRecord>(data);

        if (!savedStory) {
          throw new Error(
            'The Yearbook story was saved without returning a record. Please refresh and verify your changes.',
          );
        }

        setStory(savedStory);
        return true;
      } catch (error) {
        setSaveError(getErrorMessage(error));
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [],
  );

  const clearSaveError = useCallback((): void => {
    setSaveError(null);
  }, []);

  return {
    story,
    isLoading,
    loadError,
    isSaving,
    saveError,
    refresh,
    saveStory,
    clearSaveError,
  };
}
