const MAX_THUMBNAIL_DIMENSION = 1200;
const WEBP_QUALITY = 0.82;

/**
 * Generates an optimized WebP preview without modifying the original file.
 *
 * Returns null when the browser cannot generate a useful WebP thumbnail.
 * Callers must retain the original image as the fallback.
 */
export async function createGalleryThumbnail(
  source: Blob,
): Promise<Blob | null> {
  if (
    typeof document === 'undefined'
    || typeof createImageBitmap !== 'function'
  ) {
    return null;
  }

  let bitmap: ImageBitmap | null = null;

  try {
    // Decode using the browser's image decoder.
    const decodedImage = await createImageBitmap(source);
    bitmap = decodedImage;

    if (
      decodedImage.width <= 0
      || decodedImage.height <= 0
    ) {
      return null;
    }

    // Never upscale. Preserve the original aspect ratio.
    const longestEdge = Math.max(
      decodedImage.width,
      decodedImage.height,
    );

    const scale = Math.min(
      1,
      MAX_THUMBNAIL_DIMENSION / longestEdge,
    );

    const width = Math.max(
      1,
      Math.round(decodedImage.width * scale),
    );

    const height = Math.max(
      1,
      Math.round(decodedImage.height * scale),
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    // Keep alpha transparency for PNG and transparent WebP images.
    const context = canvas.getContext('2d', { alpha: true });

    if (!context) {
      return null;
    }

    context.drawImage(decodedImage, 0, 0, width, height);

    const thumbnail = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        resolve,
        'image/webp',
        WEBP_QUALITY,
      );
    });

    // Some browsers may fall back to another image format.
    if (
      !thumbnail
      || thumbnail.type.toLowerCase() !== 'image/webp'
      || thumbnail.size <= 0
      || thumbnail.size >= source.size
    ) {
      return null;
    }

    return thumbnail;
  } catch {
    // Thumbnail failure must never prevent the original upload.
    return null;
  } finally {
    bitmap?.close();
  }
}
