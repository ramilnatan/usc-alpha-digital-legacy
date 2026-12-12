import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  ImagePlus,
  LoaderCircle,
  RefreshCw,
  Save,
  Upload,
} from 'lucide-react';

import {
  DEFAULT_FOUNDATION_TEASER_DESCRIPTION,
  DEFAULT_FOUNDATION_TEASER_TITLE,
  type FoundationPageRecord,
} from '@/data/foundation';
import type { AdminRole } from '@/hooks/useAdminAuth';

import {
  getAdminFoundationTeaser,
  transitionFoundationPageStatus,
  updateFoundationTeaser,
} from '@/lib/foundationManagement';

import {
  downloadFoundationPageAsset,
  uploadFoundationPageAsset,
} from '@/lib/foundationStorage';

interface AdminMilestonesTeaserManagementSectionProps {
  role: AdminRole | null;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim()
    ? error.message.trim()
    : fallback;
}

function AdminMilestonesTeaserManagementSection({
  role,
}: AdminMilestonesTeaserManagementSectionProps) {
  const canManage = role === 'ADMIN_1' || role === 'ADMIN_2';

  const [page, setPage] = useState<FoundationPageRecord | null>(null);
  const [title, setTitle] = useState(DEFAULT_FOUNDATION_TEASER_TITLE);
  const [description, setDescription] = useState(DEFAULT_FOUNDATION_TEASER_DESCRIPTION);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isChangingStatus, setIsChangingStatus] = useState(false);

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [posterFile, setPosterFile] = useState<File | null>(null);

  const [savedLogoUrl, setSavedLogoUrl] = useState<string | null>(null);
  const [savedPosterUrl, setSavedPosterUrl] = useState<string | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [assetLoadError, setAssetLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshWorkspace = useCallback(async (): Promise<void> => {
    if (!canManage) return;

    setIsLoading(true);
    setLoadError(null);
    setActionError(null);

    try {
      const teaser = await getAdminFoundationTeaser();
      setPage(teaser);
      setTitle(teaser.title.trim() || DEFAULT_FOUNDATION_TEASER_TITLE);
      setDescription(
        teaser.intro_text.trim() || DEFAULT_FOUNDATION_TEASER_DESCRIPTION,
      );
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Could not load Homepage Teaser.'));
    } finally {
      setIsLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  const logoStoragePath = page?.logo_storage_path ?? null;
  const posterStoragePath = page?.poster_storage_path ?? null;

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];

    async function loadSavedAssets(): Promise<void> {
      setSavedLogoUrl(null);
      setSavedPosterUrl(null);
      setAssetLoadError(null);

      if (!canManage) return;

      const [logoResult, posterResult] = await Promise.allSettled([
        logoStoragePath
          ? downloadFoundationPageAsset(logoStoragePath, 'admin')
          : Promise.resolve(null),
        posterStoragePath
          ? downloadFoundationPageAsset(posterStoragePath, 'admin')
          : Promise.resolve(null),
      ]);

      if (!active) return;

      const errors: string[] = [];

      if (logoResult.status === 'fulfilled' && logoResult.value) {
        const url = URL.createObjectURL(logoResult.value);
        objectUrls.push(url);
        setSavedLogoUrl(url);
      } else if (logoResult.status === 'rejected') {
        errors.push(
          `LOGO 1 preview: ${getErrorMessage(logoResult.reason, 'Could not load the saved image.')}`,
        );
      }

      if (posterResult.status === 'fulfilled' && posterResult.value) {
        const url = URL.createObjectURL(posterResult.value);
        objectUrls.push(url);
        setSavedPosterUrl(url);
      } else if (posterResult.status === 'rejected') {
        errors.push(
          `Poster preview: ${getErrorMessage(posterResult.reason, 'Could not load the saved image.')}`,
        );
      }

      setAssetLoadError(errors.length ? errors.join(' ') : null);
    }

    void loadSavedAssets();

    return () => {
      active = false;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [canManage, logoStoragePath, posterStoragePath]);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(logoFile);
    setLogoPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  useEffect(() => {
    if (!posterFile) {
      setPosterPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(posterFile);
    setPosterPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [posterFile]);

  function selectLogo(event: ChangeEvent<HTMLInputElement>): void {
    setLogoFile(event.currentTarget.files?.[0] ?? null);
    event.currentTarget.value = '';
    setActionError(null);
    setNotice(null);
  }

  function selectPoster(event: ChangeEvent<HTMLInputElement>): void {
    setPosterFile(event.currentTarget.files?.[0] ?? null);
    event.currentTarget.value = '';
    setActionError(null);
    setNotice(null);
  }

  async function saveChanges(): Promise<void> {
    if (!canManage || !page || isSaving || isChangingStatus) return;

    const nextTitle = title.trim();
    const nextDescription = description.trim();

    if (!nextTitle) {
      setActionError('Please provide a Milestone Title.');
      return;
    }

    if (!nextDescription) {
      setActionError('Please provide a Milestone Description.');
      return;
    }

    if (!hasPendingChanges) return;

    setIsSaving(true);
    setActionError(null);
    setNotice(null);

    const uploadedPaths: string[] = [];

    try {
      let nextLogoPath = page.logo_storage_path;
      let nextPosterPath = page.poster_storage_path;

      if (logoFile) {
        nextLogoPath = await uploadFoundationPageAsset('TEASER_LOGO', logoFile);
        uploadedPaths.push(nextLogoPath);
      }

      if (posterFile) {
        nextPosterPath = await uploadFoundationPageAsset('TEASER_POSTER', posterFile);
        uploadedPaths.push(nextPosterPath);
      }

      const updated = await updateFoundationTeaser({
        title: nextTitle,
        introText: nextDescription,
        logoStoragePath: nextLogoPath,
        posterStoragePath: nextPosterPath,
      });

      setPage(updated);
      setTitle(updated.title.trim() || DEFAULT_FOUNDATION_TEASER_TITLE);
      setDescription(updated.intro_text.trim() || DEFAULT_FOUNDATION_TEASER_DESCRIPTION);
      setLogoFile(null);
      setPosterFile(null);
      setNotice('Homepage teaser changes were saved successfully.');
    } catch (error) {
      const recoveryNote = uploadedPaths.length
        ? ` Newly uploaded immutable asset path(s) may not yet be connected to the page: ${uploadedPaths.join(', ')}. Preserve them for inspection before retrying.`
        : '';

      setActionError(
        getErrorMessage(error, 'Could not save Homepage Teaser changes.')
        + recoveryNote,
      );
    } finally {
      setIsSaving(false);
    }
  }
  async function changePublicationStatus(
    nextStatus: 'DRAFT' | 'PUBLISHED',
  ): Promise<void> {
    if (
      !canManage
      || !page
      || isSaving
      || isChangingStatus
      || hasPendingChanges
    ) {
      return;
    }

    if (
      nextStatus === 'PUBLISHED'
      && (!hasSavedLogo || !hasSavedRequiredText)
    ) {
      setActionError(
        'Save the title, description and LOGO 1 before publishing the Homepage Teaser.',
      );
      return;
    }

    setIsChangingStatus(true);
    setActionError(null);
    setNotice(null);

    try {
      const updated = await transitionFoundationPageStatus(
        'TEASER',
        page.publication_status,
        nextStatus,
      );

      setPage(updated);

      setNotice(
        nextStatus === 'PUBLISHED'
          ? 'Homepage teaser was published successfully.'
          : nextStatus === 'DRAFT'
            ? 'Homepage teaser was returned to Draft.'
            : 'Homepage teaser status was updated.',
      );
    } catch (error) {
      setActionError(
        getErrorMessage(error, 'Could not change Homepage Teaser publication status.'),
      );
    } finally {
      setIsChangingStatus(false);
    }
  }

  if (!canManage) {
    return (
      <section className="admin-milestones-teaser" role="alert">
        <p>Authorized Admin #1 or Admin #2 access is required.</p>
      </section>
    );
  }

  const hasPendingFiles = Boolean(logoFile || posterFile);
  const hasPendingTextChanges = Boolean(
    page
      && (
        title.trim() !== page.title.trim()
        || description.trim() !== page.intro_text.trim()
      ),
  );
  const hasPendingChanges = hasPendingFiles || hasPendingTextChanges;

  const hasSavedLogo = Boolean(page?.logo_storage_path);
  const hasSavedRequiredText = Boolean(
    page?.title.trim() && page?.intro_text.trim(),
  );
  const isBusy = isSaving || isChangingStatus;

  return (
    <section
      className="admin-milestones-teaser"
      aria-labelledby="admin-milestones-teaser-title"
    >
      <div className="admin-milestones-teaser-heading">
        <div>
          <p className="directory-kicker">Homepage Content</p>
          <h3
            id="admin-milestones-teaser-title"
            className="admin-management-title"
          >
            Homepage Teaser Management
          </h3>
          <p className="directory-note">
            Manage LOGO 1 and the promotional poster displayed in the
            homepage Milestones teaser. The existing wording and navigation
            remain unchanged.
          </p>
        </div>

        {page && (
          <span
            className={`admin-milestones-teaser-status admin-milestones-teaser-status-${page.publication_status.toLowerCase()}`}
          >
            {page.publication_status}
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="admin-milestones-teaser-state" role="status">
          <LoaderCircle className="admin-milestones-teaser-spinner" size={19} />
          Loading Homepage Teaser...
        </div>
      ) : loadError ? (
        <div className="admin-milestones-teaser-feedback admin-milestones-teaser-feedback-error" role="alert">
          <span>{loadError}</span>
          <button
            type="button"
            className="admin-action-btn"
            onClick={() => void refreshWorkspace()}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : page ? (
        <>
          {assetLoadError && (
            <div
              className="admin-milestones-teaser-feedback admin-milestones-teaser-feedback-error"
              role="alert"
            >
              {assetLoadError}
            </div>
          )}

          {actionError && (
            <div
              className="admin-milestones-teaser-feedback admin-milestones-teaser-feedback-error"
              role="alert"
            >
              {actionError}
            </div>
          )}

          {notice && (
            <div
              className="admin-milestones-teaser-feedback admin-milestones-teaser-feedback-success"
              role="status"
            >
              <CheckCircle2 size={16} aria-hidden="true" />
              {notice}
            </div>
          )}

          <div className="admin-milestones-teaser-content-grid">
            <div className="admin-milestones-teaser-field">
              <label
                className="admin-milestones-teaser-field-label"
                htmlFor="admin-milestones-teaser-title-input"
              >
                Milestone Title
              </label>
              <input
                id="admin-milestones-teaser-title-input"
                type="text"
                className="directory-input"
                value={title}
                onChange={(event) => {
                  setTitle(event.currentTarget.value);
                  setActionError(null);
                  setNotice(null);
                }}
                disabled={isBusy}
                required
                aria-describedby="admin-milestones-teaser-title-hint"
              />
              <p
                id="admin-milestones-teaser-title-hint"
                className="admin-milestones-teaser-field-hint"
              >
                This title appears as the main heading in the homepage teaser.
              </p>
            </div>

            <div className="admin-milestones-teaser-field admin-milestones-teaser-field-wide">
              <label
                className="admin-milestones-teaser-field-label"
                htmlFor="admin-milestones-teaser-description"
              >
                Milestone Description
              </label>
              <textarea
                id="admin-milestones-teaser-description"
                className="admin-foundation-textarea"
                rows={5}
                value={description}
                onChange={(event) => {
                  setDescription(event.currentTarget.value);
                  setActionError(null);
                  setNotice(null);
                }}
                disabled={isBusy}
                required
                aria-describedby="admin-milestones-teaser-description-hint"
              />
              <p
                id="admin-milestones-teaser-description-hint"
                className="admin-milestones-teaser-field-hint"
              >
                The original wording is prefilled. Keep it or replace it
                with your preferred description.
              </p>
            </div>
          </div>

          <div className="admin-milestones-teaser-asset-grid">
            <article className="admin-milestones-teaser-asset-card">
              <div className="admin-milestones-teaser-preview">
                {logoPreviewUrl || savedLogoUrl ? (
                  <img
                    src={logoPreviewUrl ?? savedLogoUrl ?? undefined}
                    alt="Homepage teaser LOGO 1 preview"
                  />
                ) : (
                  <div className="admin-milestones-teaser-placeholder">
                    <ImagePlus size={27} aria-hidden="true" />
                    <span>No logo uploaded</span>
                  </div>
                )}
              </div>

              <div className="admin-milestones-teaser-asset-copy">
                <h4>LOGO 1</h4>
                <p>Official identity displayed in the homepage teaser.</p>

                <label
                  className="admin-milestones-teaser-file-label"
                  htmlFor="admin-milestones-teaser-logo"
                >
                  <Upload size={14} aria-hidden="true" />
                  Choose logo
                  <input
                    id="admin-milestones-teaser-logo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    onChange={selectLogo}
                    disabled={isBusy}
                  />
                </label>

                <p className="admin-milestones-teaser-file-name">
                  {logoFile?.name ?? (
                    page.logo_storage_path
                      ? 'Current saved logo'
                      : 'No saved logo yet'
                  )}
                </p>
              </div>
            </article>

            <article className="admin-milestones-teaser-asset-card">
              <div className="admin-milestones-teaser-preview admin-milestones-teaser-poster-preview">
                {posterPreviewUrl || savedPosterUrl ? (
                  <img
                    src={posterPreviewUrl ?? savedPosterUrl ?? undefined}
                    alt="Homepage teaser promotional poster preview"
                  />
                ) : (
                  <div className="admin-milestones-teaser-placeholder">
                    <ImagePlus size={27} aria-hidden="true" />
                    <span>No poster uploaded</span>
                  </div>
                )}
              </div>

              <div className="admin-milestones-teaser-asset-copy">
                <h4>Promotional Poster</h4>
                <p>Displayed beneath LOGO 1 in the homepage teaser.</p>

                <label
                  className="admin-milestones-teaser-file-label"
                  htmlFor="admin-milestones-teaser-poster"
                >
                  <Upload size={14} aria-hidden="true" />
                  Choose poster
                  <input
                    id="admin-milestones-teaser-poster"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    onChange={selectPoster}
                    disabled={isBusy}
                  />
                </label>

                <p className="admin-milestones-teaser-file-name">
                  {posterFile?.name ?? (
                    page.poster_storage_path
                      ? 'Current saved poster'
                      : 'No saved poster yet'
                  )}
                </p>
              </div>
            </article>
          </div>

          <div className="admin-milestones-teaser-note">
            Accepted formats: JPEG, PNG and WebP. New uploads use unique
            immutable Storage paths; existing files are not overwritten.
          </div>

          <div className="admin-milestones-teaser-actions">
            <button
              type="button"
              className="admin-action-btn"
              onClick={() => void refreshWorkspace()}
              disabled={isBusy || hasPendingChanges}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Refresh
            </button>

            <button
              type="button"
              className="directory-encode-btn"
              onClick={() => void saveChanges()}
              disabled={isBusy || !hasPendingChanges}
            >
              {isSaving ? (
                <LoaderCircle className="admin-milestones-teaser-spinner" size={15} />
              ) : (
                <Save size={15} aria-hidden="true" />
              )}
              {isSaving ? 'Saving changes...' : 'Save Changes'}
            </button>

            {page.publication_status === 'DRAFT' && (
              <button
                type="button"
                className="admin-milestones-teaser-publish-btn"
                onClick={() => void changePublicationStatus('PUBLISHED')}
                disabled={isBusy || hasPendingChanges || !hasSavedLogo || !hasSavedRequiredText}
                title={
                  hasSavedLogo && hasSavedRequiredText
                    ? 'Publish the homepage teaser'
                    : 'Save the title, description and LOGO 1 before publishing'
                }
              >
                Publish Teaser
              </button>
            )}

            {page.publication_status === 'PUBLISHED' && (
              <button
                type="button"
                className="admin-action-btn"
                onClick={() => void changePublicationStatus('DRAFT')}
                disabled={isBusy || hasPendingChanges}
              >
                Return to Draft
              </button>
            )}

            {page.publication_status === 'ARCHIVED' && (
              <button
                type="button"
                className="admin-action-btn"
                onClick={() => void changePublicationStatus('DRAFT')}
                disabled={isBusy || hasPendingChanges}
              >
                Restore to Draft
              </button>
            )}
          </div>

          {page.publication_status === 'DRAFT' && (!hasSavedLogo || !hasSavedRequiredText) && (
            <p className="admin-milestones-teaser-guidance">
              Save a Milestone Title, Milestone Description and LOGO 1 before
              publishing the homepage teaser. The promotional poster is optional.
            </p>
          )}
        </>
      ) : (
        <div className="admin-milestones-teaser-feedback admin-milestones-teaser-feedback-error" role="alert">
          Homepage Teaser data is unavailable.
        </div>
      )}
    </section>
  );
}

export default AdminMilestonesTeaserManagementSection;
