import {
  GALLERY_MEDIA_BUCKET,
  GALLERY_SUBMISSION_DATE_PRECISIONS,
  type GallerySubmissionDatePrecision,
} from '@/data/gallery';

import { supabase } from '@/lib/supabase';

import {
  createGallerySubmissionImagePath,
  createGallerySubmissionThumbnailPath,
  uploadGalleryImage,
  uploadGalleryThumbnail,
} from '@/lib/galleryStorage';

import { createGalleryThumbnail } from '@/lib/galleryThumbnails';

const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export interface GallerySubmissionInput {
  file: File;
  title: string;
  description: string;
  photoDate: string | null;
  approximateYear: number | null;
  datePrecision: GallerySubmissionDatePrecision;
  peopleOrSubjects: string;
  location: string;
  sourceNote: string;
}

export interface GallerySubmissionResult {
  submissionId: string;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected Gallery submission error occurred.';
}

function validateSubmissionDate(
  value: string | null,
): void {
  if (value === null) return;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    throw new Error('Please enter a valid photograph date.');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1) {
    throw new Error('Please enter a valid photograph date.');
  }

  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);

  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw new Error('Please enter a valid photograph date.');
  }
}

function validateSubmissionInput(
  input: GallerySubmissionInput,
): void {
  if (!input.title.trim()) {
    throw new Error('Please give your photograph a title.');
  }

  if (
    !(GALLERY_SUBMISSION_DATE_PRECISIONS as readonly string[])
      .includes(input.datePrecision)
  ) {
    throw new Error('Please select a valid date precision.');
  }

  if (
    input.approximateYear !== null
    && (
      !Number.isInteger(input.approximateYear)
      || input.approximateYear < 1
      || input.approximateYear > 32767
    )
  ) {
    throw new Error('Please enter a valid approximate photograph year.');
  }

  if (
    input.datePrecision === 'EXACT_DATE'
    || input.datePrecision === 'APPROXIMATE_DATE'
  ) {
    if (!input.photoDate || input.approximateYear !== null) {
      throw new Error(
        'Please provide a photograph date and select the appropriate date precision.',
      );
    }

    validateSubmissionDate(input.photoDate);
    return;
  }

  if (input.datePrecision === 'YEAR_ONLY') {
    if (input.photoDate !== null || input.approximateYear === null) {
      throw new Error('Please provide the approximate photograph year only.');
    }
    return;
  }

  if (input.photoDate !== null || input.approximateYear !== null) {
    throw new Error('Unknown date precision must not include a date or year.');
  }
}

async function getCurrentMasterMemberId(): Promise<string> {
  const { data, error } = await supabase.rpc(
    'get_my_member_yearbook_story',
  );

  if (error) {
    throw new Error(error.message);
  }

  const row = Array.isArray(data) ? data[0] : data;

  if (
    typeof row !== 'object'
    || row === null
    || !('master_member_id' in row)
    || typeof row.master_member_id !== 'string'
    || !UUID_PATTERN.test(row.master_member_id)
  ) {
    throw new Error(
      'Your active Master Member identity could not be verified. Please refresh your account and try again.',
    );
  }

  return row.master_member_id;
}

async function findExistingSubmissionId(
  storagePath: string,
): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from('gallery_submissions')
      .select('id')
      .eq('storage_path', storagePath)
      .maybeSingle();

    if (
      error
      || typeof data?.id !== 'string'
      || !UUID_PATTERN.test(data.id)
    ) {
      return null;
    }

    return data.id;
  } catch {
    return null;
  }
}

