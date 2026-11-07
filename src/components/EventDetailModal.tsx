import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import EventMeta from '@/components/EventMeta';
import { MEMBER_EVENTS_SAMPLE_NOTICE, type MemberEvent } from '@/data/memberEvents';

interface EventDetailModalProps {
  event: MemberEvent;
  onClose: () => void;
}

function EventDetailModal({ event, onClose }: EventDetailModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      previouslyFocused?.focus();
    };
  }, [onClose]);

  const paragraphs = event.description.split('\n\n');

  return (
    <div
      className="member-modal-overlay"
      role="presentation"
      onMouseDown={(overlayEvent) => {
        if (overlayEvent.target === overlayEvent.currentTarget) onClose();
      }}
    >
      <div
        className="member-modal event-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-detail-title"
      >
        <button
          ref={closeButtonRef}
          type="button"
          className="member-modal-close event-modal-close"
          aria-label="Close event details"
          onClick={onClose}
        >
          <X size={18} />
        </button>

        <img
          src={event.coverImage.src}
          alt={event.coverImage.alt}
          decoding="async"
          className="event-modal-cover"
        />

        <div className="event-modal-content">
          <p className="event-card-category">{event.category}</p>
          <h3 id="event-detail-title" className="event-modal-title">{event.title}</h3>

          <div className="event-modal-meta">
            <EventMeta event={event} />
          </div>

          <div className="event-modal-description">
            {paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>

          {event.additionalDetails.length > 0 && (
            <dl className="event-modal-details">
              {event.additionalDetails.map((detail) => (
                <div key={detail.label} className="event-modal-detail">
                  <dt className="event-modal-detail-label">{detail.label}</dt>
                  <dd className="event-modal-detail-value">{detail.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <p className="event-modal-foot-note">{MEMBER_EVENTS_SAMPLE_NOTICE}</p>
        </div>
      </div>
    </div>
  );
}

export default EventDetailModal;
