-- ============================================================
-- USC ALPHA - A DIGITAL LEGACY
-- REVIEW-ONLY SECURITY DRAFT
-- NOT APPLIED TO SUPABASE
-- ============================================================
--
-- Project: yipzfgwarhroshymsths
-- Date: 2026-11-17
--
-- SCOPE:
--   1. public.historical_documents
--   2. public.gallery_items
--
-- EXCLUDED:
--   - faqs
--   - contact_messages
--   - storage.buckets
--   - storage.objects policies
--   - Events, Event Photos, Milestones, By-Laws
--
-- DO NOT APPLY THIS FILE TO PRODUCTION.
-- This file is a proposal for inspection and review only.
--
-- APPROVED ACCESS MODEL:
--
-- HISTORICAL DOCUMENTS:
--   Public: PUBLISHED and ARCHIVED_PUBLIC only.
--   Active members: PUBLISHED and ARCHIVED_PUBLIC only.
--   Admin #2: view all versions, including drafts.
--   Admin #1: full document-version management.
--
--   Published document content and file paths are immutable.
--   Original versions are preserved.
--   Only DRAFT records may be deleted.
--   Archived versions become public only by explicit approval.
--
-- PRIVATE GALLERY:
--   Public: no access.
--   Active members: view published items only.
--   Admin #1 and Admin #2: full management.
--
-- STORAGE:
--   This draft does not create Storage object policies.
--   Actual file access remains subject to the later
--   review of storage.objects policies.
--
-- ============================================================


-- ------------------------------------------------------------
-- 1. PREFLIGHT SAFETY CHECKS
-- ------------------------------------------------------------
--
-- Historical documents currently has zero rows.
-- If records exist when this draft is eventually considered
-- for deployment, stop and reconcile them first.
--
-- Gallery paths must be reviewed before enforcing its folder
-- convention if records have been added in the meantime.

DO $preflight$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.historical_documents
    ) THEN
        RAISE EXCEPTION
            'STOP: historical_documents is not empty. Reconcile existing records before adding version metadata.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.gallery_items
        WHERE storage_path IS NULL
           OR storage_path NOT LIKE 'gallery/%'
           OR length(storage_path) <= length('gallery/')
    ) THEN
        RAISE EXCEPTION
            'STOP: gallery_items contains paths outside the approved gallery/ folder.';
    END IF;
END;
$preflight$;


-- ------------------------------------------------------------
-- 2. HISTORICAL DOCUMENT VERSION METADATA
-- ------------------------------------------------------------

ALTER TABLE public.historical_documents
    ADD COLUMN document_series_id uuid
        NOT NULL DEFAULT gen_random_uuid(),

    ADD COLUMN version_number integer
        NOT NULL DEFAULT 1,

    ADD COLUMN revision_date date
        NOT NULL DEFAULT CURRENT_DATE,

    ADD COLUMN change_reason text
        NOT NULL,

    ADD COLUMN change_summary text
        NOT NULL,

    ADD COLUMN source_reference text,

    ADD COLUMN publication_status text
        NOT NULL DEFAULT 'DRAFT',

    ADD COLUMN uploaded_by_auth_user_id uuid
        NOT NULL DEFAULT auth.uid(),

    ADD COLUMN published_at timestamptz,

    ADD COLUMN published_by_auth_user_id uuid,

    ADD COLUMN archived_at timestamptz,

    ADD COLUMN archived_by_auth_user_id uuid;


-- ------------------------------------------------------------
-- 3. HISTORICAL DOCUMENT CONSTRAINTS
-- ------------------------------------------------------------

