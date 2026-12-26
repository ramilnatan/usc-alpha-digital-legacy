import {
  GALLERY_ALBUM_SELECT,
  GALLERY_ITEM_SELECT,
  GALLERY_MEDIA_BUCKET,
  type GalleryAlbumRecord,
  type GalleryItemRecord,
} from '@/data/gallery';

import {
  createAdminGalleryImagePath,
  createAdminGalleryThumbnailPath,
  createGalleryItemThumbnailPath,
  uploadGalleryImage,
  uploadGalleryThumbnail,
} from '@/lib/galleryStorage';

import { createGalleryThumbnail } from '@/lib/galleryThumbnails';

import {
  toGalleryAlbumRecord,
  toGalleryItemRecord,
} from '@/lib/gallery';

import { supabase } from '@/lib/supabase';

const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export interface AdminGalleryPhotoInput {
  albumId: string;
  title: string;
  description: string;
  file: File;
}

export interface GalleryReviewInput {
  submissionId: string;
  decision: 'APPROVE' | 'REJECT';
  albumId: string | null;
  reviewNote: string;
}

export interface GalleryDeleteResult {
  storageRemoved: boolean;
  cleanupMessage: string | null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected Gallery management error occurred.';
}
async function loadAllAdminGalleryItems(): Promise<GalleryItemRecord[]> {
  const pageSize = 500;
  const allItems: GalleryItemRecord[] = [];

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('gallery_items')
      .select(GALLERY_ITEM_SELECT)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(
        `Could not load Gallery photographs for thumbnail processing: ${error.message}`,
      );
    }

    if (!Array.isArray(data)) {
      throw new Error(
        'The Gallery returned an unexpected response while loading photographs for thumbnail processing.',
      );
    }

    allItems.push(...data.map(toGalleryItemRecord));

    if (data.length < pageSize) {
      return allItems;
    }
  }
}


export interface AdminGalleryThumbnailBackfillProgress {
  completed: number;
  total: number;
  currentTitle: string | null;
}

export interface AdminGalleryThumbnailBackfillFailure {
  itemId: string;
  title: string;
  message: string;
}

export interface AdminGalleryThumbnailBackfillResult {
  total: number;
  generated: number;
  alreadyPresent: number;
  skipped: number;
  failures: AdminGalleryThumbnailBackfillFailure[];
}

async function inspectExistingGalleryThumbnail(
  storagePath: string,
): Promise<{ available: boolean; message: string | null }> {
  const { data, error } = await supabase.storage
    .from(GALLERY_MEDIA_BUCKET)
    .info(storagePath);

  if (error) {
    return {
      available: false,
      message: error.message,
    };
  }

  if (!data) {
    return {
      available: false,
      message: 'Storage returned no thumbnail metadata.',
    };
  }

  if (
    data.contentType?.toLowerCase() !== 'image/webp'
    || typeof data.size !== 'number'
    || !Number.isFinite(data.size)
    || data.size <= 0
  ) {
    throw new Error(
      'An object already exists at the expected thumbnail path, but its metadata does not identify a nonempty WebP image. The existing object was not overwritten.',
    );
  }

  return {
    available: true,
    message: null,
  };
}

