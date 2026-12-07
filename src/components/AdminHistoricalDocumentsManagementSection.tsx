import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  CheckCircle2,
  Eye,
  FileText,
  History,
  LockKeyhole,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

import {
  HISTORICAL_DOCUMENT_SERIES,
  type HistoricalDocument,
  type HistoricalDocumentPublicationStatus,
  type HistoricalDocumentSeriesKey,
} from '@/data/historicalDocuments';

import type { AdminRole } from '@/hooks/useAdminAuth';

import {
  approveArchivedHistoricalDocumentPublicAccess,
  archiveHistoricalDocumentVersion,
  createHistoricalDocumentDraft,
  createHistoricalDocumentSeries,
  deleteHistoricalDocumentDraft,
  getAdminHistoricalDocumentWorkspace,
  publishHistoricalDocumentVersion,
  updateHistoricalDocumentDraft,
  withdrawArchivedHistoricalDocumentPublicAccess,
  type AdminHistoricalDocumentWorkspace,
} from '@/lib/historicalDocumentManagement';

import {
  generateHistoricalDocumentReaderCopy,
  type HistoricalDocumentReaderGenerationProgress,
} from '@/lib/historicalDocumentReaderGeneration';

import {
  createHistoricalDocumentPdfPath,
  getHistoricalDocumentSignedUrl,
  uploadHistoricalDocumentPdf,
} from '@/lib/historicalDocumentStorage';

interface AdminHistoricalDocumentsManagementSectionProps {
  role: AdminRole | null;
}

type LifecycleAction =
  | 'publish'
  | 'archive'
  | 'approve'
  | 'withdraw'
  | 'delete';

interface PendingLifecycleAction {
  kind: LifecycleAction;
  document: HistoricalDocument;
}

interface DraftFormValues {
  title: string;
  revisionDate: string;
  publicChangeSummary: string;
  changeReason: string;
  sourceReference: string;
}

const EMPTY_WORKSPACE: AdminHistoricalDocumentWorkspace = {
  series: [],
  documents: [],
  metadata: [],
  audit: [],
};

const EMPTY_FORM: DraftFormValues = {
  title: '',
  revisionDate: '',
  publicChangeSummary: '',
  changeReason: '',
  sourceReference: '',
};

const STATUS_LABELS: Record<HistoricalDocumentPublicationStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
  ARCHIVED_PUBLIC: 'Archived · Publicly accessible',
};

const ACTION_TITLES: Record<LifecycleAction, string> = {
  publish: 'Publish Historical Document',
  archive: 'Archive Historical Document',
  approve: 'Approve Archived Public Access',
  withdraw: 'Withdraw Archived Public Access',
  delete: 'Delete Historical Document Draft',
};

const ACTION_PROMPTS: Record<LifecycleAction, string> = {
  publish: 'Explain why this document version is being published.',
  archive: 'Explain why this published version is being archived.',
  approve: 'Explain why this archived version is approved for public access.',
  withdraw: 'Explain why public access is being withdrawn.',
  delete: 'Explain why this draft record is being deleted.',
};

const ACTION_SUCCESS_MESSAGES: Record<LifecycleAction, string> = {
  publish: 'Historical Document version published successfully.',
  archive: 'Historical Document version archived successfully.',
  approve: 'Archived document public access approved.',
  withdraw: 'Archived document public access withdrawn.',
  delete: 'Historical Document draft record deleted.',
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected Historical Documents error occurred.';
}

function formatHistoryDate(value: string | null): string {
  if (!value) return 'Not recorded';

  const date = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatAuditDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return `${date.toLocaleString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Manila',
  })} PHT`;
}