ALTER TABLE public.historical_documents
    ADD CONSTRAINT historical_documents_version_positive
        CHECK (version_number > 0),

    ADD CONSTRAINT historical_documents_reason_not_blank
        CHECK (length(btrim(change_reason)) > 0),

    ADD CONSTRAINT historical_documents_summary_not_blank
        CHECK (length(btrim(change_summary)) > 0),

    ADD CONSTRAINT historical_documents_status_valid
        CHECK (
            publication_status IN (
                'DRAFT',
                'PUBLISHED',
                'ARCHIVED',
                'ARCHIVED_PUBLIC'
            )
        ),

    ADD CONSTRAINT historical_documents_storage_folder
        CHECK (
            storage_path LIKE 'historical-documents/%'
            AND length(storage_path) > length('historical-documents/')
        ),

    ADD CONSTRAINT historical_documents_publication_metadata_valid
        CHECK (
            (
                publication_status = 'DRAFT'
                AND published_at IS NULL
                AND published_by_auth_user_id IS NULL
                AND archived_at IS NULL
                AND archived_by_auth_user_id IS NULL
            )
            OR
            (
                publication_status = 'PUBLISHED'
                AND published_at IS NOT NULL
                AND published_by_auth_user_id IS NOT NULL
                AND archived_at IS NULL
                AND archived_by_auth_user_id IS NULL
            )
            OR
            (
                publication_status IN ('ARCHIVED', 'ARCHIVED_PUBLIC')
                AND published_at IS NOT NULL
                AND published_by_auth_user_id IS NOT NULL
                AND archived_at IS NOT NULL
                AND archived_by_auth_user_id IS NOT NULL
            )
        );


ALTER TABLE public.historical_documents
    ADD CONSTRAINT historical_documents_series_version_unique
        UNIQUE (document_series_id, version_number),

    ADD CONSTRAINT historical_documents_storage_path_unique
        UNIQUE (storage_path);


-- Only one currently published version per document series.
CREATE UNIQUE INDEX historical_documents_one_current_version_idx
    ON public.historical_documents (document_series_id)
    WHERE publication_status = 'PUBLISHED';


-- ------------------------------------------------------------
-- 4. HISTORICAL DOCUMENT VERSION IMMUTABILITY
-- ------------------------------------------------------------
--
-- Drafts may be edited by Admin #1.
-- Drafts may transition to PUBLISHED.
--
-- Once published:
--   - document content cannot be changed
--   - storage_path cannot be changed
--   - revision metadata cannot be changed
--   - published versions cannot be deleted
--
-- Permitted archived visibility transitions:
--   PUBLISHED -> ARCHIVED
--   PUBLISHED -> ARCHIVED_PUBLIC
--   ARCHIVED -> ARCHIVED_PUBLIC
--   ARCHIVED_PUBLIC -> ARCHIVED
--
-- Only the RLS-authorized Admin #1 can perform these updates.