export async function submitGalleryPhoto(
  input: GallerySubmissionInput,
): Promise<GallerySubmissionResult> {
  validateSubmissionInput(input);

  // Resolve permanent identity from the signed-in account.
  // No member UUID is accepted from browser form input.
  const masterMemberId = await getCurrentMasterMemberId();

  const storagePath = createGallerySubmissionImagePath(
    masterMemberId,
    input.file,
  );

  // Thumbnail generation is optional. The original is always retained.
  let thumbnail: Blob | null = null;

  try {
    thumbnail = await createGalleryThumbnail(input.file);
  } catch {
    thumbnail = null;
  }

  const proposedThumbnailStoragePath = thumbnail
    ? createGallerySubmissionThumbnailPath(masterMemberId, storagePath)
    : null;

  // The original upload remains mandatory.
  await uploadGalleryImage(storagePath, input.file);

  // A thumbnail failure must not prevent the member from submitting.
  let uploadedThumbnailStoragePath: string | null = null;

  if (thumbnail && proposedThumbnailStoragePath) {
    try {
      await uploadGalleryThumbnail(
        proposedThumbnailStoragePath,
        thumbnail,
      );

      uploadedThumbnailStoragePath = proposedThumbnailStoragePath;
    } catch {
      // The upload may have reached Storage despite returning an error.
      // Attempt cleanup while the thumbnail remains unreferenced.
      try {
        const { error: cleanupError } = await supabase.storage
          .from(GALLERY_MEDIA_BUCKET)
          .remove([proposedThumbnailStoragePath]);

        if (cleanupError) {
          // Any leftover remains private and unreferenced.
        }
      } catch {
        // Cleanup is best-effort; preserve the original submission.
      }

      // Register the original-only submission through V2.
      uploadedThumbnailStoragePath = null;
    }
  }

  try {
    const { data, error } = await supabase.rpc(
      'submit_gallery_submission_v2',
      {
        p_storage_path: storagePath,
        p_title: input.title.trim(),
        p_description: input.description.trim(),
        p_photo_date: input.photoDate,
        p_approximate_year: input.approximateYear,
        p_date_precision: input.datePrecision,
        p_people_or_subjects: input.peopleOrSubjects.trim(),
        p_location: input.location.trim() || null,
        p_source_note: input.sourceNote.trim() || null,
        p_thumbnail_storage_path: uploadedThumbnailStoragePath,
      },
    );

    if (error) {
      throw new Error(error.message);
    }

    if (typeof data !== 'string' || !UUID_PATTERN.test(data)) {
      throw new Error('The submission RPC returned an invalid response.');
    }

    return { submissionId: data };
  } catch (error) {
    // Resolve uncertain RPC outcomes using the unique original Storage path.
    // Never delete an uploaded object when registration may have succeeded.
    const message = getErrorMessage(error);
    const existingId = await findExistingSubmissionId(storagePath);

    if (existingId) {
      return { submissionId: existingId };
    }

    throw new Error(
      `${message} The uploaded photograph remains in private Storage but could not be confirmed as a registered submission. It has not been deleted. Please contact an administrator if this problem persists.`,
    );
  }
}
export interface GallerySubmissionRemovalResult {
  storageRemoved: boolean;
  storageCleanupError: string | null;
}

const GALLERY_SUBMISSION_STORAGE_PATH_PATTERN =
  /^gallery\/submissions\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\.(jpg|jpeg|png|webp)$/i;

const GALLERY_SUBMISSION_THUMBNAIL_STORAGE_PATH_PATTERN =
  /^gallery\/submissions\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\/thumbnails\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\.webp$/i;

function validateOwnedSubmissionThumbnailStoragePath(
  storagePath: string,
  thumbnailStoragePath: string | null,
  masterMemberId: string,
): void {
  if (thumbnailStoragePath === null) return;

  const originalMatch =
    GALLERY_SUBMISSION_STORAGE_PATH_PATTERN.exec(storagePath);

  const thumbnailMatch =
    GALLERY_SUBMISSION_THUMBNAIL_STORAGE_PATH_PATTERN.exec(
      thumbnailStoragePath,
    );

  if (
    !originalMatch
    || !thumbnailMatch
    || originalMatch[1].toLowerCase() !== masterMemberId.toLowerCase()
    || thumbnailMatch[1].toLowerCase() !== masterMemberId.toLowerCase()
    || originalMatch[2].toLowerCase() !== thumbnailMatch[2].toLowerCase()
  ) {
    throw new Error(
      'The thumbnail path could not be verified as belonging to this photograph. Please refresh your contributions and try again.',
    );
  }
}
function validateOwnedSubmissionStoragePath(
  storagePath: string,
  masterMemberId: string,
): void {
  const match = GALLERY_SUBMISSION_STORAGE_PATH_PATTERN.exec(storagePath);

  if (
    !match
    || match[1].toLowerCase() !== masterMemberId.toLowerCase()
  ) {
    throw new Error(
      'The photograph storage path could not be verified as yours. Please refresh your contributions and try again.',
    );
  }
}

