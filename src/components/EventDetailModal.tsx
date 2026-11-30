import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import EventMeta from '@/components/EventMeta';
import type { PrivateEvent } from '@/data/events';

interface EventDetailModalProps {
  event: PrivateEvent;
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

  const paragraphs = [
    ...(event.summary.trim() ? [event.summary.trim()] : []),
    ...event.description
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean),
  ];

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

        {event.poster_url && (
          <img
            src={event.poster_url}
            alt={`${event.title} event poster`}
            decoding="async"
            className="event-modal-cover"
          />
        )}

        <div className="event-modal-content">
          <p className="event-card-category">{event.event_type}</p>
          <h3 id="event-detail-title" className="event-modal-title">{event.title}</h3>

          <div className="event-modal-meta">
            <EventMeta event={event} />
          </div>


          {paragraphs.length > 0 && (
            <div className="event-modal-description">
              {paragraphs.map((paragraph, index) => (
                <p key={`${index}-${paragraph}`}>{paragraph}</p>
              ))}
            </div>
          )}

          {event.additional_details.length > 0 && (
            <dl className="event-modal-details">
              {event.additional_details.map((detail, index) => (
                <div key={`${index}-${detail.label}`} className="event-modal-detail">
                  <dt className="event-modal-detail-label">{detail.label}</dt>
                  <dd className="event-modal-detail-value">{detail.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </div>
  );
}

export default EventDetailModal;
