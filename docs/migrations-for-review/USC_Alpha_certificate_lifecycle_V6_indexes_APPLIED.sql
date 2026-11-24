-- ============================================================================
-- USC ALPHA — CERTIFICATE LIFECYCLE V6 INDEX FOLLOW-UP
-- APPLIED — additive performance indexes for V6 foreign keys.
-- Applied after USC Alpha certificate lifecycle V6.
-- ============================================================================

BEGIN;

CREATE INDEX certificate_lifecycle_events_actor_master_member_idx
    ON public.certificate_lifecycle_events(actor_master_member_id);

CREATE INDEX certificate_document_revisions_created_by_master_member_idx
    ON public.certificate_document_revisions(created_by_master_member_id);

COMMIT;

-- APPLIED MIGRATION VERSION: 20261122180710 (2026-11-22)
-- END APPLIED INDEX FOLLOW-UP
