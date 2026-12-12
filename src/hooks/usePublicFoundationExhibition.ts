import { useCallback, useEffect, useState } from 'react';

import type { FoundationPageRecord } from '@/data/foundation';

import { getPublicFoundationExhibition } from '@/lib/foundationManagement';
import { downloadFoundationPageAsset } from '@/lib/foundationStorage';

function getErrorMessage(error: unknown): string {
  return error instanceof Error && error.message.trim()
    ? error.message.trim()
    : 'Could not load the public Foundation Exhibition.';
}

export function usePublicFoundationExhibition() {
  const [exhibition, setExhibition] =
    useState<FoundationPageRecord | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = useCallback(() => {
    setRefreshKey((current) => current + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];

    async function createPublicLogoUrl(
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

    async function loadPublicExhibition(): Promise<void> {
      setIsLoading(true);
      setLoadError(null);

      try {
        const page = await getPublicFoundationExhibition();

        if (!active) return;

        setExhibition(page);

        if (!page) {
          setLogoUrl(null);
          return;
        }

        const logoResult = await Promise.allSettled([
          createPublicLogoUrl(page.logo_storage_path),
        ]);

        if (!active) return;

        const result = logoResult[0];

        setLogoUrl(
          result.status === 'fulfilled' ? result.value : null,
        );

        if (result.status === 'rejected') {
          setLoadError(
            `LOGO 2: ${getErrorMessage(result.reason)}`,
          );
        }
      } catch (error) {
        if (!active) return;

        setExhibition(null);
        setLogoUrl(null);
        setLoadError(getErrorMessage(error));
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadPublicExhibition();

    return () => {
      active = false;
      objectUrls.forEach((objectUrl) => URL.revokeObjectURL(objectUrl));
    };
  }, [refreshKey]);

  return {
    exhibition,
    logoUrl,
    isLoading,
    loadError,
    refresh,
  };
}