import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  FileImage,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { EVENT_POSTERS_BUCKET, type EventAdditionalDetail, type EventStatus, type PrivateEvent } from '@/data/events';
import { usePrivateEvents } from '@/hooks/usePrivateEvents';
import type { AdminRole } from '@/hooks/useAdminAuth';
import { supabase } from '@/lib/supabase';
import { formatEventDate, formatEventTime } from '@/lib/events';

interface AdminEventsManagementSectionProps {
  role: AdminRole | null;
}

type EventFilter = 'ALL' | EventStatus;

type EventFormValues = {
  title: string;
  event_type: string;
  location: string;
  summary: string;
  description: string;
  starts_at: string;
  ends_at: string;
  status: EventStatus;
  is_featured: boolean;
  additional_details: EventAdditionalDetail[];
};

const MAX_POSTER_SIZE_BYTES = 50 * 1024 * 1024;
const POSTER_EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EMPTY_FORM: EventFormValues = {
  title: '',
  event_type: '',
  location: '',
  summary: '',
  description: '',
  starts_at: '',
  ends_at: '',
  status: 'DRAFT',
  is_featured: false,
  additional_details: [],
};

const STATUS_LABELS: Record<EventStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  CANCELLED: 'Cancelled',
  POSTPONED: 'Postponed',
};

const manilaDateTimeFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function toManilaDateTimeInput(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const parts = Object.fromEntries(
    manilaDateTimeFormatter.formatToParts(date).map((part) => [part.type, part.value]),
  );

  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function fromManilaDateTimeInput(value: string): string | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) {
    throw new Error('Please enter a valid Philippine date and time.');
  }

  const normalized = value.length === 16 ? `${value}:00` : value;
  const date = new Date(`${normalized}+08:00`);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Please enter a valid Philippine date and time.');
  }
  return date.toISOString();
}

function getPosterExtension(file: File): string {
  const extension = POSTER_EXTENSION_BY_MIME[file.type];
  if (!extension) {
    throw new Error('Please choose a JPEG, PNG, or WebP event poster.');
  }
  if (file.size <= 0 || file.size > MAX_POSTER_SIZE_BYTES) {
    throw new Error('Please choose an event poster no larger than 50 MB.');
  }
  return extension;
}

function getEventScheduleLabel(event: PrivateEvent): string {
  if (!event.starts_at) return 'Schedule to be announced';
  return `${formatEventDate(event.starts_at)} · ${formatEventTime(event.starts_at)}`;
}

