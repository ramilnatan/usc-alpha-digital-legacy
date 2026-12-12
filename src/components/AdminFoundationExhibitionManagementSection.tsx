import { useCallback, useEffect, useState, type ChangeEvent } from 'react';

import {
  CheckCircle2,
  LoaderCircle,
  RefreshCw,
  Save,
  Upload,
} from 'lucide-react';

import foundationLogo2 from '@/assets/images/usc-alpha-foundation-logo-2.jpeg';

import {
  DEFAULT_FOUNDATION_EXHIBITION_BODY,
  DEFAULT_FOUNDATION_EXHIBITION_INTRO,
  DEFAULT_FOUNDATION_EXHIBITION_SUBTITLE,
  DEFAULT_FOUNDATION_EXHIBITION_TITLE,
  type FoundationPageRecord,
} from '@/data/foundation';

import type { AdminRole } from '@/hooks/useAdminAuth';

import {
  getAdminFoundationExhibition,
  transitionFoundationPageStatus,
  updateFoundationExhibition,
} from '@/lib/foundationManagement';

import {
  downloadFoundationPageAsset,
  uploadFoundationPageAsset,
} from '@/lib/foundationStorage';

interface AdminFoundationExhibitionManagementSectionProps {
  role: AdminRole | null;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim()
    ? error.message.trim()
    : fallback;
}

