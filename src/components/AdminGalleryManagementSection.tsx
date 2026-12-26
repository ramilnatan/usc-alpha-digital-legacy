import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  ImagePlus,
  Images,
  MapPin,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  UsersRound,
  X,
  XCircle,
} from 'lucide-react';

import {
  GALLERY_IMAGE_MIME_TYPES,
  MAX_GALLERY_IMAGE_SIZE_BYTES,
  type GalleryAlbumRecord,
  type GalleryItemRecord,
  type GallerySubmissionRecord,
  type GallerySubmissionStatus,
} from '@/data/gallery';

import type { AdminRole } from '@/hooks/useAdminAuth';
import {
  type AdminGalleryContributor,
  useAdminGallerySubmissions,
} from '@/hooks/useAdminGallerySubmissions';
import { useGallerySignedUrls } from '@/hooks/useGallerySignedUrls';
import { usePrivateGallery } from '@/hooks/usePrivateGallery';

import {
  backfillAdminGalleryThumbnails,
  type AdminGalleryThumbnailBackfillProgress,
  createHistoricalGalleryAlbum,
  deleteAdminGalleryItem,
  deleteEmptyHistoricalGalleryAlbum,
  publishAdminGalleryDraft,
  reviewAdminGallerySubmission,
  setAdminGalleryItemCover,
  uploadAdminGalleryPhoto,
} from '@/lib/adminGallery';

interface AdminGalleryManagementSectionProps {
  role: AdminRole | null;
}

type GalleryWorkspace = 'ARCHIVE' | 'CONTRIBUTIONS';
type SubmissionFilter = 'ALL' | GallerySubmissionStatus;
type Notice = {
  tone: 'success' | 'warning' | 'error';
  message: string;
};

type AdminGalleryUploadStatus =
  | 'READY'
  | 'UPLOADING'
  | 'UPLOADED'
  | 'DRAFT'
  | 'FAILED'
  | 'INVALID';

interface AdminGalleryQueuedPhoto {
  id: string;
  file: File;
  title: string;
  description: string;
  previewUrl: string;
  status: AdminGalleryUploadStatus;
  message: string | null;
}

interface AdminGalleryUploadProgress {
  completed: number;
  total: number;
  currentFileName: string | null;
}

