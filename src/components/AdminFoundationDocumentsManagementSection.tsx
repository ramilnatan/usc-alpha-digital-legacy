import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FileText,
  History,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';

import {
  FOUNDATION_DOCUMENT_SEED_DEFINITIONS,
  FOUNDATION_PUBLICATION_STATUSES,
  type FoundationDocumentRecord,
  type FoundationDocumentVersionRecord,
  type FoundationPublicationStatus,
} from '@/data/foundation';

import {
  createOtherFoundationDocument,
  getAdminFoundationWorkspace,
  transitionFoundationDocumentStatus,
  updateFoundationDocument,
  type AdminFoundationWorkspace,
} from '@/lib/foundationManagement';

import {
  FoundationDocumentReaderGenerationError,
  FoundationDocumentVersionCreationError,
  FoundationDocumentVersionPromotionError,
  generateFoundationDocumentReader,
  type FoundationDocumentReaderGenerationProgress,
} from '@/lib/foundationDocumentReaderGeneration';

import type { AdminRole } from '@/hooks/useAdminAuth';
import {
  FoundationDocumentReaderPreflightError,
  runFoundationDocumentReaderPreflight,
  type FoundationDocumentReaderPreflightResult,
  type FoundationDocumentReaderPreflightStage,
} from '@/lib/foundationDocumentReaderPreflight';

interface AdminFoundationDocumentsManagementSectionProps {
  role: AdminRole | null;
}

type DocumentFilter = 'ALL' | FoundationPublicationStatus;

const DSWD_COR_LTO_PREFLIGHT_DOCUMENT_ID =
  '4ed866bd-c0b8-457d-b94f-70d3ce44b841';

const DSWD_COR_LTO_PREFLIGHT_VERSION_ID =
  '7ab74048-ad99-4bda-b444-937788386556';

type FoundationDocumentReaderPreflightPanelState =
  | {
      documentId: string;
      status: 'running';
      stage: FoundationDocumentReaderPreflightStage;
    }
  | {
      documentId: string;
      status: 'success';
      stage: 'complete';
      result: FoundationDocumentReaderPreflightResult;
    }
  | {
      documentId: string;
      status: 'error';
      stage: FoundationDocumentReaderPreflightStage;
      message: string;
    };

type DocumentFormValues = {
  documentKey: string;
  title: string;
  description: string;
  displayOrder: string;
};

const EMPTY_FORM: DocumentFormValues = {
  documentKey: '',
  title: '',
  description: '',
  displayOrder: '',
};

const STATUS_LABELS: Record<FoundationPublicationStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};

const FILTER_OPTIONS: DocumentFilter[] = [
  'ALL',
  ...FOUNDATION_PUBLICATION_STATUSES,
];

const DOCUMENT_KIND_LABELS: Record<string, string> = {
  SEC_REGISTRATION: 'SEC Registration',
  DSWD_COR_LTO: 'DSWD COR / LTO',
  DSWD_PUBLIC_SOLICITATION_PERMIT: 'DSWD Public Solicitation Permit',
  OPERATIONS_MANUAL_COVER: 'Operations Manual · Cover Page Only',
  OTHER: 'Additional Document',
};

const SOURCE_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp';