async function processAdminGalleryItemThumbnail(
  item: GalleryItemRecord,
): Promise<'GENERATED' | 'EXISTING' | 'SKIPPED'> {
  const thumbnailStoragePath = createGalleryItemThumbnailPath(
    item.album_id,
    item.storage_path,
  );

  const hasRegisteredPath = item.thumbnail_storage_path !== null;

  if (
    hasRegisteredPath
    && item.thumbnail_storage_path !== thumbnailStoragePath
  ) {
    throw new Error(
      'The registered thumbnail path does not match the expected path for this photograph.',
    );
  }

  let initialInspection: {
    available: boolean;
    message: string | null;
  } = {
    available: false,
    message: 'The thumbnail path has not yet been registered.',
  };

  if (hasRegisteredPath) {
    initialInspection = await inspectExistingGalleryThumbnail(
      thumbnailStoragePath,
    );

    if (initialInspection.available) {
      return 'EXISTING';
    }
  }

  const { data: originalBlob, error: downloadError } = await supabase.storage
    .from(GALLERY_MEDIA_BUCKET)
    .download(item.storage_path);

  if (downloadError) {
    throw new Error(
      `Could not download the original photograph: ${downloadError.message}`,
    );
  }

  if (!originalBlob || originalBlob.size <= 0) {
    throw new Error('The original photograph is empty or unavailable.');
  }

  const thumbnail = await createGalleryThumbnail(originalBlob);

  if (!thumbnail) {
    if (hasRegisteredPath) {
      throw new Error(
        `The registered thumbnail could not be verified, and a replacement WebP could not be generated. The original remains untouched. ${initialInspection.message ?? ''}`,
      );
    }

    return 'SKIPPED';
  }

  // Register the deterministic path before Storage insertion.
  if (!hasRegisteredPath) {
    const { data, error } = await supabase.rpc(
      'register_gallery_item_thumbnail',
      {
        p_gallery_item_id: item.id,
        p_thumbnail_storage_path: thumbnailStoragePath,
      },
    );

    if (error) {
      throw new Error(
        `Could not register the thumbnail path: ${error.message}`,
      );
    }

    if (data !== thumbnailStoragePath) {
      throw new Error(
        'The database did not confirm the expected thumbnail storage path.',
      );
    }
  }

  try {
    await uploadGalleryThumbnail(thumbnailStoragePath, thumbnail);
    return 'GENERATED';
  } catch (uploadError) {
    // Never overwrite. Check whether a valid object already exists.
    const verification = await inspectExistingGalleryThumbnail(
      thumbnailStoragePath,
    );

    if (verification.available) {
      return 'EXISTING';
    }

    throw new Error(
      `Thumbnail upload failed: ${errorMessage(uploadError)}. A follow-up Storage check could not confirm a valid existing WebP: ${verification.message ?? 'No metadata was available.'}`,
    );
  }
}