/**
 * Permanently removes the current member's own PENDING or REJECTED
 * contribution. Database RLS is the authorization boundary.
 *
 * The Storage object is removed only after the submission row is gone.
 * Storage RLS independently prevents deleting another member's file or
 * any file still referenced by a submission or published Gallery item.
 */
export async function removeMyGallerySubmission(
  submissionId: string,
): Promise<GallerySubmissionRemovalResult> {
  if (!UUID_PATTERN.test(submissionId)) {
    throw new Error('The Gallery contribution ID is invalid.');
  }

  const masterMemberId = await getCurrentMasterMemberId();

  // Read only this member's eligible contribution first.
  // The database DELETE policy remains the final authorization boundary.
  const { data: submission, error: lookupError } = await supabase
    .from('gallery_submissions')
    .select('storage_path, thumbnail_storage_path')
    .eq('id', submissionId)
    .eq('contributor_master_member_id', masterMemberId)
    .in('review_status', ['PENDING', 'REJECTED'])
    .is('approved_gallery_item_id', null)
    .is('approved_gallery_item_deleted_at', null)
    .maybeSingle();

  if (lookupError) {
    throw new Error(
      `Your contribution could not be checked before removal. ${lookupError.message}`,
    );
  }

  if (
    !submission
    || typeof submission.storage_path !== 'string'
  ) {
    throw new Error(
      'This contribution is no longer eligible for removal. It may have been reviewed or already removed. Please refresh your contributions.',
    );
  }

  const storagePath = submission.storage_path;
  const thumbnailStoragePath = submission.thumbnail_storage_path;

  if (
    thumbnailStoragePath !== null
    && typeof thumbnailStoragePath !== 'string'
  ) {
    throw new Error(
      'The contribution thumbnail path is invalid. Please contact an administrator.',
    );
  }

  // Validate ownership and path before removing the database record.
  validateOwnedSubmissionStoragePath(
    storagePath,
    masterMemberId,
  );

  validateOwnedSubmissionThumbnailStoragePath(
    storagePath,
    thumbnailStoragePath,
    masterMemberId,
  );

  // Recheck every eligibility condition during DELETE.
  // If an administrator approves first, this returns no row.
  const deleteQuery = supabase
    .from('gallery_submissions')
    .delete()
    .eq('id', submissionId)
    .eq('contributor_master_member_id', masterMemberId)
    .eq('storage_path', storagePath)
    .in('review_status', ['PENDING', 'REJECTED'])
    .is('approved_gallery_item_id', null)
    .is('approved_gallery_item_deleted_at', null);

  // Ensure the thumbnail reference has not changed since the lookup.
  const scopedDeleteQuery = thumbnailStoragePath === null
    ? deleteQuery.is('thumbnail_storage_path', null)
    : deleteQuery.eq('thumbnail_storage_path', thumbnailStoragePath);

  const { data: deletedSubmission, error: deleteError } =
    await scopedDeleteQuery
      .select('id')
      .maybeSingle();

  if (deleteError) {
    throw new Error(
      `Your contribution could not be removed. ${deleteError.message}`,
    );
  }

  if (!deletedSubmission) {
    throw new Error(
      'This contribution changed or became ineligible before removal. No photograph was deleted. Please refresh your contributions.',
    );
  }

  // The submission row is now gone. Storage RLS independently checks
  // member-folder ownership and verifies that no submission or Gallery
  // item still references this object.
  try {
    const { error: storageError } = await supabase.storage
      .from(GALLERY_MEDIA_BUCKET)
      .remove([
        storagePath,
        ...(thumbnailStoragePath ? [thumbnailStoragePath] : []),
      ]);

    if (storageError) {
      return {
        storageRemoved: false,
        storageCleanupError: getErrorMessage(storageError),
      };
    }

    return {
      storageRemoved: true,
      storageCleanupError: null,
    };
  } catch (storageError) {
    return {
      storageRemoved: false,
      storageCleanupError: getErrorMessage(storageError),
    };
  }
}