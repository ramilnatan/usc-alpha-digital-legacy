-- ============================================================================
-- USC ALPHA — A DIGITAL LEGACY
-- HISTORICAL DOCUMENTS + PRIVATE GALLERY SECURITY
-- DEPLOYED V3 FOUNDATION MIGRATION — REVIEW DRAFT PRESERVED SEPARATELY
-- ============================================================================
-- Project: yipzfgwarhroshymsths
-- Draft date: 2026-11-17
--
-- PURPOSE
--   Replace the V1 single-table metadata design with separated public-safe
--   document data, restricted administrative metadata, and a dedicated,
--   append-only historical-document audit trail.
--
-- APPROVED ACCESS MODEL USED BY THIS DRAFT
--   Historical documents:
--     Public visitors: PUBLISHED and explicitly approved ARCHIVED_PUBLIC only.
--     Active members: PUBLISHED and explicitly approved ARCHIVED_PUBLIC only.
--     Admin #2: read-only access to all versions and internal document metadata.
--     Admin #1: create/edit drafts, publish, archive, approve/withdraw public
--               archived visibility, and delete eligible drafts.
--
--   Private Gallery:
--     Public visitors: no table access.
--     Active members: SELECT published items only.
--     Admin #1 and Admin #2: full table management.
--
-- PRESERVATION MODEL
--   - One permanent series ID represents one historical document series.
--   - A series-owned next_version_number is incremented under a row lock.
--     A deleted draft's version number is therefore never reused.
--   - Public document objects use historical-documents/public/.
--     Restricted supporting evidence uses historical-documents/admin-evidence/.
--     This split lets the later Storage policies keep source evidence private.
--   - Every assigned historical Storage path is permanently reserved in a
--     private append-only registry: both public document files and restricted
--     admin-evidence files. Draft path changes and deletion never release an
--     old reservation. No reserved path can be reused by any later version.
--   - Published/archived document content cannot be edited or deleted.
--   - A new publication archives the old current version and publishes the
--     new draft inside one RPC transaction.
--   - Historical document audit records retain Master Member UUID attribution,
--     not Auth UUIDs. Master Member identity is preserved by FK restrictions.
--
-- IMPORTANT SECURITY DESIGN
--   - Public-safe fields remain in public.historical_documents.
--   - Internal reasons, evidence references, and actor attribution live in
--     public.historical_document_admin_metadata, readable only by Admin #1/#2.
--   - Audit records live in a dedicated table. The existing organization-wide
--     public.audit_logs table is deliberately not broadened or modified.
--   - Direct API DML on historical document tables is revoked. Mutations use
--     authenticated RPCs that explicitly require active Admin #1 authorization.
--   - RPCs are SECURITY DEFINER only because direct table DML is withheld.
--     Every mutation RPC checks auth.uid() through a private helper, verifies
--     active Admin #1 authority, uses SET search_path = '', and fully qualifies
--     database objects. EXECUTE is revoked from PUBLIC/anon.
--   - Supabase's security advisor may report authenticated SECURITY DEFINER
--     RPCs. These are intentional, narrowly scoped endpoints and must be
--     reviewed individually before deployment.
--
-- SCOPE EXCLUSIONS — DO NOT ADD TO THIS FILE
--   - public.faqs
--   - public.contact_messages
--   - public.events / public.event_photos
--   - public.milestones
--   - public.by_laws
--   - storage.buckets
--   - storage.objects or any Storage RLS policy
--   - The existing public.audit_logs table or its policies
--
-- STORAGE NOTE
--   This draft does not create Storage object policies or upload/delete files.
--   The bucket usc-alpha-media remains private. Historical file access and
--   source-evidence access must be implemented in a separate reviewed phase.
--   Storage files must be operated through the Supabase Storage API, never by
--   directly inserting/updating/deleting storage.objects rows. The registry
--   records path-key ownership only; it does not upload, verify, download, or
--   delete Storage objects. A reservation remains even if no object is ever
--   uploaded or an object is later removed.
--
-- EXECUTION STATUS
--   Applied to project yipzfgwarhroshymsths as migration version
--   20261117145002 (historical_documents_private_gallery_v3).
--   The original review-only design artifact remains unchanged in docs/security-review.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. PREFLIGHT — FAIL CLOSED IF PRODUCTION DRIFTED
-- ----------------------------------------------------------------------------
-- At last inspection (2026-11-17), historical_documents and gallery_items
-- were empty, had no policies, and had RLS disabled. This preflight requires
-- those assumptions to remain true before this proposal is even considered.
--
-- It also refuses name collisions for the new tables/functions/triggers.
-- This is not an idempotent migration; collisions must be reconciled, not
-- silently skipped.

DO $preflight$
DECLARE
    v_docs_rls boolean;
    v_gallery_rls boolean;
BEGIN
    IF EXISTS (SELECT 1 FROM public.historical_documents) THEN
        RAISE EXCEPTION
            'STOP: historical_documents is no longer empty. Reconcile existing records before reviewing this draft for deployment.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.gallery_items
        WHERE storage_path IS NULL
           OR storage_path NOT LIKE 'gallery/%'
           OR pg_catalog.length(storage_path) <= pg_catalog.length('gallery/')
    ) THEN
        RAISE EXCEPTION
            'STOP: gallery_items contains a path outside the approved gallery/ prefix.';
    END IF;

    SELECT c.relrowsecurity
      INTO v_docs_rls
    FROM pg_catalog.pg_class AS c
    WHERE c.oid = 'public.historical_documents'::pg_catalog.regclass;

    SELECT c.relrowsecurity
      INTO v_gallery_rls
    FROM pg_catalog.pg_class AS c
    WHERE c.oid = 'public.gallery_items'::pg_catalog.regclass;

    IF v_docs_rls IS DISTINCT FROM false OR v_gallery_rls IS DISTINCT FROM false THEN
        RAISE EXCEPTION
            'STOP: RLS state changed since inspection. Re-inspect both tables and revise this draft.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('historical_documents', 'gallery_items')
    ) THEN
        RAISE EXCEPTION
            'STOP: one or more policies now exist on the in-scope tables. Reconcile policy changes before reviewing this draft.';
    END IF;

    IF pg_catalog.to_regclass('public.historical_document_series') IS NOT NULL
       OR pg_catalog.to_regclass('public.historical_document_storage_path_reservations') IS NOT NULL
       OR pg_catalog.to_regclass('public.historical_document_admin_metadata') IS NOT NULL
       OR pg_catalog.to_regclass('public.historical_document_audit') IS NOT NULL
    THEN
        RAISE EXCEPTION
            'STOP: a proposed V3 table name already exists. Inspect and reconcile; do not overwrite it.';
    END IF;

    IF pg_catalog.to_regprocedure('public._historical_document_require_admin_1()') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.create_historical_document_series(text,text)') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.create_historical_document_draft(uuid,text,text,date,text,text,text,text)') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.update_historical_document_draft(uuid,text,text,date,text,text,text,text)') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.guard_historical_document_lifecycle()') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.reserve_historical_document_storage_path()') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.reserve_historical_document_admin_evidence_path()') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.prevent_historical_document_storage_path_reservation_mutation()') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.require_historical_document_admin_metadata()') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.prevent_historical_document_audit_mutation()') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.publish_historical_document_version(uuid,text)') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.archive_historical_document_version(uuid,text)') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.approve_archived_historical_document_public_access(uuid,text)') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.withdraw_archived_historical_document_public_access(uuid,text)') IS NOT NULL
       OR pg_catalog.to_regprocedure('public.delete_historical_document_draft(uuid,text)') IS NOT NULL
    THEN
        RAISE EXCEPTION
            'STOP: a proposed V3 function signature already exists. Inspect and reconcile; do not replace it.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS t
        JOIN pg_catalog.pg_class AS c ON c.oid = t.tgrelid
        JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
        WHERE NOT t.tgisinternal
          AND n.nspname = 'public'
          AND t.tgname IN (
              'trg_historical_documents_reserve_storage_path',
              'trg_historical_document_admin_metadata_reserve_evidence_path',
              'trg_historical_document_storage_path_reservations_no_row_mutation',
              'trg_historical_document_storage_path_reservations_no_truncate'
          )
    ) THEN
        RAISE EXCEPTION
            'STOP: a proposed V3 trigger name already exists. Inspect and reconcile; do not replace it.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname = 'is_current_user_admin_1'
          AND pg_catalog.pg_get_function_identity_arguments(p.oid) = ''
    ) THEN
        RAISE EXCEPTION
            'STOP: the approved is_current_user_admin_1() authorization helper is missing.';
    END IF;