function AdminFoundationExhibitionManagementSection({
  role,
}: AdminFoundationExhibitionManagementSectionProps) {
  const canManage = role === 'ADMIN_1' || role === 'ADMIN_2';

  const [page, setPage] = useState<FoundationPageRecord | null>(null);
  const [title, setTitle] = useState(DEFAULT_FOUNDATION_EXHIBITION_TITLE);
  const [subtitle, setSubtitle] = useState(DEFAULT_FOUNDATION_EXHIBITION_SUBTITLE);
  const [introText, setIntroText] = useState(DEFAULT_FOUNDATION_EXHIBITION_INTRO);
  const [bodyText, setBodyText] = useState(DEFAULT_FOUNDATION_EXHIBITION_BODY);
  const [logoDisplayName, setLogoDisplayName] = useState('');
  const [logoHeading, setLogoHeading] = useState('');
  const [logoDescription, setLogoDescription] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isChangingStatus, setIsChangingStatus] = useState(false);

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [savedLogoUrl, setSavedLogoUrl] = useState<string | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);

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
      const exhibition = await getAdminFoundationExhibition();

      setPage(exhibition);
      setTitle(
        exhibition.title.trim() || DEFAULT_FOUNDATION_EXHIBITION_TITLE,
      );
      setSubtitle(
        exhibition.subtitle.trim() || DEFAULT_FOUNDATION_EXHIBITION_SUBTITLE,
      );
      setIntroText(
        exhibition.intro_text.trim() || DEFAULT_FOUNDATION_EXHIBITION_INTRO,
      );
      setBodyText(
        exhibition.body_text.trim() || DEFAULT_FOUNDATION_EXHIBITION_BODY,
      );
      setLogoDisplayName(exhibition.logo_display_name ?? '');
      setLogoHeading(exhibition.logo_heading ?? '');
      setLogoDescription(exhibition.logo_description ?? '');
    } catch (error) {
      setLoadError(
        getErrorMessage(error, 'Could not load Foundation Exhibition.'),
      );
    } finally {
      setIsLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  const logoStoragePath = page?.logo_storage_path ?? null;

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    async function loadSavedLogo(): Promise<void> {
      setSavedLogoUrl(null);
      setAssetLoadError(null);

      if (!canManage || !logoStoragePath) return;

      try {
        const blob = await downloadFoundationPageAsset(
          logoStoragePath,
          'admin',
        );

        if (!active) return;

        objectUrl = URL.createObjectURL(blob);
        setSavedLogoUrl(objectUrl);
      } catch (error) {
        if (!active) return;

        setAssetLoadError(
          `LOGO 2 preview: ${getErrorMessage(
            error,
            'Could not load the saved image.',
          )}`,
        );
      }
    }

    void loadSavedLogo();

    return () => {
      active = false;

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [canManage, logoStoragePath]);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(logoFile);
    setLogoPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  function selectLogo(event: ChangeEvent<HTMLInputElement>): void {
    setLogoFile(event.currentTarget.files?.[0] ?? null);
    event.currentTarget.value = '';
    setActionError(null);
    setNotice(null);
  }

  const hasPendingTextChanges = Boolean(
    page
      && (
        title.trim() !== page.title.trim()
        || subtitle.trim() !== page.subtitle.trim()
        || introText.trim() !== page.intro_text.trim()
        || bodyText.trim() !== page.body_text.trim()
        || logoDisplayName.trim() !== (page.logo_display_name ?? '').trim()
        || logoHeading.trim() !== (page.logo_heading ?? '').trim()
        || logoDescription.trim() !== (page.logo_description ?? '').trim()
      ),
  );

  const hasPendingChanges = Boolean(logoFile) || hasPendingTextChanges;

  const hasSavedLogo = Boolean(page?.logo_storage_path);

  const hasSavedRequiredText = Boolean(
    page?.title.trim()
    && page?.subtitle.trim()
    && page?.intro_text.trim()
    && page?.body_text.trim(),
  );

  const canPublish = Boolean(
    hasSavedLogo
    && hasSavedRequiredText,
  );
  const isBusy = isSaving || isChangingStatus;

  async function saveChanges(): Promise<void> {
    if (!canManage || !page || isBusy) return;

    const nextTitle = title.trim();
    const nextSubtitle = subtitle.trim();
    const nextIntroText = introText.trim();
    const nextBodyText = bodyText.trim();
    const nextLogoDisplayName = logoDisplayName.trim();
    const nextLogoHeading = logoHeading.trim();
    const nextLogoDescription = logoDescription.trim();
    if (!nextTitle) {
      setActionError('Please provide a Foundation Exhibition title.');
      return;
    }

    if (!nextSubtitle) {
      setActionError('Please provide a Foundation Exhibition subtitle.');
      return;
    }

    if (!nextIntroText) {
      setActionError('Please provide a Foundation Exhibition introduction.');
      return;
    }

    if (!nextBodyText) {
      setActionError('Please provide the Foundation Exhibition narrative.');
      return;
    }

    if (!hasPendingChanges) return;

    setIsSaving(true);
    setActionError(null);
    setNotice(null);

    const uploadedPaths: string[] = [];

    try {
      let nextLogoPath = page.logo_storage_path;

      if (logoFile) {
        nextLogoPath = await uploadFoundationPageAsset(
          'EXHIBITION_LOGO',
          logoFile,
        );

        uploadedPaths.push(nextLogoPath);
      }

      const updated = await updateFoundationExhibition({
        title: nextTitle,
        subtitle: nextSubtitle,
        introText: nextIntroText,
        bodyText: nextBodyText,
        logoStoragePath: nextLogoPath,
        logoDisplayName: nextLogoDisplayName,
        logoHeading: nextLogoHeading,
        logoDescription: nextLogoDescription,
      });

      setPage(updated);
      setTitle(updated.title.trim() || DEFAULT_FOUNDATION_EXHIBITION_TITLE);
      setSubtitle(
        updated.subtitle.trim() || DEFAULT_FOUNDATION_EXHIBITION_SUBTITLE,
      );
      setIntroText(
        updated.intro_text.trim() || DEFAULT_FOUNDATION_EXHIBITION_INTRO,
      );
      setBodyText(
        updated.body_text.trim() || DEFAULT_FOUNDATION_EXHIBITION_BODY,
      );
      setLogoDisplayName(updated.logo_display_name ?? '');
      setLogoHeading(updated.logo_heading ?? '');
      setLogoDescription(updated.logo_description ?? '');
      setLogoFile(null);

      setNotice('Foundation Exhibition changes were saved successfully.');
    } catch (error) {
      const recoveryNote = uploadedPaths.length
        ? ` Newly uploaded immutable asset path(s) may not yet be connected to the page: ${uploadedPaths.join(', ')}. Preserve them for inspection before retrying.`
        : '';

      setActionError(
        getErrorMessage(
          error,
          'Could not save Foundation Exhibition changes.',
        ) + recoveryNote,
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

    if (nextStatus === 'PUBLISHED' && !canPublish) {
      setActionError(
        'Save LOGO 2, Page Title, Page Subtitle, Introduction Heading, and Historical Narrative before publishing.',
      );
      return;
    }

    setIsChangingStatus(true);
    setActionError(null);
    setNotice(null);

    try {
      const updated = await transitionFoundationPageStatus(
        'EXHIBITION',
        page.publication_status,
        nextStatus,
      );

      setPage(updated);
      setNotice(
        nextStatus === 'PUBLISHED'
          ? 'Foundation Exhibition was published successfully.'
          : 'Foundation Exhibition was returned to Draft.',
      );
    } catch (error) {
      setActionError(
        getErrorMessage(
          error,
          'Could not change Foundation Exhibition publication status.',
        ),
      );
    } finally {
      setIsChangingStatus(false);
    }
  }

  if (!canManage) {
    return (
      <section
        className="admin-milestones-teaser admin-foundation-exhibition"
        role="alert"
      >
        <p>Authorized Admin #1 or Admin #2 access is required.</p>
      </section>
    );
  }

  return (
    <section
      className="admin-milestones-teaser admin-foundation-exhibition"
      aria-labelledby="admin-foundation-exhibition-title"
    >
      <div className="admin-milestones-teaser-heading">
        <div>
          <p className="directory-kicker">Exhibition Page Content</p>
          <h3
            id="admin-foundation-exhibition-title"
            className="admin-management-title"
          >
            Exhibition Page Management
          </h3>
          <p className="directory-note">
            Manage the dedicated exhibition page, its historical narrative,
            and official LOGO 2. The Homepage Teaser and historical timeline
            remain independent.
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
          <LoaderCircle
            className="admin-milestones-teaser-spinner"
            size={19}
          />
          Loading Foundation Exhibition...
        </div>
      ) : loadError ? (
        <div
          className="admin-milestones-teaser-feedback admin-milestones-teaser-feedback-error"
          role="alert"
        >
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
                htmlFor="admin-foundation-exhibition-page-title"
              >
                Page Title
              </label>
              <input
                id="admin-foundation-exhibition-page-title"
                type="text"
                className="directory-input"
                value={title}
                maxLength={180}
                onChange={(event) => {
                  setTitle(event.currentTarget.value);
                  setActionError(null);
                  setNotice(null);
                }}
                disabled={isBusy}
                required
              />
              <p className="admin-milestones-teaser-field-hint">
                Main heading displayed at the top of the Foundation page.
              </p>
            </div>

            <div className="admin-milestones-teaser-field">
              <label
                className="admin-milestones-teaser-field-label"
                htmlFor="admin-foundation-exhibition-subtitle"
              >
                Page Subtitle
              </label>
              <input
                id="admin-foundation-exhibition-subtitle"
                type="text"
                className="directory-input"
                value={subtitle}
                maxLength={500}
                onChange={(event) => {
                  setSubtitle(event.currentTarget.value);
                  setActionError(null);
                  setNotice(null);
                }}
                disabled={isBusy}
                required
              />
              <p className="admin-milestones-teaser-field-hint">
                Short introductory statement beneath the main heading.
              </p>
            </div>

            <div className="admin-milestones-teaser-field admin-milestones-teaser-field-wide">
              <label
                className="admin-milestones-teaser-field-label"
                htmlFor="admin-foundation-exhibition-introduction"
              >
                Introduction Heading
              </label>
              <textarea
                id="admin-foundation-exhibition-introduction"
                className="admin-foundation-textarea"
                rows={3}
                value={introText}
                onChange={(event) => {
                  setIntroText(event.currentTarget.value);
                  setActionError(null);
                  setNotice(null);
                }}
                disabled={isBusy}
                required
              />
              <p className="admin-milestones-teaser-field-hint">
                The heading introducing the Foundation historical narrative.
              </p>
            </div>

            <div className="admin-milestones-teaser-field admin-milestones-teaser-field-wide">
              <label
                className="admin-milestones-teaser-field-label"
                htmlFor="admin-foundation-exhibition-narrative"
              >
                Historical Narrative
              </label>
              <textarea
                id="admin-foundation-exhibition-narrative"
                className="admin-foundation-textarea"
                rows={14}
                value={bodyText}
                onChange={(event) => {
                  setBodyText(event.currentTarget.value);
                  setActionError(null);
                  setNotice(null);
                }}
                disabled={isBusy}
                required
                aria-describedby="admin-foundation-exhibition-narrative-hint"
              />
              <p
                id="admin-foundation-exhibition-narrative-hint"
                className="admin-milestones-teaser-field-hint"
              >
                The original five paragraphs are prefilled. Separate
                paragraphs with a blank line.
              </p>
            </div>
          </div>

          <div className="admin-milestones-teaser-asset-grid">
            <article className="admin-milestones-teaser-asset-card">
              <div className="admin-milestones-teaser-preview">
                <img
                  src={
                    logoPreviewUrl
                    ?? savedLogoUrl
                    ?? foundationLogo2
                  }
                  alt="Foundation Exhibition LOGO 2 preview"
                />
              </div>

              <div className="admin-milestones-teaser-asset-copy">
                <h4>LOGO 2</h4>
                <p>
                  Official identity displayed on the dedicated
                  Exhibition page.
                </p>

                <label
                  className="admin-milestones-teaser-file-label"
                  htmlFor="admin-foundation-exhibition-logo"
                >
                  <Upload size={14} aria-hidden="true" />
                  Choose logo
                  <input
                    id="admin-foundation-exhibition-logo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    onChange={selectLogo}
                    disabled={isBusy}
                  />
                </label>

                <p className="admin-milestones-teaser-file-name">
                  {logoFile?.name ?? (
                    page.logo_storage_path
                      ? 'Current saved LOGO 2'
                      : 'Default page image — upload to save'
                  )}
                </p>
              </div>
            </article>
          </div>

          <div className="admin-milestones-teaser-content-grid">
            <div className="admin-milestones-teaser-field">
              <label
                className="admin-milestones-teaser-field-label"
                htmlFor="admin-foundation-exhibition-logo-display-name"
              >
                Display Name
              </label>
              <input
                id="admin-foundation-exhibition-logo-display-name"
                type="text"
                className="directory-input"
                value={logoDisplayName}
                maxLength={180}
                onChange={(event) => {
                  setLogoDisplayName(event.currentTarget.value);
                  setActionError(null);
                  setNotice(null);
                }}
                disabled={isBusy}
                aria-describedby="admin-foundation-exhibition-logo-display-name-hint"
              />
              <p
                id="admin-foundation-exhibition-logo-display-name-hint"
                className="admin-milestones-teaser-field-hint"
              >
                Optional text displayed above the LOGO 2 heading.
              </p>
            </div>
            <div className="admin-milestones-teaser-field">
              <label
                className="admin-milestones-teaser-field-label"
                htmlFor="admin-foundation-exhibition-logo-heading"
              >
                Heading
              </label>
              <input
                id="admin-foundation-exhibition-logo-heading"
                type="text"
                className="directory-input"
                value={logoHeading}
                maxLength={180}
                onChange={(event) => {
                  setLogoHeading(event.currentTarget.value);
                  setActionError(null);
                  setNotice(null);
                }}
                disabled={isBusy}
                aria-describedby="admin-foundation-exhibition-logo-heading-hint"
              />
              <p
                id="admin-foundation-exhibition-logo-heading-hint"
                className="admin-milestones-teaser-field-hint"
              >
                Optional heading displayed beneath the LOGO 2 image.
              </p>
            </div>
            <div className="admin-milestones-teaser-field admin-milestones-teaser-field-wide">
              <label
                className="admin-milestones-teaser-field-label"
                htmlFor="admin-foundation-exhibition-logo-description"
              >
                Description
              </label>
              <textarea
                id="admin-foundation-exhibition-logo-description"
                className="admin-foundation-textarea"
                rows={3}
                value={logoDescription}
                maxLength={500}
                onChange={(event) => {
                  setLogoDescription(event.currentTarget.value);
                  setActionError(null);
                  setNotice(null);
                }}
                disabled={isBusy}
                aria-describedby="admin-foundation-exhibition-logo-description-hint"
              />
              <p
                id="admin-foundation-exhibition-logo-description-hint"
                className="admin-milestones-teaser-field-hint"
              >
                Optional supporting text. Leave blank to hide this caption.
              </p>
            </div>
          </div>

          <div className="admin-milestones-teaser-note">
            Accepted formats: JPEG, PNG and WebP. New uploads use unique
            immutable Storage paths; existing files are not overwritten.
          </div>

          {page.publication_status === 'DRAFT' && !canPublish && (
            <p className="admin-milestones-teaser-guidance">
              Draft saving is available. To enable publication, save LOGO 2
              and complete the Page Title, Page Subtitle, Introduction
              Heading, and Historical Narrative. The three LOGO 2 caption
              fields are optional.
            </p>
          )}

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
                <LoaderCircle
                  className="admin-milestones-teaser-spinner"
                  size={15}
                />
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
                disabled={
                  isBusy
                  || hasPendingChanges
                  || !canPublish
                }
                title={
                  canPublish
                    ? 'Publish the Foundation Exhibition'
                    : 'Save the required Exhibition content and LOGO 2 before publishing'
                }
              >
                Publish Exhibition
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
        </>
      ) : (
        <div
          className="admin-milestones-teaser-feedback admin-milestones-teaser-feedback-error"
          role="alert"
        >
          Foundation Exhibition data is unavailable.
        </div>
      )}
    </section>
  );
}

export default AdminFoundationExhibitionManagementSection;