export async function backfillAdminGalleryThumbnails(
  onProgress?: (
    progress: AdminGalleryThumbnailBackfillProgress,
  ) => void,
): Promise<AdminGalleryThumbnailBackfillResult> {
  const items = await loadAllAdminGalleryItems();

  const result: AdminGalleryThumbnailBackfillResult = {
    total: items.length,
    generated: 0,
    alreadyPresent: 0,
    skipped: 0,
    failures: [],
  };

  onProgress?.({
    completed: 0,
    total: items.length,
    currentTitle: items[0]?.title ?? null,
  });

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];

    try {
      const outcome = await processAdminGalleryItemThumbnail(item);

      if (outcome === 'GENERATED') {
        result.generated += 1;
      } else if (outcome === 'EXISTING') {
        result.alreadyPresent += 1;
      } else {
        result.skipped += 1;
      }
    } catch (error) {
      result.failures.push({
        itemId: item.id,
        title: item.title,
        message: errorMessage(error),
      });
    }

    onProgress?.({
      completed: index + 1,
      total: items.length,
      currentTitle: items[index + 1]?.title ?? null,
    });
  }

  return result;
}
async function getNextDisplayOrder(albumId: string): Promise<number> {
  const { data, error } = await supabase
    .from('gallery_items')
    .select('display_order')
    .eq('album_id', albumId)
    .order('display_order', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not determine the next photograph position: ${error.message}`);
  }

  const nextOrder = (data?.display_order ?? 0) + 1;

  if (nextOrder > 32767) {
    throw new Error('This album has reached its photograph display-order limit.');
  }

  return nextOrder;
}

export async function uploadAdminGalleryPhoto(
  input: AdminGalleryPhotoInput,
): Promise<GalleryItemRecord> {
  const title = input.title.trim();

  if (!title) {
    throw new Error('Please enter a photograph title.');
  }

  const albumId = input.albumId;
  const storagePath = createAdminGalleryImagePath(albumId, input.file);

  // Thumbnail generation is optional. The original remains the fallback.
  let thumbnail: Blob | null = null;

  try {
    thumbnail = await createGalleryThumbnail(input.file);
  } catch {
    thumbnail = null;
  }

  const thumbnailStoragePath = thumbnail
    ? createAdminGalleryThumbnailPath(albumId, storagePath)
    : null;

  const displayOrder = await getNextDisplayOrder(albumId);

  // Register both paths before Storage uploads.
  const { data, error } = await supabase
    .from('gallery_items')
    .insert({
      album_id: albumId,
      title,
      description: input.description.trim(),
      storage_path: storagePath,
      thumbnail_storage_path: thumbnailStoragePath,
      display_order: displayOrder,
      published: false,
      is_cover: false,
    })
    .select(GALLERY_ITEM_SELECT)
    .single();

  if (error) {
    throw new Error(
      `Could not create the unpublished photograph record: ${error.message}`,
    );
  }

  const draft = toGalleryItemRecord(data);

  // The original upload remains mandatory.
  try {
    await uploadGalleryImage(storagePath, input.file);
  } catch (uploadError) {
    const originalMessage = errorMessage(uploadError);

    const { error: rowDeleteError } = await supabase
      .from('gallery_items')
      .delete()
      .eq('id', draft.id);

    if (rowDeleteError) {
      throw new Error(
        `${originalMessage} The unpublished record could not be removed: ${rowDeleteError.message}`,
      );
    }

    const pathsToRemove = [
      storagePath,
      ...(thumbnailStoragePath ? [thumbnailStoragePath] : []),
    ];

    const { error: storageDeleteError } = await supabase.storage
      .from(GALLERY_MEDIA_BUCKET)
      .remove(pathsToRemove);

    if (storageDeleteError) {
      throw new Error(
        `${originalMessage} The database record was removed, but Storage cleanup needs attention: ${storageDeleteError.message}`,
      );
    }

    throw new Error(originalMessage);
  }

  // A failed thumbnail must not prevent publication of the original.
  if (thumbnail && thumbnailStoragePath) {
    try {
      await uploadGalleryThumbnail(thumbnailStoragePath, thumbnail);
    } catch (thumbnailError) {
      const thumbnailMessage = errorMessage(thumbnailError);

      const { data: clearedDraft, error: clearError } = await supabase
        .from('gallery_items')
        .update({ thumbnail_storage_path: null })
        .eq('id', draft.id)
        .eq('published', false)
        .select('id')
        .maybeSingle();

      if (clearError || !clearedDraft) {
        throw new Error(
          `The original photograph was uploaded, but its thumbnail could not be uploaded and its database reference could not be cleared. It remains safely saved as an unpublished draft. ${thumbnailMessage}${clearError ? ` Reference cleanup failed: ${clearError.message}` : ''}`,
        );
      }

      try {
        await supabase.storage
          .from(GALLERY_MEDIA_BUCKET)
          .remove([thumbnailStoragePath]);
      } catch {
        // An unreferenced leftover remains private.
      }
    }
  }

  const { data: publishedData, error: publishError } = await supabase
    .from('gallery_items')
    .update({ published: true })
    .eq('id', draft.id)
    .eq('published', false)
    .select(GALLERY_ITEM_SELECT)
    .maybeSingle();

  if (publishError) {
    throw new Error(
      `The photograph was uploaded but could not be published. It remains safely saved as an unpublished draft. ${publishError.message}`,
    );
  }

  if (!publishedData) {
    throw new Error(
      'The photograph was uploaded but its publication could not be confirmed. It remains as an unpublished draft.',
    );
  }

  return toGalleryItemRecord(publishedData);
}
export async function publishAdminGalleryDraft(
  itemId: string,
): Promise<GalleryItemRecord> {
  const { data, error } = await supabase
    .from('gallery_items')
    .update({ published: true })
    .eq('id', itemId)
    .eq('published', false)
    .select(GALLERY_ITEM_SELECT)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not publish the Gallery draft: ${error.message}`);
  }

  if (!data) {
    throw new Error('The unpublished photograph could not be found. Refresh the archive and try again.');
  }

  return toGalleryItemRecord(data);
}

export async function deleteAdminGalleryItem(
  item: GalleryItemRecord,
): Promise<GalleryDeleteResult> {
  const { data, error } = await supabase
    .from('gallery_items')
    .delete()
    .eq('id', item.id)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(`Could not remove the Gallery photograph: ${error.message}`);
  }

  if (!data) {
    throw new Error('The photograph could not be found or is no longer available.');
  }

  // The database reference must be removed before Storage deletion.
  const { error: storageError } = await supabase.storage
    .from(GALLERY_MEDIA_BUCKET)
    .remove([
      item.storage_path,
      ...(item.thumbnail_storage_path ? [item.thumbnail_storage_path] : []),
    ]);

  return {
    storageRemoved: !storageError,
    cleanupMessage: storageError
      ? `The Gallery record was removed, but its Storage objects need cleanup: ${storageError.message}`
      : null,
  };
}

