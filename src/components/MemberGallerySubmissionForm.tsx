import { useEffect, useRef, useState } from 'react';

import type { ChangeEvent, FormEvent } from 'react';

import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  FileImage,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';

import {
  MAX_GALLERY_IMAGE_SIZE_BYTES,
  type GallerySubmissionDatePrecision,
} from '@/data/gallery';

import { submitGalleryPhoto } from '@/lib/gallerySubmissions';

interface MemberGallerySubmissionFormProps {
  onSubmitted?: (submissionIds: string[]) => void | Promise<void>;
}

const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

type MemberGalleryUploadStatus =
  | 'READY'
  | 'SUBMITTING'
  | 'SUBMITTED'
  | 'FAILED'
  | 'UNCERTAIN'
  | 'INVALID';

interface MemberGalleryQueuedPhoto {
  id: string;
  file: File;
  previewUrl: string;
  title: string;
  description: string;
  datePrecision: GallerySubmissionDatePrecision;
  photoDate: string;
  approximateYear: string;
  peopleOrSubjects: string;
  location: string;
  sourceNote: string;
  fileValidationMessage: string | null;
  status: MemberGalleryUploadStatus;
  message: string | null;
  submissionId: string | null;
}

interface MemberGalleryUploadProgress {
  completed: number;
  total: number;
  currentFileName: string | null;
}

type EditableMemberPhotoFields = Pick<
  MemberGalleryQueuedPhoto,
  | 'title'
  | 'description'
  | 'datePrecision'
  | 'photoDate'
  | 'approximateYear'
  | 'peopleOrSubjects'
  | 'location'
  | 'sourceNote'
>;

function getMemberFileValidationMessage(file: File): string | null {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return 'Please choose a JPEG, PNG or WebP photograph.';
  }

  if (file.size === 0) {
    return 'This photograph is empty.';
  }

  if (file.size > MAX_GALLERY_IMAGE_SIZE_BYTES) {
    return 'This photograph exceeds the 50 MB file-size limit.';
  }

  return null;
}

function getMemberPhotoMetadataError(
  photo: MemberGalleryQueuedPhoto,
): string | null {
  if (!photo.title.trim()) {
    return 'Please give this photograph a title.';
  }

  if (
    photo.datePrecision === 'EXACT_DATE'
    || photo.datePrecision === 'APPROXIMATE_DATE'
  ) {
    if (!photo.photoDate) {
      return 'Please provide the photograph date.';
    }

    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(photo.photoDate);

    if (!match) {
      return 'Please enter a valid photograph date.';
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);

    if (
      year < 1
      || date.getUTCFullYear() !== year
      || date.getUTCMonth() !== month - 1
      || date.getUTCDate() !== day
    ) {
      return 'Please enter a valid photograph date.';
    }
  }

  if (photo.datePrecision === 'YEAR_ONLY') {
    const year = Number(photo.approximateYear);

    if (
      !photo.approximateYear.trim()
      || !Number.isInteger(year)
      || year < 1
      || year > 32767
    ) {
      return 'Please enter a valid approximate photograph year.';
    }
  }

  return null;
}

function getMemberUploadStatusLabel(status: MemberGalleryUploadStatus): string {
  switch (status) {
    case 'READY':
      return 'Ready to submit';
    case 'SUBMITTING':
      return 'Submitting';
    case 'SUBMITTED':
      return 'Pending review';
    case 'FAILED':
      return 'Retry available';
    case 'UNCERTAIN':
      return 'Confirmation needed';
    case 'INVALID':
      return 'Needs attention';
  }
}