function formatDate(value: string | null | undefined): string {
  if (!value) return 'Not available';

  const timestamp = Date.parse(value);

  if (!Number.isFinite(timestamp)) return 'Invalid date';

  return new Date(timestamp).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatBytes(value: number): string {
  if (!Number.isFinite(value) || value < 0) return 'Unknown size';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim()
    ? error.message.trim()
    : fallback;
}

function isSeededDocument(document: FoundationDocumentRecord): boolean {
  return FOUNDATION_DOCUMENT_SEED_DEFINITIONS.some(
    (seed) => seed.documentKey === document.document_key,
  );
}

function nextVersionNumber(
  versions: FoundationDocumentVersionRecord[],
  documentId: string,
): number {
  return versions.reduce((maximum, version) => (
    version.document_id.toLowerCase() === documentId.toLowerCase()
      ? Math.max(maximum, version.version_number)
      : maximum
  ), 0) + 1;
}

function AdminFoundationDocumentsManagementSection({
  role,
}: AdminFoundationDocumentsManagementSectionProps) {
  const canManage = role === 'ADMIN_1' || role === 'ADMIN_2';

  const [workspace, setWorkspace] = useState<AdminFoundationWorkspace | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<DocumentFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingDocumentId, setEditingDocumentId] = useState<string | null>(null);
  const [form, setForm] = useState<DocumentFormValues>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [busyDocumentId, setBusyDocumentId] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<Record<string, File | undefined>>({});
  const [generationProgress, setGenerationProgress] =
    useState<FoundationDocumentReaderGenerationProgress | null>(null);
  const [generationError, setGenerationError] = useState<Error | null>(null);
  const [preflightPanel, setPreflightPanel] = useState<FoundationDocumentReaderPreflightPanelState | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const refreshWorkspace = useCallback(async (): Promise<void> => {
    if (!canManage) return;

    setIsLoading(true);
    setLoadError(null);

    try {
      const nextWorkspace = await getAdminFoundationWorkspace();
      setWorkspace(nextWorkspace);
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Could not load documents.'));
    } finally {
      setIsLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  const documents = workspace?.documents ?? [];
  const versions = workspace?.versions ?? [];

  const counts = useMemo<Record<DocumentFilter, number>>(() => ({
    ALL: documents.length,
    DRAFT: documents.filter((item) => item.publication_status === 'DRAFT').length,
    PUBLISHED: documents.filter((item) => item.publication_status === 'PUBLISHED').length,
    ARCHIVED: documents.filter((item) => item.publication_status === 'ARCHIVED').length,
  }), [documents]);

  const filteredDocuments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return documents.filter((document) => {
      const matchesStatus = filter === 'ALL'
        || document.publication_status === filter;
      const matchesSearch = !query
        || document.title.toLowerCase().includes(query)
        || document.description.toLowerCase().includes(query)
        || document.document_key.toLowerCase().includes(query)
        || document.document_kind.toLowerCase().includes(query);

      return matchesStatus && matchesSearch;
    });
  }, [documents, filter, searchQuery]);

  function updateField<K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ): void {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openCreateForm(): void {
    setEditingDocumentId(null);
    setForm({
      ...EMPTY_FORM,
      displayOrder: String((workspace?.documents.length ?? 0) + 1),
    });
    setFormError(null);
    setActionError(null);
    setNotice(null);
    setIsEditorOpen(true);
  }

  function openEditForm(document: FoundationDocumentRecord): void {
    setEditingDocumentId(document.id);
    setForm({
      documentKey: document.document_key,
      title: document.title,
      description: document.description,
      displayOrder: String(document.display_order),
    });
    setFormError(null);
    setActionError(null);
    setNotice(null);
    setIsEditorOpen(true);
  }

  function closeEditor(): void {
    if (isSaving) return;
    setIsEditorOpen(false);
    setEditingDocumentId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  }

  function validateForm(): {
    documentKey: string;
    title: string;
    description: string;
    displayOrder: number;
  } {
    const documentKey = form.documentKey.trim().toUpperCase();
    const title = form.title.trim();
    const description = form.description.trim();
    const displayOrderText = form.displayOrder.trim();

    if (!editingDocumentId && !/^[A-Z0-9_]{2,64}$/.test(documentKey)) {
      throw new Error('Use 2–64 uppercase letters, numbers, or underscores for the document key.');
    }

    if (!title) throw new Error('Please enter a document title.');
    if (title.length > 255) throw new Error('The document title must not exceed 255 characters.');
    if (description.length > 10000) throw new Error('The description is too long.');
    if (!/^\d+$/.test(displayOrderText)) throw new Error('Enter a valid display order.');

    const displayOrder = Number(displayOrderText);

    if (!Number.isSafeInteger(displayOrder) || displayOrder < 0 || displayOrder > 32767) {
      throw new Error('Display order must be between 0 and 32767.');
    }

    return { documentKey, title, description, displayOrder };
  }

  async function saveDocument(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!canManage || isSaving || busyDocumentId) return;

    setFormError(null);
    setActionError(null);
    setNotice(null);

    let payload: ReturnType<typeof validateForm>;

    try {
      payload = validateForm();
    } catch (error) {
      setFormError(getErrorMessage(error, 'Please review the document details.'));
      return;
    }

    setIsSaving(true);

    try {
      if (editingDocumentId) {
        await updateFoundationDocument({
          documentId: editingDocumentId,
          title: payload.title,
          description: payload.description,
          displayOrder: payload.displayOrder,
        });
        setNotice('Foundation document details updated.');
      } else {
        await createOtherFoundationDocument({
          documentKey: payload.documentKey,
          title: payload.title,
          description: payload.description,
          displayOrder: payload.displayOrder,
        });
        setNotice('Additional Foundation document created as Draft.');
      }

      setIsEditorOpen(false);
      setEditingDocumentId(null);
      setForm(EMPTY_FORM);
      await refreshWorkspace();
    } catch (error) {
      setFormError(getErrorMessage(error, 'The document could not be saved.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function changePublicationStatus(
    document: FoundationDocumentRecord,
    nextStatus: FoundationPublicationStatus,
  ): Promise<void> {
    if (!canManage || isSaving || busyDocumentId) return;

    if (
      nextStatus === 'PUBLISHED'
      && !document.current_version_id
    ) {
      setActionError('Generate and verify a reader version before publishing this document.');
      return;
    }

    if (
      nextStatus === 'ARCHIVED'
      && !window.confirm(`Archive "${document.title}"? It will be hidden from the public reader.`)
    ) {
      return;
    }

    setBusyDocumentId(document.id);
    setActionError(null);
    setNotice(null);

    try {
      await transitionFoundationDocumentStatus(
        document.id,
        document.publication_status,
        nextStatus,
      );
      await refreshWorkspace();

      setNotice(
        nextStatus === 'PUBLISHED'
          ? `"${document.title}" is now published.`
          : nextStatus === 'ARCHIVED'
            ? `"${document.title}" has been archived.`
            : document.publication_status === 'ARCHIVED'
              ? `"${document.title}" has been restored as Draft. Publish it separately when ready.`
              : `"${document.title}" has been returned to Draft and is no longer public.`,
      );
    } catch (error) {
      setActionError(getErrorMessage(error, 'The document status could not be changed.'));
      await refreshWorkspace();
    } finally {
      setBusyDocumentId(null);
    }
  }

  async function generateReader(document: FoundationDocumentRecord): Promise<void> {
    const sourceFile = selectedFiles[document.id];

    if (!sourceFile || !canManage || busyDocumentId || isSaving) return;

    setBusyDocumentId(document.id);
    setGenerationProgress({
      stage: 'validating',
      message: 'Preparing the immutable reader generation...',
      currentPage: 0,
      totalPages: 0,
      percentage: 0,
    });
    setGenerationError(null);
    setActionError(null);
    setNotice(null);

    try {
      const versionNumber = nextVersionNumber(versions, document.id);
      const result = await generateFoundationDocumentReader({
        document,
        sourceFile,
        versionNumber,
        onProgress: setGenerationProgress,
      });

      setNotice(
        `${document.title}: version ${result.versionNumber} generated and promoted successfully (${result.totalPages} reader page${result.totalPages === 1 ? '' : 's'}).`,
      );
      setSelectedFiles((current) => {
        const next = { ...current };
        delete next[document.id];
        return next;
      });
      const input = fileInputRefs.current[document.id];
      if (input) input.value = '';
      setGenerationProgress(null);
      await refreshWorkspace();
    } catch (error) {
      const normalizedError = error instanceof Error
        ? error
        : new Error('Document reader generation failed.');

      setGenerationError(normalizedError);
      setGenerationProgress(null);
      await refreshWorkspace();
    } finally {
      setBusyDocumentId(null);
    }
  }

  async function runReaderPreflight(document: FoundationDocumentRecord): Promise<void> {
    if (
      !canManage
      || document.id.toLowerCase() !== DSWD_COR_LTO_PREFLIGHT_DOCUMENT_ID
      || busyDocumentId
      || isSaving
    ) {
      return;
    }

    setBusyDocumentId(document.id);
    setActionError(null);
    setNotice(null);

    setPreflightPanel({
      documentId: document.id,
      status: 'running',
      stage: 'downloading-original',
    });

    try {
      const result = await runFoundationDocumentReaderPreflight({
        document,
        versionId: DSWD_COR_LTO_PREFLIGHT_VERSION_ID,
        sourceExtension: 'jpeg',
        onStage: (stage) => {
          setPreflightPanel({
            documentId: document.id,
            status: 'running',
            stage,
          });
        },
      });

      setPreflightPanel({
        documentId: document.id,
        status: 'success',
        stage: 'complete',
        result,
      });
    } catch (error) {
      const normalizedError = error instanceof Error
        ? error
        : new Error('Foundation reader preflight failed.');

      const failedStage = error instanceof FoundationDocumentReaderPreflightError
        ? error.stage
        : 'downloading-original';

      setPreflightPanel({
        documentId: document.id,
        status: 'error',
        stage: failedStage,
        message: normalizedError.message,
      });
    } finally {
      setBusyDocumentId(null);
    }
  }
  if (!canManage) {
    return (
      <div className="admin-foundation-documents">
        <div className="admin-foundation-empty" role="alert">
          <h3>Administrator access required.</h3>
          <p>Document Management is available to authorized Admin #1 and Admin #2 accounts.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-foundation-documents">
      <div className="admin-foundation-intro">
        <p className="directory-copy">
          Manage official supporting documents, immutable source versions,
          and public reading copies.
        </p>
        <p className="directory-note">
          Both authorized administrators may create, edit, upload, replace, publish, unpublish,
          archive, and restore documents. Original files remain private; only verified reader pages
          can appear publicly. Permanent deletion is not available.
        </p>
      </div>

      <div className="admin-foundation-stats">
        {FILTER_OPTIONS.map((status) => (
          <button
            key={status}
            type="button"
            className={`admin-foundation-stat ${filter === status ? 'admin-foundation-stat-active' : ''}`}
            onClick={() => setFilter(status)}
            aria-pressed={filter === status}
          >
            <span>{status === 'ALL' ? 'Total Documents' : STATUS_LABELS[status]}</span>
            <strong>{counts[status]}</strong>
          </button>
        ))}
      </div>

      <div className="admin-foundation-toolbar">
        <div>
          <p className="directory-label">Document register</p>
          <p className="directory-note">
            {documents.length} document{documents.length === 1 ? '' : 's'} · {versions.length} immutable version{versions.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="admin-foundation-toolbar-actions">
          <button
            type="button"
            className="admin-action-btn"
            onClick={() => void refreshWorkspace()}
            disabled={isLoading || busyDocumentId !== null || isSaving}
          >
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </button>
          <button
            type="button"
            className="directory-encode-btn"
            onClick={openCreateForm}
            disabled={isSaving || busyDocumentId !== null}
          >
            <Plus size={15} aria-hidden="true" /> Add OTHER Document
          </button>
        </div>
      </div>

      {loadError && (
        <div className="admin-foundation-feedback admin-foundation-feedback-error" role="alert">
          <span>{loadError}</span>
          <button
            type="button"
            className="admin-action-btn"
            onClick={() => void refreshWorkspace()}
            disabled={isLoading}
          >
            Try again
          </button>
        </div>
      )}

      {actionError && (
        <p className="admin-foundation-feedback admin-foundation-feedback-error" role="alert">
          {actionError}
        </p>
      )}

      {notice && (
        <p className="admin-foundation-feedback admin-foundation-feedback-success" role="status">
          {notice}
        </p>
      )}

      {generationError && (
        <section className="admin-foundation-recovery" role="alert" aria-labelledby="foundation-recovery-title">
          <div className="admin-foundation-recovery-heading">
            <AlertTriangle size={19} aria-hidden="true" />
            <div>
              <h3 id="foundation-recovery-title">Reader generation needs review</h3>
              <p>{generationError.message}</p>
            </div>
          </div>
          {generationError instanceof FoundationDocumentReaderGenerationError ? (
            <div className="admin-foundation-recovery-details">
              <dl>
                <div><dt>Failed stage</dt><dd>{generationError.stage}</dd></div>
                <div><dt>Document ID</dt><dd>{generationError.documentId}</dd></div>
                <div><dt>Version ID</dt><dd>{generationError.versionId}</dd></div>
                <div><dt>Generation ID</dt><dd>{generationError.generationId}</dd></div>
                <div><dt>Original path</dt><dd>{generationError.originalStoragePath ?? 'Not confirmed'}</dd></div>
                <div><dt>Manifest path</dt><dd>{generationError.manifestPath ?? 'Not confirmed'}</dd></div>
                <div><dt>Attempted page uploads</dt><dd>{generationError.attemptedPagePaths.length}</dd></div>
                <div><dt>Verified page uploads</dt><dd>{generationError.uploadedPages.length}</dd></div>
                <div><dt>Version record</dt><dd>{generationError.versionRecord?.id ?? 'Not confirmed'}</dd></div>
              </dl>
              {generationError instanceof FoundationDocumentVersionCreationError && (
                <div className="admin-foundation-recovery-specific">
                  <p>
                    Version insertion could not be confirmed. Do not submit another generation with this version ID.
                    {generationError.conflictingVersionId
                      ? ` A conflicting version record was found: ${generationError.conflictingVersionId}.`
                      : ''}
                  </p>
                  {generationError.workspaceRefreshError !== undefined && generationError.workspaceRefreshError !== null && (
                    <p>
                      Workspace refresh also failed: {getErrorMessage(generationError.workspaceRefreshError, 'Unknown refresh error.')}
                    </p>
                  )}
                </div>
              )}
              {generationError instanceof FoundationDocumentVersionPromotionError && (
                <div className="admin-foundation-recovery-specific">
                  <p>Version {generationError.version.version_number} exists. Review the current pointer before attempting promotion again.</p>
                  <dl>
                    <div><dt>Expected previous current version</dt><dd>{generationError.expectedCurrentVersionId ?? 'None'}</dd></div>
                    <div><dt>Observed current version</dt><dd>{generationError.observedCurrentVersionId ?? 'None or unavailable'}</dd></div>
                  </dl>
                  {generationError.workspaceRefreshError !== undefined && generationError.workspaceRefreshError !== null && (
                    <p>
                      Workspace refresh also failed: {getErrorMessage(generationError.workspaceRefreshError, 'Unknown refresh error.')}
                    </p>
                  )}
                </div>
              )}
              {generationError.attemptedPagePaths.length > 0 && (
                <details>
                  <summary>Show attempted page paths</summary>
                  <ul>{generationError.attemptedPagePaths.map((path) => <li key={path}>{path}</li>)}</ul>
                </details>
              )}
              {generationError.uploadedPages.length > 0 && (
                <details>
                  <summary>Show verified page records</summary>
                  <ul>
                    {generationError.uploadedPages.map((page) => (
                      <li key={page.path}>Page {page.pageNumber}: {page.path} · {formatBytes(page.sizeBytes)}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          ) : null}
          <p className="admin-foundation-recovery-note">
            Do not repeat this generation blindly. Refresh the workspace and inspect the recorded version and immutable Storage paths first.
            Existing originals, pages, and manifests are intentionally not deleted automatically.
          </p>
          <button
            type="button"
            className="admin-action-btn"
            onClick={() => void refreshWorkspace()}
            disabled={isLoading || busyDocumentId !== null}
          >
            <RefreshCw size={14} aria-hidden="true" /> Refresh workspace
          </button>
        </section>
      )}

      {isEditorOpen && (
        <form
          className="admin-foundation-form"
          onSubmit={(event) => void saveDocument(event)}
        >
          <div className="admin-foundation-form-heading">
            <div>
              <p className="directory-kicker">Document Management</p>
              <h3 className="admin-management-title">
                {editingDocumentId ? 'Edit Document Details' : 'Add an Additional Document'}
              </h3>
              <p className="directory-note">
                Additional records are created as kind OTHER and begin as Draft.
              </p>
            </div>
            <button
              type="button"
              className="admin-selected-member-close"
              onClick={closeEditor}
              disabled={isSaving}
            >
              <X size={14} aria-hidden="true" /> Close
            </button>
          </div>

          {formError && (
            <p className="admin-foundation-feedback admin-foundation-feedback-error" role="alert">
              {formError}
            </p>
          )}

          <div className="admin-foundation-form-grid">
            {!editingDocumentId && (
              <label className="directory-field">
                <span className="directory-label">Document key <span className="directory-required">*</span></span>
                <input
                  className="directory-input"
                  value={form.documentKey}
                  onChange={(event) => updateField('documentKey', event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))}
                  maxLength={64}
                  required
                  disabled={isSaving}
                  placeholder="e.g. SUPPORTING_REPORT"
                />
              </label>
            )}
            <label className="directory-field">
              <span className="directory-label">Document title <span className="directory-required">*</span></span>
              <input
                className="directory-input"
                value={form.title}
                onChange={(event) => updateField('title', event.target.value)}
                maxLength={255}
                required
                disabled={isSaving}
                placeholder="Enter the document title"
              />
            </label>
            <label className="directory-field">
              <span className="directory-label">Display order <span className="directory-required">*</span></span>
              <input
                className="directory-input"
                type="number"
                inputMode="numeric"
                min={0}
                max={32767}
                step={1}
                value={form.displayOrder}
                onChange={(event) => updateField('displayOrder', event.target.value)}
                required
                disabled={isSaving}
              />
            </label>
            <label className="directory-field admin-foundation-field-wide">
              <span className="directory-label">Description</span>
              <textarea
                className="admin-foundation-textarea"
                value={form.description}
                onChange={(event) => updateField('description', event.target.value)}
                rows={4}
                maxLength={10000}
                disabled={isSaving}
                placeholder="Describe the document and its purpose in the chapter archive."
              />
            </label>
          </div>

          <div className="admin-foundation-form-actions">
            <button
              type="button"
              className="admin-view-secondary"
              onClick={closeEditor}
              disabled={isSaving}
            >
              Cancel
            </button>
            <button type="submit" className="directory-encode-btn" disabled={isSaving}>
              {isSaving
                ? <RefreshCw size={14} className="admin-foundation-spinner" aria-hidden="true" />
                : <Save size={14} aria-hidden="true" />}
              {isSaving ? 'Saving...' : editingDocumentId ? 'Save Details' : 'Create as Draft'}
            </button>
          </div>
        </form>
      )}

      <div className="admin-foundation-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search documents"
          placeholder="Search by document title, key, kind, or description..."
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
        />
      </div>

      {isLoading && documents.length === 0 ? (
        <p className="admin-foundation-empty" role="status">Loading documents and version history...</p>
      ) : filteredDocuments.length > 0 ? (
        <div className="admin-foundation-list">
          {filteredDocuments.map((document) => {
            const documentVersions = versions
              .filter((version) => version.document_id === document.id)
              .sort((a, b) => b.version_number - a.version_number);
            const currentVersion = documentVersions.find(
              (version) => version.id === document.current_version_id,
            ) ?? null;
            const selectedFile = selectedFiles[document.id];
            const isBusy = busyDocumentId === document.id;
            const documentPreflight =
              preflightPanel?.documentId.toLowerCase() === document.id.toLowerCase()
                ? preflightPanel
                : null;

            const isPreflightBusy = documentPreflight?.status === 'running';
            const canPublish = Boolean(document.current_version_id);
            const seeded = isSeededDocument(document);
            const documentKindLabel = DOCUMENT_KIND_LABELS[document.document_kind]
              ?? document.document_kind;

            return (
              <article className="admin-foundation-document-card" key={document.id}>
                <div className="admin-foundation-document-heading">
                  <div className="admin-foundation-document-title-block">
                    <div className="admin-foundation-document-title-row">
                      <h3>{document.title}</h3>
                      <span className={`admin-foundation-status admin-foundation-status-${document.publication_status.toLowerCase()}`}>
                        {STATUS_LABELS[document.publication_status]}
                      </span>
                    </div>
                    <p className="admin-foundation-document-kind">{documentKindLabel} · {document.document_key}</p>
                    {document.description && <p className="admin-foundation-document-description">{document.description}</p>}
                  </div>
                  <div className="admin-foundation-document-badges">
                    {seeded && <span className="admin-foundation-fixed-badge"><ShieldCheck size={12} aria-hidden="true" /> Fixed identity</span>}
                    {currentVersion && <span className="admin-foundation-current-badge"><CheckCircle2 size={12} aria-hidden="true" /> Current v{currentVersion.version_number}</span>}
                  </div>
                </div>

                <div className="admin-foundation-document-meta">
                  <span><strong>{documentVersions.length}</strong> version{documentVersions.length === 1 ? '' : 's'}</span>
                  <span>Order {document.display_order}</span>
                  <span>Updated {formatDate(document.updated_at)}</span>
                  {currentVersion && <span>{currentVersion.reader_total_pages} reader page{currentVersion.reader_total_pages === 1 ? '' : 's'}</span>}
                </div>

                <div className="admin-foundation-document-actions">
                  <button
                    type="button"
                    className="admin-action-btn"
                    onClick={() => openEditForm(document)}
                    disabled={isSaving || busyDocumentId !== null}
                  >
                    <Pencil size={13} aria-hidden="true" /> Edit details
                  </button>

                  {document.publication_status === 'DRAFT' && (
                    <button
                      type="button"
                      className="admin-action-btn admin-action-btn-success"
                      onClick={() => void changePublicationStatus(document, 'PUBLISHED')}
                      disabled={!canPublish || isSaving || busyDocumentId !== null}
                      title={!canPublish ? 'Generate a reader version before publishing.' : 'Publish this document'}
                    >
                      <Upload size={13} aria-hidden="true" /> Publish
                    </button>
                  )}

                  {document.publication_status === 'PUBLISHED' && (
                    <>
                      <button
                        type="button"
                        className="admin-action-btn"
                        onClick={() => void changePublicationStatus(document, 'DRAFT')}
                        disabled={isSaving || busyDocumentId !== null}
                      >
                        Return to Draft
                      </button>
                      <button
                        type="button"
                        className="admin-action-btn"
                        onClick={() => void changePublicationStatus(document, 'ARCHIVED')}
                        disabled={isSaving || busyDocumentId !== null}
                      >
                        <Archive size={13} aria-hidden="true" /> Archive
                      </button>
                    </>
                  )}

                  {document.publication_status === 'ARCHIVED' && (
                    <button
                      type="button"
                      className="admin-action-btn admin-action-btn-success"
                      onClick={() => void changePublicationStatus(document, 'DRAFT')}
                      disabled={isSaving || busyDocumentId !== null}
                    >
                      <RotateCcw size={13} aria-hidden="true" /> Restore to Draft
                    </button>
                  )}
                </div>

                <div className="admin-foundation-generation-panel">
                  <div className="admin-foundation-generation-copy">
                    <p className="directory-label">Upload or replace original</p>
                    <p className="directory-note">
                      PDF, JPEG, PNG, or WebP · Maximum 50 MB. A replacement creates a new immutable version.
                      {document.document_kind === 'OPERATIONS_MANUAL_COVER' ? ' Only PDF page 1 or the selected cover image is used.' : ''}
                    </p>
                  </div>
                  <div className="admin-foundation-generation-controls">
                    <label className="admin-foundation-file-label">
                      <FileText size={14} aria-hidden="true" />
                      <span>{selectedFile ? 'Change selected file' : 'Choose original file'}</span>
                      <input
                        key={`${document.id}-${selectedFile ? 'selected' : 'empty'}`}
                        ref={(element) => { fileInputRefs.current[document.id] = element; }}
                        type="file"
                        accept={SOURCE_ACCEPT}
                        disabled={busyDocumentId !== null || isSaving}
                        onChange={(event) => {
                          const file = event.currentTarget.files?.[0];
                          if (file) {
                            setSelectedFiles((current) => ({ ...current, [document.id]: file }));
                            setGenerationError(null);
                            setActionError(null);
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="directory-encode-btn"
                      onClick={() => void generateReader(document)}
                      disabled={!selectedFile || busyDocumentId !== null || isSaving}
                      aria-busy={isBusy}
                    >
                      {isBusy
                        ? <RefreshCw size={14} className="admin-foundation-spinner" aria-hidden="true" />
                        : <Upload size={14} aria-hidden="true" />}
                      {isBusy ? 'Generating...' : currentVersion ? 'Generate Replacement Version' : 'Generate Reader Version'}
                    </button>
                    {document.id.toLowerCase() === DSWD_COR_LTO_PREFLIGHT_DOCUMENT_ID && (
                      <button
                        type="button"
                        className="admin-action-btn"
                        onClick={() => void runReaderPreflight(document)}
                        disabled={busyDocumentId !== null || isSaving}
                        aria-busy={isPreflightBusy}
                      >
                        {isPreflightBusy
                          ? <RefreshCw size={14} className="admin-foundation-spinner" aria-hidden="true" />
                          : <ShieldCheck size={14} aria-hidden="true" />}
                        {isPreflightBusy ? 'Testing Reader...' : 'Run Reader Preflight'}
                      </button>
                    )}
                  </div>

                  {documentPreflight && (
                    <div
                      className={`admin-foundation-feedback${documentPreflight.status === 'error' ? ' admin-foundation-feedback-error' : ''}`}
                      role={documentPreflight.status === 'error' ? 'alert' : 'status'}
                    >
                      <strong>
                        Reader preflight: {documentPreflight.stage.replace(/-/g, ' ')}
                        {' · '}{documentPreflight.status}
                      </strong>

                      {documentPreflight.status === 'running' && (
                        <p>
                          Testing the existing private original. No Storage uploads or database writes are being performed.
                        </p>
                      )}

                      {documentPreflight.status === 'error' && (
                        <p>{documentPreflight.message}</p>
                      )}

                      {documentPreflight.status === 'success' && (
                        <>
                          <p>
                            Original decoded and all {documentPreflight.result.totalPages} reader page(s)
                            passed rendering and validation.
                          </p>
                          <ul>
                            {documentPreflight.result.pages.map((page) => (
                              <li key={page.pageNumber}>
                                Page {page.pageNumber}: {page.width} × {page.height} ·
                                {` ${formatBytes(page.sizeBytes)} · ${page.mimeType}`}
                              </li>
                            ))}
                          </ul>
                        </>
                      )}

                      <p>
                        Diagnostic only: no reader pages were uploaded and no database records were created.
                      </p>
                    </div>
                  )}

                  {selectedFile && (
                    <p className="admin-foundation-selected-file">
                      Selected: <strong>{selectedFile.name}</strong> · {formatBytes(selectedFile.size)}
                    </p>
                  )}
                  {isBusy && generationProgress && (
                    <div className="admin-foundation-progress" role="status" aria-live="polite">
                      <div className="admin-foundation-progress-heading">
                        <span>{generationProgress.message}</span>
                        {generationProgress.totalPages > 0 && (
                          <strong>{generationProgress.currentPage}/{generationProgress.totalPages}</strong>
                        )}
                      </div>
                      <div className="admin-foundation-progress-track">
                        <span style={{ width: `${Math.max(0, Math.min(100, generationProgress.percentage))}%` }} />
                      </div>
                      <small>{generationProgress.stage.replace(/-/g, ' ')}</small>
                    </div>
                  )}
                </div>

                {documentVersions.length > 0 && (
                  <details className="admin-foundation-version-history">
                    <summary>
                      <History size={15} aria-hidden="true" /> Version history ({documentVersions.length})
                    </summary>
                    <div className="admin-foundation-version-list">
                      {documentVersions.map((version) => {
                        const isCurrent = version.id === document.current_version_id;
                        return (
                          <div className="admin-foundation-version-row" key={version.id}>
                            <div>
                              <strong>Version {version.version_number}</strong>
                              {isCurrent && <span className="admin-foundation-current-label">Current</span>}
                              <p>{version.source_file_name} · {formatBytes(version.source_size_bytes)}</p>
                              <small>Generated {formatDate(version.reader_generated_at)} · {version.reader_total_pages} reader page{version.reader_total_pages === 1 ? '' : 's'}</small>
                            </div>
                            <span title={version.reader_generation_id}>ID {version.id.slice(0, 8)}…</span>
                          </div>
                        );
                      })}
                    </div>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="admin-foundation-empty">
          <CheckCircle2 size={27} strokeWidth={1.5} aria-hidden="true" />
          <h3>{searchQuery.trim() ? 'No matching documents.' : 'The document register is ready.'}</h3>
          <p>
            {searchQuery.trim()
              ? 'Try another document title, key, or description.'
              : 'The four reserved document identities are maintained separately. Additional records can be created as OTHER.'}
          </p>
          {!searchQuery.trim() && (
            <button type="button" className="directory-encode-btn" onClick={openCreateForm}>
              <Plus size={14} aria-hidden="true" /> Add OTHER Document
            </button>
          )}
        </div>
      )}

      <div className="admin-foundation-footer-note">
        <ShieldCheck size={15} aria-hidden="true" />
        Original PDFs and images remain in private Storage. Public access is limited to the verified reader manifest and page images for published documents.
      </div>
    </div>
  );
}

export default AdminFoundationDocumentsManagementSection;