function getGalleryPhotoValidationMessage(file: File): string | null {
  if (!(GALLERY_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return 'Choose a JPEG, PNG, or WebP image.';
  }

  if (file.size <= 0) {
    return 'This file is empty.';
  }

  if (file.size > MAX_GALLERY_IMAGE_SIZE_BYTES) {
    return 'This image exceeds the 50 MB limit.';
  }

  return null;
}

function getUploadStatusLabel(status: AdminGalleryUploadStatus): string {
  switch (status) {
    case 'READY':
      return 'Ready';
    case 'UPLOADING':
      return 'Uploading';
    case 'UPLOADED':
      return 'Published';
    case 'DRAFT':
      return 'Saved as draft';
    case 'FAILED':
      return 'Needs attention';
    case 'INVALID':
      return 'Not accepted';
  }
}

function isSavedAsUnpublishedDraft(message: string): boolean {
  return (
    message.includes('remains safely saved as an unpublished draft')
    || message.includes('remains as an unpublished draft')
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Something went wrong. Please refresh and try again.';
}

function getContributorName(
  contributor: AdminGalleryContributor | undefined,
): string {
  if (!contributor) return 'Contributor profile unavailable';

  return [
    contributor.first_name,
    contributor.middle_name,
    contributor.last_name,
    contributor.suffix,
  ]
    .filter(Boolean)
    .join(' ');
}

function getSubmissionDateLabel(
  submission: GallerySubmissionRecord,
): string {
  if (submission.photo_date) {
    return `Photo date: ${submission.photo_date}`;
  }

  if (submission.approximate_year) {
    return `Approximately ${submission.approximate_year}`;
  }

  return 'Date not recorded';
}

function formatReviewDate(value: string | null): string {
  if (!value) return 'Not reviewed';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Review date unavailable';

  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getAlbumTypeLabel(album: GalleryAlbumRecord): string {
  return album.album_type === 'EVENT'
    ? 'Event Album'
    : 'Historical Collection';
}

function AdminGalleryManagementSection({
  role,
}: AdminGalleryManagementSectionProps) {
  const canManage = role === 'ADMIN_1' || role === 'ADMIN_2';

  const {
    albums,
    items,
    isLoading: isArchiveLoading,
    loadError: archiveError,
    refresh: refreshArchive,
  } = usePrivateGallery(canManage);

  const {
    submissions,
    contributors,
    isLoading: isSubmissionsLoading,
    loadError: submissionsError,
    contributorLookupError,
    refresh: refreshSubmissions,
  } = useAdminGallerySubmissions(canManage);

  const storagePaths = useMemo(
    () =>
      Array.from(
        new Set([
          ...items.flatMap((item) => [
            item.storage_path,
            ...(item.thumbnail_storage_path
              ? [item.thumbnail_storage_path]
              : []),
          ]),
          ...submissions.flatMap((submission) => [
            submission.storage_path,
            ...(submission.thumbnail_storage_path
              ? [submission.thumbnail_storage_path]
              : []),
          ]),
        ]),
      ),
    [items, submissions],
  );

  const {
    results: signedUrls,
    refresh: refreshSignedUrls,
  } = useGallerySignedUrls(storagePaths);

  const [workspace, setWorkspace] =
    useState<GalleryWorkspace>('ARCHIVE');
  const [selectedAlbumId, setSelectedAlbumId] = useState('');
  const [submissionFilter, setSubmissionFilter] =
    useState<SubmissionFilter>('PENDING');

  const [photoQueue, setPhotoQueue] = useState<AdminGalleryQueuedPhoto[]>([]);
  const [uploadProgress, setUploadProgress] =
    useState<AdminGalleryUploadProgress | null>(null);
  const [thumbnailBackfillProgress, setThumbnailBackfillProgress] =
    useState<AdminGalleryThumbnailBackfillProgress | null>(null);
  const photoQueueRef = useRef<AdminGalleryQueuedPhoto[]>([]);

  const [isAlbumFormOpen, setIsAlbumFormOpen] = useState(false);
  const [historicalTitle, setHistoricalTitle] = useState('');
  const [historicalDescription, setHistoricalDescription] = useState('');

  const [reviewNotes, setReviewNotes] =
    useState<Record<string, string>>({});
  const [reviewAlbumIds, setReviewAlbumIds] =
    useState<Record<string, string>>({});

  const [confirmDeleteItemId, setConfirmDeleteItemId] =
    useState<string | null>(null);
  const [confirmDeleteAlbumId, setConfirmDeleteAlbumId] =
    useState<string | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (albums.length === 0) {
      setSelectedAlbumId('');
      return;
    }

    setSelectedAlbumId((current) =>
      albums.some((album) => album.id === current)
        ? current
        : albums[0].id,
    );
  }, [albums]);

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

  const selectedAlbum = albums.find(
    (album) => album.id === selectedAlbumId,
  ) ?? null;

  const selectedAlbumItems = useMemo(
    () => items.filter((item) => item.album_id === selectedAlbumId),
    [items, selectedAlbumId],
  );

  const filteredSubmissions = useMemo(
    () =>
      submissionFilter === 'ALL'
        ? submissions
        : submissions.filter(
            (submission) =>
              submission.review_status === submissionFilter,
          ),
    [submissions, submissionFilter],
  );

  const pendingCount = submissions.filter(
    (submission) => submission.review_status === 'PENDING',
  ).length;

  const publishedCount = items.filter((item) => item.published).length;
  const readyPhotoCount = photoQueue.filter((photo) => photo.status === 'READY').length;
  const uploadedPhotoCount = photoQueue.filter((photo) => photo.status === 'UPLOADED').length;
  const draftPhotoCount = photoQueue.filter((photo) => photo.status === 'DRAFT').length;
  const failedPhotoCount = photoQueue.filter((photo) => photo.status === 'FAILED').length;
  const invalidPhotoCount = photoQueue.filter((photo) => photo.status === 'INVALID').length;

  const refreshAll = async (): Promise<void> => {
    await Promise.all([refreshArchive(), refreshSubmissions()]);
    refreshSignedUrls();
  };

  const runAction = async (
    actionId: string,
    operation: () => Promise<Notice>,
  ): Promise<void> => {
    if (busyAction) return;

    setBusyAction(actionId);
    setNotice(null);

    try {
      const result = await operation();
      setNotice(result);
      await refreshAll();
    } catch (error) {
      setNotice({
        tone: 'error',
        message: getErrorMessage(error),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePhotoSelection = (
    event: React.ChangeEvent<HTMLInputElement>,
  ): void => {
    const files = Array.from(event.currentTarget.files ?? []);

    if (files.length === 0) return;

    const timestamp = Date.now();

    const additions: AdminGalleryQueuedPhoto[] = files.map((file, index) => {
      const validationMessage = getGalleryPhotoValidationMessage(file);
      const baseTitle = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 160);

      return {
        id: `${timestamp}-${index}-${Math.random().toString(36).slice(2)}`,
        file,
        title: baseTitle || `Photograph ${index + 1}`,
        description: '',
        previewUrl: URL.createObjectURL(file),
        status: validationMessage ? 'INVALID' : 'READY',
        message: validationMessage,
      };
    });

    setPhotoQueue((current) => [...current, ...additions]);
    setUploadProgress(null);
    event.currentTarget.value = '';
  };

  const handleRemoveQueuedPhoto = (photoId: string): void => {
    if (busyAction) return;

    const photo = photoQueue.find((item) => item.id === photoId);

    if (photo) {
      URL.revokeObjectURL(photo.previewUrl);
    }

    setPhotoQueue((current) =>
      current.filter((item) => item.id !== photoId),
    );
    setUploadProgress(null);
  };

  const handleClearPhotoQueue = (): void => {
    if (busyAction) return;

    photoQueue.forEach((photo) => {
      URL.revokeObjectURL(photo.previewUrl);
    });

    setPhotoQueue([]);
    setUploadProgress(null);
  };

  const handleClearUploadedPhotos = (): void => {
    if (busyAction) return;

    photoQueue
      .filter((photo) => photo.status === 'UPLOADED')
      .forEach((photo) => URL.revokeObjectURL(photo.previewUrl));

    setPhotoQueue((current) =>
      current.filter((photo) => photo.status !== 'UPLOADED'),
    );
    setUploadProgress(null);
  };

  const handleUpload = async (
    event?: React.FormEvent<HTMLFormElement>,
    retryFailed = false,
  ): Promise<void> => {
    event?.preventDefault();

    if (busyAction) return;

    if (!selectedAlbum) {
      setNotice({
        tone: 'error',
        message: 'Please select an album first.',
      });
      return;
    }

    const targetStatus: AdminGalleryUploadStatus =
      retryFailed ? 'FAILED' : 'READY';
    const targets = photoQueue.filter(
      (photo) => photo.status === targetStatus,
    );

    if (targets.length === 0) {
      setNotice({
        tone: 'error',
        message: retryFailed
          ? 'There are no failed photographs to retry.'
          : 'There are no ready photographs to upload.',
      });
      return;
    }

    const photoWithoutTitle = targets.find((photo) => !photo.title.trim());

    if (photoWithoutTitle) {
      setNotice({
        tone: 'error',
        message: `Please enter a title for "${photoWithoutTitle.file.name}".`,
      });
      return;
    }

    const albumId = selectedAlbum.id;

    await runAction(
      retryFailed ? 'retry-gallery-uploads' : 'gallery-uploads',
      async () => {
        let successfulCount = 0;
        let draftCount = 0;
        let failedCount = 0;

        setUploadProgress({
          completed: 0,
          total: targets.length,
          currentFileName: targets[0].file.name,
        });

        for (let index = 0; index < targets.length; index += 1) {
          const photo = targets[index];

          setPhotoQueue((current) =>
            current.map((item) =>
              item.id === photo.id
                ? { ...item, status: 'UPLOADING', message: null }
                : item,
            ),
          );

          setUploadProgress({
            completed: index,
            total: targets.length,
            currentFileName: photo.file.name,
          });

          try {
            await uploadAdminGalleryPhoto({
              albumId,
              title: photo.title,
              description: photo.description,
              file: photo.file,
            });

            successfulCount += 1;

            setPhotoQueue((current) =>
              current.map((item) =>
                item.id === photo.id
                  ? { ...item, status: 'UPLOADED', message: null }
                  : item,
              ),
            );
          } catch (error) {
            const message = getErrorMessage(error);
            const savedAsDraft = isSavedAsUnpublishedDraft(message);

            if (savedAsDraft) {
              draftCount += 1;
            } else {
              failedCount += 1;
            }

            setPhotoQueue((current) =>
              current.map((item) =>
                item.id === photo.id
                  ? {
                      ...item,
                      status: savedAsDraft ? 'DRAFT' : 'FAILED',
                      message,
                    }
                  : item,
              ),
            );
          }

          setUploadProgress({
            completed: index + 1,
            total: targets.length,
            currentFileName: targets[index + 1]?.file.name ?? null,
          });
        }

        const summaryParts = [
          `${successfulCount} ${successfulCount === 1 ? 'photograph was' : 'photographs were'} uploaded and published`,
        ];

        if (draftCount > 0) {
          summaryParts.push(
            `${draftCount} ${draftCount === 1 ? 'photograph was' : 'photographs were'} saved as unpublished drafts`,
          );
        }

        if (failedCount > 0) {
          summaryParts.push(
            `${failedCount} ${failedCount === 1 ? 'photograph needs' : 'photographs need'} attention`,
          );
        }

        return {
          tone: draftCount > 0 || failedCount > 0 ? 'warning' : 'success',
          message: `${summaryParts.join('; ')}.`,
        };
      },
    );
  };

  const handleCreateHistoricalAlbum = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();

    await runAction('create-album', async () => {
      const album = await createHistoricalGalleryAlbum(
        historicalTitle,
        historicalDescription,
      );

      setSelectedAlbumId(album.id);
      setHistoricalTitle('');
      setHistoricalDescription('');
      setIsAlbumFormOpen(false);

      return {
        tone: 'success',
        message: 'Historical collection created successfully.',
      };
    });
  };

  const handleThumbnailBackfill = async (): Promise<void> => {
    setThumbnailBackfillProgress(null);

    await runAction('gallery-thumbnail-backfill', async () => {
      const result = await backfillAdminGalleryThumbnails((progress) => {
        if (progress.total > 0) {
          setThumbnailBackfillProgress(progress);
        }
      });

      if (result.total === 0) {
        return {
          tone: 'warning',
          message: 'No Gallery photographs were found to process.',
        };
      }

      const failureDetails = result.failures
        .slice(0, 3)
        .map((failure) => `${failure.title}: ${failure.message}`)
        .join(' | ');

      const remainingFailures = Math.max(
        0,
        result.failures.length - 3,
      );

      return {
        tone: result.failures.length > 0 ? 'warning' : 'success',
        message:
          `Backfill finished: ${result.generated} generated, `
          + `${result.alreadyPresent} already valid, `
          + `${result.skipped} kept original fallback, `
          + `${result.failures.length} failed out of ${result.total}.`
          + (failureDetails ? ` Details: ${failureDetails}.` : '')
          + (remainingFailures > 0
            ? ` Plus ${remainingFailures} additional failures.`
            : ''),
      };
    });
  };
  const handlePublishDraft = async (
    item: GalleryItemRecord,
  ): Promise<void> => {
    await runAction(`publish-${item.id}`, async () => {
      await publishAdminGalleryDraft(item.id);

      return {
        tone: 'success',
        message: 'Photograph published to the album.',
      };
    });
  };

  const handleSetCover = async (
    item: GalleryItemRecord,
  ): Promise<void> => {
    await runAction(`cover-${item.id}`, async () => {
      await setAdminGalleryItemCover(item.id, item.album_id);

      return {
        tone: 'success',
        message: 'Album cover updated successfully.',
      };
    });
  };

  const handleDeleteItem = async (
    item: GalleryItemRecord,
  ): Promise<void> => {
    if (confirmDeleteItemId !== item.id) {
      setConfirmDeleteItemId(item.id);
      return;
    }

    await runAction(`delete-item-${item.id}`, async () => {
      const result = await deleteAdminGalleryItem(item);
      setConfirmDeleteItemId(null);

      if (!result.storageRemoved) {
        return {
          tone: 'warning',
          message:
            result.cleanupMessage ??
            'The photograph record was removed, but its stored file needs cleanup.',
        };
      }

      return {
        tone: 'success',
        message: 'Photograph removed from the archive.',
      };
    });
  };

  const handleDeleteHistoricalAlbum = async (
    album: GalleryAlbumRecord,
  ): Promise<void> => {
    if (confirmDeleteAlbumId !== album.id) {
      setConfirmDeleteAlbumId(album.id);
      return;
    }

    await runAction(`delete-album-${album.id}`, async () => {
      await deleteEmptyHistoricalGalleryAlbum(album.id);
      setConfirmDeleteAlbumId(null);

      return {
        tone: 'success',
        message: 'Empty historical collection deleted.',
      };
    });
  };

  const handleReviewSubmission = async (
    submission: GallerySubmissionRecord,
    decision: 'APPROVE' | 'REJECT',
  ): Promise<void> => {
    const albumId =
      reviewAlbumIds[submission.id] ?? albums[0]?.id ?? '';

    if (decision === 'APPROVE' && !albumId) {
      setNotice({
        tone: 'error',
        message: 'Please create or select an album before approving.',
      });
      return;
    }

    await runAction(`review-${submission.id}`, async () => {
      await reviewAdminGallerySubmission({
        submissionId: submission.id,
        decision,
        albumId: decision === 'APPROVE' ? albumId : null,
        reviewNote: reviewNotes[submission.id] ?? '',
      });

      setReviewNotes((current) => {
        const next = { ...current };
        delete next[submission.id];
        return next;
      });

      return {
        tone: 'success',
        message:
          decision === 'APPROVE'
            ? 'Contribution approved and added to the selected album.'
            : 'Contribution reviewed and declined.',
      };
    });
  };

  if (!canManage) {
    return (
      <div className="directory-empty" role="alert">
        <h3>Administrator access required.</h3>
        <p>
          Gallery Management is available to authorized Admin #1 and Admin #2
          accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="admin-gallery-management">
      <div className="admin-gallery-intro">
        <p className="directory-copy">
          Preserve chapter memories, organize photographs, and welcome
          contributions from our brothers.
        </p>
        <p className="directory-note">
          Admin #1 and Admin #2 can manage the USC Alpha Gallery.
        </p>
      </div>

      <div className="admin-gallery-summary">
        <div className="admin-gallery-summary-card">
          <Images size={20} aria-hidden="true" />
          <span>{albums.length}</span>
          <small>Albums</small>
        </div>
        <div className="admin-gallery-summary-card">
          <ImagePlus size={20} aria-hidden="true" />
          <span>{items.length}</span>
          <small>Photographs</small>
        </div>
        <div className="admin-gallery-summary-card">
          <Check size={20} aria-hidden="true" />
          <span>{publishedCount}</span>
          <small>Published</small>
        </div>
        <div className="admin-gallery-summary-card">
          <UsersRound size={20} aria-hidden="true" />
          <span>{pendingCount}</span>
          <small>Awaiting review</small>
        </div>
      </div>

      <div className="admin-gallery-workspace-switch" role="group" aria-label="Gallery workspace">
        <button
          type="button"
          className={workspace === 'ARCHIVE' ? 'active' : ''}
          aria-pressed={workspace === 'ARCHIVE'}
          onClick={() => setWorkspace('ARCHIVE')}
        >
          <Images size={17} aria-hidden="true" />
          Archive Management
        </button>
        <button
          type="button"
          className={workspace === 'CONTRIBUTIONS' ? 'active' : ''}
          aria-pressed={workspace === 'CONTRIBUTIONS'}
          onClick={() => setWorkspace('CONTRIBUTIONS')}
        >
          <UsersRound size={17} aria-hidden="true" />
          Member Contributions
          {pendingCount > 0 && (
            <span className="admin-gallery-pending-count">
              {pendingCount}
            </span>
          )}
        </button>
      </div>

      {notice && (
        <div
          className={`admin-gallery-notice admin-gallery-notice-${notice.tone}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          {notice.message}
        </div>
      )}

      {workspace === 'ARCHIVE' ? (
        <section className="admin-gallery-workspace" aria-label="Archive management">
          <div className="admin-gallery-section-heading">
            <div>
              <p className="directory-label">The chapter archive</p>
              <h3>Gallery Albums</h3>
              <p className="directory-note">
                Choose an album to view and organize its photographs.
              </p>
            </div>
            <button
              type="button"
              className="admin-action-btn"
              onClick={() => void refreshAll()}
              disabled={Boolean(busyAction) || isArchiveLoading}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Refresh
            </button>
          </div>

          {archiveError && (
            <div className="admin-gallery-notice admin-gallery-notice-error" role="alert">
              {archiveError}
            </div>
          )}

          <div className="admin-gallery-album-toolbar">
            <span>{albums.length} album{albums.length === 1 ? '' : 's'}</span>
            <button
              type="button"
              className="admin-action-btn"
              onClick={() => void handleThumbnailBackfill()}
              disabled={
                Boolean(busyAction)
                || isArchiveLoading
                || items.length === 0
              }
            >
              <ImagePlus size={14} aria-hidden="true" />
              Generate Missing Previews
            </button>
            <button
              type="button"
              className="directory-encode-btn"
              onClick={() => setIsAlbumFormOpen((current) => !current)}
              disabled={Boolean(busyAction)}
            >
              {isAlbumFormOpen ? <X size={15} /> : <Plus size={15} />}
              {isAlbumFormOpen ? 'Close form' : 'New Historical Collection'}
            </button>
          </div>

          <p className="directory-note">
            Processes all Gallery albums, including unpublished drafts. Existing previews and original photographs are preserved.
          </p>

          {thumbnailBackfillProgress && (
            <div
              className="admin-gallery-upload-progress"
              role="status"
              aria-live="polite"
            >
              <div>
                <span>
                  {thumbnailBackfillProgress.currentTitle !== null
                    ? `Processing ${thumbnailBackfillProgress.currentTitle}`
                    : `Processed ${thumbnailBackfillProgress.completed} of ${thumbnailBackfillProgress.total} photographs`}
                </span>
                <strong>
                  {Math.round(
                    (thumbnailBackfillProgress.completed / thumbnailBackfillProgress.total) * 100,
                  )}%
                </strong>
              </div>
              <progress
                max={thumbnailBackfillProgress.total}
                value={thumbnailBackfillProgress.completed}
              />
            </div>
          )}
          {isAlbumFormOpen && (
            <form
              className="admin-gallery-form"
              onSubmit={handleCreateHistoricalAlbum}
            >
              <h4>Create a Historical Collection</h4>
              <label>
                Collection title
                <input
                  value={historicalTitle}
                  onChange={(event) => setHistoricalTitle(event.target.value)}
                  maxLength={160}
                  required
                  placeholder="e.g. Early Chapter Memories"
                />
              </label>
              <label>
                Description
                <textarea
                  value={historicalDescription}
                  onChange={(event) => setHistoricalDescription(event.target.value)}
                  rows={3}
                  placeholder="A little context about this collection..."
                />
              </label>
              <button
                type="submit"
                className="directory-encode-btn"
                disabled={Boolean(busyAction)}
              >
                <Plus size={15} aria-hidden="true" />
                Create Collection
              </button>
            </form>
          )}

          {isArchiveLoading ? (
            <div className="directory-empty">Loading Gallery albums...</div>
          ) : albums.length === 0 ? (
            <div className="directory-empty">
              <Images size={30} aria-hidden="true" />
              <h3>Your Gallery archive is ready.</h3>
              <p>
                Create a historical collection here, or add an Event through
                Events Management to automatically create its Event Album.
              </p>
            </div>
          ) : (
            <div className="admin-gallery-album-grid">
              {albums.map((album) => {
                const albumItems = items.filter(
                  (item) => item.album_id === album.id,
                );
                const cover =
                  albumItems.find((item) => item.is_cover) ??
                  albumItems.find((item) => item.published);
                const coverUrl = cover
                  ? (
                      cover.thumbnail_storage_path
                        ? signedUrls.get(cover.thumbnail_storage_path)?.signedUrl
                        : null
                    ) ?? signedUrls.get(cover.storage_path)?.signedUrl ?? null
                  : null;

                return (
                  <button
                    type="button"
                    key={album.id}
                    className={`admin-gallery-album-card ${
                      selectedAlbumId === album.id ? 'selected' : ''
                    }`}
                    onClick={() => setSelectedAlbumId(album.id)}
                    aria-pressed={selectedAlbumId === album.id}
                  >
                    <span className="admin-gallery-album-image">
                      {coverUrl ? (
                        <img src={coverUrl} alt="" loading="lazy" />
                      ) : (
                        <Images size={30} aria-hidden="true" />
                      )}
                    </span>
                    <span className="admin-gallery-album-copy">
                      <small>{getAlbumTypeLabel(album)}</small>
                      <strong>{album.title}</strong>
                      <span>
                        {albumItems.length} photograph{albumItems.length === 1 ? '' : 's'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {selectedAlbum && (
            <div className="admin-gallery-selected-album">
              <div className="admin-gallery-section-heading">
                <div>
                  <p className="directory-label">
                    {getAlbumTypeLabel(selectedAlbum)}
                  </p>
                  <h3>{selectedAlbum.title}</h3>
                  {selectedAlbum.description && (
                    <p className="directory-copy">
                      {selectedAlbum.description}
                    </p>
                  )}
                </div>

                {selectedAlbum.album_type === 'HISTORICAL_COLLECTION' &&
                  selectedAlbumItems.length === 0 && (
                    <div className="admin-gallery-inline-confirm">
                      {confirmDeleteAlbumId === selectedAlbum.id ? (
                        <>
                          <button
                            type="button"
                            className="admin-gallery-danger-btn"
                            disabled={Boolean(busyAction)}
                            onClick={() => void handleDeleteHistoricalAlbum(selectedAlbum)}
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            className="admin-action-btn"
                            onClick={() => setConfirmDeleteAlbumId(null)}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="admin-gallery-danger-btn"
                          disabled={Boolean(busyAction)}
                          onClick={() => void handleDeleteHistoricalAlbum(selectedAlbum)}
                        >
                          <Trash2 size={14} />
                          Delete empty collection
                        </button>
                      )}
                    </div>
                  )}
              </div>

              <form className="admin-gallery-form" onSubmit={handleUpload}>
                <h4>
                  <ImagePlus size={18} aria-hidden="true" />
                  Add Photographs
                </h4>
                <p className="admin-gallery-upload-help">
                  Select several photographs together. Each one keeps its own title and description,
                  and the upload queue adds them to this album one at a time.
                </p>

                <label className="admin-gallery-file-field">
                  Choose photographs
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={Boolean(busyAction)}
                    onChange={handlePhotoSelection}
                  />
                  <small>JPEG, PNG, or WebP · Maximum 50 MB per photograph</small>
                </label>

                {photoQueue.length > 0 && (
                  <div className="admin-gallery-upload-queue">
                    <div className="admin-gallery-upload-queue-heading">
                      <div>
                        <h5>Selected photographs ({photoQueue.length})</h5>
                        <p>
                          {readyPhotoCount} ready · {uploadedPhotoCount} published ·{' '}
                          {draftPhotoCount + failedPhotoCount + invalidPhotoCount} needing attention
                        </p>
                      </div>
                      <div className="admin-gallery-upload-queue-tools">
                        {uploadedPhotoCount > 0 && (
                          <button
                            type="button"
                            className="admin-gallery-queue-secondary-btn"
                            disabled={Boolean(busyAction)}
                            onClick={handleClearUploadedPhotos}
                          >
                            Clear published
                          </button>
                        )}
                        <button
                          type="button"
                          className="admin-gallery-queue-secondary-btn"
                          disabled={Boolean(busyAction)}
                          onClick={handleClearPhotoQueue}
                        >
                          Clear list
                        </button>
                      </div>
                    </div>

                    <p className="admin-gallery-queue-note">
                      Clearing this list does not delete photographs already uploaded or drafts saved in the album.
                    </p>

                    <div className="admin-gallery-upload-grid">
                      {photoQueue.map((photo) => (
                        <article
                          className="admin-gallery-upload-item"
                          data-status={photo.status.toLowerCase()}
                          key={photo.id}
                        >
                          <div className="admin-gallery-upload-item-image">
                            <img
                              src={photo.previewUrl}
                              alt={`Preview of ${photo.file.name}`}
                            />
                          </div>

                          <div className="admin-gallery-upload-item-content">
                            <div className="admin-gallery-upload-item-heading">
                              <span title={photo.file.name}>{photo.file.name}</span>
                              <span
                                className={`admin-gallery-upload-status is-${photo.status.toLowerCase()}`}
                              >
                                {getUploadStatusLabel(photo.status)}
                              </span>
                            </div>

                            <label>
                              Photograph title
                              <input
                                value={photo.title}
                                onChange={(event) =>
                                  setPhotoQueue((current) =>
                                    current.map((item) =>
                                      item.id === photo.id
                                        ? { ...item, title: event.target.value }
                                        : item,
                                    ),
                                  )
                                }
                                maxLength={160}
                                disabled={
                                  Boolean(busyAction)
                                  || photo.status === 'UPLOADED'
                                  || photo.status === 'DRAFT'
                                }
                              />
                            </label>

                            <label>
                              Description
                              <textarea
                                value={photo.description}
                                onChange={(event) =>
                                  setPhotoQueue((current) =>
                                    current.map((item) =>
                                      item.id === photo.id
                                        ? { ...item, description: event.target.value }
                                        : item,
                                    ),
                                  )
                                }
                                rows={2}
                                disabled={
                                  Boolean(busyAction)
                                  || photo.status === 'UPLOADED'
                                  || photo.status === 'DRAFT'
                                }
                              />
                            </label>

                            {photo.message && (
                              <p className="admin-gallery-upload-item-message">
                                {photo.message}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            className="admin-gallery-queue-remove-btn"
                            disabled={Boolean(busyAction)}
                            onClick={() => handleRemoveQueuedPhoto(photo.id)}
                            aria-label={`Remove ${photo.file.name} from upload queue`}
                          >
                            <X size={14} aria-hidden="true" />
                            Remove
                          </button>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                {uploadProgress && (
                  <div
                    className="admin-gallery-upload-progress"
                    role="status"
                    aria-live="polite"
                  >
                    <div>
                      <span>
                        {uploadProgress.currentFileName
                          ? `Uploading ${uploadProgress.currentFileName}`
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

                <div className="admin-gallery-upload-actions">
                  <button
                    type="submit"
                    className="directory-encode-btn"
                    disabled={
                      Boolean(busyAction)
                      || !selectedAlbum
                      || readyPhotoCount === 0
                    }
                  >
                    <Upload size={15} aria-hidden="true" />
                    Upload All Ready Photos ({readyPhotoCount})
                  </button>

                  {failedPhotoCount > 0 && (
                    <button
                      type="button"
                      className="admin-gallery-queue-secondary-btn"
                      disabled={Boolean(busyAction) || !selectedAlbum}
                      onClick={() => void handleUpload(undefined, true)}
                    >
                      <RefreshCw size={14} aria-hidden="true" />
                      Retry Failed Photos ({failedPhotoCount})
                    </button>
                  )}
                </div>
              </form>

              <div className="admin-gallery-photo-heading">
                <h4>Photographs in this Album</h4>
                <span>{selectedAlbumItems.length} total</span>
              </div>

              {selectedAlbumItems.length === 0 ? (
                <div className="directory-empty">
                  <ImagePlus size={28} aria-hidden="true" />
                  <p>No photographs in this album yet. Add the first memory above.</p>
                </div>
              ) : (
                <div className="admin-gallery-photo-grid">
                  {selectedAlbumItems.map((item) => {
                    const imageUrl = (
                      item.thumbnail_storage_path
                        ? signedUrls.get(item.thumbnail_storage_path)?.signedUrl
                        : null
                    ) ?? signedUrls.get(item.storage_path)?.signedUrl ?? null;

                    return (
                      <article
                        className="admin-gallery-photo-card"
                        key={item.id}
                      >
                        <div className="admin-gallery-photo-image">
                          {imageUrl ? (
                            <img src={imageUrl} alt={item.title} loading="lazy" />
                          ) : (
                            <ImagePlus size={28} aria-hidden="true" />
                          )}
                          {item.is_cover && (
                            <span className="admin-gallery-cover-label">
                              <Star size={12} fill="currentColor" />
                              Album Cover
                            </span>
                          )}
                        </div>
                        <div className="admin-gallery-photo-copy">
                          <strong>{item.title}</strong>
                          <p>{item.description || 'No description added.'}</p>
                          <span className={`admin-gallery-status ${
                            item.published ? 'published' : 'draft'
                          }`}>
                            {item.published ? 'Published' : 'Unpublished draft'}
                          </span>
                        </div>
                        <div className="admin-gallery-photo-actions">
                          {!item.published && (
                            <button
                              type="button"
                              className="admin-action-btn"
                              disabled={Boolean(busyAction)}
                              onClick={() => void handlePublishDraft(item)}
                            >
                              <Check size={14} />
                              Publish
                            </button>
                          )}
                          {item.published && !item.is_cover && (
                            <button
                              type="button"
                              className="admin-action-btn"
                              disabled={Boolean(busyAction)}
                              onClick={() => void handleSetCover(item)}
                            >
                              <Star size={14} />
                              Set cover
                            </button>
                          )}
                          {confirmDeleteItemId === item.id ? (
                            <>
                              <button
                                type="button"
                                className="admin-gallery-danger-btn"
                                disabled={Boolean(busyAction)}
                                onClick={() => void handleDeleteItem(item)}
                              >
                                Confirm remove
                              </button>
                              <button
                                type="button"
                                className="admin-action-btn"
                                onClick={() => setConfirmDeleteItemId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="admin-gallery-danger-btn"
                              disabled={Boolean(busyAction)}
                              onClick={() => void handleDeleteItem(item)}
                            >
                              <Trash2 size={14} />
                              Remove
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        <section className="admin-gallery-workspace" aria-label="Member contribution review">
          <div className="admin-gallery-section-heading">
            <div>
              <p className="directory-label">Shared chapter memories</p>
              <h3>Member Contributions</h3>
              <p className="directory-note">
                Review photographs shared by brothers and add approved memories
                to the archive.
              </p>
            </div>
            <button
              type="button"
              className="admin-action-btn"
              onClick={() => void refreshAll()}
              disabled={Boolean(busyAction) || isSubmissionsLoading}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Refresh
            </button>
          </div>

          {submissionsError && (
            <div className="admin-gallery-notice admin-gallery-notice-error" role="alert">
              {submissionsError}
            </div>
          )}

          {contributorLookupError && (
            <div className="admin-gallery-notice admin-gallery-notice-warning" role="status">
              {contributorLookupError}
            </div>
          )}

          <div className="admin-gallery-filter-row" role="group" aria-label="Filter contributions">
            {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((filter) => {
              const count = filter === 'ALL'
                ? submissions.length
                : submissions.filter(
                    (submission) => submission.review_status === filter,
                  ).length;

              return (
                <button
                  type="button"
                  key={filter}
                  className={submissionFilter === filter ? 'active' : ''}
                  aria-pressed={submissionFilter === filter}
                  onClick={() => setSubmissionFilter(filter)}
                >
                  {filter === 'ALL'
                    ? 'All'
                    : filter.charAt(0) + filter.slice(1).toLowerCase()}
                  <span>{count}</span>
                </button>
              );
            })}
          </div>

          {isSubmissionsLoading ? (
            <div className="directory-empty">Loading member contributions...</div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="directory-empty">
              <UsersRound size={30} aria-hidden="true" />
              <h3>
                {submissionFilter === 'PENDING'
                  ? 'No contributions waiting for review.'
                  : 'No contributions in this view yet.'}
              </h3>
              <p>
                New photographs shared by brothers will appear here.
              </p>
            </div>
          ) : (
            <div className="admin-gallery-submission-list">
              {filteredSubmissions.map((submission) => {
                const contributor = contributors.get(
                  submission.contributor_master_member_id,
                );
                const contributorName = getContributorName(contributor);
                const imageUrl = (
                  submission.thumbnail_storage_path
                    ? signedUrls.get(submission.thumbnail_storage_path)?.signedUrl
                    : null
                ) ?? signedUrls.get(submission.storage_path)?.signedUrl ?? null;
                const destinationAlbumId =
                  reviewAlbumIds[submission.id] ?? albums[0]?.id ?? '';

                return (
                  <article
                    className="admin-gallery-submission-card"
                    key={submission.id}
                  >
                    <div className="admin-gallery-submission-image">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={submission.title}
                          loading="lazy"
                        />
                      ) : (
                        <ImagePlus size={32} aria-hidden="true" />
                      )}
                    </div>

                    <div className="admin-gallery-submission-content">
                      <div className="admin-gallery-submission-heading">
                        <div>
                          <span className={`admin-gallery-status ${
                            submission.review_status.toLowerCase()
                          }`}>
                            {submission.review_status.charAt(0) +
                              submission.review_status.slice(1).toLowerCase()}
                          </span>
                          <h4>{submission.title}</h4>
                        </div>
                        <span className="admin-gallery-submission-date">
                          {getSubmissionDateLabel(submission)}
                        </span>
                      </div>

                      <p>{submission.description || 'No description provided.'}</p>

                      <div className="admin-gallery-submission-meta">
                        <span>
                          <UsersRound size={14} />
                          {contributorName}
                          {contributor?.member_id
                            ? ` · ${contributor.member_id}`
                            : ''}
                        </span>
                        {submission.people_or_subjects && (
                          <span>
                            <UsersRound size={14} />
                            {submission.people_or_subjects}
                          </span>
                        )}
                        {submission.location && (
                          <span>
                            <MapPin size={14} />
                            {submission.location}
                          </span>
                        )}
                      </div>

                      {submission.source_note && (
                        <p className="admin-gallery-source-note">
                          Source: {submission.source_note}
                        </p>
                      )}

                      {submission.review_status === 'PENDING' ? (
                        <div className="admin-gallery-review-controls">
                          <label>
                            Add to album
                            <select
                              value={destinationAlbumId}
                              onChange={(event) =>
                                setReviewAlbumIds((current) => ({
                                  ...current,
                                  [submission.id]: event.target.value,
                                }))
                              }
                            >
                              <option value="">Select an album</option>
                              {albums.map((album) => (
                                <option value={album.id} key={album.id}>
                                  {album.title} · {getAlbumTypeLabel(album)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Review note (optional)
                            <textarea
                              rows={2}
                              value={reviewNotes[submission.id] ?? ''}
                              onChange={(event) =>
                                setReviewNotes((current) => ({
                                  ...current,
                                  [submission.id]: event.target.value,
                                }))
                              }
                              placeholder="A friendly note for the contributor..."
                            />
                          </label>
                          <div className="admin-gallery-review-actions">
                            <button
                              type="button"
                              className="directory-encode-btn"
                              disabled={
                                Boolean(busyAction) ||
                                !destinationAlbumId
                              }
                              onClick={() =>
                                void handleReviewSubmission(submission, 'APPROVE')
                              }
                            >
                              <Check size={15} />
                              Approve & Add to Album
                            </button>
                            <button
                              type="button"
                              className="admin-gallery-danger-btn"
                              disabled={Boolean(busyAction)}
                              onClick={() =>
                                void handleReviewSubmission(submission, 'REJECT')
                              }
                            >
                              <XCircle size={15} />
                              Decline
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="admin-gallery-review-history">
                          <span>
                            <CalendarDays size={14} />
                            Reviewed {formatReviewDate(submission.reviewed_at)}
                          </span>
                          {submission.review_note && (
                            <p>{submission.review_note}</p>
                          )}
                          {submission.approved_gallery_item_deleted_at && (
                            <small>
                              The approved photograph was later removed from
                              the archive; its contribution history remains.
                            </small>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default AdminGalleryManagementSection;