export async function setAdminGalleryItemCover(
  itemId: string,
  albumId: string,
): Promise<void> {
  const { data: targetItem, error: targetError } = await supabase
    .from('gallery_items')
    .select('id')
    .eq('id', itemId)
    .eq('album_id', albumId)
    .eq('published', true)
    .maybeSingle();

  if (targetError) {
    throw new Error('Could not validate the requested album cover: ' + targetError.message);
  }

  if (!targetItem) {
    throw new Error('Only published photographs from this album can be selected as the album cover.');
  }

  const { data: currentCover, error: coverError } = await supabase
    .from('gallery_items')
    .select('id')
    .eq('album_id', albumId)
    .eq('is_cover', true)
    .maybeSingle();

  if (coverError) {
    throw new Error(`Could not inspect the current album cover: ${coverError.message}`);
  }

  if (currentCover?.id === itemId) return;

  if (currentCover) {
    const { error } = await supabase
      .from('gallery_items')
      .update({ is_cover: false })
      .eq('id', currentCover.id)
      .eq('album_id', albumId);

    if (error) {
      throw new Error(`Could not clear the previous album cover: ${error.message}`);
    }
  }

  const { data, error } = await supabase
    .from('gallery_items')
    .update({ is_cover: true })
    .eq('id', itemId)
    .eq('album_id', albumId)
    .eq('published', true)
    .select('id')
    .maybeSingle();

  if (error || !data) {
    let rollbackMessage = '';

    if (currentCover) {
      const { error: rollbackError } = await supabase
        .from('gallery_items')
        .update({ is_cover: true })
        .eq('id', currentCover.id)
        .eq('album_id', albumId);

      if (rollbackError) {
        rollbackMessage = ` The previous cover could not be restored: ${rollbackError.message}`;
      }
    }

    throw new Error(
      `Could not set the new album cover: ${error?.message ?? 'The photograph was not found.'}${rollbackMessage}`,
    );
  }
}

