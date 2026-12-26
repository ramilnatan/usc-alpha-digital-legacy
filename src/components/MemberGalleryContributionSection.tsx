import { useMemo, useState } from 'react';

import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

import { useGallerySignedUrls } from '@/hooks/useGallerySignedUrls';
import { useMyGallerySubmissions } from '@/hooks/useMyGallerySubmissions';

import { removeMyGallerySubmission } from '@/lib/gallerySubmissions';

import MemberGallerySubmissionForm from '@/components/MemberGallerySubmissionForm';

import type { GallerySubmissionRecord } from '@/data/gallery';

function formatSubmissionDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getPhotographDateLabel(
  submission: GallerySubmissionRecord,
): string {
  switch (submission.date_precision) {
    case 'EXACT_DATE':
      return submission.photo_date
        ? formatSubmissionDate(submission.photo_date)
        : 'Date unavailable';

    case 'APPROXIMATE_DATE':
      return submission.photo_date
        ? `Around ${formatSubmissionDate(submission.photo_date)}`
        : 'Approximate date unavailable';

    case 'YEAR_ONLY':
      return submission.approximate_year !== null
        ? `Around ${submission.approximate_year}`
        : 'Year unavailable';

    case 'UNKNOWN':
      return 'Date not recorded';

    default:
      return 'Date not recorded';
  }
}

function getSubmissionStatusLabel(
  submission: GallerySubmissionRecord,
): string {
  if (
    submission.review_status === 'APPROVED'
    && submission.approved_gallery_item_deleted_at
  ) {
    return 'Approved · Archive item later removed';
  }

  switch (submission.review_status) {
    case 'PENDING':
      return 'Awaiting Review';

    case 'APPROVED':
      return 'Added to Heritage Archive';

    case 'REJECTED':
      return 'Not Approved';

    default:
      return 'Status unavailable';
  }
}

function getSubmissionStatusClass(
  submission: GallerySubmissionRecord,
): string {
  switch (submission.review_status) {
    case 'PENDING':
      return 'member-gallery-contribution-status-pending';

    case 'APPROVED':
      return 'member-gallery-contribution-status-approved';

    case 'REJECTED':
      return 'member-gallery-contribution-status-rejected';

    default:
      return '';
  }
}