function isUncertainMemberSubmission(message: string): boolean {
  return message.includes(
    'remains in private Storage but could not be confirmed as a registered submission',
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Your photograph could not be submitted. Please try again.';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function MemberGallerySubmissionForm({
  onSubmitted,
}: MemberGallerySubmissionFormProps) {
  const [photoQueue, setPhotoQueue] = useState<MemberGalleryQueuedPhoto[]>([]);
  const [uploadProgress, setUploadProgress] =
    useState<MemberGalleryUploadProgress | null>(null);
  const photoQueueRef = useRef<MemberGalleryQueuedPhoto[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const readyCount = photoQueue.filter((photo) => photo.status === 'READY').length;
  const submittedCount = photoQueue.filter((photo) => photo.status === 'SUBMITTED').length;
  const failedCount = photoQueue.filter((photo) => photo.status === 'FAILED').length;
  const uncertainCount = photoQueue.filter((photo) => photo.status === 'UNCERTAIN').length;
  const invalidCount = photoQueue.filter((photo) => photo.status === 'INVALID').length;

  useEffect(() => {
    photoQueueRef.current = photoQueue;
  }, [photoQueue]);

  useEffect(() => {
    return () => {
      photoQueueRef.current.forEach((photo) => {
        URL.revokeObjectURL(photo.previewUrl);
      });
    };
  }, []);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';

    if (files.length === 0) return;

    const timestamp = Date.now();

    const additions: MemberGalleryQueuedPhoto[] = files.map((file, index) => {
      const fileValidationMessage = getMemberFileValidationMessage(file);
      const baseTitle = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 200);

      return {
        id: `${timestamp}-${index}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        title: baseTitle || `Photograph ${index + 1}`,
        description: '',
        datePrecision: 'UNKNOWN',
        photoDate: '',
        approximateYear: '',
        peopleOrSubjects: '',
        location: '',
        sourceNote: '',
        fileValidationMessage,
        status: fileValidationMessage ? 'INVALID' : 'READY',
        message: fileValidationMessage,
        submissionId: null,
      };
    });

    setPhotoQueue((current) => [...current, ...additions]);
    setUploadProgress(null);
    setSubmitError(null);
    setSubmitSuccess(null);
  }

  function updateQueuedPhoto(
    photoId: string,
    changes: Partial<EditableMemberPhotoFields>,
  ): void {
    setPhotoQueue((current) =>
      current.map((photo) => {
        if (photo.id !== photoId) return photo;

        const updated = { ...photo, ...changes };

        // A metadata correction can make an INVALID photo ready again.
        // A file rejected by MIME type or size must instead be removed and reselected.
        if (updated.status === 'INVALID' && !updated.fileValidationMessage) {
          updated.status = 'READY';
          updated.message = null;
        }

        return updated;
      }),
    );
  }

  function handleDatePrecisionChange(
    photoId: string,
    value: GallerySubmissionDatePrecision,
  ): void {
    updateQueuedPhoto(photoId, {
      datePrecision: value,
      photoDate: '',
      approximateYear: '',
    });
  }

  function removeQueuedPhoto(photoId: string): void {
    if (isSubmitting) return;

    const photo = photoQueue.find((item) => item.id === photoId);

    if (photo) {
      URL.revokeObjectURL(photo.previewUrl);
    }

    setPhotoQueue((current) =>
      current.filter((photo) => photo.id !== photoId),
    );
    setUploadProgress(null);
  }

  function clearQueue(): void {
    if (isSubmitting) return;

    photoQueue.forEach((photo) => {
      URL.revokeObjectURL(photo.previewUrl);
    });

    setPhotoQueue([]);
    setUploadProgress(null);
    setSubmitError(null);
    setSubmitSuccess(null);
  }

  function clearSubmittedPhotos(): void {
    if (isSubmitting) return;

    photoQueue
      .filter((photo) => photo.status === 'SUBMITTED')
      .forEach((photo) => URL.revokeObjectURL(photo.previewUrl));

    setPhotoQueue((current) =>
      current.filter((photo) => photo.status !== 'SUBMITTED'),
    );
    setUploadProgress(null);
  }

  async function handleSubmit(
    event?: FormEvent<HTMLFormElement>,
    retryFailed = false,
  ): Promise<void> {
    event?.preventDefault();

    if (isSubmitting) return;

    setSubmitError(null);
    setSubmitSuccess(null);

    const targetStatus: MemberGalleryUploadStatus =
      retryFailed ? 'FAILED' : 'READY';

    const targets = photoQueue.filter(
      (photo) => photo.status === targetStatus,
    );

    if (targets.length === 0) {
      setSubmitError(
        retryFailed
          ? 'There are no failed photographs to retry.'
          : 'Please select at least one valid photograph to submit.',
      );
      return;
    }

    const invalidMetadata = targets
      .map((photo) => ({
        photo,
        message: getMemberPhotoMetadataError(photo),
      }))
      .filter(
        (item): item is { photo: MemberGalleryQueuedPhoto; message: string } =>
          item.message !== null,
      );

    if (invalidMetadata.length > 0) {
      setPhotoQueue((current) =>
        current.map((photo) => {
          const invalid = invalidMetadata.find(
            (item) => item.photo.id === photo.id,
          );

          return invalid
            ? {
                ...photo,
                status: 'INVALID',
                message: invalid.message,
              }
            : photo;
        }),
      );
    }

    const validTargets = targets.filter(
      (photo) => !invalidMetadata.some((item) => item.photo.id === photo.id),
    );

    if (validTargets.length === 0) {
      setSubmitError(
        'Please review the highlighted photographs and correct their details before submitting.',
      );
      return;
    }

    setIsSubmitting(true);

    const submissionIds: string[] = [];
    let failedThisRun = 0;
    let uncertainThisRun = 0;
    let historyRefreshFailed = false;

    setUploadProgress({
      completed: 0,
      total: validTargets.length,
      currentFileName: validTargets[0].file.name,
    });

    try {
      for (let index = 0; index < validTargets.length; index += 1) {
        const photo = validTargets[index];

        setPhotoQueue((current) =>
          current.map((item) =>
            item.id === photo.id
              ? { ...item, status: 'SUBMITTING', message: null }
              : item,
          ),
        );

        setUploadProgress({
          completed: index,
          total: validTargets.length,
          currentFileName: photo.file.name,
        });

        try {
          const normalizedPhotoDate =
            photo.datePrecision === 'EXACT_DATE'
            || photo.datePrecision === 'APPROXIMATE_DATE'
              ? photo.photoDate || null
              : null;

          const normalizedApproximateYear =
            photo.datePrecision === 'YEAR_ONLY' && photo.approximateYear.trim()
              ? Number(photo.approximateYear)
              : null;

          const result = await submitGalleryPhoto({
            file: photo.file,
            title: photo.title,
            description: photo.description,
            photoDate: normalizedPhotoDate,
            approximateYear: normalizedApproximateYear,
            datePrecision: photo.datePrecision,
            peopleOrSubjects: photo.peopleOrSubjects,
            location: photo.location,
            sourceNote: photo.sourceNote,
          });

          submissionIds.push(result.submissionId);

          setPhotoQueue((current) =>
            current.map((item) =>
              item.id === photo.id
                ? {
                    ...item,
                    status: 'SUBMITTED',
                    message: null,
                    submissionId: result.submissionId,
                  }
                : item,
            ),
          );
        } catch (error) {
          const message = getErrorMessage(error);
          const uncertain = isUncertainMemberSubmission(message);

          if (uncertain) {
            uncertainThisRun += 1;
          } else {
            failedThisRun += 1;
          }

          setPhotoQueue((current) =>
            current.map((item) =>
              item.id === photo.id
                ? {
                    ...item,
                    status: uncertain ? 'UNCERTAIN' : 'FAILED',
                    message,
                  }
                : item,
            ),
          );
        }

        setUploadProgress({
          completed: index + 1,
          total: validTargets.length,
          currentFileName: validTargets[index + 1]?.file.name ?? null,
        });
      }

      if (submissionIds.length > 0) {
        try {
          // Refresh contribution history once after the entire batch.
          await onSubmitted?.(submissionIds);
        } catch {
          historyRefreshFailed = true;
        }
      }

      setSubmitSuccess(
        submissionIds.length > 0
          ? `${submissionIds.length} ${submissionIds.length === 1 ? 'photograph was' : 'photographs were'} submitted successfully and are awaiting administrator review.`
          : null,
      );

      const issueMessages: string[] = [];
      const totalInvalidCount =
        photoQueue.filter((photo) => photo.status === 'INVALID').length
        + invalidMetadata.length;

      if (failedThisRun > 0) {
        issueMessages.push(
          `${failedThisRun} ${failedThisRun === 1 ? 'photograph failed' : 'photographs failed'} and can be retried.`,
        );
      }

      if (uncertainThisRun > 0) {
        issueMessages.push(
          `${uncertainThisRun} ${uncertainThisRun === 1 ? 'photograph needs' : 'photographs need'} confirmation. They remain private and must not be resubmitted until checked by an administrator.`,
        );
      }

      if (totalInvalidCount > 0) {
        issueMessages.push(
          `${totalInvalidCount} ${totalInvalidCount === 1 ? 'photograph needs' : 'photographs need'} attention. Correct its details or remove and reselect an invalid file.`,
        );
      }

      if (historyRefreshFailed) {
        issueMessages.push(
          'Your submissions were saved, but your contribution history could not refresh. Please refresh it manually.',
        );
      }

      setSubmitError(issueMessages.length > 0 ? issueMessages.join(' ') : null);
    } finally {
      setIsSubmitting(false);
    }
  }
  return (
    <section
      className="member-gallery-submission-card"
      aria-labelledby="member-gallery-submission-title"
    >
      <header className="member-gallery-submission-heading">
        <p className="member-gallery-submission-kicker">
          Share a Piece of Our History
        </p>

        <h3 id="member-gallery-submission-title">
          Preserve a Memory
        </h3>

        <p>
          Every photograph carries a story. Share a treasured moment
          and help preserve the memories of USC Alpha for the next
          generation.
        </p>
      </header>

      <form
        className="member-gallery-submission-form"
        onSubmit={handleSubmit}
        noValidate
      >
        {submitError && (
          <div
            className="member-gallery-submission-feedback member-gallery-submission-error"
            role="alert"
          >
            <AlertCircle size={18} aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        {submitSuccess && (
          <div
            className="member-gallery-submission-feedback member-gallery-submission-success"
            role="status"
          >
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>{submitSuccess}</span>
          </div>
        )}

        <div className="member-gallery-submission-file-field">
          <div className="member-gallery-submission-field-heading">
            <label
              className="member-gallery-submission-label"
              htmlFor="member-gallery-submission-file"
            >
              Your Photographs
              <span className="member-gallery-submission-required">
                Required
              </span>
            </label>
            <span className="member-gallery-submission-hint">
              JPEG, PNG or WebP · Maximum{' '}
              {Math.round(MAX_GALLERY_IMAGE_SIZE_BYTES / (1024 * 1024))} MB each
            </span>
          </div>

          <input
            id="member-gallery-submission-file"
            className="member-gallery-submission-file-input"
            type="file"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            multiple
            onChange={handleFileChange}
            disabled={isSubmitting}
            aria-describedby="member-gallery-submission-file-help"
          />

          <p
            id="member-gallery-submission-file-help"
            className="member-gallery-submission-help"
          >
            Select several photographs together. Each one will have its own story
            and will be reviewed independently by an administrator.
          </p>
        </div>

        {photoQueue.length > 0 && (
          <div className="member-gallery-submission-queue">
            <div className="member-gallery-submission-queue-heading">
              <div>
                <h4>Selected photographs ({photoQueue.length})</h4>
                <p>
                  {readyCount} ready · {submittedCount} pending review ·{' '}
                  {failedCount + uncertainCount + invalidCount} needing attention
                </p>
              </div>

              <div className="member-gallery-submission-queue-tools">
                {submittedCount > 0 && (
                  <button
                    type="button"
                    className="member-gallery-submission-secondary-btn"
                    disabled={isSubmitting}
                    onClick={clearSubmittedPhotos}
                  >
                    Clear submitted
                  </button>
                )}

                <button
                  type="button"
                  className="member-gallery-submission-secondary-btn"
                  disabled={isSubmitting}
                  onClick={clearQueue}
                >
                  Clear list
                </button>
              </div>
            </div>

            <p className="member-gallery-submission-queue-note">
              Submitted photographs remain private while they await review.
              Clearing this list does not delete a submitted photograph.
            </p>

            <div className="member-gallery-submission-queue-grid">
              {photoQueue.map((photo) => {
                const hasCalendarDate =
                  photo.datePrecision === 'EXACT_DATE'
                  || photo.datePrecision === 'APPROXIMATE_DATE';

                const canEdit =
                  !isSubmitting
                  && photo.status !== 'SUBMITTED'
                  && photo.status !== 'UNCERTAIN';

                return (
                  <article
                    className="member-gallery-submission-queue-item"
                    data-status={photo.status.toLowerCase()}
                    key={photo.id}
                  >
                    <div className="member-gallery-submission-queue-image">
                      <img
                        src={photo.previewUrl}
                        alt={`Preview of ${photo.file.name}`}
                      />
                    </div>

                    <div className="member-gallery-submission-queue-content">
                      <div className="member-gallery-submission-queue-meta">
                        <div>
                          <strong title={photo.file.name}>{photo.file.name}</strong>
                          <span>{formatFileSize(photo.file.size)}</span>
                        </div>

                        <span
                          className={`member-gallery-submission-queue-status is-${photo.status.toLowerCase()}`}
                        >
                          {getMemberUploadStatusLabel(photo.status)}
                        </span>
                      </div>

                      <div className="member-gallery-submission-field">
                        <label
                          className="member-gallery-submission-label"
                          htmlFor={`member-gallery-title-${photo.id}`}
                        >
                          Photograph Title
                          <span className="member-gallery-submission-required">
                            Required
                          </span>
                        </label>
                        <input
                          id={`member-gallery-title-${photo.id}`}
                          className="member-gallery-submission-input"
                          type="text"
                          value={photo.title}
                          onChange={(event) =>
                            updateQueuedPhoto(photo.id, {
                              title: event.currentTarget.value,
                            })
                          }
                          placeholder="Give this memory a meaningful title"
                          maxLength={200}
                          disabled={!canEdit}
                        />
                      </div>

                      <div className="member-gallery-submission-field">
                        <label
                          className="member-gallery-submission-label"
                          htmlFor={`member-gallery-description-${photo.id}`}
                        >
                          The Story Behind the Photograph
                          <span className="member-gallery-submission-optional">
                            Optional
                          </span>
                        </label>
                        <textarea
                          id={`member-gallery-description-${photo.id}`}
                          className="member-gallery-submission-textarea"
                          value={photo.description}
                          onChange={(event) =>
                            updateQueuedPhoto(photo.id, {
                              description: event.currentTarget.value,
                            })
                          }
                          placeholder="Share what was happening or why this moment was special..."
                          rows={3}
                          maxLength={3000}
                          disabled={!canEdit}
                        />
                      </div>

                      <details className="member-gallery-submission-queue-details">
                        <summary>Photograph details and context</summary>

                        <div className="member-gallery-submission-queue-fields">
                          <div className="member-gallery-submission-field member-gallery-submission-field-full">
                            <label
                              className="member-gallery-submission-label"
                              htmlFor={`member-gallery-date-precision-${photo.id}`}
                            >
                              How Well Do You Know the Date?
                            </label>
                            <select
                              id={`member-gallery-date-precision-${photo.id}`}
                              className="member-gallery-submission-input member-gallery-submission-select"
                              value={photo.datePrecision}
                              onChange={(event) =>
                                handleDatePrecisionChange(
                                  photo.id,
                                  event.currentTarget.value as GallerySubmissionDatePrecision,
                                )
                              }
                              disabled={!canEdit}
                            >
                              <option value="EXACT_DATE">Exact Date</option>
                              <option value="APPROXIMATE_DATE">Approximate Date</option>
                              <option value="YEAR_ONLY">Year Only</option>
                              <option value="UNKNOWN">Not Sure / Unknown</option>
                            </select>
                            <p className="member-gallery-submission-help">
                              It is perfectly fine if you do not remember the exact date.
                            </p>
                          </div>

                          {hasCalendarDate && (
                            <div className="member-gallery-submission-field">
                              <label
                                className="member-gallery-submission-label"
                                htmlFor={`member-gallery-photo-date-${photo.id}`}
                              >
                                {photo.datePrecision === 'EXACT_DATE'
                                  ? 'Photograph Date'
                                  : 'Closest Known Date'}
                                <span className="member-gallery-submission-required">
                                  Required
                                </span>
                              </label>
                              <div className="member-gallery-submission-input-with-icon">
                                <CalendarDays size={16} aria-hidden="true" />
                                <input
                                  id={`member-gallery-photo-date-${photo.id}`}
                                  className="member-gallery-submission-input"
                                  type="date"
                                  value={photo.photoDate}
                                  onChange={(event) =>
                                    updateQueuedPhoto(photo.id, {
                                      photoDate: event.currentTarget.value,
                                    })
                                  }
                                  disabled={!canEdit}
                                />
                              </div>
                            </div>
                          )}

                          {photo.datePrecision === 'YEAR_ONLY' && (
                            <div className="member-gallery-submission-field">
                              <label
                                className="member-gallery-submission-label"
                                htmlFor={`member-gallery-year-${photo.id}`}
                              >
                                Approximate Year
                                <span className="member-gallery-submission-required">
                                  Required
                                </span>
                              </label>
                              <input
                                id={`member-gallery-year-${photo.id}`}
                                className="member-gallery-submission-input"
                                type="number"
                                min="1"
                                max="32767"
                                step="1"
                                inputMode="numeric"
                                value={photo.approximateYear}
                                onChange={(event) =>
                                  updateQueuedPhoto(photo.id, {
                                    approximateYear: event.currentTarget.value,
                                  })
                                }
                                placeholder="For example, 1995"
                                disabled={!canEdit}
                              />
                            </div>
                          )}

                          {photo.datePrecision === 'UNKNOWN' && (
                            <div className="member-gallery-submission-date-note">
                              <CalendarDays size={18} aria-hidden="true" />
                              <span>
                                No date is needed. This photograph can still be preserved.
                              </span>
                            </div>
                          )}

                          <div className="member-gallery-submission-field member-gallery-submission-field-full">
                            <label
                              className="member-gallery-submission-label"
                              htmlFor={`member-gallery-people-${photo.id}`}
                            >
                              People or Subjects in the Photograph
                              <span className="member-gallery-submission-optional">
                                Optional
                              </span>
                            </label>
                            <input
                              id={`member-gallery-people-${photo.id}`}
                              className="member-gallery-submission-input"
                              type="text"
                              value={photo.peopleOrSubjects}
                              onChange={(event) =>
                                updateQueuedPhoto(photo.id, {
                                  peopleOrSubjects: event.currentTarget.value,
                                })
                              }
                              placeholder="Names of brothers, groups, activities or other subjects"
                              maxLength={1000}
                              disabled={!canEdit}
                            />
                          </div>

                          <div className="member-gallery-submission-field">
                            <label
                              className="member-gallery-submission-label"
                              htmlFor={`member-gallery-location-${photo.id}`}
                            >
                              Location
                              <span className="member-gallery-submission-optional">
                                Optional
                              </span>
                            </label>
                            <div className="member-gallery-submission-input-with-icon">
                              <MapPin size={16} aria-hidden="true" />
                              <input
                                id={`member-gallery-location-${photo.id}`}
                                className="member-gallery-submission-input"
                                type="text"
                                value={photo.location}
                                onChange={(event) =>
                                  updateQueuedPhoto(photo.id, {
                                    location: event.currentTarget.value,
                                  })
                                }
                                placeholder="Where was it taken?"
                                maxLength={500}
                                disabled={!canEdit}
                              />
                            </div>
                          </div>

                          <div className="member-gallery-submission-field">
                            <label
                              className="member-gallery-submission-label"
                              htmlFor={`member-gallery-source-${photo.id}`}
                            >
                              Photograph Source
                              <span className="member-gallery-submission-optional">
                                Optional
                              </span>
                            </label>
                            <input
                              id={`member-gallery-source-${photo.id}`}
                              className="member-gallery-submission-input"
                              type="text"
                              value={photo.sourceNote}
                              onChange={(event) =>
                                updateQueuedPhoto(photo.id, {
                                  sourceNote: event.currentTarget.value,
                                })
                              }
                              placeholder="Who shared or provided it?"
                              maxLength={1000}
                              disabled={!canEdit}
                            />
                          </div>
                        </div>
                      </details>

                      {photo.message && (
                        <p className="member-gallery-submission-queue-message">
                          {photo.message}
                        </p>
                      )}

                      {photo.submissionId && (
                        <p className="member-gallery-submission-help">
                          Submission recorded successfully.
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      className="member-gallery-submission-remove-file"
                      onClick={() => removeQueuedPhoto(photo.id)}
                      disabled={isSubmitting}
                      aria-label={`Remove ${photo.file.name} from this list`}
                    >
                      <X size={17} aria-hidden="true" />
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {uploadProgress && (
          <div
            className="member-gallery-submission-progress"
            role="status"
            aria-live="polite"
          >
            <div>
              <span>
                {uploadProgress.currentFileName
                  ? `Submitting ${uploadProgress.currentFileName}`
                  : `Processed ${uploadProgress.completed} of ${uploadProgress.total} photographs`}
              </span>
              <strong>
                {Math.round(
                  (uploadProgress.completed / uploadProgress.total) * 100,
                )}%
              </strong>
            </div>
            <progress
              max={uploadProgress.total}
              value={uploadProgress.completed}
            />
          </div>
        )}

        <div className="member-gallery-submission-actions member-gallery-submission-batch-actions">
          <p className="member-gallery-submission-privacy-note">
            Each photograph is submitted separately and remains private while
            awaiting administrator review. Approved photographs become part
            of our shared heritage archive.
          </p>

          <div className="member-gallery-submission-batch-buttons">
            <button
              type="submit"
              className="member-gallery-submission-submit"
              disabled={isSubmitting || readyCount === 0}
            >
              {isSubmitting ? (
                <>
                  <LoaderCircle
                    size={17}
                    className="member-gallery-submission-spinner"
                    aria-hidden="true"
                  />
                  Submitting Photographs...
                </>
              ) : (
                <>
                  <Upload size={17} aria-hidden="true" />
                  Submit All Ready Photos ({readyCount})
                </>
              )}
            </button>

            {failedCount > 0 && (
              <button
                type="button"
                className="member-gallery-submission-secondary-btn"
                disabled={isSubmitting}
                onClick={() => void handleSubmit(undefined, true)}
              >
                <RefreshCw size={15} aria-hidden="true" />
                Retry Failed Photos ({failedCount})
              </button>
            )}
          </div>
        </div>
      </form>
    </section>
  );
}

export default MemberGallerySubmissionForm;