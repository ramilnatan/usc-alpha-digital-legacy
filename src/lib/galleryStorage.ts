import { supabase } from '@/lib/supabase';
import {
  GALLERY_IMAGE_EXTENSION_BY_MIME,
  GALLERY_MEDIA_BUCKET,
  MAX_GALLERY_IMAGE_SIZE_BYTES,
  type GalleryImageMimeType,
} from '@/data/gallery';

const SIGNED_URL_LIFETIME_SECONDS = 60 * 60;

const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const ADMIN_GALLERY_PATH_PATTERN =
  /^gallery\/([0-9a-fA-F-]{36})\/([0-9a-fA-F-]{36})\.(jpg|jpeg|png|webp)$/i;

const GALLERY_SUBMISSION_PATH_PATTERN =
  /^gallery\/submissions\/([0-9a-fA-F-]{36})\/([0-9a-fA-F-]{36})\.(jpg|jpeg|png|webp)$/i;

const ADMIN_GALLERY_THUMBNAIL_PATH_PATTERN =
  /^gallery\/([0-9a-fA-F-]{36})\/thumbnails\/([0-9a-fA-F-]{36})\.webp$/i;

const GALLERY_SUBMISSION_THUMBNAIL_PATH_PATTERN =
  /^gallery\/submissions\/([0-9a-fA-F-]{36})\/thumbnails\/([0-9a-fA-F-]{36})\.webp$/i;
function validateUuid(value: string, label: string): void {
  if (!UUID_PATTERN.test(value)) {
    throw new Error(`The ${label} is invalid.`);
  }
}

function getFileExtension(file: File): string {
  if (typeof File === 'undefined' || !(file instanceof File)) {
    throw new Error('Please choose a valid image file.');
  }

  const extension =
    GALLERY_IMAGE_EXTENSION_BY_MIME[file.type as GalleryImageMimeType];

  if (!extension) {
    throw new Error('Please choose a JPEG, PNG, or WebP image.');
  }

  if (file.size <= 0 || file.size > MAX_GALLERY_IMAGE_SIZE_BYTES) {
    throw new Error('Please choose an image no larger than 50 MB.');
  }

  return extension;
}

function validateGalleryStoragePath(storagePath: string): string {
  const adminThumbnailMatch =
    ADMIN_GALLERY_THUMBNAIL_PATH_PATTERN.exec(storagePath);

  if (adminThumbnailMatch) {
    return 'webp';
  }

  const submissionThumbnailMatch =
    GALLERY_SUBMISSION_THUMBNAIL_PATH_PATTERN.exec(storagePath);

  if (submissionThumbnailMatch) {
    return 'webp';
  }

  const adminMatch = ADMIN_GALLERY_PATH_PATTERN.exec(storagePath);

  if (adminMatch) {
    return adminMatch[3].toLowerCase();
  }

  const submissionMatch =
    GALLERY_SUBMISSION_PATH_PATTERN.exec(storagePath);

  if (submissionMatch) {
    return submissionMatch[3].toLowerCase();
  }

  throw new Error('The Gallery image storage path is invalid.');
}
export function createAdminGalleryThumbnailPath(
  albumId: string,
  originalStoragePath: string,
): string {
  validateUuid(albumId, 'Gallery album ID');

  const match = ADMIN_GALLERY_PATH_PATTERN.exec(originalStoragePath);

  if (
    !match
    || match[1].toLowerCase() !== albumId.toLowerCase()
  ) {
    throw new Error('The original Gallery image path is invalid for this album.');
  }

  validateUuid(match[2], 'Gallery image ID');

  return (
    'gallery/'
    + albumId.toLowerCase()
    + '/thumbnails/'
    + match[2].toLowerCase()
    + '.webp'
  );
}

export function createGallerySubmissionThumbnailPath(
  masterMemberId: string,
  originalStoragePath: string,
): string {
  validateUuid(masterMemberId, 'Master Member ID');

  const match =
    GALLERY_SUBMISSION_PATH_PATTERN.exec(originalStoragePath);

  if (
    !match
    || match[1].toLowerCase() !== masterMemberId.toLowerCase()
  ) {
    throw new Error('The original submission image path is invalid for this member.');
  }

  validateUuid(match[2], 'Gallery image ID');

  return (
    'gallery/submissions/'
    + masterMemberId.toLowerCase()
    + '/thumbnails/'
    + match[2].toLowerCase()
    + '.webp'
  );
}
export function createAdminGalleryImagePath(
  albumId: string,
  file: File,
): string {
  validateUuid(albumId, 'Gallery album ID');

  const extension = getFileExtension(file);

  return `gallery/${albumId.toLowerCase()}/${crypto.randomUUID()}.${extension}`;
}

export function createGallerySubmissionImagePath(
  masterMemberId: string,
  file: File,
): string {
  validateUuid(masterMemberId, 'Master Member ID');

  const extension = getFileExtension(file);

  return `gallery/submissions/${masterMemberId.toLowerCase()}/${crypto.randomUUID()}.${extension}`;
}

