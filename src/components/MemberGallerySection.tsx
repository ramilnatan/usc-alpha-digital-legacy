import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageIcon, X } from 'lucide-react';

interface GalleryRecord {
  title: string;
  description: string;
  storage_path: string;
  display_order: number;
  published: boolean;
}

const galleryRecords: readonly GalleryRecord[] = [];
const publishedGalleryRecords = galleryRecords
  .filter((record) => record.published)
  .sort((a, b) => a.display_order - b.display_order);

function MemberGallerySection() {
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const activeImage = activeImageIndex === null ? null : publishedGalleryRecords[activeImageIndex];

  useEffect(() => {
    if (activeImageIndex === null) return;

    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === 'Escape') setActiveImageIndex(null);
      if (keyboardEvent.key === 'ArrowLeft' && activeImageIndex > 0) {
        setActiveImageIndex(activeImageIndex - 1);
      }
      if (keyboardEvent.key === 'ArrowRight' && activeImageIndex < publishedGalleryRecords.length - 1) {
        setActiveImageIndex(activeImageIndex + 1);
      }
    };

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeImageIndex]);

  const openImage = (index: number) => setActiveImageIndex(index);
  const closeImage = () => setActiveImageIndex(null);

  return (
    <section id="gallery" className="member-gallery-section" aria-labelledby="member-gallery-title">
      <div className="member-gallery-inner">
        <header className="member-gallery-heading">
          <p className="member-gallery-kicker">Private Heritage Archive</p>
          <h2 id="member-gallery-title">Our Memories, Our Legacy</h2>
          <p>Every photograph tells a story. Every memory connects generations.</p>
        </header>

        {publishedGalleryRecords.length > 0 ? (
          <div className="member-gallery-grid">
            {publishedGalleryRecords.map((record, index) => (
              <button
                key={`${record.storage_path}-${record.display_order}`}
                type="button"
                className="member-gallery-card"
                onClick={() => openImage(index)}
                aria-label={`Open ${record.title}`}
              >
                <div className="member-gallery-image-wrap">
                  <img src={record.storage_path} alt={record.title} className="member-gallery-image" loading="lazy" />
                </div>
                <div className="member-gallery-card-copy">
                  <ImageIcon size={16} strokeWidth={1.6} aria-hidden="true" />
                  <span>
                    <strong>{record.title}</strong>
                    <small>{record.description}</small>
                  </span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="member-gallery-empty">
            <div className="member-gallery-empty-icon" aria-hidden="true">
              <ImageIcon size={24} strokeWidth={1.3} />
            </div>
            <h3>Memories are waiting to be preserved.</h3>
            <p>
              Our USC Alpha photo archive will grow as members and administrators preserve the moments that
              connect generations.
            </p>
            <span>Approved gallery photographs will appear here.</span>
          </div>
        )}
      </div>

      {activeImage && (
        <div
          className="member-gallery-lightbox"
          role="presentation"
          onMouseDown={(mouseEvent) => {
            if (mouseEvent.target === mouseEvent.currentTarget) closeImage();
          }}
        >
          <div className="member-gallery-dialog" role="dialog" aria-modal="true" aria-labelledby="gallery-image-title">
            <button
              ref={closeButtonRef}
              type="button"
              className="member-gallery-close"
              aria-label="Close photo viewer"
              onClick={closeImage}
            >
              <X size={19} />
            </button>
            <img src={activeImage.storage_path} alt={activeImage.title} className="member-gallery-dialog-image" />
            <div className="member-gallery-dialog-copy">
              <h3 id="gallery-image-title">{activeImage.title}</h3>
              <p>{activeImage.description}</p>
              <div className="member-gallery-dialog-actions">
                <button
                  type="button"
                  onClick={() => setActiveImageIndex((index) => (index === null || index === 0 ? index : index - 1))}
                  disabled={activeImageIndex === 0}
                  aria-label="Previous photo"
                >
                  <ChevronLeft size={16} /> Previous
                </button>
                <button
                  type="button"
                  onClick={() => setActiveImageIndex((index) => (index === null || index === publishedGalleryRecords.length - 1 ? index : index + 1))}
                  disabled={activeImageIndex === publishedGalleryRecords.length - 1}
                  aria-label="Next photo"
                >
                  Next <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default MemberGallerySection;