function formatSubmittedAt(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Submission date unavailable';
  }

  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function MemberGalleryContributionSection() {
  const {
    submissions,
    hasMemberIdentity,
    isLoading,
    loadError,
    refresh,
  } = useMyGallerySubmissions();

  const [recentSubmissionIds, setRecentSubmissionIds] = useState<string[]>([]);
  const [confirmRemovalId, setConfirmRemovalId] = useState<string | null>(null);
  const [removingSubmissionId, setRemovingSubmissionId] = useState<string | null>(null);
  const [removalFeedback, setRemovalFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  const handleSubmissionCreated = async (submissionIds: string[]): Promise<void> => {
    setRecentSubmissionIds(submissionIds);
    await refresh();
  };

  const handleRemoveSubmission = async (
    submission: GallerySubmissionRecord,
  ): Promise<void> => {
    if (removingSubmissionId !== null) return;

    setRemovingSubmissionId(submission.id);
    setRemovalFeedback(null);

    try {
      const result = await removeMyGallerySubmission(submission.id);
      setConfirmRemovalId(null);
      await refresh();

      if (result.storageRemoved) {
        setRemovalFeedback({
          type: 'success',
          message: `"${submission.title}" and its contribution were permanently removed.`,
        });
      } else {
        setRemovalFeedback({
          type: 'warning',
          message: `Your contribution "${submission.title}" was removed, but its private image could not be deleted automatically. Please contact an administrator to complete cleanup. Details: ${result.storageCleanupError ?? 'Storage did not confirm image removal.'}`,
        });
      }
    } catch (error) {
      setRemovalFeedback({
        type: 'error',
        message:
          error instanceof Error && error.message.trim()
            ? error.message
            : 'An unexpected error occurred while removing your Gallery contribution. Please try again.',
      });
      await refresh();
    } finally {
      setRemovingSubmissionId(null);
    }
  };

  const requestedStoragePaths = useMemo(
    () => Array.from(new Set(
      submissions.flatMap((submission) => [
        submission.storage_path,
        ...(submission.thumbnail_storage_path
          ? [submission.thumbnail_storage_path]
          : []),
      ]),
    )),
    [submissions],
  );

  const {
    results: signedUrls,
    isLoading: isSignedUrlLoading,
    loadError: signedUrlLoadError,
    refresh: refreshSignedUrls,
  } = useGallerySignedUrls(requestedStoragePaths);

  const hasSignedUrlErrors =
    signedUrlLoadError !== null
    || Array.from(signedUrls.values()).some(
      (result) => result.error !== null,
    );

  const showIdentityUnavailable =
    !isLoading
    && !loadError
    && hasMemberIdentity === false;

  const showIdentityChecking =
    isLoading
    && hasMemberIdentity === null
    && !loadError;

  return (
    <section
      className="member-gallery-contribution-section"
      aria-labelledby="member-gallery-contribution-title"
    >
      <header className="member-gallery-contribution-heading">
        <p className="member-gallery-contribution-kicker">
          Every Brother Has a Story
        </p>

        <h3 id="member-gallery-contribution-title">
          Help Preserve Our Legacy
        </h3>

        <p>
          Have a photograph or a memory worth sharing? Contribute it
          to our heritage archive and help future generations discover
          the stories behind our brotherhood.
        </p>
      </header>

      {showIdentityChecking && (
        <div
          className="member-gallery-contribution-feedback"
          role="status"
        >
          <RefreshCw
            size={17}
            className="member-gallery-contribution-spinner"
            aria-hidden="true"
          />
          <span>Verifying your member access...</span>
        </div>
      )}

      {showIdentityUnavailable && (
        <div
          className="member-gallery-contribution-feedback"
          role="status"
        >
          <ShieldCheck size={19} aria-hidden="true" />
          <span>
            Personal photo contributions are available to accounts
            linked to an active USC Alpha Master Member record.
            Please contact an administrator for assistance.
          </span>
        </div>
      )}

      {loadError && hasMemberIdentity !== true && (
        <div
          className="member-gallery-contribution-feedback member-gallery-contribution-error"
          role="alert"
        >
          <AlertCircle size={18} aria-hidden="true" />

          <div>
            <p>{loadError}</p>

            <button
              type="button"
              className="member-gallery-contribution-refresh"
              onClick={() => void refresh()}
              disabled={isLoading}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Try again
            </button>
          </div>
        </div>
      )}

      {hasMemberIdentity === true && (
        <>
          <MemberGallerySubmissionForm
            onSubmitted={handleSubmissionCreated}
          />

          <section
            className="member-gallery-my-contributions"
            aria-labelledby="member-gallery-my-contributions-title"
          >
            <div className="member-gallery-my-contributions-heading">
              <div>
                <p className="member-gallery-contribution-kicker">
                  Your Shared Memories
                </p>

                <h4 id="member-gallery-my-contributions-title">
                  My Contributions
                </h4>
              </div>

              <button
                type="button"
                className="member-gallery-contribution-refresh"
                onClick={() => void refresh()}
                disabled={isLoading}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Refresh
              </button>
            </div>

            {removalFeedback && (
              <div
                className={`member-gallery-contribution-feedback member-gallery-contribution-removal-feedback member-gallery-contribution-removal-feedback-${removalFeedback.type}`}
                role={removalFeedback.type === 'error' ? 'alert' : 'status'}
              >
                {removalFeedback.type === 'success' ? (
                  <CheckCircle2 size={18} aria-hidden="true" />
                ) : (
                  <AlertCircle size={18} aria-hidden="true" />
                )}
                <span>{removalFeedback.message}</span>
              </div>
            )}

            {loadError && (
              <div
                className="member-gallery-contribution-feedback member-gallery-contribution-error"
                role="alert"
              >
                <AlertCircle size={18} aria-hidden="true" />
                <div>
                  <p>
                    Your photograph submission was not affected.
                    However, your contribution history could not be
                    loaded right now.
                  </p>
                  <p>{loadError}</p>
                </div>
              </div>
            )}

            {!loadError && isLoading && submissions.length === 0 && (
              <div
                className="member-gallery-contribution-empty"
                role="status"
              >
                <RefreshCw
                  size={19}
                  className="member-gallery-contribution-spinner"
                  aria-hidden="true"
                />
                <p>Loading your contributions...</p>
              </div>
            )}

            {!loadError && !isLoading && submissions.length === 0 && (
              <div className="member-gallery-contribution-empty">
                <div aria-hidden="true">
                  <ImagePlus size={25} strokeWidth={1.4} />
                </div>
                <h5>Your contribution story starts here.</h5>
                <p>
                  Photographs you submit will appear here, together
                  with their review status and any administrator
                  feedback.
                </p>
              </div>
            )}

            {hasSignedUrlErrors && submissions.length > 0 && (
              <div
                className="member-gallery-contribution-feedback member-gallery-contribution-error"
                role="status"
              >
                <AlertCircle size={17} aria-hidden="true" />
                <span>
                  Some photograph previews could not be loaded.
                </span>
                <button
                  type="button"
                  className="member-gallery-contribution-refresh"
                  onClick={() => void refreshSignedUrls()}
                  disabled={isSignedUrlLoading}
                >
                  Retry previews
                </button>
              </div>
            )}

            {submissions.length > 0 && (
              <div className="member-gallery-contribution-grid">
                {submissions.map((submission) => {
                  const imageUrl = (
                    submission.thumbnail_storage_path
                      ? signedUrls.get(submission.thumbnail_storage_path)?.signedUrl
                      : null
                  ) ?? signedUrls.get(submission.storage_path)?.signedUrl ?? null;

                  const canRemoveSubmission =
                    (
                      submission.review_status === 'PENDING'
                      || submission.review_status === 'REJECTED'
                    )
                    && submission.approved_gallery_item_id === null
                    && submission.approved_gallery_item_deleted_at === null;

                  return (
                    <article
                      key={submission.id}
                      className={`member-gallery-contribution-card${
                        recentSubmissionIds.includes(submission.id)
                          ? ' member-gallery-contribution-card-new'
                          : ''
                      }`}
                      onAnimationEnd={(event) => {
                        if (
                          event.target === event.currentTarget
                          && recentSubmissionIds.includes(submission.id)
                        ) {
                          setRecentSubmissionIds((current) =>
                            current.filter((id) => id !== submission.id),
                          );
                        }
                      }}
                    >
                      <div className="member-gallery-contribution-image">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt={`Your submitted photograph: ${submission.title}`}
                            loading="lazy"
                          />
                        ) : (
                          <div
                            className="member-gallery-contribution-image-placeholder"
                            role="img"
                            aria-label="Photograph preview unavailable"
                          >
                            <ImagePlus size={25} aria-hidden="true" />
                            <span>Private photograph</span>
                          </div>
                        )}
                      </div>

                      <div className="member-gallery-contribution-card-body">
                        <div className="member-gallery-contribution-card-meta">
                          <span
                            className={`member-gallery-contribution-status ${getSubmissionStatusClass(submission)}`}
                          >
                            {submission.review_status === 'PENDING' && (
                              <Clock3 size={12} aria-hidden="true" />
                            )}

                            {submission.review_status === 'APPROVED' && (
                              <CheckCircle2 size={12} aria-hidden="true" />
                            )}

                            {submission.review_status === 'REJECTED' && (
                              <AlertCircle size={12} aria-hidden="true" />
                            )}

                            {getSubmissionStatusLabel(submission)}
                          </span>
                        </div>

                        <h5>{submission.title}</h5>

                        {submission.description && (
                          <p className="member-gallery-contribution-description">
                            {submission.description}
                          </p>
                        )}

                        <p className="member-gallery-contribution-date">
                          <CalendarDays size={14} aria-hidden="true" />
                          {getPhotographDateLabel(submission)}
                        </p>

                        {submission.people_or_subjects && (
                          <p className="member-gallery-contribution-detail">
                            <strong>People or subjects:</strong>{' '}
                            {submission.people_or_subjects}
                          </p>
                        )}

                        {submission.location && (
                          <p className="member-gallery-contribution-detail">
                            <strong>Location:</strong>{' '}
                            {submission.location}
                          </p>
                        )}

                        <p className="member-gallery-contribution-submitted">
                          Submitted {formatSubmittedAt(submission.created_at)}
                        </p>

                        {submission.review_note && (
                          <div className="member-gallery-contribution-review-note">
                            <strong>Administrator feedback</strong>
                            <p>{submission.review_note}</p>
                          </div>
                        )}

                        {submission.approved_gallery_item_deleted_at && (
                          <p className="member-gallery-contribution-history-note">
                            This photograph was previously approved.
                            Its Gallery item was later removed, but its
                            contribution and review history are preserved.
                          </p>
                        )}

                        {canRemoveSubmission && (
                          <div className="member-gallery-contribution-actions">
                            {confirmRemovalId === submission.id ? (
                              <div
                                className="member-gallery-contribution-removal-confirmation"
                                role="group"
                                aria-label={`Confirm removal of ${submission.title}`}
                              >
                                <p>
                                  Remove this photograph permanently?
                                  Your submission record and any administrator
                                  feedback will also be deleted. This cannot
                                  be undone.
                                </p>

                                <div className="member-gallery-contribution-removal-confirmation-actions">
                                  <button
                                    type="button"
                                    className="member-gallery-contribution-keep-button"
                                    onClick={() => setConfirmRemovalId(null)}
                                    disabled={removingSubmissionId !== null}
                                  >
                                    Keep photo
                                  </button>

                                  <button
                                    type="button"
                                    className="member-gallery-contribution-confirm-remove-button"
                                    onClick={() => void handleRemoveSubmission(submission)}
                                    disabled={removingSubmissionId !== null}
                                  >
                                    {removingSubmissionId === submission.id ? (
                                      <RefreshCw
                                        size={14}
                                        className="member-gallery-contribution-spinner"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Trash2 size={14} aria-hidden="true" />
                                    )}
                                    {removingSubmissionId === submission.id
                                      ? 'Removing...'
                                      : 'Confirm removal'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="member-gallery-contribution-remove-button"
                                onClick={() => {
                                  setRemovalFeedback(null);
                                  setConfirmRemovalId(submission.id);
                                }}
                                disabled={removingSubmissionId !== null}
                              >
                                <Trash2 size={14} aria-hidden="true" />
                                Remove photo
                              </button>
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
        </>
      )}
    </section>
  );
}

export default MemberGalleryContributionSection;