END;
$preflight$;


-- Additional deployment-time checks against the live project catalog.
DO $deployment_preflight$
BEGIN
    IF pg_catalog.to_regprocedure('public.is_current_user_admin_2()') IS NULL
       OR pg_catalog.to_regprocedure('public.is_current_user_authenticated_member()') IS NULL
    THEN
        RAISE EXCEPTION 'STOP: Admin #2 or active-member authorization helper is missing.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS t
        JOIN pg_catalog.pg_class AS c ON c.oid = t.tgrelid
        JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
        WHERE NOT t.tgisinternal
          AND n.nspname = 'public'
          AND (
              (c.relname = 'historical_documents'
               AND t.tgname IN (
                   'trg_historical_documents_guard_lifecycle',
                   'trg_historical_documents_require_admin_metadata'
               ))
              OR
              (c.relname = 'historical_document_admin_metadata'
               AND t.tgname = 'trg_historical_document_admin_metadata_reserve_evidence_path')
          )
    ) THEN
        RAISE EXCEPTION 'STOP: A V3 lifecycle or metadata trigger name already exists.';
    END IF;
END;
$deployment_preflight$;

-- ----------------------------------------------------------------------------
-- 1. PERMANENT DOCUMENT SERIES IDENTITY
-- ----------------------------------------------------------------------------
-- next_version_number is intentionally not granted to API roles. The RPC
-- increments it while holding the series row lock, preventing version reuse.

CREATE TABLE public.historical_document_series (
    id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    series_key text NOT NULL,
    series_title text NOT NULL,
    next_version_number integer NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),

    CONSTRAINT historical_document_series_key_unique UNIQUE (series_key),
    CONSTRAINT historical_document_series_key_format
        CHECK (series_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT historical_document_series_title_not_blank
        CHECK (pg_catalog.length(pg_catalog.btrim(series_title)) > 0),
    CONSTRAINT historical_document_series_next_version_positive
        CHECK (next_version_number > 0)
);


-- ----------------------------------------------------------------------------
-- 2. PUBLIC-SAFE VERSION FIELDS ON THE EXISTING DOCUMENT TABLE
-- ----------------------------------------------------------------------------
-- historical_documents already exists and currently contains zero rows.
-- Keep its existing id/title/storage_path/created_at/updated_at columns and
-- existing updated_at trigger. Add only public-safe version fields here.

ALTER TABLE public.historical_documents
    ADD COLUMN document_series_id uuid NOT NULL,
    ADD COLUMN version_number integer NOT NULL,
    ADD COLUMN revision_date date NOT NULL,
    ADD COLUMN public_change_summary text NOT NULL,
    ADD COLUMN publication_status text NOT NULL DEFAULT 'DRAFT',
    ADD COLUMN published_at timestamptz,
    ADD COLUMN archived_at timestamptz,
    ADD COLUMN public_access_approved_at timestamptz,

    ADD CONSTRAINT historical_documents_series_fk
        FOREIGN KEY (document_series_id)
        REFERENCES public.historical_document_series(id)
        ON DELETE RESTRICT,

    ADD CONSTRAINT historical_documents_series_version_unique
        UNIQUE (document_series_id, version_number),

    ADD CONSTRAINT historical_documents_storage_path_unique
        UNIQUE (storage_path),

    ADD CONSTRAINT historical_documents_version_positive
        CHECK (version_number > 0),

    ADD CONSTRAINT historical_documents_title_not_blank
        CHECK (pg_catalog.length(pg_catalog.btrim(title)) > 0),

    ADD CONSTRAINT historical_documents_summary_not_blank
        CHECK (pg_catalog.length(pg_catalog.btrim(public_change_summary)) > 0),

    ADD CONSTRAINT historical_documents_storage_prefix
        CHECK (
            storage_path LIKE 'historical-documents/public/%'
            AND pg_catalog.length(storage_path) > pg_catalog.length('historical-documents/public/')
        ),

    ADD CONSTRAINT historical_documents_status_valid
        CHECK (
            publication_status IN (
                'DRAFT',
                'PUBLISHED',
                'ARCHIVED',
                'ARCHIVED_PUBLIC'
            )
        ),

    ADD CONSTRAINT historical_documents_publication_timestamps_valid
        CHECK (
            (
                publication_status = 'DRAFT'
                AND published_at IS NULL
                AND archived_at IS NULL
                AND public_access_approved_at IS NULL
            )
            OR
            (
                publication_status = 'PUBLISHED'
                AND published_at IS NOT NULL
                AND archived_at IS NULL
                AND public_access_approved_at IS NULL
            )
            OR
            (
                publication_status = 'ARCHIVED'
                AND published_at IS NOT NULL
                AND archived_at IS NOT NULL
                AND public_access_approved_at IS NULL
            )
            OR
            (
                publication_status = 'ARCHIVED_PUBLIC'
                AND published_at IS NOT NULL
                AND archived_at IS NOT NULL
                AND public_access_approved_at IS NOT NULL
            )
        );

CREATE UNIQUE INDEX historical_documents_one_current_published_version_idx
    ON public.historical_documents (document_series_id)
    WHERE publication_status = 'PUBLISHED';

CREATE INDEX historical_documents_series_status_idx
    ON public.historical_documents (document_series_id, publication_status, version_number DESC);


-- ----------------------------------------------------------------------------
-- 2A. PERMANENT STORAGE-PATH RESERVATION REGISTRY
-- ----------------------------------------------------------------------------
-- This table permanently claims public-document and admin-evidence Storage
-- paths. It has no FK to historical_documents by design: reservations must
-- survive DRAFT deletion. document_id is a historical identity pointer, while
-- the series FK preserves the permanent series identity. The path is the
-- primary key, so no assigned path can be inserted again, even after path edits
-- or DRAFT deletion. The registry is internal and has no API-role grants.

CREATE TABLE public.historical_document_storage_path_reservations (
    storage_path text PRIMARY KEY,
    path_kind text NOT NULL,
    document_series_id uuid NOT NULL
        REFERENCES public.historical_document_series(id)
        ON DELETE RESTRICT,
    version_number integer NOT NULL,
    document_id uuid NOT NULL,
    reserved_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),

    CONSTRAINT historical_document_storage_path_reservation_kind_valid
        CHECK (path_kind IN ('PUBLIC_DOCUMENT', 'ADMIN_EVIDENCE')),
    CONSTRAINT historical_document_storage_path_reservation_path_valid
        CHECK (
            storage_path = pg_catalog.btrim(storage_path)
            AND (
                (
                    path_kind = 'PUBLIC_DOCUMENT'
                    AND storage_path LIKE 'historical-documents/public/%'
                    AND pg_catalog.length(storage_path) > pg_catalog.length('historical-documents/public/')
                )
                OR
                (
                    path_kind = 'ADMIN_EVIDENCE'
                    AND storage_path LIKE 'historical-documents/admin-evidence/%'
                    AND pg_catalog.length(storage_path) > pg_catalog.length('historical-documents/admin-evidence/')
                )
            )
        ),
    CONSTRAINT historical_document_storage_path_reservation_version_positive
        CHECK (version_number > 0)
);

CREATE INDEX historical_document_storage_path_reservations_version_idx
    ON public.historical_document_storage_path_reservations (
        document_series_id,
        version_number,
        reserved_at
    );


-- ----------------------------------------------------------------------------
-- 3. RESTRICTED ADMINISTRATIVE METADATA
-- ----------------------------------------------------------------------------
-- Admin #1 and Admin #2 may read this table. Only the Admin #1 RPCs below
-- may mutate it. Actor attribution uses permanent Master Member UUIDs rather
-- than Auth UUIDs. ON DELETE RESTRICT helps preserve that identity history.