export function createGalleryItemThumbnailPath(
  albumId: string,
  originalStoragePath: string,
): string {
  validateUuid(albumId, 'Gallery album ID');

  if (ADMIN_GALLERY_PATH_PATTERN.test(originalStoragePath)) {
    return createAdminGalleryThumbnailPath(
      albumId,
      originalStoragePath,
    );
  }

  const submissionMatch =
    GALLERY_SUBMISSION_PATH_PATTERN.exec(originalStoragePath);

  if (submissionMatch) {
    return createGallerySubmissionThumbnailPath(
      submissionMatch[1],
      originalStoragePath,
    );
  }

  throw new Error('The Gallery item original image path is invalid.');
}
export async function uploadGalleryThumbnail(
  storagePath: string,
  thumbnail: Blob,
): Promise<void> {
  const isValidThumbnailPath =
    ADMIN_GALLERY_THUMBNAIL_PATH_PATTERN.test(storagePath)
    || GALLERY_SUBMISSION_THUMBNAIL_PATH_PATTERN.test(storagePath);

  if (!isValidThumbnailPath) {
    throw new Error('The Gallery thumbnail storage path is invalid.');
  }

  if (
    typeof Blob === 'undefined'
    || !(thumbnail instanceof Blob)
    || thumbnail.type.toLowerCase() !== 'image/webp'
    || thumbnail.size <= 0
    || thumbnail.size > MAX_GALLERY_IMAGE_SIZE_BYTES
  ) {
    throw new Error('Please provide a valid WebP Gallery thumbnail.');
  }

  const { error } = await supabase.storage
    .from(GALLERY_MEDIA_BUCKET)
    .upload(storagePath, thumbnail, {
      cacheControl: '3600',
      contentType: 'image/webp',
      upsert: false,
    });

  if (error) {
    throw new Error(error.message);
  }
}
export async function uploadGalleryImage(
  storagePath: string,
  file: File,
): Promise<void> {
  if (
    ADMIN_GALLERY_THUMBNAIL_PATH_PATTERN.test(storagePath)
    || GALLERY_SUBMISSION_THUMBNAIL_PATH_PATTERN.test(storagePath)
  ) {
    throw new Error('Use the dedicated Gallery thumbnail upload function.');
  }

  const pathExtension = validateGalleryStoragePath(storagePath);
  const fileExtension = getFileExtension(file);

  if (pathExtension !== fileExtension) {
    throw new Error('The image file type does not match its storage path.');
  }

  const { error } = await supabase.storage
    .from(GALLERY_MEDIA_BUCKET)
    .upload(storagePath, file, {
      cacheControl: '3600',
      contentType: file.type,
      upsert: false,
    });

  if (error) {
    throw new Error(error.message);
  }
}

export async function getGallerySignedUrl(
  storagePath: string,
): Promise<string> {
  validateGalleryStoragePath(storagePath);

  const { data, error } = await supabase.storage
    .from(GALLERY_MEDIA_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_LIFETIME_SECONDS);

  if (error) {
    throw new Error(error.message);
  }

  if (!data?.signedUrl) {
    throw new Error('A secure Gallery image URL could not be created.');
  }

  return data.signedUrl;
}

export interface GallerySignedUrlResult {
  signedUrl: string | null;
  error: string | null;
}

const SIGNED_URL_BATCH_SIZE = 50;

function getGallerySignedUrlErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred while creating secure Gallery image URLs.';
}

/**
 * Creates signed URLs for unique Gallery paths in batches.
 * Individual image failures are returned separately so one unavailable
 * photograph does not prevent other photographs from displaying.
 */
export async function getGallerySignedUrls(
  storagePaths: readonly string[],
): Promise<Map<string, GallerySignedUrlResult>> {
  const uniquePaths = Array.from(new Set(storagePaths));
  const results = new Map<string, GallerySignedUrlResult>();
  const validPaths: string[] = [];

  // Isolate malformed records so valid photographs can still load.
  uniquePaths.forEach((storagePath) => {
    try {
      validateGalleryStoragePath(storagePath);
      validPaths.push(storagePath);
    } catch (error) {
      results.set(storagePath, {
        signedUrl: null,
        error: getGallerySignedUrlErrorMessage(error),
      });
    }
  });

  const bucket = supabase.storage.from(GALLERY_MEDIA_BUCKET);

  for (
    let offset = 0;
    offset < validPaths.length;
    offset += SIGNED_URL_BATCH_SIZE
  ) {
    const batch = validPaths.slice(
      offset,
      offset + SIGNED_URL_BATCH_SIZE,
    );

    try {
      const { data, error } = await bucket.createSignedUrls(
        batch,
        SIGNED_URL_LIFETIME_SECONDS,
      );

      if (error || !data) {
        const message = error
          ? getGallerySignedUrlErrorMessage(error)
          : 'Storage did not return signed URL results.';

        batch.forEach((storagePath) => {
          results.set(storagePath, {
            signedUrl: null,
            error: message,
          });
        });

        continue;
      }

      const requestedPaths = new Set(batch);

      // Match by exact Storage path, never by array position.
      for (const item of data) {
        const storagePath = item.path;

        if (
          typeof storagePath !== 'string'
          || !requestedPaths.has(storagePath)
        ) {
          continue;
        }

        if (item.error) {
          results.set(storagePath, {
            signedUrl: null,
            error: item.error,
          });
          continue;
        }

        // Runtime guard: this SDK version can return null here
        // even though its TypeScript declaration says string.
        const signedUrl =
          typeof item.signedUrl === 'string' && item.signedUrl.trim()
            ? item.signedUrl
            : null;

        results.set(storagePath, {
          signedUrl,
          error: signedUrl
            ? null
            : 'A secure URL could not be created for this photograph.',
        });
      }

      // Account for paths omitted from the Storage response.
      batch.forEach((storagePath) => {
        if (!results.has(storagePath)) {
          results.set(storagePath, {
            signedUrl: null,
            error: 'Storage did not return a result for this photograph.',
          });
        }
      });
    } catch (error) {
      const message = getGallerySignedUrlErrorMessage(error);

      batch.forEach((storagePath) => {
        results.set(storagePath, {
          signedUrl: null,
          error: message,
        });
      });
    }
  }

  return results;
}
