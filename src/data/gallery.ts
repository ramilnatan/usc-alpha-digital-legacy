export const GALLERY_MEDIA_BUCKET = 'usc-alpha-media';

export const MAX_GALLERY_IMAGE_SIZE_BYTES = 50 * 1024 * 1024;

export const GALLERY_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type GalleryImageMimeType =
  (typeof GALLERY_IMAGE_MIME_TYPES)[number];

export const GALLERY_IMAGE_EXTENSION_BY_MIME: Record<
  GalleryImageMimeType,
  'jpg' | 'png' | 'webp'
> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const GALLERY_ALBUM_TYPES = [
  'EVENT',
  'HISTORICAL_COLLECTION',
] as const;

export type GalleryAlbumType = (typeof GALLERY_ALBUM_TYPES)[number];

export const GALLERY_SUBMISSION_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
] as const;

export type GallerySubmissionStatus =
  (typeof GALLERY_SUBMISSION_STATUSES)[number];

export const GALLERY_SUBMISSION_DATE_PRECISIONS = [
  'EXACT_DATE',
  'APPROXIMATE_DATE',
  'YEAR_ONLY',
  'UNKNOWN',
] as const;

export type GallerySubmissionDatePrecision =
  (typeof GALLERY_SUBMISSION_DATE_PRECISIONS)[number];

// Explicit column lists mirror the verified live Supabase schema.
export const GALLERY_ALBUM_SELECT = [
  'id',
  'album_type',
  'event_id',
  'title',
  'description',
  'display_order',
  'created_at',
  'updated_at',
].join(',');

export const GALLERY_ITEM_SELECT = [
  'id',
  'title',
  'description',
  'storage_path',
  'thumbnail_storage_path',
  'display_order',
  'published',
  'created_at',
  'updated_at',
  'album_id',
  'is_cover',
].join(',');

export const GALLERY_SUBMISSION_SELECT = [
  'id',
  'contributor_master_member_id',
  'storage_path',
  'thumbnail_storage_path',
  'title',
  'description',
  'photo_date',
  'approximate_year',
  'date_precision',
  'people_or_subjects',
  'location',
  'source_note',
  'review_status',
  'reviewed_by_master_member_id',
  'reviewed_at',
  'review_note',
  'approved_gallery_item_id',
  'approved_gallery_item_deleted_at',
  'created_at',
  'updated_at',
].join(',');

export interface GalleryAlbumRecord {
  id: string;
  album_type: GalleryAlbumType;
  event_id: string | null;
  title: string;
  description: string;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface GalleryItemRecord {
  id: string;
  title: string;
  description: string;
  storage_path: string;
  thumbnail_storage_path: string | null;
  display_order: number;
  published: boolean;
  created_at: string;
  updated_at: string;
  album_id: string;
  is_cover: boolean;
}

export interface GallerySubmissionRecord {
  id: string;
  contributor_master_member_id: string;
  storage_path: string;
  thumbnail_storage_path: string | null;
  title: string;
  description: string;
  photo_date: string | null;
  approximate_year: number | null;
  date_precision: GallerySubmissionDatePrecision;
  people_or_subjects: string;
  location: string | null;
  source_note: string | null;
  review_status: GallerySubmissionStatus;
  reviewed_by_master_member_id: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  approved_gallery_item_id: string | null;
  approved_gallery_item_deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

// Signed URLs are deliberately excluded from database records.
// They will be resolved separately through authenticated Storage access.