CREATE TABLE public.historical_document_admin_metadata (
    document_id uuid PRIMARY KEY
        REFERENCES public.historical_documents(id)
        ON DELETE CASCADE,

    change_reason text NOT NULL,
    source_reference text,
    source_evidence_path text,

    uploaded_by_master_member_id uuid NOT NULL
        REFERENCES public.master_members(id)
        ON DELETE RESTRICT,
    uploaded_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),

    published_by_master_member_id uuid
        REFERENCES public.master_members(id)
        ON DELETE RESTRICT,

    archived_by_master_member_id uuid
        REFERENCES public.master_members(id)
        ON DELETE RESTRICT,

    last_public_access_approved_at timestamptz,
    last_public_access_approved_by_master_member_id uuid
        REFERENCES public.master_members(id)
        ON DELETE RESTRICT,
    last_public_access_approval_reason text,

    CONSTRAINT historical_document_admin_reason_not_blank
        CHECK (pg_catalog.length(pg_catalog.btrim(change_reason)) > 0),

    CONSTRAINT historical_document_admin_evidence_prefix
        CHECK (
            source_evidence_path IS NULL
            OR (
                source_evidence_path LIKE 'historical-documents/admin-evidence/%'
                AND pg_catalog.length(source_evidence_path) > pg_catalog.length('historical-documents/admin-evidence/')
            )
        ),

    CONSTRAINT historical_document_admin_approval_fields_consistent
        CHECK (
            (
                last_public_access_approved_at IS NULL
                AND last_public_access_approved_by_master_member_id IS NULL
                AND last_public_access_approval_reason IS NULL
            )
            OR
            (
                last_public_access_approved_at IS NOT NULL
                AND last_public_access_approved_by_master_member_id IS NOT NULL
                AND last_public_access_approval_reason IS NOT NULL
                AND pg_catalog.length(pg_catalog.btrim(last_public_access_approval_reason)) > 0
            )
        )
);


-- ----------------------------------------------------------------------------
-- 4. DEDICATED HISTORICAL-DOCUMENT AUDIT TRAIL
-- ----------------------------------------------------------------------------
-- Do not grant access to the existing organization-wide audit_logs table.
-- document_id is intentionally a historical UUID snapshot with no FK:
-- deleting an eligible DRAFT must not rewrite/delete its audit event.
-- series_id and actor_master_member_id remain protected by FKs.

CREATE TABLE public.historical_document_audit (
    id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    document_series_id uuid NOT NULL
        REFERENCES public.historical_document_series(id)
        ON DELETE RESTRICT,
    document_id uuid,
    actor_master_member_id uuid NOT NULL
        REFERENCES public.master_members(id)
        ON DELETE RESTRICT,
    event_type text NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
    details jsonb NOT NULL DEFAULT '{}'::jsonb,

    CONSTRAINT historical_document_audit_event_type_valid
        CHECK (
            event_type IN (
                'SERIES_CREATED',
                'DRAFT_CREATED',
                'DRAFT_UPDATED',
                'VERSION_PUBLISHED',
                'VERSION_ARCHIVED',
                'ARCHIVED_PUBLIC_APPROVED',
                'ARCHIVED_PUBLIC_WITHDRAWN',
                'DRAFT_DELETED'
            )
        ),

    CONSTRAINT historical_document_audit_details_object
        CHECK (pg_catalog.jsonb_typeof(details) = 'object')
);

CREATE INDEX historical_document_audit_series_time_idx
    ON public.historical_document_audit (document_series_id, occurred_at DESC);

CREATE INDEX historical_document_audit_document_time_idx
    ON public.historical_document_audit (document_id, occurred_at DESC);


-- ----------------------------------------------------------------------------
-- 5. RLS ENABLEMENT FOR NEW TABLES
-- ----------------------------------------------------------------------------

ALTER TABLE public.historical_document_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historical_document_storage_path_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historical_document_admin_metadata ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historical_document_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historical_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;


-- ----------------------------------------------------------------------------
-- 6. HISTORICAL DOCUMENT IMMUTABILITY TRIGGER
-- ----------------------------------------------------------------------------
-- Insert: DRAFT only, active Admin #1 only.
-- Update transitions allowed:
--   DRAFT -> DRAFT
--   DRAFT -> PUBLISHED
--   PUBLISHED -> ARCHIVED
--   ARCHIVED -> ARCHIVED_PUBLIC
--   ARCHIVED_PUBLIC -> ARCHIVED
-- Published/archived content fields cannot be changed.
-- Delete: DRAFT only, Admin #1 only.

CREATE FUNCTION public.guard_historical_document_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    IF NOT public.is_current_user_admin_1() THEN
        RAISE EXCEPTION 'Active Admin #1 authorization required for historical document mutation.'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.publication_status <> 'DRAFT' THEN
            RAISE EXCEPTION 'A historical document version must be created as DRAFT.'
                USING ERRCODE = '22023';
        END IF;

        NEW.published_at := NULL;
        NEW.archived_at := NULL;
        NEW.public_access_approved_at := NULL;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF OLD.publication_status <> 'DRAFT' THEN
            RAISE EXCEPTION 'Published and archived historical document versions cannot be deleted.'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF OLD.publication_status = 'DRAFT' THEN
            IF NEW.publication_status NOT IN ('DRAFT', 'PUBLISHED') THEN
                RAISE EXCEPTION 'A DRAFT may remain DRAFT or transition to PUBLISHED only.'
                    USING ERRCODE = '22023';
            END IF;

            IF ROW(
                NEW.id,
                NEW.document_series_id,
                NEW.version_number,
                NEW.created_at
            ) IS DISTINCT FROM ROW(
                OLD.id,
                OLD.document_series_id,
                OLD.version_number,
                OLD.created_at
            ) THEN
                RAISE EXCEPTION 'Document identity, series, version number, and creation time are immutable.'
                    USING ERRCODE = '42501';
            END IF;

            IF NEW.publication_status = 'DRAFT' THEN
                NEW.published_at := NULL;
                NEW.archived_at := NULL;
                NEW.public_access_approved_at := NULL;
            ELSE
                NEW.published_at := pg_catalog.clock_timestamp();
                NEW.archived_at := NULL;
                NEW.public_access_approved_at := NULL;
            END IF;

            RETURN NEW;
        END IF;

        -- Published and archived document content is immutable.
        IF ROW(
            NEW.id,
            NEW.document_series_id,
            NEW.version_number,
            NEW.title,
            NEW.storage_path,
            NEW.revision_date,
            NEW.public_change_summary,
            NEW.created_at
        ) IS DISTINCT FROM ROW(
            OLD.id,
            OLD.document_series_id,
            OLD.version_number,
            OLD.title,
            OLD.storage_path,
            OLD.revision_date,
            OLD.public_change_summary,
            OLD.created_at
        ) THEN
            RAISE EXCEPTION 'Published and archived document content is immutable. Create a new version instead.'
                USING ERRCODE = '42501';
        END IF;

        IF OLD.publication_status = 'PUBLISHED'
           AND NEW.publication_status = 'ARCHIVED'
        THEN
            NEW.published_at := OLD.published_at;
            NEW.archived_at := pg_catalog.clock_timestamp();
            NEW.public_access_approved_at := NULL;
            RETURN NEW;
        END IF;

        IF OLD.publication_status = 'ARCHIVED'
           AND NEW.publication_status = 'ARCHIVED_PUBLIC'
        THEN
            NEW.published_at := OLD.published_at;
            NEW.archived_at := OLD.archived_at;
            NEW.public_access_approved_at := pg_catalog.clock_timestamp();
            RETURN NEW;
        END IF;

        IF OLD.publication_status = 'ARCHIVED_PUBLIC'
           AND NEW.publication_status = 'ARCHIVED'
        THEN
            NEW.published_at := OLD.published_at;
            NEW.archived_at := OLD.archived_at;
            NEW.public_access_approved_at := NULL;
            RETURN NEW;
        END IF;

        RAISE EXCEPTION 'Invalid historical document publication-status transition.'
            USING ERRCODE = '22023';
    END IF;

    RAISE EXCEPTION 'Unsupported trigger operation.';
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_historical_document_lifecycle()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER trg_historical_documents_guard_lifecycle
BEFORE INSERT OR UPDATE OR DELETE
ON public.historical_documents
FOR EACH ROW
EXECUTE FUNCTION public.guard_historical_document_lifecycle();