function AdminEventsManagementSection({ role }: AdminEventsManagementSectionProps) {
  const canManage = role === 'ADMIN_1' || role === 'ADMIN_2';
  const { events, isLoading, loadError, refresh } = usePrivateEvents(canManage);
  const [filter, setFilter] = useState<EventFilter>('ALL');
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [form, setForm] = useState<EventFormValues>(EMPTY_FORM);
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [currentPosterPath, setCurrentPosterPath] = useState<string | null>(null);
  const [currentPosterUrl, setCurrentPosterUrl] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const posterInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!posterFile) {
      setPosterPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(posterFile);
    setPosterPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [posterFile]);

  const filteredEvents = useMemo(
    () => filter === 'ALL' ? events : events.filter((event) => event.status === filter),
    [events, filter],
  );

  const counts = useMemo(() => ({
    ALL: events.length,
    DRAFT: events.filter((event) => event.status === 'DRAFT').length,
    PUBLISHED: events.filter((event) => event.status === 'PUBLISHED').length,
    CANCELLED: events.filter((event) => event.status === 'CANCELLED').length,
    POSTPONED: events.filter((event) => event.status === 'POSTPONED').length,
  }), [events]);

  function updateField<K extends keyof EventFormValues>(key: K, value: EventFormValues[K]): void {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function clearPosterSelection(): void {
    setPosterFile(null);
    if (posterInputRef.current) posterInputRef.current.value = '';
  }

  function openCreateForm(): void {
    setEditingEventId(null);
    setForm(EMPTY_FORM);
    setCurrentPosterPath(null);
    setCurrentPosterUrl(null);
    clearPosterSelection();
    setFormError(null);
    setNotice(null);
    setIsEditorOpen(true);
  }

  function openEditForm(event: PrivateEvent): void {
    setEditingEventId(event.id);
    setForm({
      title: event.title,
      event_type: event.event_type,
      location: event.location ?? '',
      summary: event.summary,
      description: event.description,
      starts_at: toManilaDateTimeInput(event.starts_at),
      ends_at: toManilaDateTimeInput(event.ends_at),
      status: event.status,
      is_featured: event.is_featured,
      additional_details: event.additional_details.map((detail) => ({ ...detail })),
    });
    setCurrentPosterPath(event.poster_storage_path);
    setCurrentPosterUrl(event.poster_url);
    clearPosterSelection();
    setFormError(null);
    setNotice(null);
    setIsEditorOpen(true);
  }

  function closeEditor(): void {
    if (isSaving) return;
    setIsEditorOpen(false);
    setEditingEventId(null);
    setForm(EMPTY_FORM);
    setCurrentPosterPath(null);
    setCurrentPosterUrl(null);
    clearPosterSelection();
    setFormError(null);
  }

  function updateAdditionalDetail(index: number, field: keyof EventAdditionalDetail, value: string): void {
    setForm((current) => ({
      ...current,
      additional_details: current.additional_details.map((detail, detailIndex) => (
        detailIndex === index ? { ...detail, [field]: value } : detail
      )),
    }));
  }

  function validateForm(targetStatus: EventStatus): { startsAt: string | null; endsAt: string | null } {
    if (!form.title.trim()) throw new Error('Please enter an event title.');
    if (!form.event_type.trim()) throw new Error('Please enter an event type.');
    if (!form.description.trim()) throw new Error('Please enter the event description.');

    const startsAt = fromManilaDateTimeInput(form.starts_at);
    const endsAt = fromManilaDateTimeInput(form.ends_at);

    if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
      throw new Error('The event end time must be later than its start time.');
    }

    if (targetStatus === 'PUBLISHED') {
      if (!startsAt || !endsAt) {
        throw new Error('A published event needs both a start date/time and an end date/time.');
      }
      if (!posterFile && !currentPosterPath) {
        throw new Error('A published event needs an event poster. Please upload one before publishing.');
      }
    }

    if (posterFile) getPosterExtension(posterFile);
    return { startsAt, endsAt };
  }

  async function removeUnreferencedPoster(storagePath: string): Promise<boolean> {
    const { count, error: referenceError } = await supabase
      .from('events')
      .select('id', { count: 'exact', head: true })
      .eq('poster_storage_path', storagePath);

    if (referenceError || count !== 0) return false;

    const { error } = await supabase.storage
      .from(EVENT_POSTERS_BUCKET)
      .remove([storagePath]);

    return !error;
  }

  async function saveEvent(saveAsDraft: boolean): Promise<void> {
    if (!canManage || isSaving) return;
    setFormError(null);
    setNotice(null);

    const targetStatus: EventStatus = saveAsDraft ? 'DRAFT' : form.status;
    let schedule: { startsAt: string | null; endsAt: string | null };
    try {
      schedule = validateForm(targetStatus);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Please review the event details.');
      return;
    }

    setIsSaving(true);
    let eventId = editingEventId;
    let uploadedPath: string | null = null;
    let uploadedSuccessfully = false;
    const previousPosterPath = currentPosterPath;

    try {
      const eventPayload = {
        title: form.title.trim(),
        event_type: form.event_type.trim(),
        event_date: null,
        description: form.description.trim(),
        location: form.location.trim() || null,
        starts_at: schedule.startsAt,
        ends_at: schedule.endsAt,
        summary: form.summary.trim(),
        is_featured: form.is_featured,
        additional_details: form.additional_details
          .map((detail) => ({ label: detail.label.trim(), value: detail.value.trim() }))
          .filter((detail) => detail.label || detail.value),
      };

      if (!eventId) {
        const { data, error } = await supabase
          .from('events')
          .insert({
            ...eventPayload,
            poster_storage_path: null,
            status: 'DRAFT',
          })
          .select('id')
          .single();

        if (error) throw new Error(error.message);
        if (!data?.id) throw new Error('The draft was created without returning its Event ID.');
        eventId = data.id;
        setEditingEventId(eventId);
      }

      if (posterFile && eventId) {
        const extension = getPosterExtension(posterFile);
        uploadedPath = `events/${eventId}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from(EVENT_POSTERS_BUCKET)
          .upload(uploadedPath, posterFile, {
            cacheControl: '3600',
            contentType: posterFile.type,
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`The draft record is saved, but the poster upload failed: ${uploadError.message}`);
        }
        uploadedSuccessfully = true;
      }

      const nextPosterPath = uploadedPath ?? currentPosterPath;
      if (targetStatus === 'PUBLISHED' && !nextPosterPath) {
        throw new Error('A published event needs an event poster. Please upload one before publishing.');
      }

      const { data: updatedEvent, error: updateError } = await supabase
        .from('events')
        .update({
          ...eventPayload,
          poster_storage_path: nextPosterPath,
          status: targetStatus,
        })
        .eq('id', eventId)
        .select('id')
        .maybeSingle();

      if (updateError) throw new Error(updateError.message);
      if (!updatedEvent?.id) {
        throw new Error('The Event update did not affect a record. It may no longer be available to this administrator. Refresh and try again.');
      }

      setCurrentPosterPath(nextPosterPath);
      if (uploadedPath) {
        const { data } = supabase.storage.from(EVENT_POSTERS_BUCKET).getPublicUrl(uploadedPath);
        setCurrentPosterUrl(data.publicUrl || null);
      }

      let cleanupNote = '';
      if (previousPosterPath && uploadedPath && previousPosterPath !== uploadedPath) {
        const cleaned = await removeUnreferencedPoster(previousPosterPath);
        if (!cleaned) {
          cleanupNote = ' The previous poster could not be removed automatically and remains stored safely.';
        }
      }

      await refresh();
      setNotice(`${STATUS_LABELS[targetStatus]} event saved successfully.${cleanupNote}`);
      setIsEditorOpen(false);
      setEditingEventId(null);
      setForm(EMPTY_FORM);
      setCurrentPosterPath(null);
      setCurrentPosterUrl(null);
      clearPosterSelection();
    } catch (error) {
      let message = error instanceof Error ? error.message : 'The event could not be saved. Please try again.';

      if (uploadedPath && uploadedSuccessfully) {
        const cleaned = await removeUnreferencedPoster(uploadedPath);
        if (!cleaned) message += ' The uploaded poster could not be cleaned up automatically; it remains stored safely.';
      }

      setFormError(message);
      if (eventId) setEditingEventId(eventId);
    } finally {
      setIsSaving(false);
    }
  }

  if (!canManage) {
    return (
      <div className="admin-events-management">
        <div className="directory-empty" role="alert">
          <h3>Administrator access required.</h3>
          <p>Events Management is available to authorized Admin #1 and Admin #2 accounts.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-events-management">
      <div className="admin-management-note">
        <p className="directory-copy">
          Manage chapter gatherings for the private community and public website from one shared Event record.
        </p>
        <p className="directory-note">Admin #1 and Admin #2 can create, update, publish and manage Events.</p>
      </div>

      <div className="admin-events-toolbar">
        <div>
          <p className="directory-label">Event records</p>
          <p className="directory-note">{events.length} total event{events.length === 1 ? '' : 's'} in the chapter calendar.</p>
        </div>
        <div className="admin-events-toolbar-actions">
          <button
            type="button"
            className="admin-action-btn"
            onClick={() => void refresh()}
            disabled={isLoading || isSaving}
          >
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </button>
          <button type="button" className="directory-encode-btn" onClick={openCreateForm} disabled={isSaving}>
            <Plus size={15} aria-hidden="true" /> New Event
          </button>
        </div>
      </div>

      {loadError && (
        <div className="admin-events-feedback admin-events-feedback-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="admin-action-btn" onClick={() => void refresh()} disabled={isLoading}>
            Try again
          </button>
        </div>
      )}
      {notice && <p className="admin-events-feedback admin-events-feedback-success" role="status">{notice}</p>}

      {isEditorOpen && (
        <form
          className="admin-events-form"
          onSubmit={(submitEvent) => {
            submitEvent.preventDefault();
            void saveEvent(false);
          }}
        >
          <div className="admin-events-form-heading">
            <div>
              <p className="directory-kicker">Event Workspace</p>
              <h3 className="admin-management-title">{editingEventId ? 'Edit Event' : 'Create Event'}</h3>
              <p className="directory-note">Event dates and times are entered and displayed in Philippine Time (PHT).</p>
            </div>
            <button type="button" className="admin-selected-member-close" onClick={closeEditor} disabled={isSaving}>
              <X size={14} aria-hidden="true" /> Close
            </button>
          </div>

          {formError && <p className="admin-events-feedback admin-events-feedback-error" role="alert">{formError}</p>}

          <div className="admin-events-form-grid">
            <label className="directory-field admin-events-field admin-events-field-wide">
              <span className="directory-label">Event title <span className="directory-required">*</span></span>
              <input className="directory-input" value={form.title} onChange={(event) => updateField('title', event.target.value)} maxLength={180} required disabled={isSaving} />
            </label>

            <label className="directory-field admin-events-field">
              <span className="directory-label">Event type <span className="directory-required">*</span></span>
              <input className="directory-input" value={form.event_type} onChange={(event) => updateField('event_type', event.target.value)} maxLength={80} placeholder="Reunion, Heritage, Service…" required disabled={isSaving} />
            </label>

            <label className="directory-field admin-events-field">
              <span className="directory-label">Location</span>
              <input className="directory-input" value={form.location} onChange={(event) => updateField('location', event.target.value)} maxLength={180} placeholder="Venue or location to be announced" disabled={isSaving} />
            </label>

            <label className="directory-field admin-events-field">
              <span className="directory-label">Starts at (PHT)</span>
              <input className="directory-input" type="datetime-local" value={form.starts_at} onChange={(event) => updateField('starts_at', event.target.value)} disabled={isSaving} />
            </label>

            <label className="directory-field admin-events-field">
              <span className="directory-label">Ends at (PHT)</span>
              <input className="directory-input" type="datetime-local" value={form.ends_at} onChange={(event) => updateField('ends_at', event.target.value)} disabled={isSaving} />
            </label>

            <label className="directory-field admin-events-field admin-events-field-wide">
              <span className="directory-label">Short summary</span>
              <textarea className="admin-events-textarea" value={form.summary} onChange={(event) => updateField('summary', event.target.value)} maxLength={500} rows={3} placeholder="A welcoming introduction for Event cards…" disabled={isSaving} />
            </label>

            <label className="directory-field admin-events-field admin-events-field-wide">
              <span className="directory-label">Event description <span className="directory-required">*</span></span>
              <textarea className="admin-events-textarea" value={form.description} onChange={(event) => updateField('description', event.target.value)} rows={6} placeholder="Share the purpose, program and useful information about this gathering…" required disabled={isSaving} />
            </label>

            <div className="directory-field admin-events-field admin-events-field-wide">
              <span className="directory-label">Event poster <span className="directory-required">(required to publish)</span></span>
              <div className="admin-events-poster-picker">
                {(posterPreviewUrl || currentPosterUrl) ? (
                  <img src={posterPreviewUrl || currentPosterUrl || ''} alt="Event poster preview" className="admin-events-poster-preview" />
                ) : (
                  <div className="admin-events-poster-placeholder"><FileImage size={26} aria-hidden="true" /><span>No poster selected</span></div>
                )}
                <div className="admin-events-poster-controls">
                  <input
                    ref={posterInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      if (!file) return;
                      try {
                        getPosterExtension(file);
                        setPosterFile(file);
                        setFormError(null);
                      } catch (error) {
                        setPosterFile(null);
                        event.target.value = '';
                        setFormError(error instanceof Error ? error.message : 'The selected poster is invalid.');
                      }
                    }}
                    disabled={isSaving}
                  />
                  <p className="directory-note">JPEG, PNG or WebP · maximum 50 MB. Replacing a poster keeps the existing one until the new poster is saved.</p>
                </div>
              </div>
            </div>

            <div className="directory-field admin-events-field admin-events-field-wide">
              <span className="directory-label">Additional details</span>
              {form.additional_details.map((detail, index) => (
                <div className="admin-events-detail-row" key={`${index}-${detail.label}`}>
                  <input className="directory-input" aria-label={`Additional detail ${index + 1} label`} placeholder="Label" value={detail.label} onChange={(event) => updateAdditionalDetail(index, 'label', event.target.value)} disabled={isSaving} />
                  <input className="directory-input" aria-label={`Additional detail ${index + 1} value`} placeholder="Information" value={detail.value} onChange={(event) => updateAdditionalDetail(index, 'value', event.target.value)} disabled={isSaving} />
                  <button type="button" className="admin-action-btn admin-action-btn-danger" onClick={() => setForm((current) => ({ ...current, additional_details: current.additional_details.filter((_, detailIndex) => detailIndex !== index) }))} disabled={isSaving} aria-label={`Remove additional detail ${index + 1}`}>
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              ))}
              <button type="button" className="admin-action-btn admin-events-add-detail" onClick={() => setForm((current) => ({ ...current, additional_details: [...current.additional_details, { label: '', value: '' }] }))} disabled={isSaving}>
                <Plus size={14} aria-hidden="true" /> Add detail
              </button>
            </div>

            <label className="directory-field admin-events-field">
              <span className="directory-label">Publication status</span>
              <select className="directory-select" value={form.status} onChange={(event) => updateField('status', event.target.value as EventStatus)} disabled={isSaving}>
                {(['DRAFT', 'PUBLISHED', 'POSTPONED', 'CANCELLED'] as EventStatus[]).map((status) => (
                  <option key={status} value={status}>{STATUS_LABELS[status]}</option>
                ))}
              </select>
            </label>

            <label className="admin-events-featured-toggle">
              <input type="checkbox" checked={form.is_featured} onChange={(event) => updateField('is_featured', event.target.checked)} disabled={isSaving} />
              <span><Sparkles size={15} aria-hidden="true" /> Feature this Event in the private community</span>
            </label>
          </div>

          <div className="admin-events-form-actions">
            <button type="button" className="admin-view-secondary admin-events-cancel" onClick={closeEditor} disabled={isSaving}>Cancel</button>
            <button type="button" className="admin-action-btn" onClick={() => void saveEvent(true)} disabled={isSaving}>
              <Save size={14} aria-hidden="true" /> Save as Draft
            </button>
            <button type="submit" className="directory-encode-btn" disabled={isSaving} aria-busy={isSaving}>
              {isSaving ? <RefreshCw size={14} className="admin-events-spinner" aria-hidden="true" /> : <Upload size={14} aria-hidden="true" />}
              {isSaving ? 'Saving…' : form.status === 'PUBLISHED' ? 'Save & Publish' : 'Save Event'}
            </button>
          </div>
        </form>
      )}

      <div className="admin-events-filters" aria-label="Filter Events by status">
        {(['ALL', 'DRAFT', 'PUBLISHED', 'POSTPONED', 'CANCELLED'] as EventFilter[]).map((status) => (
          <button
            key={status}
            type="button"
            className={`admin-events-filter ${filter === status ? 'admin-events-filter-active' : ''}`}
            onClick={() => setFilter(status)}
            aria-pressed={filter === status}
          >
            {status === 'ALL' ? 'All Events' : STATUS_LABELS[status]} <span>{counts[status]}</span>
          </button>
        ))}
      </div>

      {isLoading && events.length === 0 ? (
        <p className="admin-events-empty" role="status">Loading Event records…</p>
      ) : filteredEvents.length > 0 ? (
        <div className="admin-events-list">
          {filteredEvents.map((event) => (
            <article className="admin-events-list-item" key={event.id}>
              <div className="admin-events-list-poster">
                {event.poster_url ? <img src={event.poster_url} alt="" loading="lazy" /> : <ImagePlus size={24} aria-hidden="true" />}
              </div>
              <div className="admin-events-list-copy">
                <div className="admin-events-list-title-row">
                  <h4>{event.title}</h4>
                  <span className={`admin-events-status admin-events-status-${event.status.toLowerCase()}`}>{STATUS_LABELS[event.status]}</span>
                  {event.is_featured && <span className="admin-events-featured-label"><Sparkles size={11} aria-hidden="true" /> Private Featured</span>}
                </div>
                <p className="admin-events-list-type">{event.event_type}</p>
                <p className="admin-events-list-schedule"><CalendarDays size={13} aria-hidden="true" /> {getEventScheduleLabel(event)}</p>
                {event.location && <p className="admin-events-list-location">{event.location}</p>}
              </div>
              <div className="admin-events-list-actions">
                <button type="button" className="admin-action-btn" onClick={() => openEditForm(event)} disabled={isSaving}>
                  <Pencil size={13} aria-hidden="true" /> Edit
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="admin-events-empty">
          <CalendarDays size={25} strokeWidth={1.5} aria-hidden="true" />
          <h3>{filter === 'ALL' ? 'Your chapter calendar is ready.' : `No ${STATUS_LABELS[filter].toLowerCase()} Events.`}</h3>
          <p>{filter === 'ALL' ? 'Create the first Event when your chapter is ready to share a gathering.' : 'Events with this status will appear here.'}</p>
          {filter === 'ALL' && <button type="button" className="directory-encode-btn" onClick={openCreateForm}><Plus size={14} aria-hidden="true" /> Create an Event</button>}
        </div>
      )}
    </div>
  );
}

export default AdminEventsManagementSection;
