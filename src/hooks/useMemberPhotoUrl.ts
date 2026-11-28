import { useEffect, useState } from 'react';
import { getMemberPhotoSignedUrl } from '@/lib/memberPhotos';

const SIGNED_URL_REFRESH_INTERVAL_MS = 50 * 60 * 1000;

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Unable to load the member portrait.';
}

export function useMemberPhotoUrl(storagePath: string | null) {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(storagePath));
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrentRequest = true;
    let refreshTimeout: ReturnType<typeof setTimeout> | undefined;

    setPhotoUrl(null);
    setLoadError(null);
    setIsLoading(Boolean(storagePath));

    if (!storagePath) {
      return () => {
        isCurrentRequest = false;
      };
    }

    const loadPhotoUrl = async (): Promise<void> => {
      try {
        const signedUrl = await getMemberPhotoSignedUrl(storagePath);

        if (!isCurrentRequest) return;

        setPhotoUrl(signedUrl);
        setLoadError(null);
        setIsLoading(false);

        refreshTimeout = setTimeout(() => {
          void loadPhotoUrl();
        }, SIGNED_URL_REFRESH_INTERVAL_MS);
      } catch (error) {
        if (!isCurrentRequest) return;

        setPhotoUrl(null);
        setLoadError(getErrorMessage(error));
        setIsLoading(false);
      }
    };

    void loadPhotoUrl();

    return () => {
      isCurrentRequest = false;
      if (refreshTimeout !== undefined) {
        clearTimeout(refreshTimeout);
      }
    };
  }, [storagePath]);

  return {
    photoUrl,
    isLoading,
    loadError,
  };
}