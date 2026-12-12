import { useCallback, useEffect, useState } from 'react';

import type { FoundationPageRecord } from '@/data/foundation';

import { getPublicFoundationTeaser } from '@/lib/foundationManagement';
import { downloadFoundationPageAsset } from '@/lib/foundationStorage';

function getErrorMessage(error: unknown): string {
  return error instanceof Error && error.message.trim()
    ? error.message.trim()
    : 'Could not load the public Homepage Teaser.';
}

export function usePublicFoundationTeaser() {
  const [teaser, setTeaser] = useState<FoundationPageRecord | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = useCallback(() => {
    setRefreshKey((current) => current + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];

    async function createPublicAssetUrl(
      storagePath: string | null,
    ): Promise<string | null> {
      if (!storagePath) return null;

      const blob = await downloadFoundationPageAsset(
        storagePath,
        'public',
      );

      if (!active) return null;

      const objectUrl = URL.createObjectURL(blob);
      objectUrls.push(objectUrl);

      return objectUrl;
    }

    async function loadPublicTeaser(): Promise<void> {
      setIsLoading(true);
      setLoadError(null);

      try {
        const page = await getPublicFoundationTeaser();

        if (!active) return;

        setTeaser(page);

        if (!page) {
          setLogoUrl(null);
          setPosterUrl(null);
          return;
        }

        const [logoResult, posterResult] = await Promise.allSettled([
          createPublicAssetUrl(page.logo_storage_path),
          createPublicAssetUrl(page.poster_storage_path),
        ]);

        if (!active) return;

        setLogoUrl(
          logoResult.status === 'fulfilled' ? logoResult.value : null,
        );

        setPosterUrl(
          posterResult.status === 'fulfilled' ? posterResult.value : null,
        );

        const assetErrors: string[] = [];

        if (logoResult.status === 'rejected') {
          assetErrors.push(
            `LOGO 1: ${getErrorMessage(logoResult.reason)}`,
          );
        }

        if (posterResult.status === 'rejected') {
          assetErrors.push(
            `Poster: ${getErrorMessage(posterResult.reason)}`,
          );
        }

        if (assetErrors.length > 0) {
          setLoadError(assetErrors.join(' '));
        }
      } catch (error) {
        if (!active) return;

        setTeaser(null);
        setLogoUrl(null);
        setPosterUrl(null);
        setLoadError(getErrorMessage(error));
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadPublicTeaser();

    return () => {
      active = false;
      objectUrls.forEach((objectUrl) => URL.revokeObjectURL(objectUrl));
    };
  }, [refreshKey]);

  return {
    teaser,
    logoUrl,
    posterUrl,
    isLoading,
    loadError,
    refresh,
  };
}
