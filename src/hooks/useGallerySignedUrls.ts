import { useCallback, useEffect, useState } from 'react';

import {
  getGallerySignedUrls,
  type GallerySignedUrlResult,
} from '@/lib/galleryStorage';

const SIGNED_URL_REFRESH_INTERVAL_MS = 50 * 60 * 1000;

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Unable to load secure Gallery image URLs. Please try again.';
}

export function useGallerySignedUrls(
  storagePaths: readonly string[],
) {
  const [results, setResults] = useState<
    Map<string, GallerySignedUrlResult>
  >(() => new Map());

  const [isLoading, setIsLoading] = useState(storagePaths.length > 0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  // Depend on path content, not array identity.
  // This prevents unnecessary reloads when callers create new arrays.
  const pathsKey = JSON.stringify(Array.from(new Set(storagePaths)));

  const refresh = useCallback((): void => {
    setRefreshVersion((current) => current + 1);
  }, []);

  useEffect(() => {
    let isCurrentRequest = true;
    let refreshTimeout: ReturnType<typeof setTimeout> | undefined;

    const paths = JSON.parse(pathsKey) as string[];

    if (paths.length === 0) {
      setResults(new Map());
      setLoadError(null);
      setIsLoading(false);

      return () => {
        isCurrentRequest = false;
      };
    }

    // Retain still-relevant URLs while removing records from older albums.
    const requestedPaths = new Set(paths);

    setResults((current) => new Map(
      Array.from(current.entries())
        .filter(([storagePath]) => requestedPaths.has(storagePath)),
    ));

    const loadSignedUrls = async (): Promise<void> => {
      setIsLoading(true);
      setLoadError(null);
      const signingStartedAt = Date.now();

      try {
        const nextResults = await getGallerySignedUrls(paths);

        if (!isCurrentRequest) return;

        setResults(nextResults);
      } catch (error) {
        if (!isCurrentRequest) return;

        const message = getErrorMessage(error);

        setLoadError(message);

        setResults(new Map(
          paths.map((storagePath) => [
            storagePath,
            {
              signedUrl: null,
              error: message,
            },
          ]),
        ));
      } finally {
        if (isCurrentRequest) {
          setIsLoading(false);

          // One coordinated refresh cycle for the entire Gallery view.
          const elapsedMs = Date.now() - signingStartedAt;
          const refreshDelayMs = Math.max(
            1_000,
            SIGNED_URL_REFRESH_INTERVAL_MS - elapsedMs,
          );

          refreshTimeout = setTimeout(() => {
            void loadSignedUrls();
          }, refreshDelayMs);
        }
      }
    };

    void loadSignedUrls();

    return () => {
      isCurrentRequest = false;

      if (refreshTimeout !== undefined) {
        clearTimeout(refreshTimeout);
      }
    };
  }, [pathsKey, refreshVersion]);

  return {
    results,
    isLoading,
    loadError,
    refresh,
  };
}
