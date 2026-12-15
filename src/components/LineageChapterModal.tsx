import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { GitBranch, MapPin, X } from 'lucide-react';

import {
  getLineageChapterById,
  getLineageChildren,
  type LineageChapter,
  type LineageRegion,
} from '@/data/lineage';

interface LineageChapterModalProps {
  chapter: LineageChapter;
  onClose: () => void;
}

function getRegionLabel(region: LineageRegion): string {
  switch (region) {
    case 'CEBU':
      return 'Cebu';
    case 'SOUTHERN_LEYTE':
      return 'Southern Leyte';
    default:
      return '';
  }
}

function getFoundingDateLabel(date: string): string {
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

function LineageChapterModal({
  chapter,
  onClose,
}: LineageChapterModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const parentChapter = chapter.parentChapterId
    ? getLineageChapterById(chapter.parentChapterId)
    : undefined;

  const children = getLineageChildren(chapter.id);
  const regionLabel = getRegionLabel(chapter.region);

  const foundingDateLabel = chapter.foundedOn
    ? getFoundingDateLabel(chapter.foundedOn)
    : null;

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousBodyOverflow = document.body.style.overflow;

    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === 'Escape') {
        keyboardEvent.preventDefault();
        onClose();
        return;
      }

      if (keyboardEvent.key === 'Tab') {
        const focusableElements =
          dialogRef.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
          );

        if (!focusableElements || focusableElements.length === 0) {
          keyboardEvent.preventDefault();
          return;
        }

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (
          keyboardEvent.shiftKey
          && document.activeElement === firstElement
        ) {
          keyboardEvent.preventDefault();
          lastElement.focus();
        } else if (
          !keyboardEvent.shiftKey
          && document.activeElement === lastElement
        ) {
          keyboardEvent.preventDefault();
          firstElement.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      previouslyFocused?.focus();
    };
  }, [onClose]);

  return createPortal(
    <div
      className="lineage-modal-overlay"
      role="presentation"
      onMouseDown={(overlayEvent) => {
        if (overlayEvent.target === overlayEvent.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="lineage-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lineage-modal-title"
        aria-describedby="lineage-modal-description"
        tabIndex={-1}
      >
        <button
          ref={closeButtonRef}
          type="button"
          className="lineage-modal-close"
          aria-label="Close chapter profile"
          onClick={onClose}
        >
          <X size={19} aria-hidden="true" />
        </button>

        <div className="lineage-modal-content">
          <p className="lineage-eyebrow">
            HISTORICAL CHAPTER PROFILE
          </p>

          <h2 id="lineage-modal-title">
            {chapter.name}
          </h2>

          <span className="lineage-modal-kind">
            {chapter.kind === 'ORIGIN'
              ? 'Origin of the USC Alpha lineage'
              : 'USC Alpha lineage chapter'}
          </span>

          <p
            id="lineage-modal-description"
            className="lineage-modal-description"
          >
            {chapter.kind === 'ORIGIN'
              ? 'The founding chapter of this organizational heritage, established at USC Talamban.'
              : 'Explore the historical connection, chapter origin, and contributions associated with this branch.'}
          </p>

          <dl className="lineage-modal-details">
            {foundingDateLabel ? (
              <div className="lineage-modal-detail">
                <dt>Established</dt>
                <dd>{foundingDateLabel}</dd>
              </div>
            ) : null}

            {regionLabel ? (
              <div className="lineage-modal-detail">
                <dt>Region</dt>
                <dd>
                  <MapPin size={14} aria-hidden="true" />
                  {regionLabel}
                </dd>
              </div>
            ) : null}

            {parentChapter ? (
              <div className="lineage-modal-detail">
                <dt>Parent chapter</dt>
                <dd>{parentChapter.name}</dd>
              </div>
            ) : null}

            <div className="lineage-modal-detail">
              <dt>Direct descendants</dt>
              <dd>{children.length}</dd>
            </div>
          </dl>

          <section className="lineage-modal-recognition">
            <p className="lineage-eyebrow">
              WITH GRATITUDE AND RECOGNITION
            </p>

            {chapter.organizerCredits.length > 0 ? (
              <div className="lineage-modal-organizers">
                {chapter.organizerCredits.map((credit) => (
                  <span key={credit.name}>
                    {credit.name}
                  </span>
                ))}
              </div>
            ) : chapter.kind === 'ORIGIN' ? (
              <p className="lineage-modal-note">
                Preserving the origin and continuing heritage of USC Alpha.
              </p>
            ) : (
              <p className="lineage-modal-note">
                Additional organizer recognition may be included
                as historical contributions are documented.
              </p>
            )}
          </section>

          {children.length > 0 ? (
            <section className="lineage-modal-descendants">
              <p className="lineage-eyebrow">
                DESCENDANT CHAPTERS
              </p>

              <div>
                {children.map((child) => (
                  <span key={child.id}>
                    <GitBranch size={14} aria-hidden="true" />
                    {child.name}
                  </span>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default LineageChapterModal;