function AdminHistoricalDocumentsManagementSection({
  role,
}: AdminHistoricalDocumentsManagementSectionProps) {
  const isAdmin1 = role === 'ADMIN_1';
  const canView = role === 'ADMIN_1' || role === 'ADMIN_2';

  const [workspace, setWorkspace] = useState<AdminHistoricalDocumentWorkspace>(
    EMPTY_WORKSPACE,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingDocument, setEditingDocument] =
    useState<HistoricalDocument | null>(null);
  const [formSeriesKey, setFormSeriesKey] =
    useState<HistoricalDocumentSeriesKey>('usc-alpha-history');
  const [form, setForm] = useState<DraftFormValues>(EMPTY_FORM);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [busySeriesKey, setBusySeriesKey] =
    useState<HistoricalDocumentSeriesKey | null>(null);
  const [busyDocumentId, setBusyDocumentId] = useState<string | null>(null);

  const [pendingAction, setPendingAction] =
    useState<PendingLifecycleAction | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const readerGenerationAbortControllerRef = useRef<AbortController | null>(null);
  const readerGenerationStageRef = useRef<HistoricalDocumentReaderGenerationProgress['stage'] | null>(null);
  const [readerGenerationDocumentId, setReaderGenerationDocumentId] =
    useState<string | null>(null);
  const [readerGenerationProgress, setReaderGenerationProgress] =
    useState<HistoricalDocumentReaderGenerationProgress | null>(null);

  const seriesByKey = useMemo(
    () => new Map(workspace.series.map((series) => [series.series_key, series])),
    [workspace.series],
  );

  const metadataByDocumentId = useMemo(
    () => new Map(
      workspace.metadata.map((metadata) => [metadata.document_id, metadata]),
    ),
    [workspace.metadata],
  );

  const refresh = useCallback(async (): Promise<void> => {
    if (!canView) {
      setWorkspace(EMPTY_WORKSPACE);
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const result = await getAdminHistoricalDocumentWorkspace();
      setWorkspace(result);
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [canView]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => () => {
    readerGenerationAbortControllerRef.current?.abort();
  }, []);

  async function runReaderGeneration(document: HistoricalDocument) {
    if (!isAdmin1) {
      throw new Error('Only Admin #1 can generate a public reading copy.');
    }

    const series = workspace.series.find(
      (item) => item.id === document.document_series_id,
    );

    if (!series) {
      throw new Error('The document series could not be identified.');
    }

    if (readerGenerationAbortControllerRef.current) {
      throw new Error('Another reading-copy generation is already running.');
    }

    const controller = new AbortController();
    readerGenerationAbortControllerRef.current = controller;
    readerGenerationStageRef.current = null;
    setReaderGenerationDocumentId(document.id);
    setReaderGenerationProgress(null);

    try {
      const result = await generateHistoricalDocumentReaderCopy({
        document,
        series,
        signal: controller.signal,
        onProgress: (progress) => {
          if (readerGenerationAbortControllerRef.current === controller) {
            readerGenerationStageRef.current = progress.stage;
            setReaderGenerationProgress(progress);
          }
        },
      });

      if (controller.signal.aborted) {
        throw new DOMException(
          'Historical Document reader generation was cancelled.',
          'AbortError',
        );
      }

      return result;
    } finally {
      if (readerGenerationAbortControllerRef.current === controller) {
        readerGenerationAbortControllerRef.current = null;
        readerGenerationStageRef.current = null;
        setReaderGenerationDocumentId(null);
        setReaderGenerationProgress(null);
      }
    }
  }

  function cancelReaderGeneration(): void {
    const controller = readerGenerationAbortControllerRef.current;
    const stage = readerGenerationStageRef.current;

    if (
      !controller
      || stage === 'publishing-manifest'
      || stage === 'complete'
    ) {
      return;
    }

    controller.abort();
  }

  async function generateReaderCopy(document: HistoricalDocument): Promise<void> {
    if (
      !isAdmin1
      || busyDocumentId
      || isSaving
      || readerGenerationAbortControllerRef.current
    ) {
      return;
    }

    setBusyDocumentId(document.id);
    setNotice(null);
    setLoadError(null);

    try {
      const result = await runReaderGeneration(document);
      setNotice(
        `Public reading copy generated and verified: ${result.totalPages} pages.`,
      );
      await refresh();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setLoadError(
          'Reading-copy generation was cancelled or interrupted. Verify the reader manifest before retrying.',
        );
      } else {
        setLoadError(getErrorMessage(error));
      }
    } finally {
      setBusyDocumentId(null);
    }
  }

  function renderReaderGenerationProgress(documentId: string) {
    if (
      readerGenerationDocumentId !== documentId
      || !readerGenerationProgress
    ) {
      return null;
    }

    const progress = readerGenerationProgress;
    const percentage = Math.min(
      100,
      Math.max(0, Math.round(progress.percentage)),
    );
    const isFinalizing = (
      progress.stage === 'publishing-manifest'
      || progress.stage === 'complete'
    );

    return (
      <section
        className="admin-history-reader-progress"
        aria-label="Reading copy generation progress"
        aria-live="polite"
      >
        <div className="admin-history-reader-progress-heading">
          <span className="admin-history-reader-progress-title">
            {isFinalizing
              ? 'Finalizing public reading copy'
              : 'Generating public reading copy'}
          </span>
          <span className="admin-history-reader-progress-detail">
            {percentage}%
          </span>
        </div>

        <p className="admin-history-reader-progress-detail">
          {progress.message}
        </p>

        <div
          className="admin-history-reader-progress-track"
          role="progressbar"
          aria-label="Reading copy generation"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percentage}
          aria-valuetext={progress.message}
        >
          <div
            className="admin-history-reader-progress-fill"
            style={{ width: `${percentage}%` }}
          />
        </div>

        {isFinalizing ? (
          <p className="admin-history-reader-progress-finalizing">
            All pages are verified. Please allow the reader manifest to finish publishing.
            Cancellation is disabled during this final step.
          </p>
        ) : (
          <div className="admin-history-reader-progress-actions">
            <button
              type="button"
              className="admin-view-secondary"
              onClick={cancelReaderGeneration}
              disabled={!readerGenerationAbortControllerRef.current}
            >
              Cancel Generation
            </button>
          </div>
        )}
      </section>
    );
  }
  function updateFormField<K extends keyof DraftFormValues>(
    key: K,
    value: DraftFormValues[K],
  ): void {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openCreateForm(seriesKey: HistoricalDocumentSeriesKey): void {
    if (!isAdmin1 || !seriesByKey.has(seriesKey)) return;

    setEditingDocument(null);
    setFormSeriesKey(seriesKey);
    setForm(EMPTY_FORM);
    setSelectedFile(null);
    setFormError(null);
    setNotice(null);
    setIsEditorOpen(true);
  }

  function openEditForm(document: HistoricalDocument): void {
    if (!isAdmin1 || document.publication_status !== 'DRAFT') return;

    const series = workspace.series.find(
      (item) => item.id === document.document_series_id,
    );

    if (!series) {
      setNotice('The document series could not be identified.');
      return;
    }

    const metadata = metadataByDocumentId.get(document.id);

    setEditingDocument(document);
    setFormSeriesKey(series.series_key);
    setForm({
      title: document.title,
      revisionDate: document.revision_date,
      publicChangeSummary: document.public_change_summary,
      changeReason: metadata?.change_reason ?? '',
      sourceReference: metadata?.source_reference ?? '',
    });
    setSelectedFile(null);
    setFormError(null);
    setNotice(null);
    setIsEditorOpen(true);
  }

  function closeEditor(): void {
    if (isSaving) return;

    setIsEditorOpen(false);
    setEditingDocument(null);
    setForm(EMPTY_FORM);
    setSelectedFile(null);
    setFormError(null);
  }

  async function handleCreateSeries(
    seriesKey: HistoricalDocumentSeriesKey,
  ): Promise<void> {
    if (!isAdmin1 || busySeriesKey) return;

    setBusySeriesKey(seriesKey);
    setNotice(null);
    setLoadError(null);

    try {
      await createHistoricalDocumentSeries(seriesKey);
      setNotice('Historical Document series initialized successfully.');
      await refresh();
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setBusySeriesKey(null);
    }
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (!isAdmin1 || isSaving) return;

    setFormError(null);
    setNotice(null);

    const series = seriesByKey.get(formSeriesKey);

    if (!series) {
      setFormError('The selected History series has not been initialized.');
      return;
    }

    if (!editingDocument && !selectedFile) {
      setFormError('Please select the PDF document before creating its draft.');
      return;
    }

    if (!form.title.trim()) {
      setFormError('Please enter a document title.');
      return;
    }

    if (!form.revisionDate) {
      setFormError('Please select the document revision date.');
      return;
    }

    if (!form.publicChangeSummary.trim()) {
      setFormError('Please enter a public change summary.');
      return;
    }

    if (!form.changeReason.trim()) {
      setFormError('Please explain the administrative change reason.');
      return;
    }

    setIsSaving(true);

    let draftPersisted = false;

    try {
      const storagePath = selectedFile
        ? createHistoricalDocumentPdfPath(formSeriesKey, selectedFile)
        : editingDocument?.storage_path;

      if (!storagePath) {
        throw new Error('A Historical Document storage path is required.');
      }

      const metadata = editingDocument
        ? metadataByDocumentId.get(editingDocument.id)
        : undefined;

      const draftFields = {
        title: form.title.trim(),
        storagePath,
        revisionDate: form.revisionDate,
        publicChangeSummary: form.publicChangeSummary.trim(),
        changeReason: form.changeReason.trim(),
        sourceReference: form.sourceReference.trim() || null,
        sourceEvidencePath: metadata?.source_evidence_path ?? null,
      };

      if (editingDocument) {
        await updateHistoricalDocumentDraft({
          documentId: editingDocument.id,
          ...draftFields,
        });
      } else {
        await createHistoricalDocumentDraft({
          documentSeriesId: series.id,
          ...draftFields,
        });
      }

      draftPersisted = true;

      if (selectedFile) {
        await uploadHistoricalDocumentPdf(storagePath, selectedFile);
      }

      setNotice(
        selectedFile
          ? 'Historical Document draft and PDF saved successfully.'
          : 'Historical Document draft updated successfully.',
      );
      setIsEditorOpen(false);
      setEditingDocument(null);
      setForm(EMPTY_FORM);
      setSelectedFile(null);
      await refresh();
    } catch (error) {
      const message = getErrorMessage(error);

      if (draftPersisted) {
        setIsEditorOpen(false);
        setEditingDocument(null);
        setForm(EMPTY_FORM);
        setSelectedFile(null);
        setNotice(
          `The draft record was saved, but its PDF upload failed: ${message} Use Retry PDF Upload on the draft record.`,
        );
        await refresh();
      } else {
        setFormError(message);
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function retryPdfUpload(
    document: HistoricalDocument,
    file: File,
  ): Promise<void> {
    if (
      !isAdmin1
      || document.publication_status !== 'DRAFT'
      || busyDocumentId
    ) {
      return;
    }

    setBusyDocumentId(document.id);
    setNotice(null);
    setLoadError(null);

    try {
      await uploadHistoricalDocumentPdf(document.storage_path, file);
      setNotice('The Historical Document PDF uploaded successfully.');
      await refresh();
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setBusyDocumentId(null);
    }
  }

  async function viewPdf(document: HistoricalDocument): Promise<void> {
    if (!canView || busyDocumentId) return;

    setBusyDocumentId(document.id);
    setLoadError(null);

    try {
      const url = await getHistoricalDocumentSignedUrl(
        document.storage_path,
        'admin',
      );
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setBusyDocumentId(null);
    }
  }

  function requestLifecycleAction(
    kind: LifecycleAction,
    document: HistoricalDocument,
  ): void {
    if (!isAdmin1 || busyDocumentId) return;

    setPendingAction({ kind, document });
    setActionReason('');
    setActionError(null);
  }

  function closeLifecycleAction(): void {
    if (busyDocumentId) return;

    setPendingAction(null);
    setActionReason('');
    setActionError(null);
  }

  async function confirmLifecycleAction(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();

    if (!isAdmin1 || !pendingAction || busyDocumentId) return;

    const reason = actionReason.trim();

    if (!reason) {
      setActionError('Please provide a reason before continuing.');
      return;
    }

    if (reason.length > 1000) {
      setActionError('The reason must not exceed 1,000 characters.');
      return;
    }

    const { kind, document } = pendingAction;

    setBusyDocumentId(document.id);
    setActionError(null);
    setLoadError(null);
    setNotice(null);

    try {
      switch (kind) {
        case 'publish':
          // Generate and verify the public reading copy before publication.
          await runReaderGeneration(document);
          await publishHistoricalDocumentVersion(document.id, reason);
          break;

        case 'archive':
          await archiveHistoricalDocumentVersion(document.id, reason);
          break;

        case 'approve':
          // Generate and verify the public reading copy before approval.
          await runReaderGeneration(document);
          await approveArchivedHistoricalDocumentPublicAccess(
            document.id,
            reason,
          );
          break;

        case 'withdraw':
          await withdrawArchivedHistoricalDocumentPublicAccess(
            document.id,
            reason,
          );
          break;

        case 'delete':
          await deleteHistoricalDocumentDraft(document.id, reason);
          break;
      }

      setPendingAction(null);
      setActionReason('');
      setNotice(ACTION_SUCCESS_MESSAGES[kind]);
      await refresh();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setBusyDocumentId(null);
    }
  }

  if (!canView) {
    return (
      <div className="admin-history-management">
        <div className="directory-empty" role="alert">
          <LockKeyhole size={26} className="directory-empty-icon" aria-hidden="true" />
          <h3 className="directory-empty-title">Administrator access required.</h3>
          <p className="directory-empty-copy">
            Historical Documents is available to authorized Admin #1 and Admin #2 accounts.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-history-management">
      <div className="admin-management-note">
        <p className="directory-copy">
          Preserve the official history of USC Alpha and AKRHO Cebu through
          controlled document versions, publication approvals, and a permanent
          administrative audit trail.
        </p>

        <p className="directory-note">
          Admin #1 manages document records and publication. Admin #2 can view
          documents, versions, metadata, and audit history without making changes.
        </p>

        {isAdmin1 ? (
          <p className="directory-note">
            Public access is granted only through the approved document lifecycle.
            Drafts and administrative evidence remain private.
          </p>
        ) : (
          <p className="directory-note">
            <LockKeyhole size={13} aria-hidden="true" /> Read-only administrator access.
          </p>
        )}
      </div>

      {notice && (
        <p className="admin-history-feedback admin-history-feedback-success" role="status">
          <CheckCircle2 size={15} aria-hidden="true" />
          {notice}
        </p>
      )}

      {loadError && (
        <div className="admin-history-feedback admin-history-feedback-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}

      <div className="admin-history-toolbar">
        <div>
          <p className="directory-label">Historical Document Records</p>
          <p className="directory-note">
            {workspace.documents.length} version
            {workspace.documents.length === 1 ? '' : 's'} across
            {' '}{workspace.series.length} initialized series.
          </p>
        </div>

        <button
          type="button"
          className="admin-action-btn"
          onClick={() => void refresh()}
          disabled={isLoading || Boolean(busyDocumentId) || isSaving}
        >
          <RefreshCw
            size={14}
            className={isLoading ? 'admin-history-spinner' : ''}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      {isLoading ? (
        <div className="directory-empty" role="status" aria-live="polite">
          <RefreshCw size={23} className="admin-history-spinner" aria-hidden="true" />
          <p className="directory-empty-copy">Loading Historical Documents...</p>
        </div>
      ) : (
        <>
          <section className="admin-history-section" aria-labelledby="admin-history-series-title">
            <div className="admin-history-section-heading">
              <div>
                <p className="directory-label">The official archives</p>
                <h3 id="admin-history-series-title">History Series</h3>
              </div>
              <BookOpen size={22} aria-hidden="true" />
            </div>

            <div className="admin-history-series-grid">
              {HISTORICAL_DOCUMENT_SERIES.map((definition) => {
                const series = seriesByKey.get(definition.seriesKey);
                const documents = series
                  ? workspace.documents.filter(
                    (document) => document.document_series_id === series.id,
                  )
                  : [];

                const latestVersion = documents.length > 0
                  ? Math.max(...documents.map((document) => document.version_number))
                  : 0;

                return (
                  <article
                    className="admin-history-series-card"
                    key={definition.seriesKey}
                  >
                    <div className="admin-history-series-heading">
                      <FileText size={21} aria-hidden="true" />
                      <span>{series ? 'Initialized' : 'Not initialized'}</span>
                    </div>

                    <h4>{definition.seriesTitle}</h4>

                    <p>
                      {series
                        ? `${documents.length} document version${documents.length === 1 ? '' : 's'} recorded.`
                        : 'This History series has not yet been created.'}
                    </p>

                    {series ? (
                      <div className="admin-history-series-footer">
                        <span>
                          {documents.length > 0
                            ? `Latest version: v${latestVersion}`
                            : 'No document versions yet'}
                        </span>

                        {isAdmin1 && (
                          <button
                            type="button"
                            className="admin-action-btn admin-action-btn-success"
                            onClick={() => openCreateForm(definition.seriesKey)}
                          >
                            <Plus size={13} aria-hidden="true" />
                            New Draft
                          </button>
                        )}
                      </div>
                    ) : isAdmin1 ? (
                      <button
                        type="button"
                        className="directory-encode-btn"
                        onClick={() => void handleCreateSeries(definition.seriesKey)}
                        disabled={busySeriesKey !== null}
                      >
                        {busySeriesKey === definition.seriesKey ? (
                          <RefreshCw size={14} className="admin-history-spinner" />
                        ) : (
                          <Plus size={14} />
                        )}
                        Initialize History Series
                      </button>
                    ) : (
                      <p className="admin-history-readonly-note">
                        <LockKeyhole size={13} aria-hidden="true" />
                        Awaiting Admin #1 initialization
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {isEditorOpen && (
            <form className="admin-history-form" onSubmit={(event) => void saveDraft(event)}>
              <div className="admin-history-form-heading">
                <div>
                  <p className="directory-kicker">Historical Document Workspace</p>
                  <h3 className="admin-management-title">
                    {editingDocument ? 'Edit Draft' : 'Create Document Draft'}
                  </h3>
                  <p className="directory-note">
                    The draft record and reserved PDF path are created before uploading.
                    Publication is a separate approval action.
                  </p>
                </div>

                <button
                  type="button"
                  className="admin-selected-member-close"
                  onClick={closeEditor}
                  disabled={isSaving}
                >
                  <X size={14} aria-hidden="true" />
                  Close
                </button>
              </div>

              {formError && (
                <p className="admin-history-feedback admin-history-feedback-error" role="alert">
                  <AlertTriangle size={15} aria-hidden="true" />
                  {formError}
                </p>
              )}

              <div className="admin-history-form-grid">
                <label className="directory-field">
                  <span className="directory-label">History series</span>
                  <input
                    className="directory-input directory-input-readonly"
                    value={
                      HISTORICAL_DOCUMENT_SERIES.find(
                        (item) => item.seriesKey === formSeriesKey,
                      )?.seriesTitle ?? ''
                    }
                    readOnly
                  />
                </label>

                <label className="directory-field">
                  <span className="directory-label">
                    Revision date <span className="directory-required">*</span>
                  </span>
                  <input
                    className="directory-input"
                    type="date"
                    value={form.revisionDate}
                    onChange={(event) => updateFormField('revisionDate', event.target.value)}
                    required
                    disabled={isSaving}
                  />
                </label>

                <label className="directory-field admin-history-field-wide">
                  <span className="directory-label">
                    Document title <span className="directory-required">*</span>
                  </span>
                  <input
                    className="directory-input"
                    value={form.title}
                    onChange={(event) => updateFormField('title', event.target.value)}
                    maxLength={180}
                    required
                    disabled={isSaving}
                    placeholder="Enter the official document title"
                  />
                </label>

                <label className="directory-field admin-history-field-wide">
                  <span className="directory-label">
                    Public change summary <span className="directory-required">*</span>
                  </span>
                  <textarea
                    className="admin-history-textarea"
                    value={form.publicChangeSummary}
                    onChange={(event) => updateFormField('publicChangeSummary', event.target.value)}
                    maxLength={1000}
                    rows={3}
                    required
                    disabled={isSaving}
                    placeholder="Describe the document version for public readers."
                  />
                </label>

                <label className="directory-field admin-history-field-wide">
                  <span className="directory-label">
                    Administrative change reason <span className="directory-required">*</span>
                  </span>
                  <textarea
                    className="admin-history-textarea"
                    value={form.changeReason}
                    onChange={(event) => updateFormField('changeReason', event.target.value)}
                    maxLength={1000}
                    rows={3}
                    required
                    disabled={isSaving}
                    placeholder="Record why this document is being created or revised."
                  />
                </label>

                <label className="directory-field admin-history-field-wide">
                  <span className="directory-label">
                    Source reference <span className="directory-label-hint">(optional)</span>
                  </span>
                  <input
                    className="directory-input"
                    value={form.sourceReference}
                    onChange={(event) => updateFormField('sourceReference', event.target.value)}
                    maxLength={500}
                    disabled={isSaving}
                    placeholder="Archive reference or source citation"
                  />
                </label>

                <label className="directory-field admin-history-field-wide">
                  <span className="directory-label">
                    PDF document
                    {!editingDocument && <span className="directory-required"> *</span>}
                  </span>
                  <input
                    className="directory-input"
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                    disabled={isSaving}
                  />
                  <span className="directory-note">
                    PDF only, maximum 50 MB. Selecting a replacement creates a new
                    reserved Storage path; the previous reservation is retained.
                  </span>
                  {selectedFile && (
                    <span className="admin-history-selected-file">
                      <FileText size={14} aria-hidden="true" />
                      {selectedFile.name}
                    </span>
                  )}
                  {editingDocument && !selectedFile && (
                    <span className="directory-note">
                      No replacement selected. The existing PDF path will be retained.
                    </span>
                  )}
                </label>
              </div>

              <div className="admin-history-form-actions">
                <button
                  type="button"
                  className="admin-view-secondary"
                  onClick={closeEditor}
                  disabled={isSaving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="directory-encode-btn"
                  disabled={isSaving}
                  aria-busy={isSaving}
                >
                  {isSaving ? (
                    <RefreshCw size={14} className="admin-history-spinner" />
                  ) : (
                    <Save size={14} aria-hidden="true" />
                  )}
                  {isSaving ? 'Saving…' : editingDocument ? 'Save Draft Changes' : 'Create Draft & Upload PDF'}
                </button>
              </div>
            </form>
          )}

          <section className="admin-history-section" aria-labelledby="admin-history-versions-title">
            <div className="admin-history-section-heading">
              <div>
                <p className="directory-label">Version control</p>
                <h3 id="admin-history-versions-title">Document Versions</h3>
              </div>
              <History size={22} aria-hidden="true" />
            </div>

            {workspace.documents.length === 0 ? (
              <div className="directory-empty directory-empty-compact">
                <FileText size={23} className="directory-empty-icon" aria-hidden="true" />
                <h4 className="directory-empty-title">No document versions yet</h4>
                <p className="directory-empty-copy">
                  Initialize a History series, then create its first document draft.
                  Published documents will become available on the public Legacy page
                  only after the approved publication process.
                </p>
              </div>
            ) : (
              <div className="admin-history-document-list">
                {HISTORICAL_DOCUMENT_SERIES.map((definition) => {
                  const series = seriesByKey.get(definition.seriesKey);

                  if (!series) return null;

                  const documents = workspace.documents.filter(
                    (document) => document.document_series_id === series.id,
                  );

                  if (documents.length === 0) return null;

                  return (
                    <div className="admin-history-series-versions" key={series.id}>
                      <h4>{series.series_title}</h4>

                      {documents.map((document) => {
                        const metadata = metadataByDocumentId.get(document.id);
                        const statusClass = document.publication_status
                          .toLowerCase()
                          .replace('_', '-');

                        return (
                          <article className="admin-history-document" key={document.id}>
                            <div className="admin-history-document-main">
                              <div className="admin-history-document-heading">
                                <h5>{document.title}</h5>
                                <span className={`admin-history-status admin-history-status-${statusClass}`}>
                                  {STATUS_LABELS[document.publication_status]}
                                </span>
                              </div>

                              <p className="admin-history-document-meta">
                                Version {document.version_number}
                                <span>·</span>
                                Revision {formatHistoryDate(document.revision_date)}
                                <span>·</span>
                                Updated {formatHistoryDate(document.updated_at)}
                              </p>

                              <p className="admin-history-document-summary">
                                {document.public_change_summary}
                              </p>

                              {metadata?.change_reason && (
                                <p className="admin-history-document-reason">
                                  <strong>Administrative reason:</strong> {metadata.change_reason}
                                </p>
                              )}

                              {metadata?.source_reference && (
                                <p className="admin-history-document-reason">
                                  <strong>Source:</strong> {metadata.source_reference}
                                </p>
                              )}

                              {document.publication_status === 'ARCHIVED_PUBLIC' && (
                                <p className="admin-history-public-note">
                                  <ShieldCheck size={13} aria-hidden="true" />
                                  Approved for public historical access
                                </p>
                              )}

                              {renderReaderGenerationProgress(document.id)}
                            </div>

                            <div className="admin-history-document-actions">
                              {canView && (
                                <button
                                  type="button"
                                  className="admin-action-btn"
                                  onClick={() => void viewPdf(document)}
                                  disabled={busyDocumentId !== null}
                                  title="Open the secure PDF document"
                                >
                                  <Eye size={13} aria-hidden="true" />
                                  {busyDocumentId === document.id && readerGenerationDocumentId !== document.id ? 'Opening…' : 'View PDF'}
                                </button>
                              )}

                              {isAdmin1 && document.publication_status !== 'DRAFT' && (
                                <button
                                  type="button"
                                  className="admin-action-btn admin-action-btn-success"
                                  onClick={() => void generateReaderCopy(document)}
                                  disabled={busyDocumentId !== null || isSaving}
                                  aria-busy={readerGenerationDocumentId === document.id}
                                  title="Generate or refresh the page-by-page public reading copy"
                                >
                                  {readerGenerationDocumentId === document.id ? (
                                    <RefreshCw size={13} className="admin-history-spinner" aria-hidden="true" />
                                  ) : (
                                    <BookOpen size={13} aria-hidden="true" />
                                  )}
                                  {readerGenerationDocumentId === document.id
                                    ? 'Generating Reader…'
                                    : 'Generate / Refresh Reader'}
                                </button>
                              )}

                              {isAdmin1 && document.publication_status === 'DRAFT' && (
                                <>
                                  <button
                                    type="button"
                                    className="admin-action-btn"
                                    onClick={() => openEditForm(document)}
                                    disabled={busyDocumentId !== null || isSaving}
                                  >
                                    <Pencil size={13} aria-hidden="true" />
                                    Edit
                                  </button>

                                  <label className="admin-action-btn admin-history-upload-label">
                                    <Upload size={13} aria-hidden="true" />
                                    Retry PDF
                                    <input
                                      className="admin-history-file-input"
                                      type="file"
                                      accept="application/pdf,.pdf"
                                      disabled={busyDocumentId !== null}
                                      onChange={(event) => {
                                        const file = event.target.files?.[0];
                                        event.target.value = '';
                                        if (file) void retryPdfUpload(document, file);
                                      }}
                                    />
                                  </label>

                                  <button
                                    type="button"
                                    className="admin-action-btn admin-action-btn-success"
                                    onClick={() => requestLifecycleAction('publish', document)}
                                    disabled={busyDocumentId !== null}
                                  >
                                    <CheckCircle2 size={13} aria-hidden="true" />
                                    Publish
                                  </button>

                                  <button
                                    type="button"
                                    className="admin-action-btn admin-action-btn-danger"
                                    onClick={() => requestLifecycleAction('delete', document)}
                                    disabled={busyDocumentId !== null}
                                  >
                                    <Trash2 size={13} aria-hidden="true" />
                                    Delete Draft
                                  </button>
                                </>
                              )}

                              {isAdmin1 && document.publication_status === 'PUBLISHED' && (
                                <button
                                  type="button"
                                  className="admin-action-btn admin-action-btn-danger"
                                  onClick={() => requestLifecycleAction('archive', document)}
                                  disabled={busyDocumentId !== null}
                                >
                                  <Archive size={13} aria-hidden="true" />
                                  Archive
                                </button>
                              )}

                              {isAdmin1 && document.publication_status === 'ARCHIVED' && (
                                <button
                                  type="button"
                                  className="admin-action-btn admin-action-btn-success"
                                  onClick={() => requestLifecycleAction('approve', document)}
                                  disabled={busyDocumentId !== null}
                                >
                                  <ShieldCheck size={13} aria-hidden="true" />
                                  Approve Public Access
                                </button>
                              )}

                              {isAdmin1 && document.publication_status === 'ARCHIVED_PUBLIC' && (
                                <button
                                  type="button"
                                  className="admin-action-btn admin-action-btn-danger"
                                  onClick={() => requestLifecycleAction('withdraw', document)}
                                  disabled={busyDocumentId !== null}
                                >
                                  <LockKeyhole size={13} aria-hidden="true" />
                                  Withdraw Public Access
                                </button>
                              )}

                              {!isAdmin1 && (
                                <span className="admin-history-readonly-note">
                                  <LockKeyhole size={12} aria-hidden="true" />
                                  Read only
                                </span>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="admin-history-section" aria-labelledby="admin-history-audit-title">
            <div className="admin-history-section-heading">
              <div>
                <p className="directory-label">Administrative record</p>
                <h3 id="admin-history-audit-title">Audit History</h3>
              </div>
              <History size={22} aria-hidden="true" />
            </div>

            {workspace.audit.length === 0 ? (
              <div className="directory-empty directory-empty-compact">
                <History size={22} className="directory-empty-icon" aria-hidden="true" />
                <p className="directory-empty-copy">
                  No Historical Documents audit entries are available yet.
                </p>
              </div>
            ) : (
              <ol className="admin-history-audit-list">
                {workspace.audit.map((entry) => (
                  <li className="admin-history-audit-item" key={entry.id}>
                    <span className="admin-history-audit-marker" aria-hidden="true" />
                    <div>
                      <p>{entry.event_type.replace(/_/g, ' ')}</p>
                      <span>{formatAuditDate(entry.occurred_at)}</span>
                      {entry.document_id && (
                        <small>Document ID: {entry.document_id}</small>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}

      {pendingAction && (
        <div
          className="admin-history-modal-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeLifecycleAction();
          }}
        >
          <form
            className="admin-history-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-history-action-title"
            onSubmit={(event) => void confirmLifecycleAction(event)}
          >
            <div className="admin-history-modal-heading">
              <div>
                <p className="directory-kicker">Admin #1 Authorization</p>
                <h3 id="admin-history-action-title">
                  {ACTION_TITLES[pendingAction.kind]}
                </h3>
              </div>

              <button
                type="button"
                className="admin-selected-member-close"
                onClick={closeLifecycleAction}
                disabled={busyDocumentId !== null}
                aria-label="Close action dialog"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <p className="directory-copy">
              <strong>{pendingAction.document.title}</strong>
              {' · '}Version {pendingAction.document.version_number}
            </p>

            <label className="directory-field admin-history-field-wide">
              <span className="directory-label">
                {ACTION_PROMPTS[pendingAction.kind]}
                <span className="directory-required"> *</span>
              </span>
              <textarea
                className="admin-history-textarea"
                value={actionReason}
                onChange={(event) => setActionReason(event.target.value)}
                maxLength={1000}
                rows={4}
                required
                disabled={busyDocumentId !== null}
              />
              <span className="directory-note">
                {actionReason.length}/1,000 characters. This reason is retained in
                the administrative audit record.
              </span>
            </label>

            {actionError && (
              <p className="admin-history-feedback admin-history-feedback-error" role="alert">
                <AlertTriangle size={15} aria-hidden="true" />
                {actionError}
              </p>
            )}

            {renderReaderGenerationProgress(pendingAction.document.id)}

            <div className="admin-history-form-actions">
              <button
                type="button"
                className="admin-view-secondary"
                onClick={closeLifecycleAction}
                disabled={busyDocumentId !== null}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="directory-encode-btn"
                disabled={
                  busyDocumentId !== null
                  || !actionReason.trim()
                  || actionReason.trim().length > 1000
                }
              >
                {busyDocumentId === pendingAction.document.id ? (
                  <RefreshCw size={14} className="admin-history-spinner" />
                ) : (
                  <CheckCircle2 size={14} aria-hidden="true" />
                )}
                Confirm Action
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default AdminHistoricalDocumentsManagementSection;