CREATE OR REPLACE FUNCTION
public.guard_historical_document_version_immutability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.publication_status <> 'DRAFT' THEN
            RAISE EXCEPTION
                'Published and archived historical document versions cannot be deleted.';
        END IF;

        RETURN OLD;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.publication_status <> 'DRAFT' THEN
            RAISE EXCEPTION
                'Historical documents must first be inserted as DRAFT.';
        END IF;

        IF auth.uid() IS NULL THEN
            RAISE EXCEPTION
                'An authenticated Admin #1 is required to create a document version.';
        END IF;

        NEW.uploaded_by_auth_user_id := auth.uid();
        NEW.published_at := NULL;
        NEW.published_by_auth_user_id := NULL;
        NEW.archived_at := NULL;
        NEW.archived_by_auth_user_id := NULL;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN

        IF OLD.publication_status = 'DRAFT' THEN

            IF NEW.publication_status NOT IN ('DRAFT', 'PUBLISHED') THEN
                RAISE EXCEPTION
                    'A DRAFT may only remain DRAFT or become PUBLISHED.';
            END IF;

            IF NEW.id IS DISTINCT FROM OLD.id
               OR NEW.created_at IS DISTINCT FROM OLD.created_at
               OR NEW.uploaded_by_auth_user_id
                    IS DISTINCT FROM OLD.uploaded_by_auth_user_id
            THEN
                RAISE EXCEPTION
                    'Document identity, creation time, and uploader cannot be changed.';
            END IF;

            NEW.published_at := NULL;
            NEW.published_by_auth_user_id := NULL;
            NEW.archived_at := NULL;
            NEW.archived_by_auth_user_id := NULL;

            IF NEW.publication_status = 'PUBLISHED' THEN
                NEW.published_at := clock_timestamp();
                NEW.published_by_auth_user_id := auth.uid();
            END IF;

            RETURN NEW;
        END IF;


        -- Published or archived document content is immutable.
        IF ROW(
            NEW.id,
            NEW.document_series_id,
            NEW.version_number,
            NEW.title,
            NEW.storage_path,
            NEW.revision_date,
            NEW.change_reason,
            NEW.change_summary,
            NEW.source_reference,
            NEW.uploaded_by_auth_user_id,
            NEW.created_at,
            NEW.published_at,
            NEW.published_by_auth_user_id
        ) IS DISTINCT FROM ROW(
            OLD.id,
            OLD.document_series_id,
            OLD.version_number,
            OLD.title,
            OLD.storage_path,
            OLD.revision_date,
            OLD.change_reason,
            OLD.change_summary,
            OLD.source_reference,
            OLD.uploaded_by_auth_user_id,
            OLD.created_at,
            OLD.published_at,
            OLD.published_by_auth_user_id
        ) THEN
            RAISE EXCEPTION
                'Published and archived document content is immutable. Create a new version instead.';
        END IF;


        IF OLD.publication_status = 'PUBLISHED'
           AND NEW.publication_status IN ('ARCHIVED', 'ARCHIVED_PUBLIC')
        THEN
            NEW.archived_at := clock_timestamp();
            NEW.archived_by_auth_user_id := auth.uid();

            RETURN NEW;
        END IF;


        IF OLD.publication_status IN ('ARCHIVED', 'ARCHIVED_PUBLIC')
           AND NEW.publication_status IN ('ARCHIVED', 'ARCHIVED_PUBLIC')
           AND NEW.publication_status <> OLD.publication_status
        THEN
            NEW.archived_at := OLD.archived_at;
            NEW.archived_by_auth_user_id := OLD.archived_by_auth_user_id;

            RETURN NEW;
        END IF;


        RAISE EXCEPTION
            'Invalid historical document publication-status transition.';
    END IF;

    RAISE EXCEPTION 'Unsupported trigger operation.';
END;
$function$;


REVOKE ALL ON FUNCTION
public.guard_historical_document_version_immutability()
FROM PUBLIC, anon, authenticated;


CREATE TRIGGER trg_historical_documents_version_immutability
BEFORE INSERT OR UPDATE OR DELETE
ON public.historical_documents
FOR EACH ROW
EXECUTE FUNCTION
public.guard_historical_document_version_immutability();


-- ------------------------------------------------------------
-- 5. HISTORICAL DOCUMENT ROW LEVEL SECURITY
-- ------------------------------------------------------------

ALTER TABLE public.historical_documents
    ENABLE ROW LEVEL SECURITY;


-- Public visitors: approved versions only.
CREATE POLICY historical_documents_public_select
ON public.historical_documents
FOR SELECT
TO anon
USING (
    publication_status IN ('PUBLISHED', 'ARCHIVED_PUBLIC')
);


-- Authenticated users:
-- Admin #1 and Admin #2 see every version.
-- Active ordinary members see approved versions only.
CREATE POLICY historical_documents_authenticated_select
ON public.historical_documents
FOR SELECT
TO authenticated
USING (
    public.is_current_user_admin_1()
    OR public.is_current_user_admin_2()
    OR (
        public.is_current_user_authenticated_member()
        AND publication_status IN ('PUBLISHED', 'ARCHIVED_PUBLIC')
    )
);


-- Only Admin #1 can create a draft version.
CREATE POLICY historical_documents_admin_1_insert
ON public.historical_documents
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_current_user_admin_1()
    AND publication_status = 'DRAFT'
    AND uploaded_by_auth_user_id = (SELECT auth.uid())
);