export async function createHistoricalGalleryAlbum(
  title: string,
  description: string,
): Promise<GalleryAlbumRecord> {
  const cleanTitle = title.trim();

  if (!cleanTitle) {
    throw new Error('Please enter a Historical Collection title.');
  }

  const { data: latest, error: orderError } = await supabase
    .from('gallery_albums')
    .select('display_order')
    .order('display_order', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (orderError) {
    throw new Error(`Could not determine the collection order: ${orderError.message}`);
  }

  const { data, error } = await supabase
    .from('gallery_albums')
    .insert({
      album_type: 'HISTORICAL_COLLECTION',
      event_id: null,
      title: cleanTitle,
      description: description.trim(),
      display_order: (latest?.display_order ?? 0) + 1,
    })
    .select(GALLERY_ALBUM_SELECT)
    .single();

  if (error) {
    throw new Error(`Could not create the Historical Collection: ${error.message}`);
  }

  return toGalleryAlbumRecord(data);
}

export interface AdminGalleryAlbumUpdateResult {
  eventTitleChanged: boolean;
}

export async function updateAdminGalleryAlbum(input: {
  albumId: string;
  title: string;
  description: string;
}): Promise<AdminGalleryAlbumUpdateResult> {
  if (!UUID_PATTERN.test(input.albumId)) {
    throw new Error('The Gallery album ID is invalid.');
  }

  const cleanTitle = input.title.trim();
  const cleanDescription = input.description.trim();

  if (!cleanTitle) {
    throw new Error('Please enter an album title.');
  }

  const { data: albumData, error: albumError } = await supabase
    .from('gallery_albums')
    .select(GALLERY_ALBUM_SELECT)
    .eq('id', input.albumId)
    .maybeSingle();

  if (albumError) {
    throw new Error(`Could not inspect the Gallery album: ${albumError.message}`);
  }

  if (!albumData) {
    throw new Error('This Gallery album is no longer available. Please refresh the archive.');
  }

  const album = toGalleryAlbumRecord(albumData);

  if (album.album_type === 'HISTORICAL_COLLECTION') {
    const { data, error } = await supabase
      .from('gallery_albums')
      .update({
        title: cleanTitle,
        description: cleanDescription,
      })
      .eq('id', album.id)
      .select('id')
      .maybeSingle();

    if (error) {
      throw new Error(`Could not update the Historical Collection: ${error.message}`);
    }

    if (!data) {
      throw new Error('The Historical Collection was not updated. Refresh and try again.');
    }

    return { eventTitleChanged: false };
  }

  if (!album.event_id || !UUID_PATTERN.test(album.event_id)) {
    throw new Error('This Event Album has an invalid Event relationship.');
  }

  // Save the album description independently. The Event title is managed
  // through public.events so the database synchronization trigger remains authoritative.
  const { data: descriptionUpdate, error: descriptionError } = await supabase
    .from('gallery_albums')
    .update({ description: cleanDescription })
    .eq('id', album.id)
    .select('id')
    .maybeSingle();

  if (descriptionError) {
    throw new Error(`Could not update the Event Album description: ${descriptionError.message}`);
  }

  if (!descriptionUpdate) {
    throw new Error('The Event Album description was not updated. Refresh and try again.');
  }

  const eventTitleChanged = cleanTitle !== album.title;

  if (eventTitleChanged) {
    const { data: updatedEvent, error: eventError } = await supabase
      .from('events')
      .update({ title: cleanTitle })
      .eq('id', album.event_id)
      .select('id')
      .maybeSingle();

    if (eventError) {
      throw new Error(
        `The album description was saved, but the Event title could not be updated: ${eventError.message}`,
      );
    }

    if (!updatedEvent) {
      throw new Error(
        'The album description was saved, but the linked Event title was not updated. The Event may no longer be available.',
      );
    }
  }

  return { eventTitleChanged };
}


export async function deleteEmptyHistoricalGalleryAlbum(
  albumId: string,
): Promise<void> {
  const { data: album, error: albumError } = await supabase
    .from('gallery_albums')
    .select('id, album_type')
    .eq('id', albumId)
    .maybeSingle();

  if (albumError) {
    throw new Error(`Could not inspect the collection: ${albumError.message}`);
  }

  if (!album || album.album_type !== 'HISTORICAL_COLLECTION') {
    throw new Error('Only an existing Historical Collection can be deleted.');
  }

  const { count, error: itemError } = await supabase
    .from('gallery_items')
    .select('id', { count: 'exact', head: true })
    .eq('album_id', albumId);

  if (itemError) {
    throw new Error(`Could not verify whether the collection is empty: ${itemError.message}`);
  }

  if (count !== 0) {
    throw new Error('This Historical Collection still contains photographs.');
  }

  const { error } = await supabase
    .from('gallery_albums')
    .delete()
    .eq('id', albumId);

  if (error) {
    throw new Error(`Could not delete the empty Historical Collection: ${error.message}`);
  }
}

export async function reviewAdminGallerySubmission(
  input: GalleryReviewInput,
): Promise<string | null> {
  if (!UUID_PATTERN.test(input.submissionId)) {
    throw new Error('The Gallery submission ID is invalid.');
  }

  if (
    input.decision === 'APPROVE'
    && (!input.albumId || !UUID_PATTERN.test(input.albumId))
  ) {
    throw new Error('Choose a valid destination album before approving this photograph.');
  }

  const { data, error } = await supabase.rpc(
    'review_gallery_submission',
    {
      p_submission_id: input.submissionId,
      p_decision: input.decision,
      p_album_id: input.decision === 'APPROVE' ? input.albumId : null,
      p_review_note: input.reviewNote.trim() || null,
    },
  );

  if (error) {
    throw new Error(`The Gallery submission could not be reviewed: ${error.message}`);
  }

  if (input.decision === 'REJECT') return null;

  if (typeof data !== 'string' || !UUID_PATTERN.test(data)) {
    throw new Error('The approval completed without returning a valid Gallery Item ID.');
  }

  return data;
}