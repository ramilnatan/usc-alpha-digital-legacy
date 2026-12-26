import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Pencil,
  Save,
  X,
} from 'lucide-react';

import { usePrivateGallery } from '@/hooks/usePrivateGallery';
import { useGallerySignedUrls } from '@/hooks/useGallerySignedUrls';
import MemberGalleryContributionSection from '@/components/MemberGalleryContributionSection';
import { updateAdminGalleryAlbum } from '@/lib/adminGallery';

interface MemberGallerySectionProps {
  canManage?: boolean;
  onEventTitleChanged?: () => void;
}

function MemberGallerySection({
  canManage = false,
  onEventTitleChanged,
}: MemberGallerySectionProps) {
  const {
    albums,
    items,
    isLoading,
    loadError,
    refresh,
  } = usePrivateGallery();

  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);
  const [isAlbumEditorOpen, setIsAlbumEditorOpen] = useState(false);
  const [albumTitleDraft, setAlbumTitleDraft] = useState('');
  const [albumDescriptionDraft, setAlbumDescriptionDraft] = useState('');
  const [isAlbumSaving, setIsAlbumSaving] = useState(false);
  const [albumEditError, setAlbumEditError] = useState<string | null>(null);
  const [albumEditNotice, setAlbumEditNotice] = useState<string | null>(null);

  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!canManage) {
      setIsAlbumEditorOpen(false);
      setAlbumEditError(null);
      setAlbumEditNotice(null);
    }
  }, [canManage]);

  // The member-facing archive always presents published photographs,
  // including when an administrator previews the community as a member.
  const publishedItems = useMemo(
    () => items.filter((item) => item.published),
    [items],
  );

  const visibleAlbums = useMemo(
    () => albums.filter((album) =>
      publishedItems.some((item) => item.album_id === album.id),
    ),
    [albums, publishedItems],
  );

  const albumCards = useMemo(
    () => visibleAlbums.map((album) => {
      const albumItems = publishedItems.filter(
        (item) => item.album_id === album.id,
      );

      const coverItem =
        albumItems.find((item) => item.is_cover) ?? albumItems[0];

      return {
        album,
        items: albumItems,
        coverItem,
      };
    }),
    [visibleAlbums, publishedItems],
  );

  const selectedAlbum = selectedAlbumId
    ? visibleAlbums.find((album) => album.id === selectedAlbumId) ?? null
    : null;

  const selectedAlbumItems = useMemo(
    () => selectedAlbum
      ? publishedItems.filter((item) => item.album_id === selectedAlbum.id)
      : [],
    [publishedItems, selectedAlbum],
  );

  const requestedStoragePaths = useMemo(() => {
    const coverPaths = albumCards.flatMap(({ coverItem }) =>
      coverItem
        ? [
            coverItem.storage_path,
            ...(coverItem.thumbnail_storage_path
              ? [coverItem.thumbnail_storage_path]
              : []),
          ]
        : [],
    );

    const selectedItemPaths = selectedAlbumItems.flatMap((item) => [
      item.storage_path,
      ...(item.thumbnail_storage_path
        ? [item.thumbnail_storage_path]
        : []),
    ]);

    return Array.from(new Set([
      ...coverPaths,
      ...selectedItemPaths,
    ]));
  }, [albumCards, selectedAlbumItems]);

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

  const activeImage = activeImageIndex === null
    ? null
    : selectedAlbumItems[activeImageIndex] ?? null;

  const activeImageUrl = activeImage
    ? signedUrls.get(activeImage.storage_path)?.signedUrl ?? null
    : null;

  const isLightboxOpen = activeImage !== null;

  useEffect(() => {
    if (
      selectedAlbumId
      && !visibleAlbums.some((album) => album.id === selectedAlbumId)
    ) {
      setSelectedAlbumId(null);
      setActiveImageIndex(null);
    }
  }, [selectedAlbumId, visibleAlbums]);

  useEffect(() => {
    if (
      activeImageIndex !== null
      && !selectedAlbumItems[activeImageIndex]
    ) {
      setActiveImageIndex(null);
    }
  }, [activeImageIndex, selectedAlbumItems]);

  useEffect(() => {
    if (!isLightboxOpen) return;

    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === 'Escape') {
        setActiveImageIndex(null);
      }

      if (keyboardEvent.key === 'ArrowLeft') {
        setActiveImageIndex((index) =>
          index === null || index <= 0 ? index : index - 1,
        );
      }

      if (keyboardEvent.key === 'ArrowRight') {
        setActiveImageIndex((index) =>
          index === null || index >= selectedAlbumItems.length - 1
            ? index
            : index + 1,
        );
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
  }, [isLightboxOpen, selectedAlbumItems.length]);

  function openAlbum(albumId: string): void {
    setIsAlbumEditorOpen(false);
    setAlbumEditError(null);
    setAlbumEditNotice(null);
    setActiveImageIndex(null);
    setSelectedAlbumId(albumId);
  }

  function closeAlbum(): void {
    if (isAlbumSaving) return;
    setIsAlbumEditorOpen(false);
    setAlbumEditError(null);
    setAlbumEditNotice(null);
    setActiveImageIndex(null);
    setSelectedAlbumId(null);
  }

  function closeImage(): void {
    setActiveImageIndex(null);
  }

  function openAlbumEditor(): void {
    if (!canManage || !selectedAlbum || isAlbumSaving) return;

    setAlbumTitleDraft(selectedAlbum.title);
    setAlbumDescriptionDraft(selectedAlbum.description);
    setAlbumEditError(null);
    setAlbumEditNotice(null);
    setIsAlbumEditorOpen(true);
  }

  function cancelAlbumEditor(): void {
    if (isAlbumSaving) return;

    setIsAlbumEditorOpen(false);
    setAlbumEditError(null);
    setAlbumTitleDraft('');
    setAlbumDescriptionDraft('');
  }

  async function saveAlbumEdits(): Promise<void> {
    if (!canManage || !selectedAlbum || isAlbumSaving) return;

    setIsAlbumSaving(true);
    setAlbumEditError(null);
    setAlbumEditNotice(null);

    try {
      const result = await updateAdminGalleryAlbum({
        albumId: selectedAlbum.id,
        title: albumTitleDraft,
        description: albumDescriptionDraft,
      });

      await refresh();
      setIsAlbumEditorOpen(false);
      setAlbumEditNotice('Album details updated successfully.');

      if (result.eventTitleChanged) {
        onEventTitleChanged?.();
      }
    } catch (error) {
      await refresh();
      setAlbumEditError(
        error instanceof Error
          ? error.message
          : 'The album details could not be saved. Please try again.',
      );
    } finally {
      setIsAlbumSaving(false);
    }
  }

  return (
    <section
      id="gallery"
      className="member-gallery-section"
      aria-labelledby="member-gallery-title"
    >
      <div className="member-gallery-inner">
        <header className="member-gallery-heading">
          <p className="member-gallery-kicker">Private Heritage Archive</p>
          <h2 id="member-gallery-title">Our Memories, Our Legacy</h2>
          <p>
            Every photograph tells a story. Every memory connects generations.
          </p>
        </header>

        {loadError && (
          <div
            className="member-gallery-feedback member-gallery-feedback-error"
            role="alert"
          >
            <span>{loadError}</span>
            <button
              type="button"
              className="admin-action-btn"
              onClick={() => void refresh()}
              disabled={isLoading}
            >
              Try again
            </button>
          </div>
        )}

        {hasSignedUrlErrors && (
          <div
            className="member-gallery-feedback member-gallery-feedback-error"
            role="status"
          >
            <span>Some photograph previews could not be loaded securely.</span>
            <button
              type="button"
              className="admin-action-btn"
              onClick={() => void refreshSignedUrls()}
              disabled={isSignedUrlLoading}
            >
              Retry previews
            </button>
          </div>
        )}

        {isLoading && albums.length === 0 && !loadError ? (
          <div className="member-gallery-empty" role="status">
            <div className="member-gallery-empty-icon" aria-hidden="true">
              <ImageIcon size={24} strokeWidth={1.3} />
            </div>
            <h3>Preparing our heritage archive.</h3>
            <p>
              Please wait while we gather the photographs and memories
              preserved by our brothers.
            </p>
          </div>
        ) : selectedAlbum ? (
          <div className="member-gallery-album-view">
            <div className="member-gallery-browse-header">
              <button
                type="button"
                className="member-gallery-back"
                onClick={closeAlbum}
                disabled={isAlbumSaving}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                All collections
              </button>

              <div className="member-gallery-album-intro">
                <p className="member-gallery-album-type">
                  {selectedAlbum.album_type === 'EVENT'
                    ? 'Event Album'
                    : 'Historical Collection'}
                </p>
                {isAlbumEditorOpen && canManage ? (
                  <form
                    className="member-gallery-album-editor"
                    onSubmit={(submitEvent) => {
                      submitEvent.preventDefault();
                      void saveAlbumEdits();
                    }}
                  >
                    <label className="member-gallery-album-editor-field">
                      <span>
                        {selectedAlbum.album_type === 'EVENT'
                          ? 'Event title'
                          : 'Album title'}
                      </span>
                      <input
                        type="text"
                        value={albumTitleDraft}
                        onChange={(changeEvent) =>
                          setAlbumTitleDraft(changeEvent.currentTarget.value)
                        }
                        required
                        disabled={isAlbumSaving}
                        autoComplete="off"
                      />
                    </label>

                    <label className="member-gallery-album-editor-field">
                      <span>Description</span>
                      <textarea
                        rows={4}
                        value={albumDescriptionDraft}
                        onChange={(changeEvent) =>
                          setAlbumDescriptionDraft(changeEvent.currentTarget.value)
                        }
                        disabled={isAlbumSaving}
                      />
                    </label>

                    <p className="member-gallery-album-editor-note">
                      {selectedAlbum.album_type === 'EVENT'
                        ? 'Saving the title also renames the linked Event.'
                        : 'Update the collection title and description.'}
                    </p>

                    {albumEditError && (
                      <p className="member-gallery-album-edit-error" role="alert">
                        {albumEditError}
                      </p>
                    )}

                    <div className="member-gallery-album-editor-actions">
                      <button
                        type="button"
                        className="member-gallery-album-edit-cancel"
                        onClick={cancelAlbumEditor}
                        disabled={isAlbumSaving}
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        className="member-gallery-album-edit-save"
                        disabled={isAlbumSaving || !albumTitleDraft.trim()}
                        aria-busy={isAlbumSaving}
                      >
                        <Save size={15} aria-hidden="true" />
                        {isAlbumSaving ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <h3>{selectedAlbum.title}</h3>

                    {selectedAlbum.description && (
                      <p className="member-gallery-album-description">{selectedAlbum.description}</p>
                    )}

                    {canManage && (
                      <button
                        type="button"
                        className="member-gallery-album-edit-button"
                        onClick={openAlbumEditor}
                      >
                        <Pencil size={14} aria-hidden="true" />
                        Edit Album
                      </button>
                    )}

                    {canManage && albumEditNotice && (
                      <p className="member-gallery-album-edit-notice" role="status">
                        {albumEditNotice}
                      </p>
                    )}
                  </>
                )}
              </div>

              <span className="member-gallery-album-count">
                {selectedAlbumItems.length}
                {' '}
                {selectedAlbumItems.length === 1
                  ? 'photograph'
                  : 'photographs'}
              </span>
            </div>

            <div className="member-gallery-grid">
              {selectedAlbumItems.map((record, index) => {
                const imageUrl = (
                  record.thumbnail_storage_path
                    ? signedUrls.get(record.thumbnail_storage_path)?.signedUrl
                    : null
                ) ?? signedUrls.get(record.storage_path)?.signedUrl ?? null;

                return (
                  <button
                    key={record.id}
                    type="button"
                    className="member-gallery-card"
                    onClick={() => setActiveImageIndex(index)}
                    aria-label={`Open ${record.title}`}
                  >
                    <div className="member-gallery-image-wrap">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={record.title}
                          className="member-gallery-image"
                          loading="lazy"
                        />
                      ) : (
                        <div
                          className="member-gallery-photo-placeholder"
                          aria-hidden="true"
                        >
                          <ImageIcon size={25} strokeWidth={1.3} />
                          <span>Photo preview unavailable</span>
                        </div>
                      )}
                    </div>

                    <div className="member-gallery-card-copy">
                      <ImageIcon
                        size={16}
                        strokeWidth={1.6}
                        aria-hidden="true"
                      />
                      <span>
                        <strong>{record.title}</strong>
                        {record.description && (
                          <small>{record.description}</small>
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : visibleAlbums.length > 0 ? (
          <div className="member-gallery-album-grid">
            {albumCards.map(({ album, items: albumItems, coverItem }) => {
              const coverUrl = coverItem
                ? (
                    coverItem.thumbnail_storage_path
                      ? signedUrls.get(coverItem.thumbnail_storage_path)?.signedUrl
                      : null
                  ) ?? signedUrls.get(coverItem.storage_path)?.signedUrl ?? null
                : null;

              return (
                <button
                  key={album.id}
                  type="button"
                  className="member-gallery-album-card"
                  onClick={() => openAlbum(album.id)}
                  aria-label={`Open ${album.title}, ${albumItems.length} photographs`}
                >
                  <div className="member-gallery-album-cover">
                    {coverUrl ? (
                      <img
                        src={coverUrl}
                        alt={album.title}
                        className="member-gallery-album-cover-image"
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className="member-gallery-album-placeholder"
                        aria-hidden="true"
                      >
                        <ImageIcon size={30} strokeWidth={1.3} />
                      </div>
                    )}

                    <span className="member-gallery-album-open">
                      Explore collection
                      <ChevronRight size={15} aria-hidden="true" />
                    </span>
                  </div>

                  <div className="member-gallery-album-copy">
                    <p className="member-gallery-album-type">
                      {album.album_type === 'EVENT' ? (
                        <>
                          <CalendarDays size={13} aria-hidden="true" />
                          Event Album
                        </>
                      ) : (
                        <>
                          <BookOpen size={13} aria-hidden="true" />
                          Historical Collection
                        </>
                      )}
                    </p>

                    <h3>{album.title}</h3>

                    {album.description && (
                      <p className="member-gallery-album-description">
                        {album.description}
                      </p>
                    )}

                    <span className="member-gallery-album-count">
                      {albumItems.length}
                      {' '}
                      {albumItems.length === 1
                        ? 'photograph'
                        : 'photographs'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="member-gallery-empty">
            <div className="member-gallery-empty-icon" aria-hidden="true">
              <ImageIcon size={24} strokeWidth={1.3} />
            </div>
            <h3>Memories are waiting to be preserved.</h3>
            <p>
              Our USC Alpha photo archive will grow as members and
              administrators preserve the moments that connect generations.
            </p>
            <span>Approved gallery photographs will appear here.</span>
          </div>
        )}
        <MemberGalleryContributionSection />
      </div>

      {activeImage && (
        <div
          className="member-gallery-lightbox"
          role="presentation"
          onMouseDown={(mouseEvent) => {
            if (mouseEvent.target === mouseEvent.currentTarget) {
              closeImage();
            }
          }}
        >
          <div
            className="member-gallery-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="gallery-image-title"
          >
            <button
              ref={closeButtonRef}
              type="button"
              className="member-gallery-close"
              aria-label="Close photo viewer"
              onClick={closeImage}
            >
              <X size={19} />
            </button>

            {activeImageUrl ? (
              <img
                src={activeImageUrl}
                alt={activeImage.title}
                className="member-gallery-dialog-image"
              />
            ) : (
              <div
                className="member-gallery-dialog-image-placeholder"
                role="img"
                aria-label="Photograph preview unavailable"
              >
                <ImageIcon size={34} strokeWidth={1.3} />
                <span>This photograph is temporarily unavailable.</span>
              </div>
            )}

            <div className="member-gallery-dialog-copy">
              <h3 id="gallery-image-title">{activeImage.title}</h3>

              {activeImage.description && (
                <p>{activeImage.description}</p>
              )}

              <p className="member-gallery-photo-position">
                Photograph {activeImageIndex! + 1}
                {' '}of{' '}
                {selectedAlbumItems.length}
                {selectedAlbum ? ` · ${selectedAlbum.title}` : ''}
              </p>

              <div className="member-gallery-dialog-actions">
                <button
                  type="button"
                  onClick={() => setActiveImageIndex((index) =>
                    index === null || index === 0 ? index : index - 1,
                  )}
                  disabled={activeImageIndex === 0}
                  aria-label="Previous photo"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>

                <button
                  type="button"
                  onClick={() => setActiveImageIndex((index) =>
                    index === null || index >= selectedAlbumItems.length - 1
                      ? index
                      : index + 1,
                  )}
                  disabled={
                    activeImageIndex === selectedAlbumItems.length - 1
                  }
                  aria-label="Next photo"
                >
                  Next
                  <ChevronRight size={16} />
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
