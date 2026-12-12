import { useMemo, useState } from 'react';
import {
  Archive,
  CalendarDays,
  CheckCircle2,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Upload,
  X,
} from 'lucide-react';

import {
  type MilestoneStatus,
  type PrivateMilestone,
} from '@/data/milestones';

import { usePrivateMilestones } from '@/hooks/usePrivateMilestones';
import type { AdminRole } from '@/hooks/useAdminAuth';
import { supabase } from '@/lib/supabase';
import AdminFoundationDocumentsManagementSection from '@/components/AdminFoundationDocumentsManagementSection';
import AdminMilestonesTeaserManagementSection from '@/components/AdminMilestonesTeaserManagementSection';
import AdminFoundationExhibitionManagementSection from '@/components/AdminFoundationExhibitionManagementSection';

interface AdminMilestonesManagementSectionProps {
  role: AdminRole | null;
}

type MilestoneFilter = 'ALL' | MilestoneStatus;
type EditableMilestoneStatus = Extract<MilestoneStatus, 'DRAFT' | 'PUBLISHED'>;

interface MilestoneFormValues {
  title: string;
  year: string;
  description: string;
}

const EMPTY_FORM: MilestoneFormValues = {
  title: '',
  year: '',
  description: '',
};

const STATUS_LABELS: Record<MilestoneStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};

const FILTER_OPTIONS: MilestoneFilter[] = [
  'ALL',
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED',
];

