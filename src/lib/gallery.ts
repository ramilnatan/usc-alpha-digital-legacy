import {
  GALLERY_ALBUM_TYPES,
  GALLERY_SUBMISSION_DATE_PRECISIONS,
  GALLERY_SUBMISSION_STATUSES,
  type GalleryAlbumRecord,
  type GalleryItemRecord,
  type GallerySubmissionRecord,
} from '@/data/gallery';

const UUID_SOURCE =
  '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

const UUID_PATTERN = new RegExp(`^${UUID_SOURCE}$`);

const ADMIN_GALLERY_PATH_PATTERN = new RegExp(
  `^gallery/(${UUID_SOURCE})/(${UUID_SOURCE})\\.(jpg|jpeg|png|webp)$`,
  'i',
);

const SUBMISSION_PATH_PATTERN = new RegExp(
  `^gallery/submissions/(${UUID_SOURCE})/(${UUID_SOURCE})\\.(jpg|jpeg|png|webp)$`,
  'i',
);

const ADMIN_GALLERY_THUMBNAIL_PATH_PATTERN = new RegExp(
  `^gallery/(${UUID_SOURCE})/thumbnails/(${UUID_SOURCE})\\.webp$`,
  'i',
);

const SUBMISSION_THUMBNAIL_PATH_PATTERN = new RegExp(
  `^gallery/submissions/(${UUID_SOURCE})/thumbnails/(${UUID_SOURCE})\\.webp$`,
  'i',
);
type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown, label: string): UnknownRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${label} returned an invalid record.`);
  }

  return value as UnknownRecord;
}

function requiredString(
  value: unknown,
  label: string,
  allowEmpty = false,
): string {
  if (
    typeof value !== 'string'
    || (!allowEmpty && !value.trim())
  ) {
    throw new Error(`${label} is missing or invalid.`);
  }

  return value;
}

function nullableString(value: unknown, label: string): string | null {
  if (value === null) return null;
  return requiredString(value, label, true);
}

function requiredUuid(value: unknown, label: string): string {
  const result = requiredString(value, label);

  if (!UUID_PATTERN.test(result)) {
    throw new Error(`${label} is not a valid UUID.`);
  }

  return result;
}

function requiredInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a valid integer.`);
  }

  return value;
}

function nullableInteger(value: unknown, label: string): number | null {
  return value === null ? null : requiredInteger(value, label);
}

function requiredBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${label} must be true or false.`);
  }

  return value;
}

function requiredTimestamp(value: unknown, label: string): string {
  const result = requiredString(value, label);

  if (!Number.isFinite(Date.parse(result))) {
    throw new Error(`${label} contains an invalid timestamp.`);
  }

  return result;
}

function nullableTimestamp(value: unknown, label: string): string | null {
  return value === null ? null : requiredTimestamp(value, label);
}

function nullableDate(value: unknown, label: string): string | null {
  if (value === null) return null;

  const result = requiredString(value, label);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(result);

  if (!match) {
    throw new Error(`${label} must be a valid calendar date.`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw new Error(`${label} must be a valid calendar date.`);
  }

  return result;
}

function validateGalleryItemImagePath(
  storagePath: string,
  albumId: string,
): void {
  const adminMatch = ADMIN_GALLERY_PATH_PATTERN.exec(storagePath);

  if (adminMatch) {
    if (adminMatch[1].toLowerCase() !== albumId.toLowerCase()) {
      throw new Error('A Gallery photograph has an invalid album storage path.');
    }
    return;
  }

  // Approved member submissions retain their original Storage object.
  // Their contributor UUID is validated by the submission path pattern.
  if (SUBMISSION_PATH_PATTERN.test(storagePath)) {
    return;
  }

  throw new Error('A Gallery photograph has an invalid storage path.');
}

function validateSubmissionImagePath(
  storagePath: string,
  contributorId: string,
): void {
  const match = SUBMISSION_PATH_PATTERN.exec(storagePath);

  if (
    !match
    || match[1].toLowerCase() !== contributorId.toLowerCase()
  ) {
    throw new Error('A submitted photograph has an invalid contributor storage path.');
  }
}

function validateGalleryItemThumbnailPath(
  storagePath: string,
  thumbnailStoragePath: string | null,
): void {
  if (thumbnailStoragePath === null) return;

  const originalAdminMatch = ADMIN_GALLERY_PATH_PATTERN.exec(storagePath);

  if (originalAdminMatch) {
    const thumbnailAdminMatch =
      ADMIN_GALLERY_THUMBNAIL_PATH_PATTERN.exec(thumbnailStoragePath);

    if (
      !thumbnailAdminMatch
      || thumbnailAdminMatch[1].toLowerCase()
        !== originalAdminMatch[1].toLowerCase()
      || thumbnailAdminMatch[2].toLowerCase()
        !== originalAdminMatch[2].toLowerCase()
    ) {
      throw new Error(
        'A Gallery photograph has an invalid thumbnail storage path.',
      );
    }

    return;
  }

  const originalSubmissionMatch =
    SUBMISSION_PATH_PATTERN.exec(storagePath);
  const thumbnailSubmissionMatch =
    SUBMISSION_THUMBNAIL_PATH_PATTERN.exec(thumbnailStoragePath);

  if (
    !originalSubmissionMatch
    || !thumbnailSubmissionMatch
    || thumbnailSubmissionMatch[1].toLowerCase()
      !== originalSubmissionMatch[1].toLowerCase()
    || thumbnailSubmissionMatch[2].toLowerCase()
      !== originalSubmissionMatch[2].toLowerCase()
  ) {
    throw new Error(
      'A Gallery photograph has an invalid thumbnail storage path.',
    );
  }
}

function validateSubmissionThumbnailPath(
  storagePath: string,
  contributorId: string,
  thumbnailStoragePath: string | null,
): void {
  if (thumbnailStoragePath === null) return;

  const originalMatch = SUBMISSION_PATH_PATTERN.exec(storagePath);
  const thumbnailMatch =
    SUBMISSION_THUMBNAIL_PATH_PATTERN.exec(thumbnailStoragePath);

  if (
    !originalMatch
    || !thumbnailMatch
    || originalMatch[1].toLowerCase() !== contributorId.toLowerCase()
    || thumbnailMatch[1].toLowerCase() !== contributorId.toLowerCase()
    || thumbnailMatch[2].toLowerCase()
      !== originalMatch[2].toLowerCase()
  ) {
    throw new Error(
      'A submitted photograph has an invalid thumbnail storage path.',
    );
  }
}
export function toGalleryAlbumRecord(value: unknown): GalleryAlbumRecord {
  const row = asRecord(value, 'Gallery album');

  const albumId = requiredUuid(row.id, 'Gallery album ID');
  const albumType = requiredString(row.album_type, 'Gallery album type');

  if (!(GALLERY_ALBUM_TYPES as readonly string[]).includes(albumType)) {
    throw new Error(`Gallery album ${albumId} has an unknown album type.`);
  }

  const eventId = row.event_id === null
    ? null
    : requiredUuid(row.event_id, 'Gallery Event ID');

  if (
    (albumType === 'EVENT' && !eventId)
    || (albumType === 'HISTORICAL_COLLECTION' && eventId !== null)
  ) {
    throw new Error(`Gallery album ${albumId} has an invalid Event relationship.`);
  }

  return {
    id: albumId,
    album_type: albumType as GalleryAlbumRecord['album_type'],
    event_id: eventId,
    title: requiredString(row.title, 'Gallery album title'),
    description: requiredString(row.description, 'Gallery album description', true),
    display_order: requiredInteger(row.display_order, 'Gallery album display order'),
    created_at: requiredTimestamp(row.created_at, 'Gallery album creation date'),
    updated_at: requiredTimestamp(row.updated_at, 'Gallery album update date'),
  };
}

export function toGalleryItemRecord(value: unknown): GalleryItemRecord {
  const row = asRecord(value, 'Gallery photograph');

  const itemId = requiredUuid(row.id, 'Gallery photograph ID');
  const albumId = requiredUuid(row.album_id, 'Gallery album ID');
  const storagePath = requiredString(row.storage_path, 'Gallery photograph storage path');

  const thumbnailStoragePath = nullableString(
    row.thumbnail_storage_path,
    'Gallery photograph thumbnail storage path',
  );

  validateGalleryItemImagePath(storagePath, albumId);
  validateGalleryItemThumbnailPath(storagePath, thumbnailStoragePath);

  return {
    id: itemId,
    album_id: albumId,
    title: requiredString(row.title, 'Gallery photograph title'),
    description: requiredString(row.description, 'Gallery photograph description', true),
    storage_path: storagePath,
    thumbnail_storage_path: thumbnailStoragePath,
    display_order: requiredInteger(row.display_order, 'Gallery photograph display order'),
    published: requiredBoolean(row.published, 'Gallery publication status'),
    is_cover: requiredBoolean(row.is_cover, 'Gallery cover status'),
    created_at: requiredTimestamp(row.created_at, 'Gallery photograph creation date'),
    updated_at: requiredTimestamp(row.updated_at, 'Gallery photograph update date'),
  };
}

export function toGallerySubmissionRecord(
  value: unknown,
): GallerySubmissionRecord {
  const row = asRecord(value, 'Gallery submission');

  const submissionId = requiredUuid(row.id, 'Gallery submission ID');
  const contributorId = requiredUuid(
    row.contributor_master_member_id,
    'Gallery contributor Master Member ID',
  );
  const storagePath = requiredString(
    row.storage_path,
    'Gallery submission storage path',
  );

  const thumbnailStoragePath = nullableString(
    row.thumbnail_storage_path,
    'Gallery submission thumbnail storage path',
  );

  validateSubmissionImagePath(storagePath, contributorId);
  validateSubmissionThumbnailPath(
    storagePath,
    contributorId,
    thumbnailStoragePath,
  );

  const reviewStatus = requiredString(
    row.review_status,
    'Gallery submission review status',
  );
  const datePrecision = requiredString(
    row.date_precision,
    'Gallery submission date precision',
  );

  if (
    !(GALLERY_SUBMISSION_STATUSES as readonly string[]).includes(reviewStatus)
  ) {
    throw new Error(`Gallery submission ${submissionId} has an unknown review status.`);
  }

  if (
    !(GALLERY_SUBMISSION_DATE_PRECISIONS as readonly string[]).includes(datePrecision)
  ) {
    throw new Error(`Gallery submission ${submissionId} has an unknown date precision.`);
  }

  return {
    id: submissionId,
    contributor_master_member_id: contributorId,
    storage_path: storagePath,
    thumbnail_storage_path: thumbnailStoragePath,
    title: requiredString(row.title, 'Gallery submission title'),
    description: requiredString(row.description, 'Gallery submission description', true),
    photo_date: nullableDate(row.photo_date, 'Gallery submission photo date'),
    approximate_year: nullableInteger(
      row.approximate_year,
      'Gallery submission approximate year',
    ),
    date_precision: datePrecision as GallerySubmissionRecord['date_precision'],
    people_or_subjects: requiredString(
      row.people_or_subjects,
      'Gallery submission people or subjects',
      true,
    ),
    location: nullableString(row.location, 'Gallery submission location'),
    source_note: nullableString(row.source_note, 'Gallery submission source note'),
    review_status: reviewStatus as GallerySubmissionRecord['review_status'],
    reviewed_by_master_member_id: row.reviewed_by_master_member_id === null
      ? null
      : requiredUuid(
          row.reviewed_by_master_member_id,
          'Gallery submission reviewer Master Member ID',
        ),
    reviewed_at: nullableTimestamp(row.reviewed_at, 'Gallery submission review date'),
    review_note: nullableString(row.review_note, 'Gallery submission review note'),
    approved_gallery_item_id: row.approved_gallery_item_id === null
      ? null
      : requiredUuid(
          row.approved_gallery_item_id,
          'Approved Gallery photograph ID',
        ),
    approved_gallery_item_deleted_at: nullableTimestamp(
      row.approved_gallery_item_deleted_at,
      'Approved Gallery photograph deletion date',
    ),
    created_at: requiredTimestamp(row.created_at, 'Gallery submission creation date'),
    updated_at: requiredTimestamp(row.updated_at, 'Gallery submission update date'),
  };
}
