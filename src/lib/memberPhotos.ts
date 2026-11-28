import { supabase } from '@/lib/supabase';

const MEMBER_PHOTOS_BUCKET = 'usc-alpha-media';
const MAX_MEMBER_PHOTO_SIZE = 5 * 1024 * 1024;
const SIGNED_URL_LIFETIME_SECONDS = 60 * 60;

const EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const MEMBER_PHOTO_PATH_PATTERN =
  /^member-photos\/USC-ALPHA-[A-Za-z0-9]{8}\/[0-9a-fA-F-]{36}\.(jpg|jpeg|png|webp)$/;

export interface MemberPhotoUploadResult {
  storagePath: string;
  previousPhotoCleanupFailed: boolean;
}

function validateMemberId(memberId: string): void {
  if (!/^USC-ALPHA-[A-Za-z0-9]{8}$/.test(memberId)) {
    throw new Error('The Master Member ID is invalid.');
  }
}

function validateStoragePath(storagePath: string): void {
  if (!MEMBER_PHOTO_PATH_PATTERN.test(storagePath)) {
    throw new Error('The member photo storage path is invalid.');
  }
}

function getFileExtension(file: File): string {
  const extension = EXTENSION_BY_MIME_TYPE[file.type];

  if (!extension) {
    throw new Error('Please choose a JPEG, PNG, or WebP image.');
  }

  if (file.size <= 0 || file.size > MAX_MEMBER_PHOTO_SIZE) {
    throw new Error('Please choose an image no larger than 5 MB.');
  }

  return extension;
}

export async function getMemberPhotoStoragePath(
  memberId: string,
): Promise<string | null> {
  validateMemberId(memberId);

  const { data, error } = await supabase.rpc(
    'get_member_photo_storage_path',
    { p_member_id: memberId },
  );

  if (error) {
    throw new Error(error.message);
  }

  if (data === null) {
    return null;
  }

  if (typeof data !== 'string') {
    throw new Error('The member photo response was invalid.');
  }

  validateStoragePath(data);
  return data;
}

export async function getMemberPhotoSignedUrl(
  storagePath: string | null,
): Promise<string | null> {
  if (!storagePath) {
    return null;
  }

  validateStoragePath(storagePath);

  const { data, error } = await supabase.storage
    .from(MEMBER_PHOTOS_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_LIFETIME_SECONDS);

  if (error) {
    throw new Error(error.message);
  }

  if (!data?.signedUrl) {
    throw new Error('A secure member photo URL could not be created.');
  }

  return data.signedUrl;
}

export async function uploadMemberPhoto(
  memberId: string,
  file: File,
): Promise<MemberPhotoUploadResult> {
  validateMemberId(memberId);

  if (!(file instanceof File)) {
    throw new Error('Please choose a valid image file.');
  }

  const extension = getFileExtension(file);
  const previousStoragePath =
    await getMemberPhotoStoragePath(memberId);

  const fileId = crypto.randomUUID();
  const storagePath =
    `member-photos/${memberId}/${fileId}.${extension}`;

  const bucket = supabase.storage.from(MEMBER_PHOTOS_BUCKET);

  const { error: uploadError } = await bucket.upload(
    storagePath,
    file,
    {
      cacheControl: '300',
      contentType: file.type,
      upsert: false,
    },
  );

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data: savedPath, error: linkError } = await supabase.rpc(
    'set_member_photo_storage_path',
    {
      p_member_id: memberId,
      p_storage_path: storagePath,
    },
  );

  if (linkError || savedPath !== storagePath) {
    const { error: cleanupError } = await bucket.remove([storagePath]);

    const message = linkError?.message
      ?? 'The uploaded image could not be linked to your Master Member record.';

    if (cleanupError) {
      throw new Error(
        `${message} The unused uploaded file could not be cleaned up.`,
      );
    }

    throw new Error(message);
  }

  let previousPhotoCleanupFailed = false;

  if (
    previousStoragePath &&
    previousStoragePath !== storagePath &&
    MEMBER_PHOTO_PATH_PATTERN.test(previousStoragePath)
  ) {
    const { error: cleanupError } = await bucket.remove([
      previousStoragePath,
    ]);

    previousPhotoCleanupFailed = Boolean(cleanupError);
  }

  return {
    storagePath,
    previousPhotoCleanupFailed,
  };
}