-- Only Admin #1 can publish or archive versions.
-- The trigger above enforces immutable content.
CREATE POLICY historical_documents_admin_1_update
ON public.historical_documents
FOR UPDATE
TO authenticated
USING (
    public.is_current_user_admin_1()
)
WITH CHECK (
    public.is_current_user_admin_1()
);


-- Only unpublished drafts may be deleted.
CREATE POLICY historical_documents_admin_1_delete_drafts
ON public.historical_documents
FOR DELETE
TO authenticated
USING (
    public.is_current_user_admin_1()
    AND publication_status = 'DRAFT'
);


-- ------------------------------------------------------------
-- 6. PRIVATE GALLERY PATH CONSTRAINT
-- ------------------------------------------------------------

ALTER TABLE public.gallery_items
    ADD CONSTRAINT gallery_items_storage_folder
        CHECK (
            storage_path LIKE 'gallery/%'
            AND length(storage_path) > length('gallery/')
        );


-- ------------------------------------------------------------
-- 7. PRIVATE GALLERY ROW LEVEL SECURITY
-- ------------------------------------------------------------

ALTER TABLE public.gallery_items
    ENABLE ROW LEVEL SECURITY;


-- Active members see published gallery items.
-- Admin #1 and Admin #2 see all items, including drafts.
CREATE POLICY gallery_items_authenticated_select
ON public.gallery_items
FOR SELECT
TO authenticated
USING (
    public.is_current_user_admin_1()
    OR public.is_current_user_admin_2()
    OR (
        public.is_current_user_authenticated_member()
        AND published IS TRUE
    )
);


-- Admin #1 and Admin #2 manage all private Gallery items.
CREATE POLICY gallery_items_admin_insert
ON public.gallery_items
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_current_user_admin_1()
    OR public.is_current_user_admin_2()
);


CREATE POLICY gallery_items_admin_update
ON public.gallery_items
FOR UPDATE
TO authenticated
USING (
    public.is_current_user_admin_1()
    OR public.is_current_user_admin_2()
)
WITH CHECK (
    public.is_current_user_admin_1()
    OR public.is_current_user_admin_2()
);


CREATE POLICY gallery_items_admin_delete
ON public.gallery_items
FOR DELETE
TO authenticated
USING (
    public.is_current_user_admin_1()
    OR public.is_current_user_admin_2()
);


-- ------------------------------------------------------------
-- 8. EXPLICIT TABLE PRIVILEGES
-- ------------------------------------------------------------
--
-- RLS alone is not a replacement for SQL privileges.
-- Remove broad existing grants and grant only required
-- operations to the intended API roles.
--
-- service_role and table-owner privileges are not modified.

REVOKE ALL ON TABLE public.historical_documents
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.historical_documents
TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE public.historical_documents
TO authenticated;


REVOKE ALL ON TABLE public.gallery_items
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE public.gallery_items
TO authenticated;


-- ------------------------------------------------------------
-- 9. REQUIRED FOLLOW-UP DESIGN WORK
-- ------------------------------------------------------------
--
-- A. Atomic publication:
--    Replacing the current PUBLISHED version requires a
--    dedicated Admin #1 transaction/RPC that:
--      1. archives the old current version;
--      2. publishes the new DRAFT version;
--      3. commits both changes atomically.
--
--    Do not build the publication UI until this is designed
--    and tested. The unique index prevents two current
--    versions, but this draft alone does not provide an
--    atomic version switch.
--
-- B. Storage object deletion:
--    Later historical-documents Storage DELETE policies must
--    prevent deletion of any object referenced by a published
--    or archived metadata row. Only unattached or eligible
--    draft objects may be removed under the final approved
--    retention workflow.
--
-- C. Storage object access:
--    No storage.objects policies are created here.
--    The seven approved folder policies require a separate
--    review and implementation.
--
-- D. Audit:
--    Auth user UUIDs are stored as actor snapshots, without
--    foreign keys to auth.users, so historical attribution
--    is retained if an Auth account is later removed.
--
-- ============================================================
-- END OF REVIEW-ONLY DRAFT
-- NOT APPLIED TO SUPABASE
-- ============================================================
