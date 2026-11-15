import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import {
  CalendarDays,
  MapPin,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';

export type CommunityDirectoryClassification =
  | 'FOUNDER_ORGANIZER'
  | 'PIONEER'
  | 'SURVIVE'
  | 'WELCOME'
  | 'HONORARY';

export interface CommunityDirectoryMember {
  member_id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  membership_type: CommunityDirectoryClassification;
  membership_month: number | null;
  membership_year: number;
  original_chapter: string | null;
}

interface CommunityDirectoryMemberModalProps {
  member: CommunityDirectoryMember | null;
  onClose: () => void;
}

const classificationLabels: Record<CommunityDirectoryClassification, string> = {
  FOUNDER_ORGANIZER: 'Founder / Organizer',
  PIONEER: 'Pioneer',
  SURVIVE: 'SURVIVE',
  WELCOME: 'WELCOME',
  HONORARY: 'HONORARY',
};

function getFullName(member: CommunityDirectoryMember): string {
  return [
    member.first_name,
    member.middle_name,
    member.last_name,
    member.suffix,
  ]
    .filter((part): part is string => Boolean(part?.trim()))
    .map((part) => part.trim())
    .join(' ');
}

function getOriginalChapter(member: CommunityDirectoryMember): string {
  if (
    member.membership_type === 'PIONEER' ||
    member.membership_type === 'SURVIVE'
  ) {
    return 'Not applicable';
  }

  return member.original_chapter?.trim() || 'Not provided';
}

function CommunityDirectoryMemberModal({
  member,
  onClose,
}: CommunityDirectoryMemberModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const memberId = member?.member_id ?? null;

  useEffect(() => {
    if (!memberId) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    };
  }, [memberId]);

  if (!member) return null;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== 'Tab') return;

    const dialog = dialogRef.current;
    if (!dialog) return;

    const focusableElements = dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );

    const firstElement = focusableElements.item(0);
    const lastElement = focusableElements.item(focusableElements.length - 1);
    const activeElement = document.activeElement;

    if (focusableElements.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    if (
      event.shiftKey &&
      (activeElement === firstElement || !dialog.contains(activeElement))
    ) {
      event.preventDefault();
      lastElement.focus();
    } else if (
      !event.shiftKey &&
      (activeElement === lastElement || !dialog.contains(activeElement))
    ) {
      event.preventDefault();
      firstElement.focus();
    }
  };

  const handleBackdropMouseDown = (
    event: React.MouseEvent<HTMLDivElement>,
  ) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  return (
    <div
      className="community-directory-modal-overlay"
      onMouseDown={handleBackdropMouseDown}
    >
      <div
        ref={dialogRef}
        className="community-directory-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        <div className="community-directory-modal-topline">
          <span className="community-directory-modal-kicker">
            USC Alpha · Member Profile
          </span>

          <button
            ref={closeButtonRef}
            type="button"
            className="community-directory-modal-close"
            onClick={onClose}
            aria-label="Close member profile"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="community-directory-modal-heading">
          <div className="community-directory-modal-portrait-wrap">
            <div
              className="community-directory-modal-portrait"
              role="img"
              aria-label="Member portrait placeholder"
            >
              <div className="community-directory-modal-portrait-mark">
                <UserRound size={42} strokeWidth={1.2} aria-hidden="true" />
              </div>
              <span>USC ALPHA</span>
            </div>
            <span className="community-directory-modal-portrait-caption">
              Member portrait
            </span>
          </div>

          <div className="community-directory-modal-identity">
            <span className="community-directory-modal-classification">
              <ShieldCheck size={14} aria-hidden="true" />
              {classificationLabels[member.membership_type]}
            </span>

            <h2 id={titleId}>{getFullName(member)}</h2>

            <p id={descriptionId}>
              A recognized member of the USC Alpha Chapter.
            </p>
          </div>
        </div>

        <div className="community-directory-modal-divider" />

        <dl className="community-directory-modal-details">
          <div className="community-directory-modal-detail">
            <dt>
              <span className="community-directory-modal-detail-icon">
                <ShieldCheck size={15} aria-hidden="true" />
              </span>
              Member ID
            </dt>
            <dd className="community-directory-modal-member-id">
              {member.member_id}
            </dd>
          </div>

          <div className="community-directory-modal-detail">
            <dt>
              <span className="community-directory-modal-detail-icon">
                <CalendarDays size={15} aria-hidden="true" />
              </span>
              Survival Year
            </dt>
            <dd>{member.membership_year}</dd>
          </div>

          <div className="community-directory-modal-detail">
            <dt>
              <span className="community-directory-modal-detail-icon">
                <MapPin size={15} aria-hidden="true" />
              </span>
              Original Chapter
            </dt>
            <dd>{getOriginalChapter(member)}</dd>
          </div>
        </dl>

        <div className="community-directory-modal-footer">
          <span>USC Alpha · A Digital Legacy</span>
          <span className="community-directory-modal-footer-mark">
            Heritage · Brotherhood · Legacy
          </span>
        </div>
      </div>
    </div>
  );
}

export default CommunityDirectoryMemberModal;