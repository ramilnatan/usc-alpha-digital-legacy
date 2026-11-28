import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, UserRound } from 'lucide-react';
import { useMemberPhotoUrl } from '@/hooks/useMemberPhotoUrl';
import {
  getMemberPhotoStoragePath,
  uploadMemberPhoto,
} from '@/lib/memberPhotos';

interface AdminMemberPhotoEditorProps {
  memberId: string;
  memberName: string;
}

function getPhotoErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Unable to manage this member portrait. Please try again.';
}

export default function AdminMemberPhotoEditor({
  memberId,
  memberName,
}: AdminMemberPhotoEditorProps) {
  const [photoStoragePath, setPhotoStoragePath] = useState<string | null>(null);
  const [isLoadingPhotoPath, setIsLoadingPhotoPath] = useState(true);
  const [photoPathError, setPhotoPathError] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [photoUploadNotice, setPhotoUploadNotice] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const {
    photoUrl,
    isLoading: isPhotoLoading,
    loadError: photoLoadError,
  } = useMemberPhotoUrl(photoStoragePath);

  useEffect(() => {
    let isCurrent = true;

    setPhotoStoragePath(null);
    setIsLoadingPhotoPath(true);
    setPhotoPathError(null);
    setPhotoUploadError(null);
    setPhotoUploadNotice(null);

    void getMemberPhotoStoragePath(memberId)
      .then((path) => {
        if (isCurrent) setPhotoStoragePath(path);
      })
      .catch((error: unknown) => {
        if (isCurrent) setPhotoPathError(getPhotoErrorMessage(error));
      })
      .finally(() => {
        if (isCurrent) setIsLoadingPhotoPath(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [memberId]);

  const handlePhotoUpload = async (file: File): Promise<void> => {
    if (isLoadingPhotoPath || isUploadingPhoto) return;

    setIsUploadingPhoto(true);
    setPhotoUploadError(null);
    setPhotoUploadNotice(null);

    try {
      const result = await uploadMemberPhoto(memberId, file);

      setPhotoStoragePath(result.storagePath);
      setPhotoUploadNotice(
        result.previousPhotoCleanupFailed
          ? 'The new portrait is saved, but the previous image could not be removed automatically.'
          : 'This member portrait has been updated successfully.',
      );
    } catch (error) {
      setPhotoUploadError(getPhotoErrorMessage(error));
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const isPreviewLoading = isLoadingPhotoPath || isPhotoLoading;

  return (
    <section
      className="admin-member-photo-editor"
      aria-label={`Manage ${memberName}'s portrait`}
    >
      <div
        className="admin-member-photo-editor-preview"
        aria-busy={isPreviewLoading || isUploadingPhoto}
      >
        <div className="member-profile-photo-frame">
          {photoUrl ? (
            <img src={photoUrl} alt={`${memberName} member portrait`} />
          ) : isPreviewLoading ? (
            <Loader2
              className="member-profile-photo-loading"
              size={28}
              aria-label="Loading member portrait"
            />
          ) : (
            <div className="member-profile-photo-placeholder">
              <UserRound size={36} strokeWidth={1.3} aria-hidden="true" />
              <span>USC ALPHA</span>
            </div>
          )}
        </div>

        <button
          type="button"
          className="member-profile-photo-button"
          onClick={() => photoInputRef.current?.click()}
          disabled={isLoadingPhotoPath || isUploadingPhoto}
        >
          {isUploadingPhoto ? (
            <Loader2
              size={15}
              className="member-profile-spinner"
              aria-hidden="true"
            />
          ) : (
            <Camera size={15} aria-hidden="true" />
          )}
          {isUploadingPhoto
            ? 'Uploading...'
            : photoStoragePath
              ? 'Change Photo'
              : 'Upload Photo'}
        </button>

        <input
          ref={photoInputRef}
          className="member-profile-photo-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label={`Choose a portrait for ${memberName}`}
          disabled={isLoadingPhotoPath || isUploadingPhoto}
          onChange={(event) => {
            const selectedFile = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (selectedFile) void handlePhotoUpload(selectedFile);
          }}
        />

        <p className="member-profile-photo-help">
          JPEG, PNG or WebP · Max 5 MB
        </p>

        {photoPathError && (
          <p className="member-profile-photo-error" role="alert">
            Current portrait could not be retrieved: {photoPathError}
          </p>
        )}

        {photoLoadError && photoStoragePath && (
          <p className="member-profile-photo-error" role="alert">
            Portrait preview unavailable: {photoLoadError}
          </p>
        )}

        {photoUploadError && (
          <p className="member-profile-photo-error" role="alert">
            {photoUploadError}
          </p>
        )}

        {photoUploadNotice && (
          <p className="member-profile-photo-notice" role="status">
            {photoUploadNotice}
          </p>
        )}
      </div>

      <div className="admin-member-photo-editor-copy">
        <p className="directory-kicker">MEMBER PORTRAIT</p>
        <h4>Manage member photo</h4>
        <p>
          Upload or replace this member's portrait. The same securely stored
          photo is used in the Community Directory and Digital Yearbook.
        </p>
      </div>
    </section>
  );
}