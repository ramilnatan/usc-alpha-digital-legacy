import {
  FOUNDATION_ASSETS_BUCKET,
  FOUNDATION_ASSET_PATH_PREFIXES,
  FOUNDATION_MAX_SOURCE_FILE_SIZE_BYTES,
  FOUNDATION_SOURCE_MIME_TYPES,
  FOUNDATION_SOURCE_EXTENSIONS,
  type FoundationSourceExtension,
  type FoundationSourceMimeType,
} from '@/data/foundation';

import { publicSupabase } from '@/lib/publicSupabase';
import { supabase } from '@/lib/supabase';

const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const ASSET_FILENAME_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.(jpg|jpeg|png|webp)$/i;

const ORIGINAL_FILENAME_PATTERN =
  /^original\.(pdf|jpg|jpeg|png|webp)$/i;

const IMMUTABLE_CACHE_SECONDS = '31536000';

const SOURCE_MIME_EXTENSION_MAP: Record<
  FoundationSourceMimeType,
  readonly FoundationSourceExtension[]
> = {
  'application/pdf': ['pdf'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
};

const EXTENSION_MIME_MAP: Record<
  FoundationSourceExtension,
  FoundationSourceMimeType
> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export type FoundationPageAssetKind =
  | 'TEASER_LOGO'
  | 'TEASER_POSTER'
  | 'EXHIBITION_LOGO';

export type FoundationStorageAccess = 'admin' | 'public';

export interface FoundationUploadedOriginal {
  storagePath: string;
  sourceFileName: string;
  sourceMimeType: FoundationSourceMimeType;
  sourceExtension: FoundationSourceExtension;
  sourceSizeBytes: number;
}

function requireUuid(value: string, label: string): string {
  if (!UUID_PATTERN.test(value)) {
    throw new Error(`The Foundation ${label} is invalid.`);
  }

  return value.toLowerCase();
}

function requireValidFile(file: File): void {
  if (typeof File === 'undefined' || !(file instanceof File)) {
    throw new Error('Please choose a valid file.');
  }

  if (
    file.size <= 0
    || file.size > FOUNDATION_MAX_SOURCE_FILE_SIZE_BYTES
  ) {
    throw new Error('The selected file is empty or exceeds the 50 MB limit.');
  }
}

function getFileExtension(fileName: string): FoundationSourceExtension {
  const extension = fileName
    .slice(fileName.lastIndexOf('.') + 1)
    .toLowerCase();

  if (
    !FOUNDATION_SOURCE_MIME_TYPES.some((mimeType) =>
      SOURCE_MIME_EXTENSION_MAP[mimeType].includes(
        extension as FoundationSourceExtension,
      )
    )
  ) {
    throw new Error(
      'The selected file must have a PDF, JPG, JPEG, PNG or WebP extension.',
    );
  }

  return extension as FoundationSourceExtension;
}

async function validateFileSignature(
  file: File,
  mimeType: FoundationSourceMimeType,
): Promise<void> {
  if (mimeType === 'application/pdf') {
    const header = await file.slice(0, 1024).text();

    if (!header.includes('%PDF-')) {
      throw new Error('The selected file does not have a valid PDF header.');
    }

    return;
  }

  const bytes = new Uint8Array(
    await file.slice(0, 16).arrayBuffer(),
  );

  let validSignature = false;

  if (mimeType === 'image/jpeg') {
    validSignature =
      bytes.length >= 3
      && bytes[0] === 0xff
      && bytes[1] === 0xd8
      && bytes[2] === 0xff;
  } else if (mimeType === 'image/png') {
    validSignature =
      bytes.length >= 8
      && bytes[0] === 0x89
      && bytes[1] === 0x50
      && bytes[2] === 0x4e
      && bytes[3] === 0x47
      && bytes[4] === 0x0d
      && bytes[5] === 0x0a
      && bytes[6] === 0x1a
      && bytes[7] === 0x0a;
  } else if (mimeType === 'image/webp') {
    validSignature =
      bytes.length >= 12
      && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
      && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  }

  if (!validSignature) {
    throw new Error(
      'The selected image content does not match its declared file type.',
    );
  }
}

function validatePageAssetFile(file: File): FoundationSourceMimeType {
  requireValidFile(file);

  if (
    file.type !== 'image/jpeg'
    && file.type !== 'image/png'
    && file.type !== 'image/webp'
  ) {
    throw new Error('Foundation page assets must be JPEG, PNG or WebP images.');
  }

  const extension = getFileExtension(file.name);

  if (!SOURCE_MIME_EXTENSION_MAP[file.type].includes(extension)) {
    throw new Error('The image MIME type and file extension do not match.');
  }

  return file.type;
}

function validateOriginalFile(file: File): {
  mimeType: FoundationSourceMimeType;
  extension: FoundationSourceExtension;
} {
  requireValidFile(file);

  if (
    !FOUNDATION_SOURCE_MIME_TYPES.includes(
      file.type as FoundationSourceMimeType,
    )
  ) {
    throw new Error(
      'The Foundation original file must be PDF, JPEG, PNG or WebP.',
    );
  }

  const mimeType = file.type as FoundationSourceMimeType;
  const extension = getFileExtension(file.name);

  if (!SOURCE_MIME_EXTENSION_MAP[mimeType].includes(extension)) {
    throw new Error('The original file MIME type and extension do not match.');
  }

  return {
    mimeType,
    extension,
  };
}

function getPageAssetPrefix(kind: FoundationPageAssetKind): string {
  switch (kind) {
    case 'TEASER_LOGO':
    case 'TEASER_POSTER':
      return FOUNDATION_ASSET_PATH_PREFIXES.teaserAssets;

    case 'EXHIBITION_LOGO':
      return FOUNDATION_ASSET_PATH_PREFIXES.exhibitionAssets;

    default:
      throw new Error('The Foundation page asset type is not recognized.');
  }
}

function validateFoundationPageAssetPath(path: string): string {
  if (
    path.includes('..')
    || path.includes('\\')
    || ![
      FOUNDATION_ASSET_PATH_PREFIXES.teaserAssets,
      FOUNDATION_ASSET_PATH_PREFIXES.exhibitionAssets,
    ].some((prefix) =>
      path.startsWith(prefix)
      && ASSET_FILENAME_PATTERN.test(path.slice(prefix.length))
    )
  ) {
    throw new Error('The Foundation page asset Storage path is invalid.');
  }

  return path;
}

function validateFoundationOriginalPath(
  path: string,
  documentId: string,
  versionId: string,
): string {
  const expectedPrefix =
    `${FOUNDATION_ASSET_PATH_PREFIXES.documentOriginals}`
    + `${requireUuid(documentId, 'document ID')}/`
    + `${requireUuid(versionId, 'version ID')}/`;

  if (
    !path.startsWith(expectedPrefix)
    || !ORIGINAL_FILENAME_PATTERN.test(path.slice(expectedPrefix.length))
    || path.includes('..')
    || path.includes('\\')
  ) {
    throw new Error('The Foundation original-file Storage path is invalid.');
  }

  return path;
}

async function verifyUploadedObject(
  path: string,
  expectedMimeType: FoundationSourceMimeType,
  expectedSize: number,
  label: string,
): Promise<void> {
  const { data, error } = await supabase.storage
    .from(FOUNDATION_ASSETS_BUCKET)
    .info(path);

  if (error || !data) {
    throw new Error(
      `${label} was uploaded but its Storage metadata could not be verified. ` +
      `Keep this immutable path for inspection before retrying: ${path}. ` +
      `${error?.message ?? 'Storage returned no metadata.'}`,
    );
  }

  if (
    data.contentType !== expectedMimeType
    || data.size !== expectedSize
  ) {
    throw new Error(
      `${label} was uploaded but failed MIME-type or file-size verification. ` +
      `Keep this immutable path for inspection: ${path}.`,
    );
  }
}

/**
 * Uploads a new immutable Foundation page image.
 *
 * Replacements use new UUID paths. Existing objects are never overwritten.
 */
export async function uploadFoundationPageAsset(
  kind: FoundationPageAssetKind,
  file: File,
): Promise<string> {
  const mimeType = validatePageAssetFile(file);
  const signatureType = mimeType;

  await validateFileSignature(file, signatureType);

  const prefix = getPageAssetPrefix(kind);
  const extension = getFileExtension(file.name);
  const path =
    `${prefix}${crypto.randomUUID().toLowerCase()}.${extension}`;

  const { data, error } = await supabase.storage
    .from(FOUNDATION_ASSETS_BUCKET)
    .upload(path, file, {
      cacheControl: IMMUTABLE_CACHE_SECONDS,
      contentType: mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Could not upload the Foundation ${kind}: ${error.message}`,
    );
  }

  if (!data?.path || data.path !== path) {
    throw new Error(
      `Storage did not confirm the expected Foundation asset path: ${path}.`,
    );
  }

  await verifyUploadedObject(
    path,
    mimeType,
    file.size,
    `Foundation ${kind}`,
  );

  return path;
}

/**
 * Creates the deterministic private original-file path for one immutable
 * document version. The document and version IDs must already exist.
 */
export function createFoundationOriginalStoragePath(
  documentId: string,
  versionId: string,
  extension: FoundationSourceExtension,
): string {
  const normalizedDocumentId = requireUuid(documentId, 'document ID');
  const normalizedVersionId = requireUuid(versionId, 'version ID');

  if (!FOUNDATION_SOURCE_EXTENSIONS.includes(extension)) {
    throw new Error('The Foundation source-file extension is invalid.');
  }

  return (
    `${FOUNDATION_ASSET_PATH_PREFIXES.documentOriginals}`
    + `${normalizedDocumentId}/`
    + `${normalizedVersionId}/`
    + `original.${extension}`
  );
}

/**
 * Uploads an original PDF or image to the private Foundation bucket.
 * The caller creates the version ID before upload so the path is immutable.
 */
export async function uploadFoundationOriginalFile(
  documentId: string,
  versionId: string,
  file: File,
): Promise<FoundationUploadedOriginal> {
  requireUuid(documentId, 'document ID');
  requireUuid(versionId, 'version ID');

  const { mimeType, extension } = validateOriginalFile(file);

  await validateFileSignature(file, mimeType);

  const path = createFoundationOriginalStoragePath(
    documentId,
    versionId,
    extension,
  );

  const { data, error } = await supabase.storage
    .from(FOUNDATION_ASSETS_BUCKET)
    .upload(path, file, {
      cacheControl: IMMUTABLE_CACHE_SECONDS,
      contentType: mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Could not upload the private Foundation original file: ${error.message}`,
    );
  }

  if (!data?.path || data.path !== path) {
    throw new Error(
      `Storage did not confirm the expected original-file path: ${path}.`,
    );
  }

  await verifyUploadedObject(
    path,
    mimeType,
    file.size,
    'Foundation original file',
  );

  return {
    storagePath: path,
    sourceFileName: file.name,
    sourceMimeType: mimeType,
    sourceExtension: extension,
    sourceSizeBytes: file.size,
  };
}

/**
 * Downloads a private original file for authorized reader generation.
 * The authenticated client is subject to the existing Admin Storage RLS.
 */
export async function downloadFoundationOriginalFile(
  documentId: string,
  versionId: string,
  extension: FoundationSourceExtension,
): Promise<File> {
  const path = createFoundationOriginalStoragePath(
    documentId,
    versionId,
    extension,
  );

  const { data, error } = await supabase.storage
    .from(FOUNDATION_ASSETS_BUCKET)
    .download(path);

  if (error || !data) {
    throw new Error(
      `Could not download the private Foundation original: ${
        error?.message ?? 'Storage returned no file.'
      }`,
    );
  }

  if (
    !(data instanceof Blob)
    || data.size <= 0
    || data.size > FOUNDATION_MAX_SOURCE_FILE_SIZE_BYTES
    || data.type !== EXTENSION_MIME_MAP[extension]
  ) {
    throw new Error('The downloaded Foundation original failed file verification.');
  }

  const mimeType = EXTENSION_MIME_MAP[extension];

  const headerFile = new File(
    [data],
    `original.${extension}`,
    { type: mimeType },
  );

  await validateFileSignature(headerFile, mimeType);

  return headerFile;
}

/**
 * Downloads a logo or poster through the selected access client.
 * Public requests remain restricted by the Foundation Storage RLS policy.
 * Original documents and reader-generation paths are deliberately rejected.
 */
export async function downloadFoundationPageAsset(
  storagePath: string,
  access: FoundationStorageAccess,
): Promise<Blob> {
  const path = validateFoundationPageAssetPath(storagePath);
  const prefix = path.startsWith(
    FOUNDATION_ASSET_PATH_PREFIXES.teaserAssets,
  )
    ? FOUNDATION_ASSET_PATH_PREFIXES.teaserAssets
    : FOUNDATION_ASSET_PATH_PREFIXES.exhibitionAssets;

  const fileName = path.slice(prefix.length);
  const extension = (
    fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase()
  ) as FoundationSourceExtension;
  const expectedMimeType = EXTENSION_MIME_MAP[extension];

  const storageClient = access === 'public'
    ? publicSupabase
    : supabase;

  const { data, error } = await storageClient.storage
    .from(FOUNDATION_ASSETS_BUCKET)
    .download(path);

  if (error || !data) {
    throw new Error(
      `Could not load the Foundation page asset: ${
        error?.message ?? 'Storage returned no file.'
      }`,
    );
  }

  if (
    !(data instanceof Blob)
    || data.type !== expectedMimeType
    || data.size <= 0
    || data.size > FOUNDATION_MAX_SOURCE_FILE_SIZE_BYTES
  ) {
    throw new Error('The Foundation page asset failed file verification.');
  }

  return data;
}