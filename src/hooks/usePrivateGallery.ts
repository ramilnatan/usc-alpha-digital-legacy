import { useCallback, useEffect, useRef, useState } from 'react';

import {
  GALLERY_ALBUM_SELECT,
  GALLERY_ITEM_SELECT,
  type GalleryAlbumRecord,
  type GalleryItemRecord,
} from '@/data/gallery';

import {
  toGalleryAlbumRecord,
  toGalleryItemRecord,
} from '@/lib/gallery';

import { supabase } from '@/lib/supabase';

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred while loading the USC Alpha Gallery. Please try again.';
}

export function usePrivateGallery(enabled = true) {
  const [albums, setAlbums] = useState<GalleryAlbumRecord[]>([]);
  const [items, setItems] = useState<GalleryItemRecord[]>([]);
  const [isLoading, setIsLoading] = useState(enabled);
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestSequenceRef = useRef(0);

  const refresh = useCallback(async (): Promise<void> => {
    const requestId = ++requestSequenceRef.current;

    if (!enabled) {
      setAlbums([]);
      setItems([]);
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const [albumResult, itemResult] = await Promise.all([
        supabase
          .from('gallery_albums')
          .select(GALLERY_ALBUM_SELECT)
          .order('display_order', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase
          .from('gallery_items')
          .select(GALLERY_ITEM_SELECT)
          .order('album_id', { ascending: true })
          .order('display_order', { ascending: true })
          .order('created_at', { ascending: true }),
      ]);

      if (requestId !== requestSequenceRef.current) return;

      if (albumResult.error) {
        throw new Error(albumResult.error.message);
      }

      if (itemResult.error) {
        throw new Error(itemResult.error.message);
      }

      if (
        !Array.isArray(albumResult.data)
        || !Array.isArray(itemResult.data)
      ) {
        throw new Error(
          'The Gallery returned an unexpected response. Please refresh and try again.',
        );
      }

      // Validate both collections before updating state.
      const loadedAlbums = albumResult.data.map(toGalleryAlbumRecord);
      const loadedItems = itemResult.data.map(toGalleryItemRecord);

      setAlbums(loadedAlbums);
      setItems(loadedItems);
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
    albums,
    items,
    isLoading,
    loadError,
    refresh,
  };
}