-- ----------------------------------------------------------------------------
-- 6A. RESERVE EVERY ASSIGNED STORAGE PATH PERMANENTLY
-- ----------------------------------------------------------------------------
-- The document lifecycle guard restricts document writes to active Admin #1;
-- administrative metadata is mutated only by the Admin #1 RPCs, with direct API
-- DML withheld. These SECURITY INVOKER triggers record the first path and each
-- genuinely new path assigned during DRAFT edits. They never release an older
-- reservation. If a path was used before, the registry primary key rejects it.
-- If this document's path is unchanged during an UPDATE, no duplicate
-- reservation is attempted. Any reservation insert is in the same transaction
-- as the document write, so a failed RPC rolls back both.

CREATE FUNCTION public.reserve_historical_document_storage_path()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW.storage_path IS NOT DISTINCT FROM OLD.storage_path THEN
            RETURN NEW;
        END IF;
    END IF;

    IF NEW.storage_path IS NULL
       OR NEW.storage_path <> pg_catalog.btrim(NEW.storage_path)
       OR NEW.storage_path NOT LIKE 'historical-documents/public/%'
       OR pg_catalog.length(NEW.storage_path) <= pg_catalog.length('historical-documents/public/')
    THEN
        RAISE EXCEPTION 'A valid public historical-document Storage path is required for reservation.'
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.historical_document_storage_path_reservations (
        storage_path,
        path_kind,
        document_series_id,
        version_number,
        document_id
    )
    VALUES (
        NEW.storage_path,
        'PUBLIC_DOCUMENT',
        NEW.document_series_id,
        NEW.version_number,
        NEW.id
    );

    RETURN NEW;
EXCEPTION
    WHEN unique_violation THEN
        RAISE EXCEPTION 'This historical-document Storage path has already been permanently reserved and cannot be reused.'
            USING ERRCODE = '23505';
END;
$function$;

REVOKE ALL ON FUNCTION public.reserve_historical_document_storage_path()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER trg_historical_documents_reserve_storage_path
BEFORE INSERT OR UPDATE OF storage_path
ON public.historical_documents
FOR EACH ROW
EXECUTE FUNCTION public.reserve_historical_document_storage_path();


-- Restricted source-evidence paths are stored in administrative metadata.
-- They use the same global registry, but retain their own private prefix and
-- path_kind. Clearing or changing an evidence pointer never releases its old
-- path. The document row supplies the permanent series/version attribution.
CREATE FUNCTION public.reserve_historical_document_admin_evidence_path()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
    v_series_id uuid;
    v_version_number integer;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW.source_evidence_path IS NOT DISTINCT FROM OLD.source_evidence_path THEN
            RETURN NEW;
        END IF;
    END IF;

    IF NEW.source_evidence_path IS NULL THEN
        RETURN NEW;
    END IF;

    IF NEW.source_evidence_path <> pg_catalog.btrim(NEW.source_evidence_path)
       OR NEW.source_evidence_path NOT LIKE 'historical-documents/admin-evidence/%'
       OR pg_catalog.length(NEW.source_evidence_path) <= pg_catalog.length('historical-documents/admin-evidence/')
    THEN
        RAISE EXCEPTION 'A valid restricted historical-document evidence Storage path is required for reservation.'
            USING ERRCODE = '22023';
    END IF;

    SELECT d.document_series_id, d.version_number
      INTO v_series_id, v_version_number
    FROM public.historical_documents AS d
    WHERE d.id = NEW.document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The historical document version for this evidence path was not found.'
            USING ERRCODE = '23503';
    END IF;

    INSERT INTO public.historical_document_storage_path_reservations (
        storage_path,
        path_kind,
        document_series_id,
        version_number,
        document_id
    )
    VALUES (
        NEW.source_evidence_path,
        'ADMIN_EVIDENCE',
        v_series_id,
        v_version_number,
        NEW.document_id
    );

    RETURN NEW;
EXCEPTION
    WHEN unique_violation THEN
        RAISE EXCEPTION 'This historical-document Storage path has already been permanently reserved and cannot be reused.'
            USING ERRCODE = '23505';
END;
$function$;

REVOKE ALL ON FUNCTION public.reserve_historical_document_admin_evidence_path()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER trg_historical_document_admin_metadata_reserve_evidence_path
BEFORE INSERT OR UPDATE OF source_evidence_path
ON public.historical_document_admin_metadata
FOR EACH ROW
EXECUTE FUNCTION public.reserve_historical_document_admin_evidence_path();


-- Guard the reservation history itself. No API role receives table privileges;
-- these triggers add defense in depth against UPDATE, DELETE, and TRUNCATE.
CREATE FUNCTION public.prevent_historical_document_storage_path_reservation_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    RAISE EXCEPTION 'Historical document Storage path reservations are permanent and cannot be changed, deleted, or truncated.'
        USING ERRCODE = '42501';
END;
$function$;

REVOKE ALL ON FUNCTION public.prevent_historical_document_storage_path_reservation_mutation()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER trg_historical_document_storage_path_reservations_no_row_mutation
BEFORE UPDATE OR DELETE
ON public.historical_document_storage_path_reservations
FOR EACH ROW
EXECUTE FUNCTION public.prevent_historical_document_storage_path_reservation_mutation();

CREATE TRIGGER trg_historical_document_storage_path_reservations_no_truncate
BEFORE TRUNCATE
ON public.historical_document_storage_path_reservations
FOR EACH STATEMENT
EXECUTE FUNCTION public.prevent_historical_document_storage_path_reservation_mutation();


-- ----------------------------------------------------------------------------
-- 7. REQUIRE ADMIN METADATA FOR EVERY DOCUMENT VERSION
-- ----------------------------------------------------------------------------
-- The draft-creation RPC inserts the document and its metadata in one
-- transaction. This deferred constraint trigger verifies the pair exists
-- at transaction end, not between the two inserts.

CREATE FUNCTION public.require_historical_document_admin_metadata()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.historical_document_admin_metadata AS m
        WHERE m.document_id = NEW.id
    ) THEN
        RAISE EXCEPTION 'Every historical document version requires administrative metadata.'
            USING ERRCODE = '23514';
    END IF;

    RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.require_historical_document_admin_metadata()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE CONSTRAINT TRIGGER trg_historical_documents_require_admin_metadata
AFTER INSERT
ON public.historical_documents
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION public.require_historical_document_admin_metadata();


-- ----------------------------------------------------------------------------
-- 8. APPEND-ONLY AUDIT PROTECTION
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.prevent_historical_document_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
    RAISE EXCEPTION 'Historical document audit records are append-only and cannot be changed or deleted.'
        USING ERRCODE = '42501';
END;
$function$;

REVOKE ALL ON FUNCTION public.prevent_historical_document_audit_mutation()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER trg_historical_document_audit_append_only
BEFORE UPDATE OR DELETE
ON public.historical_document_audit
FOR EACH ROW
EXECUTE FUNCTION public.prevent_historical_document_audit_mutation();


-- ----------------------------------------------------------------------------
-- 9. INTERNAL ADMIN #1 ACTOR RESOLUTION
-- ----------------------------------------------------------------------------
-- No EXECUTE grant is given to API roles. It is called by the tightly
-- controlled SECURITY DEFINER mutation RPCs below.

CREATE FUNCTION public._historical_document_require_admin_1()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor_master_member_id uuid;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_current_user_admin_1() THEN
        RAISE EXCEPTION 'Active Admin #1 authorization required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT maa.master_member_id
      INTO v_actor_master_member_id
    FROM public.member_auth_accounts AS maa
    JOIN public.master_members AS mm
      ON mm.id = maa.master_member_id
    WHERE maa.auth_user_id = auth.uid()
      AND mm.active IS TRUE;

    IF v_actor_master_member_id IS NULL THEN
        RAISE EXCEPTION 'Admin #1 Master Member identity could not be resolved.'
            USING ERRCODE = '42501';
    END IF;

    RETURN v_actor_master_member_id;
END;
$function$;

REVOKE ALL ON FUNCTION public._historical_document_require_admin_1()
    FROM PUBLIC, anon, authenticated, service_role;


