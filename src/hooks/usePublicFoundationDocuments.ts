import { useCallback, useEffect, useState } from 'react';

import type { FoundationPublicDocumentReader } from '@/data/foundation';

import { getPublicFoundationWorkspace } from '@/lib/foundationManagement';

function getErrorMessage(error: unknown): string {
  return error instanceof Error && error.message.trim()
    ? error.message.trim()
    : 'Could not load published Foundation documents.';
}

export function usePublicFoundationDocuments() {
  const [documents, setDocuments] = useState<
    FoundationPublicDocumentReader[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = useCallback(() => {
    setRefreshKey((current) => current + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadPublishedDocuments(): Promise<void> {
      setIsLoading(true);
      setLoadError(null);

      try {
        const workspace = await getPublicFoundationWorkspace();

        if (!active) return;

        setDocuments(workspace.documentReaders);
      } catch (error) {
        if (!active) return;

        setDocuments([]);
        setLoadError(getErrorMessage(error));
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadPublishedDocuments();

    return () => {
      active = false;
    };
  }, [refreshKey]);

  return {
    documents,
    isLoading,
    loadError,
    refresh,
  };
}