function AdminMilestonesManagementSection({
  role,
}: AdminMilestonesManagementSectionProps) {
  const canManage = role === 'ADMIN_1' || role === 'ADMIN_2';

  const {
    milestones,
    isLoading,
    loadError,
    refresh,
  } = usePrivateMilestones(canManage);

  const [filter, setFilter] = useState<MilestoneFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null);
  const [form, setForm] = useState<MilestoneFormValues>(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [busyMilestoneId, setBusyMilestoneId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const counts = useMemo<Record<MilestoneFilter, number>>(() => ({
    ALL: milestones.length,
    DRAFT: milestones.filter((item) => item.publication_status === 'DRAFT').length,
    PUBLISHED: milestones.filter((item) => item.publication_status === 'PUBLISHED').length,
    ARCHIVED: milestones.filter((item) => item.publication_status === 'ARCHIVED').length,
  }), [milestones]);

  const filteredMilestones = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return milestones.filter((milestone) => {
      const matchesStatus = filter === 'ALL'
        || milestone.publication_status === filter;

      const matchesSearch = !query
        || milestone.title.toLowerCase().includes(query)
        || milestone.description.toLowerCase().includes(query)
        || String(milestone.year).includes(query);

      return matchesStatus && matchesSearch;
    });
  }, [milestones, filter, searchQuery]);

  function updateField<K extends keyof MilestoneFormValues>(
    key: K,
    value: MilestoneFormValues[K],
  ): void {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openCreateForm(): void {
    setEditingMilestoneId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setActionError(null);
    setNotice(null);
    setIsEditorOpen(true);
  }

  function openEditForm(milestone: PrivateMilestone): void {
    setEditingMilestoneId(milestone.id);
    setForm({
      title: milestone.title,
      year: String(milestone.year),
      description: milestone.description,
    });
    setFormError(null);
    setActionError(null);
    setNotice(null);
    setIsEditorOpen(true);
  }

  function closeEditor(): void {
    if (isSaving) return;

    setIsEditorOpen(false);
    setEditingMilestoneId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  }

  function validateForm(): {
    title: string;
    year: number;
    description: string;
  } {
    const title = form.title.trim();
    const description = form.description.trim();

    if (!title) {
      throw new Error('Please enter a milestone title.');
    }

    if (!/^\d+$/.test(form.year.trim())) {
      throw new Error('Please enter a valid historical year.');
    }

    const year = Number(form.year);

    if (!Number.isSafeInteger(year) || year < 1 || year > 32767) {
      throw new Error('The year must be between 1 and 32767.');
    }

    if (!description) {
      throw new Error('Please enter the milestone description.');
    }

    return { title, year, description };
  }

  async function saveMilestone(
    targetStatus: EditableMilestoneStatus,
  ): Promise<void> {
    if (!canManage || isSaving || busyMilestoneId) return;

    setFormError(null);
    setActionError(null);
    setNotice(null);

    let payload: ReturnType<typeof validateForm>;

    try {
      payload = validateForm();
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Please review the milestone details.',
      );
      return;
    }

    setIsSaving(true);

    try {
      if (editingMilestoneId) {
        const { data, error } = await supabase
          .from('milestones')
          .update({
            ...payload,
            publication_status: targetStatus,
          })
          .eq('id', editingMilestoneId)
          .select('id')
          .maybeSingle();

        if (error) throw new Error(error.message);

        if (!data?.id) {
          throw new Error(
            'The milestone update did not affect a record. Please refresh and try again.',
          );
        }
      } else {
        const { data, error } = await supabase
          .from('milestones')
          .insert({
            ...payload,
            photo_path: null,
            publication_status: targetStatus,
          })
          .select('id')
          .single();

        if (error) throw new Error(error.message);
        if (!data?.id) {
          throw new Error('The milestone was saved without returning its record ID.');
        }
      }

      await refresh();

      setIsEditorOpen(false);
      setEditingMilestoneId(null);
      setForm(EMPTY_FORM);

      setNotice(
        targetStatus === 'PUBLISHED'
          ? 'Milestone saved and published successfully.'
          : 'Milestone saved as a draft. It is not publicly visible.',
      );
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'The milestone could not be saved.',
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function changePublicationStatus(
    milestone: PrivateMilestone,
    targetStatus: 'DRAFT' | 'ARCHIVED',
  ): Promise<void> {
    if (!canManage || isSaving || busyMilestoneId) return;

    setBusyMilestoneId(milestone.id);
    setActionError(null);
    setNotice(null);

    try {
      const { data, error } = await supabase
        .from('milestones')
        .update({ publication_status: targetStatus })
        .eq('id', milestone.id)
        .select('id')
        .maybeSingle();

      if (error) throw new Error(error.message);

      if (!data?.id) {
        throw new Error('The milestone status could not be updated. Please refresh.');
      }

      await refresh();

      setNotice(
        targetStatus === 'ARCHIVED'
          ? `"${milestone.title}" has been archived and is hidden from public view.`
          : `"${milestone.title}" has been restored as a draft. Publish it separately when ready.`,
      );
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'The milestone status could not be changed.',
      );
    } finally {
      setBusyMilestoneId(null);
    }
  }

  if (!canManage) {
    return (
      <div className="admin-milestones-management">
        <div className="admin-milestones-empty" role="alert">
          <h3>Administrator access required.</h3>
          <p>Milestones Management is available to authorized Admin #1 and Admin #2 accounts.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-milestones-management">
      <div className="admin-milestones-intro">
        <p className="directory-copy">
          Preserve the defining moments, achievements, and history of USC Alpha
          across generations.
        </p>
        <p className="directory-note">
          Both authorized administrators may create, edit, publish, and archive
          historical milestones. Published records appear on the public website.
        </p>
      </div>
      <AdminMilestonesTeaserManagementSection role={role} />
      <AdminFoundationExhibitionManagementSection role={role} />

      <div className="admin-milestones-stats">
        {FILTER_OPTIONS.map((status) => (
          <button
            key={status}
            type="button"
            className={`admin-milestones-stat ${filter === status ? 'admin-milestones-stat-active' : ''}`}
            onClick={() => setFilter(status)}
            aria-pressed={filter === status}
          >
            <span className="admin-milestones-stat-label">
              {status === 'ALL' ? 'Total Records' : STATUS_LABELS[status]}
            </span>
            <strong>{counts[status]}</strong>
          </button>
        ))}
      </div>

      <div className="admin-milestones-toolbar">
        <div>
          <p className="directory-label">Historical milestone archive</p>
          <p className="directory-note">
            {milestones.length} record{milestones.length === 1 ? '' : 's'} maintained
            in the chapter archive.
          </p>
        </div>

        <div className="admin-milestones-toolbar-actions">
          <button
            type="button"
            className="admin-action-btn"
            onClick={() => void refresh()}
            disabled={isLoading || isSaving || busyMilestoneId !== null}
          >
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </button>

          <button
            type="button"
            className="directory-encode-btn"
            onClick={openCreateForm}
            disabled={isSaving || busyMilestoneId !== null}
          >
            <Plus size={15} aria-hidden="true" /> New Milestone
          </button>
        </div>
      </div>

      {loadError && (
        <div className="admin-milestones-feedback admin-milestones-feedback-error" role="alert">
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

      {actionError && (
        <p className="admin-milestones-feedback admin-milestones-feedback-error" role="alert">
          {actionError}
        </p>
      )}

      {notice && (
        <p className="admin-milestones-feedback admin-milestones-feedback-success" role="status">
          {notice}
        </p>
      )}

      {isEditorOpen && (
        <form
          className="admin-milestones-form"
          onSubmit={(event) => {
            event.preventDefault();
            void saveMilestone('DRAFT');
          }}
        >
          <div className="admin-milestones-form-heading">
            <div>
              <p className="directory-kicker">Historical Record Workspace</p>
              <h3 className="admin-management-title">
                {editingMilestoneId ? 'Edit Milestone' : 'Create Milestone'}
              </h3>
              <p className="directory-note">
                Enter historically reviewed and verified information.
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
            <p className="admin-milestones-feedback admin-milestones-feedback-error" role="alert">
              {formError}
            </p>
          )}

          <div className="admin-milestones-form-grid">
            <label className="directory-field admin-milestones-field admin-milestones-field-wide">
              <span className="directory-label">
                Milestone title <span className="directory-required">*</span>
              </span>
              <input
                className="directory-input"
                value={form.title}
                onChange={(event) => updateField('title', event.target.value)}
                maxLength={180}
                required
                disabled={isSaving}
                placeholder="Enter the historical milestone title"
              />
            </label>

            <label className="directory-field admin-milestones-field">
              <span className="directory-label">
                Historical year <span className="directory-required">*</span>
              </span>
              <input
                className="directory-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={32767}
                step={1}
                value={form.year}
                onChange={(event) => updateField('year', event.target.value)}
                required
                disabled={isSaving}
                placeholder="e.g. 1990"
              />
            </label>

            <label className="directory-field admin-milestones-field admin-milestones-field-wide">
              <span className="directory-label">
                Historical description <span className="directory-required">*</span>
              </span>
              <textarea
                className="admin-milestones-textarea"
                value={form.description}
                onChange={(event) => updateField('description', event.target.value)}
                rows={7}
                required
                disabled={isSaving}
                placeholder="Describe the milestone, its historical context, and its significance to USC Alpha..."
              />
            </label>

            <div className="admin-milestones-photo-note admin-milestones-field-wide">
              <FileText size={17} aria-hidden="true" />
              <span>
                Milestone photo uploads will be introduced through a separately
                approved, dedicated Storage policy. This record will not upload
                or modify any image.
              </span>
            </div>
          </div>

          <div className="admin-milestones-form-actions">
            <button
              type="button"
              className="admin-view-secondary admin-milestones-cancel"
              onClick={closeEditor}
              disabled={isSaving}
            >
              Cancel
            </button>

            <button
              type="button"
              className="admin-action-btn"
              onClick={() => void saveMilestone('DRAFT')}
              disabled={isSaving}
            >
              <Save size={14} aria-hidden="true" />
              {isSaving ? 'Saving...' : 'Save as Draft'}
            </button>

            <button
              type="button"
              className="directory-encode-btn"
              onClick={() => void saveMilestone('PUBLISHED')}
              disabled={isSaving}
              aria-busy={isSaving}
            >
              {isSaving
                ? <RefreshCw size={14} className="admin-milestones-spinner" aria-hidden="true" />
                : <Upload size={14} aria-hidden="true" />}
              {isSaving ? 'Saving...' : 'Save & Publish'}
            </button>
          </div>
        </form>
      )}

      <div className="admin-milestones-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search milestones"
          placeholder="Search by title, year, or description..."
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
        />
      </div>

      {isLoading && milestones.length === 0 ? (
        <p className="admin-milestones-empty" role="status">
          Loading historical milestone records...
        </p>
      ) : filteredMilestones.length > 0 ? (
        <div className="admin-milestones-list">
          {filteredMilestones.map((milestone) => (
            <article className="admin-milestones-list-item" key={milestone.id}>
              <div className="admin-milestones-year">
                <CalendarDays size={19} aria-hidden="true" />
                <strong>{milestone.year}</strong>
              </div>

              <div className="admin-milestones-list-copy">
                <div className="admin-milestones-title-row">
                  <h4>{milestone.title}</h4>
                  <span className={`admin-milestones-status admin-milestones-status-${milestone.publication_status.toLowerCase()}`}>
                    {STATUS_LABELS[milestone.publication_status]}
                  </span>
                </div>
                <p>{milestone.description}</p>
              </div>

              <div className="admin-milestones-list-actions">
                <button
                  type="button"
                  className="admin-action-btn"
                  onClick={() => openEditForm(milestone)}
                  disabled={isSaving || busyMilestoneId !== null}
                >
                  <Pencil size={13} aria-hidden="true" /> Edit
                </button>

                {milestone.publication_status === 'ARCHIVED' ? (
                  <button
                    type="button"
                    className="admin-action-btn admin-action-btn-success"
                    onClick={() => void changePublicationStatus(milestone, 'DRAFT')}
                    disabled={isSaving || busyMilestoneId !== null}
                  >
                    {busyMilestoneId === milestone.id
                      ? <RefreshCw size={13} className="admin-milestones-spinner" aria-hidden="true" />
                      : <RotateCcw size={13} aria-hidden="true" />}
                    Restore
                  </button>
                ) : (
                  <button
                    type="button"
                    className="admin-action-btn"
                    onClick={() => void changePublicationStatus(milestone, 'ARCHIVED')}
                    disabled={isSaving || busyMilestoneId !== null}
                  >
                    {busyMilestoneId === milestone.id
                      ? <RefreshCw size={13} className="admin-milestones-spinner" aria-hidden="true" />
                      : <Archive size={13} aria-hidden="true" />}
                    Archive
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="admin-milestones-empty">
          <CheckCircle2 size={27} strokeWidth={1.5} aria-hidden="true" />
          <h3>
            {searchQuery.trim()
              ? 'No matching milestones found.'
              : filter === 'ALL'
                ? 'The historical archive is ready.'
                : `No ${STATUS_LABELS[filter].toLowerCase()} milestones.`}
          </h3>
          <p>
            {searchQuery.trim()
              ? 'Try another title, year, or search phrase.'
              : filter === 'ALL'
                ? 'Create the first verified milestone when the historical details are ready.'
                : 'Records with this publication status will appear here.'}
          </p>
          {filter === 'ALL' && !searchQuery.trim() && (
            <button
              type="button"
              className="directory-encode-btn"
              onClick={openCreateForm}
            >
              <Plus size={14} aria-hidden="true" /> Create First Milestone
            </button>
          )}
        </div>
      )}
      <section
        className="admin-milestones-document-management"
        aria-labelledby="admin-milestones-document-management-title"
      >
        <div className="admin-milestones-document-management-heading">
          <p className="directory-kicker">Milestone Supporting Records</p>
          <h3
            id="admin-milestones-document-management-title"
            className="admin-management-title"
          >
            Document Management
          </h3>
          <p className="directory-note">
            Manage the official supporting documents, immutable versions, and verified public reading copies associated with this milestone.
          </p>
        </div>
        <AdminFoundationDocumentsManagementSection role={role} />
      </section>
    </div>
  );
}

export default AdminMilestonesManagementSection;