-- ----------------------------------------------------------------------------
-- 10. ADMIN #1 RPC — CREATE A DOCUMENT SERIES
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.create_historical_document_series(
    p_series_key text,
    p_series_title text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor uuid;
    v_series_id uuid;
    v_series_key text;
    v_series_title text;
BEGIN
    v_actor := public._historical_document_require_admin_1();

    v_series_key := pg_catalog.lower(pg_catalog.btrim(p_series_key));
    v_series_title := pg_catalog.btrim(p_series_title);

    IF v_series_key IS NULL OR v_series_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
        RAISE EXCEPTION 'Series key must use lowercase letters, numbers, and single hyphens.'
            USING ERRCODE = '22023';
    END IF;

    IF v_series_title IS NULL OR v_series_title = '' THEN
        RAISE EXCEPTION 'Series title is required.'
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.historical_document_series (
        series_key,
        series_title
    )
    VALUES (
        v_series_key,
        v_series_title
    )
    RETURNING id INTO v_series_id;

    INSERT INTO public.historical_document_audit (
        document_series_id,
        actor_master_member_id,
        event_type,
        details
    )
    VALUES (
        v_series_id,
        v_actor,
        'SERIES_CREATED',
        pg_catalog.jsonb_build_object(
            'series_key', v_series_key,
            'series_title', v_series_title
        )
    );

    RETURN v_series_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_historical_document_series(text, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_historical_document_series(text, text)
    TO authenticated;


-- ----------------------------------------------------------------------------
-- 11. ADMIN #1 RPC — CREATE A DRAFT VERSION
-- ----------------------------------------------------------------------------
-- Version number is generated from the locked series row. Callers cannot
-- choose/reuse a version number themselves.

CREATE FUNCTION public.create_historical_document_draft(
    p_document_series_id uuid,
    p_title text,
    p_storage_path text,
    p_revision_date date,
    p_public_change_summary text,
    p_change_reason text,
    p_source_reference text DEFAULT NULL,
    p_source_evidence_path text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor uuid;
    v_next_version integer;
    v_document_id uuid;
    v_title text;
    v_public_summary text;
    v_change_reason text;
    v_storage_path text;
    v_source_reference text;
    v_source_evidence_path text;
BEGIN
    v_actor := public._historical_document_require_admin_1();

    v_title := pg_catalog.btrim(p_title);
    v_public_summary := pg_catalog.btrim(p_public_change_summary);
    v_change_reason := pg_catalog.btrim(p_change_reason);
    v_storage_path := pg_catalog.btrim(p_storage_path);
    v_source_reference := NULLIF(pg_catalog.btrim(p_source_reference), '');
    v_source_evidence_path := NULLIF(pg_catalog.btrim(p_source_evidence_path), '');

    IF p_document_series_id IS NULL THEN
        RAISE EXCEPTION 'Document series ID is required.' USING ERRCODE = '22023';
    END IF;
    IF v_title IS NULL OR v_title = '' THEN
        RAISE EXCEPTION 'Document title is required.' USING ERRCODE = '22023';
    END IF;
    IF v_public_summary IS NULL OR v_public_summary = '' THEN
        RAISE EXCEPTION 'Public change summary is required.' USING ERRCODE = '22023';
    END IF;
    IF v_change_reason IS NULL OR v_change_reason = '' THEN
        RAISE EXCEPTION 'Internal change reason is required.' USING ERRCODE = '22023';
    END IF;
    IF p_revision_date IS NULL OR p_revision_date > CURRENT_DATE THEN
        RAISE EXCEPTION 'Revision date is required and cannot be in the future.' USING ERRCODE = '22023';
    END IF;
    IF v_storage_path IS NULL
       OR v_storage_path NOT LIKE 'historical-documents/public/%'
       OR pg_catalog.length(v_storage_path) <= pg_catalog.length('historical-documents/public/')
    THEN
        RAISE EXCEPTION 'Public document Storage path must be under historical-documents/public/.' USING ERRCODE = '22023';
    END IF;
    IF v_source_evidence_path IS NOT NULL
       AND (
           v_source_evidence_path NOT LIKE 'historical-documents/admin-evidence/%'
           OR pg_catalog.length(v_source_evidence_path) <= pg_catalog.length('historical-documents/admin-evidence/')
       )
    THEN
        RAISE EXCEPTION 'Source evidence path must be under historical-documents/admin-evidence/.' USING ERRCODE = '22023';
    END IF;

    SELECT s.next_version_number
      INTO v_next_version
    FROM public.historical_document_series AS s
    WHERE s.id = p_document_series_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document series was not found.' USING ERRCODE = 'P0002';
    END IF;

    INSERT INTO public.historical_documents (
        document_series_id,
        version_number,
        title,
        storage_path,
        revision_date,
        public_change_summary,
        publication_status
    )
    VALUES (
        p_document_series_id,
        v_next_version,
        v_title,
        v_storage_path,
        p_revision_date,
        v_public_summary,
        'DRAFT'
    )
    RETURNING id INTO v_document_id;

    UPDATE public.historical_document_series
    SET next_version_number = v_next_version + 1
    WHERE id = p_document_series_id;

    INSERT INTO public.historical_document_admin_metadata (
        document_id,
        change_reason,
        source_reference,
        source_evidence_path,
        uploaded_by_master_member_id
    )
    VALUES (
        v_document_id,
        v_change_reason,
        v_source_reference,
        v_source_evidence_path,
        v_actor
    );

    INSERT INTO public.historical_document_audit (
        document_series_id,
        document_id,
        actor_master_member_id,
        event_type,
        details
    )
    VALUES (
        p_document_series_id,
        v_document_id,
        v_actor,
        'DRAFT_CREATED',
        pg_catalog.jsonb_build_object(
            'version_number', v_next_version,
            'title', v_title,
            'storage_path', v_storage_path,
            'revision_date', p_revision_date
        )
    );

    RETURN v_document_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_historical_document_draft(uuid, text, text, date, text, text, text, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_historical_document_draft(uuid, text, text, date, text, text, text, text)
    TO authenticated;


-- ----------------------------------------------------------------------------
-- 12. ADMIN #1 RPC — UPDATE A DRAFT
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.update_historical_document_draft(
    p_document_id uuid,
    p_title text,
    p_storage_path text,
    p_revision_date date,
    p_public_change_summary text,
    p_change_reason text,
    p_source_reference text DEFAULT NULL,
    p_source_evidence_path text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor uuid;
    v_series_id uuid;
    v_current_status text;
    v_title text;
    v_public_summary text;
    v_change_reason text;
    v_storage_path text;
    v_source_reference text;
    v_source_evidence_path text;
    v_old_title text;
    v_old_storage_path text;
    v_old_revision_date date;
    v_old_public_summary text;
    v_old_change_reason text;
    v_old_source_reference text;
    v_old_source_evidence_path text;
BEGIN
    v_actor := public._historical_document_require_admin_1();

    IF p_document_id IS NULL THEN
        RAISE EXCEPTION 'Document ID is required.' USING ERRCODE = '22023';
    END IF;

    SELECT d.document_series_id
      INTO v_series_id
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
    FROM public.historical_document_series AS s
    WHERE s.id = v_series_id
    FOR UPDATE;

    SELECT d.publication_status
      INTO v_current_status
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id
      AND d.document_series_id = v_series_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;
    IF v_current_status <> 'DRAFT' THEN
        RAISE EXCEPTION 'Only DRAFT versions may be edited.' USING ERRCODE = '42501';
    END IF;

    SELECT d.title, d.storage_path, d.revision_date, d.public_change_summary
      INTO v_old_title, v_old_storage_path, v_old_revision_date, v_old_public_summary
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id;

    SELECT m.change_reason, m.source_reference, m.source_evidence_path
      INTO v_old_change_reason, v_old_source_reference, v_old_source_evidence_path
    FROM public.historical_document_admin_metadata AS m
    WHERE m.document_id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Administrative metadata is missing for this document version.' USING ERRCODE = '23514';
    END IF;

    v_title := pg_catalog.btrim(p_title);
    v_public_summary := pg_catalog.btrim(p_public_change_summary);
    v_change_reason := pg_catalog.btrim(p_change_reason);
    v_storage_path := pg_catalog.btrim(p_storage_path);
    v_source_reference := NULLIF(pg_catalog.btrim(p_source_reference), '');
    v_source_evidence_path := NULLIF(pg_catalog.btrim(p_source_evidence_path), '');

    IF v_title IS NULL OR v_title = ''
       OR v_public_summary IS NULL OR v_public_summary = ''
       OR v_change_reason IS NULL OR v_change_reason = ''
    THEN
        RAISE EXCEPTION 'Title, public summary, and internal change reason are required.' USING ERRCODE = '22023';
    END IF;
    IF p_revision_date IS NULL OR p_revision_date > CURRENT_DATE THEN
        RAISE EXCEPTION 'Revision date is required and cannot be in the future.' USING ERRCODE = '22023';
    END IF;
    IF v_storage_path IS NULL
       OR v_storage_path NOT LIKE 'historical-documents/public/%'
       OR pg_catalog.length(v_storage_path) <= pg_catalog.length('historical-documents/public/')
    THEN
        RAISE EXCEPTION 'Public document Storage path must be under historical-documents/public/.' USING ERRCODE = '22023';
    END IF;
    IF v_source_evidence_path IS NOT NULL
       AND (
           v_source_evidence_path NOT LIKE 'historical-documents/admin-evidence/%'
           OR pg_catalog.length(v_source_evidence_path) <= pg_catalog.length('historical-documents/admin-evidence/')
       )
    THEN
        RAISE EXCEPTION 'Source evidence path must be under historical-documents/admin-evidence/.' USING ERRCODE = '22023';
    END IF;

    UPDATE public.historical_documents
    SET title = v_title,
        storage_path = v_storage_path,
        revision_date = p_revision_date,
        public_change_summary = v_public_summary
    WHERE id = p_document_id;

    UPDATE public.historical_document_admin_metadata
    SET change_reason = v_change_reason,
        source_reference = v_source_reference,
        source_evidence_path = v_source_evidence_path
    WHERE document_id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Administrative metadata is missing for this document version.' USING ERRCODE = '23514';
    END IF;

    INSERT INTO public.historical_document_audit (
        document_series_id,
        document_id,
        actor_master_member_id,
        event_type,
        details
    )
    VALUES (
        v_series_id,
        p_document_id,
        v_actor,
        'DRAFT_UPDATED',
        pg_catalog.jsonb_build_object(
            'before', pg_catalog.jsonb_build_object(
                'title', v_old_title,
                'storage_path', v_old_storage_path,
                'revision_date', v_old_revision_date,
                'public_change_summary', v_old_public_summary,
                'change_reason', v_old_change_reason,
                'source_reference', v_old_source_reference,
                'source_evidence_path', v_old_source_evidence_path
            ),
            'after', pg_catalog.jsonb_build_object(
                'title', v_title,
                'storage_path', v_storage_path,
                'revision_date', p_revision_date,
                'public_change_summary', v_public_summary,
                'change_reason', v_change_reason,
                'source_reference', v_source_reference,
                'source_evidence_path', v_source_evidence_path
            )
        )
    );

    RETURN p_document_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.update_historical_document_draft(uuid, text, text, date, text, text, text, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_historical_document_draft(uuid, text, text, date, text, text, text, text)
    TO authenticated;


-- ----------------------------------------------------------------------------
-- 13. ADMIN #1 RPC — ATOMIC PUBLISH / REPLACE CURRENT VERSION
-- ----------------------------------------------------------------------------
-- The series row is the serialization point. The prior current version is
-- archived first; the new draft is then published inside the same transaction.
-- If either update or either audit insert fails, the whole RPC statement rolls
-- back, including both version state changes.

CREATE FUNCTION public.publish_historical_document_version(
    p_document_id uuid,
    p_publication_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor uuid;
    v_series_id uuid;
    v_version_number integer;
    v_status text;
    v_previous_document_id uuid;
    v_publication_reason text;
BEGIN
    v_actor := public._historical_document_require_admin_1();
    v_publication_reason := pg_catalog.btrim(p_publication_reason);

    IF p_document_id IS NULL OR v_publication_reason IS NULL OR v_publication_reason = '' THEN
        RAISE EXCEPTION 'Document ID and publication reason are required.' USING ERRCODE = '22023';
    END IF;

    SELECT d.document_series_id
      INTO v_series_id
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
    FROM public.historical_document_series AS s
    WHERE s.id = v_series_id
    FOR UPDATE;

    SELECT d.version_number, d.publication_status
      INTO v_version_number, v_status
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id
      AND d.document_series_id = v_series_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;
    IF v_status <> 'DRAFT' THEN
        RAISE EXCEPTION 'Only a DRAFT version may be published.' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (
        SELECT 1
        FROM public.historical_document_admin_metadata AS m
        WHERE m.document_id = p_document_id
    ) THEN
        RAISE EXCEPTION 'Administrative metadata is missing for this document version.' USING ERRCODE = '23514';
    END IF;

    UPDATE public.historical_documents AS d
    SET publication_status = 'ARCHIVED'
    WHERE d.document_series_id = v_series_id
      AND d.publication_status = 'PUBLISHED'
    RETURNING d.id INTO v_previous_document_id;

    IF v_previous_document_id IS NOT NULL THEN
        UPDATE public.historical_document_admin_metadata AS m
        SET archived_by_master_member_id = v_actor
        WHERE m.document_id = v_previous_document_id;

        INSERT INTO public.historical_document_audit (
            document_series_id,
            document_id,
            actor_master_member_id,
            event_type,
            details
        )
        VALUES (
            v_series_id,
            v_previous_document_id,
            v_actor,
            'VERSION_ARCHIVED',
            pg_catalog.jsonb_build_object(
                'reason', 'Replaced by a newer published version.',
                'replacement_document_id', p_document_id,
                'replacement_version_number', v_version_number,
                'publication_reason', v_publication_reason
            )
        );
    END IF;

    UPDATE public.historical_documents
    SET publication_status = 'PUBLISHED'
    WHERE id = p_document_id;

    UPDATE public.historical_document_admin_metadata
    SET published_by_master_member_id = v_actor
    WHERE document_id = p_document_id;

    INSERT INTO public.historical_document_audit (
        document_series_id,
        document_id,
        actor_master_member_id,
        event_type,
        details
    )
    VALUES (
        v_series_id,
        p_document_id,
        v_actor,
        'VERSION_PUBLISHED',
        pg_catalog.jsonb_build_object(
            'version_number', v_version_number,
            'previous_document_id', v_previous_document_id,
            'publication_reason', v_publication_reason
        )
    );

    RETURN p_document_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.publish_historical_document_version(uuid, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.publish_historical_document_version(uuid, text)
    TO authenticated;


-- ----------------------------------------------------------------------------
-- 14. ADMIN #1 RPC — ARCHIVE CURRENT PUBLISHED VERSION
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.archive_historical_document_version(
    p_document_id uuid,
    p_archive_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor uuid;
    v_series_id uuid;
    v_version_number integer;
    v_status text;
    v_archive_reason text;
BEGIN
    v_actor := public._historical_document_require_admin_1();
    v_archive_reason := pg_catalog.btrim(p_archive_reason);

    IF p_document_id IS NULL OR v_archive_reason IS NULL OR v_archive_reason = '' THEN
        RAISE EXCEPTION 'Document ID and archive reason are required.' USING ERRCODE = '22023';
    END IF;

    SELECT d.document_series_id
      INTO v_series_id
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
    FROM public.historical_document_series AS s
    WHERE s.id = v_series_id
    FOR UPDATE;

    SELECT d.version_number, d.publication_status
      INTO v_version_number, v_status
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id
      AND d.document_series_id = v_series_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;
    IF v_status <> 'PUBLISHED' THEN
        RAISE EXCEPTION 'Only the current PUBLISHED version may be archived directly.' USING ERRCODE = '42501';
    END IF;

    UPDATE public.historical_documents
    SET publication_status = 'ARCHIVED'
    WHERE id = p_document_id;

    UPDATE public.historical_document_admin_metadata
    SET archived_by_master_member_id = v_actor
    WHERE document_id = p_document_id;

    INSERT INTO public.historical_document_audit (
        document_series_id,
        document_id,
        actor_master_member_id,
        event_type,
        details
    )
    VALUES (
        v_series_id,
        p_document_id,
        v_actor,
        'VERSION_ARCHIVED',
        pg_catalog.jsonb_build_object(
            'version_number', v_version_number,
            'reason', v_archive_reason
        )
    );

    RETURN p_document_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.archive_historical_document_version(uuid, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.archive_historical_document_version(uuid, text)
    TO authenticated;


-- ----------------------------------------------------------------------------
-- 15. ADMIN #1 RPC — EXPLICITLY APPROVE AN ARCHIVED VERSION FOR PUBLIC ACCESS
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.approve_archived_historical_document_public_access(
    p_document_id uuid,
    p_approval_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor uuid;
    v_series_id uuid;
    v_version_number integer;
    v_status text;
    v_approval_reason text;
BEGIN
    v_actor := public._historical_document_require_admin_1();
    v_approval_reason := pg_catalog.btrim(p_approval_reason);

    IF p_document_id IS NULL OR v_approval_reason IS NULL OR v_approval_reason = '' THEN
        RAISE EXCEPTION 'Document ID and public-access approval reason are required.' USING ERRCODE = '22023';
    END IF;

    SELECT d.document_series_id
      INTO v_series_id
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
    FROM public.historical_document_series AS s
    WHERE s.id = v_series_id
    FOR UPDATE;

    SELECT d.version_number, d.publication_status
      INTO v_version_number, v_status
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id
      AND d.document_series_id = v_series_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;
    IF v_status <> 'ARCHIVED' THEN
        RAISE EXCEPTION 'Only an ARCHIVED version may be approved for public access.' USING ERRCODE = '42501';
    END IF;

    UPDATE public.historical_documents
    SET publication_status = 'ARCHIVED_PUBLIC'
    WHERE id = p_document_id;

    UPDATE public.historical_document_admin_metadata
    SET last_public_access_approved_at = pg_catalog.clock_timestamp(),
        last_public_access_approved_by_master_member_id = v_actor,
        last_public_access_approval_reason = v_approval_reason
    WHERE document_id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Administrative approval metadata is missing; public-access approval was cancelled.'
            USING ERRCODE = '23514';
    END IF;

    INSERT INTO public.historical_document_audit (
        document_series_id,
        document_id,
        actor_master_member_id,
        event_type,
        details
    )
    VALUES (
        v_series_id,
        p_document_id,
        v_actor,
        'ARCHIVED_PUBLIC_APPROVED',
        pg_catalog.jsonb_build_object(
            'version_number', v_version_number,
            'approval_reason', v_approval_reason
        )
    );

    RETURN p_document_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.approve_archived_historical_document_public_access(uuid, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_archived_historical_document_public_access(uuid, text)
    TO authenticated;


-- ----------------------------------------------------------------------------
-- 16. ADMIN #1 RPC — WITHDRAW AN ARCHIVED VERSION'S PUBLIC ACCESS
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.withdraw_archived_historical_document_public_access(
    p_document_id uuid,
    p_withdrawal_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor uuid;
    v_series_id uuid;
    v_version_number integer;
    v_status text;
    v_withdrawal_reason text;
BEGIN
    v_actor := public._historical_document_require_admin_1();
    v_withdrawal_reason := pg_catalog.btrim(p_withdrawal_reason);

    IF p_document_id IS NULL OR v_withdrawal_reason IS NULL OR v_withdrawal_reason = '' THEN
        RAISE EXCEPTION 'Document ID and public-access withdrawal reason are required.' USING ERRCODE = '22023';
    END IF;

    SELECT d.document_series_id
      INTO v_series_id
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
    FROM public.historical_document_series AS s
    WHERE s.id = v_series_id
    FOR UPDATE;

    SELECT d.version_number, d.publication_status
      INTO v_version_number, v_status
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id
      AND d.document_series_id = v_series_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;
    IF v_status <> 'ARCHIVED_PUBLIC' THEN
        RAISE EXCEPTION 'Only an ARCHIVED_PUBLIC version may have public access withdrawn.' USING ERRCODE = '42501';
    END IF;

    UPDATE public.historical_documents
    SET publication_status = 'ARCHIVED'
    WHERE id = p_document_id;

    INSERT INTO public.historical_document_audit (
        document_series_id,
        document_id,
        actor_master_member_id,
        event_type,
        details
    )
    VALUES (
        v_series_id,
        p_document_id,
        v_actor,
        'ARCHIVED_PUBLIC_WITHDRAWN',
        pg_catalog.jsonb_build_object(
            'version_number', v_version_number,
            'withdrawal_reason', v_withdrawal_reason
        )
    );

    RETURN p_document_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.withdraw_archived_historical_document_public_access(uuid, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.withdraw_archived_historical_document_public_access(uuid, text)
    TO authenticated;


-- ----------------------------------------------------------------------------
-- 17. ADMIN #1 RPC — DELETE AN ELIGIBLE DRAFT ONLY
-- ----------------------------------------------------------------------------
-- The audit event keeps the deleted document UUID as a historical snapshot.
-- The Storage object is NOT deleted. Storage API cleanup belongs to the later
-- Storage-policy phase after object-reference checks are designed.

CREATE FUNCTION public.delete_historical_document_draft(
    p_document_id uuid,
    p_deletion_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor uuid;
    v_series_id uuid;
    v_version_number integer;
    v_title text;
    v_storage_path text;
    v_status text;
    v_deletion_reason text;
    v_change_reason text;
    v_source_reference text;
    v_source_evidence_path text;
BEGIN
    v_actor := public._historical_document_require_admin_1();
    v_deletion_reason := pg_catalog.btrim(p_deletion_reason);

    IF p_document_id IS NULL OR v_deletion_reason IS NULL OR v_deletion_reason = '' THEN
        RAISE EXCEPTION 'Document ID and draft-deletion reason are required.' USING ERRCODE = '22023';
    END IF;

    SELECT d.document_series_id
      INTO v_series_id
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
    FROM public.historical_document_series AS s
    WHERE s.id = v_series_id
    FOR UPDATE;

    SELECT d.version_number, d.title, d.storage_path, d.publication_status
      INTO v_version_number, v_title, v_storage_path, v_status
    FROM public.historical_documents AS d
    WHERE d.id = p_document_id
      AND d.document_series_id = v_series_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Historical document version was not found.' USING ERRCODE = 'P0002';
    END IF;
    IF v_status <> 'DRAFT' THEN
        RAISE EXCEPTION 'Only DRAFT versions may be deleted.' USING ERRCODE = '42501';
    END IF;

    SELECT m.change_reason, m.source_reference, m.source_evidence_path
      INTO v_change_reason, v_source_reference, v_source_evidence_path
    FROM public.historical_document_admin_metadata AS m
    WHERE m.document_id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Administrative metadata is missing for this document version.' USING ERRCODE = '23514';
    END IF;

    INSERT INTO public.historical_document_audit (
        document_series_id,
        document_id,
        actor_master_member_id,
        event_type,
        details
    )
    VALUES (
        v_series_id,
        p_document_id,
        v_actor,
        'DRAFT_DELETED',
        pg_catalog.jsonb_build_object(
            'version_number', v_version_number,
            'title', v_title,
            'storage_path', v_storage_path,
            'change_reason', v_change_reason,
            'source_reference', v_source_reference,
            'source_evidence_path', v_source_evidence_path,
            'deletion_reason', v_deletion_reason,
            'storage_object_deleted', false
        )
    );

    DELETE FROM public.historical_documents
    WHERE id = p_document_id;

    RETURN p_document_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.delete_historical_document_draft(uuid, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_historical_document_draft(uuid, text)
    TO authenticated;


-- ----------------------------------------------------------------------------
-- 18. ROW-LEVEL SECURITY POLICIES — HISTORICAL DOCUMENT SERIES
-- ----------------------------------------------------------------------------

CREATE POLICY historical_document_series_public_visible
ON public.historical_document_series
FOR SELECT
TO anon
USING (
    EXISTS (
        SELECT 1
        FROM public.historical_documents AS d
        WHERE d.document_series_id = historical_document_series.id
          AND d.publication_status IN ('PUBLISHED', 'ARCHIVED_PUBLIC')
    )
);

CREATE POLICY historical_document_series_authenticated_visible
ON public.historical_document_series
FOR SELECT
TO authenticated
USING (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
    OR (
        (SELECT public.is_current_user_authenticated_member())
        AND EXISTS (
            SELECT 1
            FROM public.historical_documents AS d
            WHERE d.document_series_id = historical_document_series.id
              AND d.publication_status IN ('PUBLISHED', 'ARCHIVED_PUBLIC')
        )
    )
);


-- ----------------------------------------------------------------------------
-- 19. ROW-LEVEL SECURITY POLICIES — HISTORICAL DOCUMENT VERSIONS
-- ----------------------------------------------------------------------------

CREATE POLICY historical_documents_public_approved_select
ON public.historical_documents
FOR SELECT
TO anon
USING (
    publication_status IN ('PUBLISHED', 'ARCHIVED_PUBLIC')
);

CREATE POLICY historical_documents_authenticated_select
ON public.historical_documents
FOR SELECT
TO authenticated
USING (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
    OR (
        (SELECT public.is_current_user_authenticated_member())
        AND publication_status IN ('PUBLISHED', 'ARCHIVED_PUBLIC')
    )
);

-- No API-role INSERT/UPDATE/DELETE policies are created for this table.
-- Direct DML privileges are withheld; writes are through the Admin #1 RPCs.


-- ----------------------------------------------------------------------------
-- 20. ROW-LEVEL SECURITY POLICIES — ADMIN METADATA AND AUDIT
-- ----------------------------------------------------------------------------

CREATE POLICY historical_document_admin_metadata_admin_read
ON public.historical_document_admin_metadata
FOR SELECT
TO authenticated
USING (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
);

CREATE POLICY historical_document_audit_admin_read
ON public.historical_document_audit
FOR SELECT
TO authenticated
USING (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
);

-- No direct API-role DML policies exist for these tables.
-- The controlled mutation RPCs run as their owner after explicit Admin #1
-- authorization and write the metadata/audit rows in the same transaction.


-- ----------------------------------------------------------------------------
-- 21. PRIVATE GALLERY PATH CONSTRAINT
-- ----------------------------------------------------------------------------
-- Preflight checked every existing row against this approved folder prefix.

ALTER TABLE public.gallery_items
    ADD CONSTRAINT gallery_items_storage_prefix
    CHECK (
        storage_path LIKE 'gallery/%'
        AND pg_catalog.length(storage_path) > pg_catalog.length('gallery/')
    );


-- 22. ROW-LEVEL SECURITY POLICIES — PRIVATE GALLERY
-- ----------------------------------------------------------------------------

CREATE POLICY gallery_items_authenticated_select
ON public.gallery_items
FOR SELECT
TO authenticated
USING (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
    OR (
        (SELECT public.is_current_user_authenticated_member())
        AND published IS TRUE
    )
);

CREATE POLICY gallery_items_admin_insert
ON public.gallery_items
FOR INSERT
TO authenticated
WITH CHECK (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
);

CREATE POLICY gallery_items_admin_update
ON public.gallery_items
FOR UPDATE
TO authenticated
USING (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
)
WITH CHECK (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
);

CREATE POLICY gallery_items_admin_delete
ON public.gallery_items
FOR DELETE
TO authenticated
USING (
    (SELECT public.is_current_user_admin_1())
    OR (SELECT public.is_current_user_admin_2())
);


-- ----------------------------------------------------------------------------
-- 23. EXPLICIT TABLE AND COLUMN PRIVILEGES — LEAST PRIVILEGE
-- ----------------------------------------------------------------------------
-- Revoke the existing broad table-level grants from PUBLIC/anon/authenticated.
-- These table-specific grants are intentionally removed from service_role as
-- well: mutations must use the authenticated Admin #1 RPCs, and the private
-- audit/metadata tables must not have a service-role bypass path. Supabase's
-- table owner still controls its own objects. There were no separate per-column
-- ACL entries at inspection time; table-level grants caused the expanded
-- column_privileges rows.

REVOKE ALL PRIVILEGES ON TABLE public.historical_document_series
    FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT (id, series_key, series_title, created_at)
    ON TABLE public.historical_document_series
    TO anon, authenticated;


REVOKE ALL PRIVILEGES ON TABLE public.historical_document_storage_path_reservations
    FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL PRIVILEGES ON TABLE public.historical_documents
    FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT (
    id,
    document_series_id,
    version_number,
    title,
    storage_path,
    revision_date,
    public_change_summary,
    publication_status,
    published_at,
    archived_at,
    public_access_approved_at,
    created_at,
    updated_at
)
    ON TABLE public.historical_documents
    TO anon, authenticated;


REVOKE ALL PRIVILEGES ON TABLE public.historical_document_admin_metadata
    FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON TABLE public.historical_document_admin_metadata
    TO authenticated;


REVOKE ALL PRIVILEGES ON TABLE public.historical_document_audit
    FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON TABLE public.historical_document_audit
    TO authenticated;


REVOKE ALL PRIVILEGES ON TABLE public.gallery_items
    FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON TABLE public.gallery_items
    TO authenticated;


-- ----------------------------------------------------------------------------
-- 24. REVIEW / TEST CHECKLIST — DO NOT EXECUTE AS PART OF THIS DRAFT
-- ----------------------------------------------------------------------------
-- Before any future production approval, reviewers must verify at minimum:
--
-- A. Role matrix
--    - anon sees only PUBLISHED / ARCHIVED_PUBLIC document rows.
--    - active ordinary member sees only PUBLISHED / ARCHIVED_PUBLIC rows.
--    - inactive member sees no protected rows and cannot call mutations.
--    - Admin #2 sees all versions, internal metadata, and audit, but all
--      mutation RPCs fail with authorization denied.
--    - Admin #1 can create/update drafts, publish, archive, approve/withdraw
--      archived public access, and delete DRAFT only.
--
-- B. Version lifecycle
--    - first version receives version_number 1.
--    - next draft receives the next never-reused number.
--    - every public document path and assigned admin-evidence path is
--      reserved in the same append-only registry.
--    - changing either DRAFT path reserves the new path and retains the old.
--    - clearing an evidence pointer does not release its prior reservation.
--    - reusing any earlier path, even for the same version, is rejected.
--    - deleting a DRAFT leaves every public/evidence path reservation intact.
--    - concurrent attempts to reserve the same path allow only one commit.
--    - a rolled-back document RPC also rolls back its uncommitted reservation.
--    - two concurrent draft creations serialize on the series row.
--    - publishing a new draft archives the previous current version and
--      publishes the new version atomically.
--    - a failed publication leaves the previous current version unchanged.
--    - published/archived content cannot be edited or deleted.
--    - ARCHIVED -> ARCHIVED_PUBLIC requires an explicit reason and actor.
--    - if approval metadata is missing, approval fails and the document
--      remains ARCHIVED; no approval audit event is committed.
--    - ARCHIVED_PUBLIC -> ARCHIVED removes public visibility and records why.
--    - deleting a DRAFT leaves its audit event and does not delete its Storage
--      object. Storage cleanup remains a separate reviewed Storage API action.
--
-- C. Metadata / audit privacy
--    - anon and ordinary members cannot select admin metadata or audit rows.
--    - Admin #2 can read but cannot mutate admin metadata or audit.
--    - direct authenticated DML against document/metadata/audit tables fails.
--    - Auth UUIDs are not stored in public-facing document rows.
--    - audit rows reject UPDATE and DELETE.
--    - path-reservation rows reject UPDATE, DELETE, and TRUNCATE.
--    - API roles have no direct table privileges on the path registry.
--
-- D. Private Gallery
--    - anon has no SELECT/INSERT/UPDATE/DELETE table privileges.
--    - active member sees published rows only.
--    - inactive/non-member sees no rows.
--    - Admin #1 and Admin #2 can manage all rows.
--
-- E. Storage separation
--    - no storage.objects policy is created or changed here.
--    - before first use, separately verify through the Storage API that a
--      candidate key is not already occupied by an untracked/pre-existing object.
--    - no Storage API upload/download/delete test is implied by this draft.
--    - path reservations do not grant access to public files or admin evidence.
--
-- F. Separate security backlog
--    - faqs and contact_messages remain out of scope and unchanged.
--    - historical_documents/gallery_items DDL does not alter events,
--      event_photos, milestones, by_laws, or global audit_logs.
--
-- G. Static review items still required
--    - inspect every generated function with pg_get_functiondef after any
--      eventual deployment.
--    - run Supabase security advisors and classify intentional authenticated
--      SECURITY DEFINER RPC findings individually.
--    - perform role-specific API tests using actual JWT sessions; SQL-editor
--      role simulation alone is not a substitute for PostgREST/Storage tests.
--    - review indexes and query plans after real document records exist.
--
-- ============================================================================
-- END OF DEPLOYED V3 FOUNDATION MIGRATION
-- ============================================================================
