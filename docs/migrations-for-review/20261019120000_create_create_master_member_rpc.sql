-- ============================================================================
-- USC Alpha — create_master_member RPC — FOR MANUAL REVIEW ONLY
-- ============================================================================
-- Status: NOT APPLIED. This file is never executed automatically. Apply only
-- after review and approval, and only through the approved migration process,
-- followed by a real integration test through the running form.
--
-- Purpose: define public.create_master_member(...) so Admin #1 member
-- encoding creates one row in public.master_members plus the corresponding
-- public.audit_logs entry in the same transaction.
--
-- Contents:
--   1. public.master_members: added column submission_key uuid NULL
--   2. Partial unique index uq_master_members_submission_key
--   3. Function public.create_master_member (plpgsql, SECURITY DEFINER,
--      search_path = pg_catalog, public, auth)
--   4. Controlled execution grants
--
-- Review flags (verify against the verified catalog before applying):
--   a. Address column names: this migration uses current_address_line1,
--      current_address_line2, current_city_municipality, current_province,
--      permanent_address_line1, ... permanent_city_municipality,
--      permanent_province. UNVERIFIED: the project contains no live schema
--      dump, so current_province vs current_province_state (and the
--      permanent_ pair) could not be confirmed from available evidence.
--      Verify against the actual catalog before applying; do not apply if
--      the catalog shows the *_province_state naming.
--   b. audit column names: actor_master_member_id, action,
--      target_master_member_id, details.
--   c. member_id type: declared text to mirror the table column.
--   d. The database generates id (gen_random_uuid()), member_id (existing
--      Member ID generator/default-trigger), and timestamps; no
--      client-supplied Member ID is accepted anywhere.
--   e. member_auth_accounts lookup column: auth_user_id (verified against
--      the verified schema evidence).
-- ============================================================================

-- 1. submission_key: stable client-generated key for one encoding submission.
--    Nullable so existing rows and every other write path are untouched.
ALTER TABLE public.master_members
  ADD COLUMN IF NOT EXISTS submission_key uuid;

-- 2. One submission key can commit exactly once, ever. Partial: NULLs (the
--    default for every other path) are unconstrained.
CREATE UNIQUE INDEX IF NOT EXISTS uq_master_members_submission_key
  ON public.master_members (submission_key)
  WHERE submission_key IS NOT NULL;

-- 3. The RPC. Argument names match the frontend's toRpcArguments object
--    exactly (p_submission_key plus the 26 encoding arguments). Signature
--    order: PostgreSQL requires non-defaulted arguments first; the frontend
--    calls with named arguments, so ordering does not affect compatibility.
CREATE OR REPLACE FUNCTION public.create_master_member(
  -- required
  p_submission_key        uuid,
  p_first_name            text,
  p_last_name             text,
  p_membership_type       text,
  p_membership_year       integer,
  p_membership_month      integer,
  p_primary_channel       text,
  -- optional (NULL = not provided; normalized by nullIfBlank on the frontend)
  p_middle_name           text DEFAULT NULL,
  p_suffix                text DEFAULT NULL,
  p_date_of_birth         date DEFAULT NULL,
  p_original_chapter      text DEFAULT NULL,
  p_current_line1         text DEFAULT NULL,
  p_current_line2         text DEFAULT NULL,
  p_current_locality      text DEFAULT NULL,
  p_current_city          text DEFAULT NULL,
  p_current_province      text DEFAULT NULL,
  p_current_postal_code   text DEFAULT NULL,
  p_current_country       text DEFAULT NULL,
  p_permanent_line1       text DEFAULT NULL,
  p_permanent_line2       text DEFAULT NULL,
  p_permanent_locality    text DEFAULT NULL,
  p_permanent_city        text DEFAULT NULL,
  p_permanent_province    text DEFAULT NULL,
  p_permanent_postal_code text DEFAULT NULL,
  p_permanent_country     text DEFAULT NULL,
  p_mobile_number         text DEFAULT NULL,
  p_contact_email         text DEFAULT NULL
)
RETURNS TABLE (id uuid, member_id text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_actor_master_member_id uuid;
  v_new                    public.master_members%ROWTYPE;
  v_existing               public.master_members%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_current_user_admin_1() THEN
    RAISE EXCEPTION USING ERRCODE = '42501';
  END IF;

  SELECT account.master_member_id INTO v_actor_master_member_id
  FROM public.member_auth_accounts AS account
  WHERE account.auth_user_id = auth.uid()
  LIMIT 1;
  IF v_actor_master_member_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501';
  END IF;

  -- Reject NULL submission keys before any write: a NULL key would bypass the
  -- partial unique index (NULLs are unconstrained) and break idempotency.
  IF p_submission_key IS NULL THEN
    RAISE EXCEPTION 'p_submission_key is required and cannot be NULL'
      USING ERRCODE = '23514';
  END IF;

  -- Same submission committed earlier (first response lost): return the
  -- already-committed UUID and Member ID instead of inserting again.
  SELECT existing.* INTO v_existing
  FROM public.master_members AS existing
  WHERE existing.submission_key = p_submission_key
  LIMIT 1;
  IF v_existing.id IS NOT NULL THEN
    RETURN QUERY SELECT v_existing.id, v_existing.member_id;
    RETURN;
  END IF;

  BEGIN
    INSERT INTO public.master_members (
      submission_key,
      first_name,
      middle_name,
      last_name,
      suffix,
      date_of_birth,
      membership_type,
      membership_year,
      membership_month,
      original_chapter,
      current_address_line1,
      current_address_line2,
      current_locality,
      current_city_municipality,
      current_province,
      current_postal_code,
      current_country,
      permanent_address_line1,
      permanent_address_line2,
      permanent_locality,
      permanent_city_municipality,
      permanent_province,
      permanent_postal_code,
      permanent_country,
      mobile_number,
      contact_email,
      primary_communication_channel
    ) VALUES (
      p_submission_key,
      p_first_name,
      p_middle_name,
      p_last_name,
      p_suffix,
      p_date_of_birth,
      p_membership_type,
      p_membership_year,
      p_membership_month,
      p_original_chapter,
      p_current_line1,
      p_current_line2,
      p_current_locality,
      p_current_city,
      p_current_province,
      p_current_postal_code,
      p_current_country,
      p_permanent_line1,
      p_permanent_line2,
      p_permanent_locality,
      p_permanent_city,
      p_permanent_province,
      p_permanent_postal_code,
      p_permanent_country,
      p_mobile_number,
      p_contact_email,
      p_primary_channel
    )
    RETURNING * INTO v_new;
  EXCEPTION
    WHEN unique_violation THEN
      -- A concurrent same-key submission committed first: return that row.
      SELECT existing.* INTO v_existing
      FROM public.master_members AS existing
      WHERE existing.submission_key = p_submission_key
      LIMIT 1;
      IF v_existing.id IS NULL THEN
        RAISE;
      END IF;
      RETURN QUERY SELECT v_existing.id, v_existing.member_id;
      RETURN;
  END;

  INSERT INTO public.audit_logs (
    actor_master_member_id,
    action,
    target_master_member_id,
    details
  ) VALUES (
    v_actor_master_member_id,
    'create_master_member',
    v_new.id,
    jsonb_build_object('member_id', v_new.member_id,
                       'membership_type', v_new.membership_type)
  );

  RETURN QUERY SELECT v_new.id, v_new.member_id;
END;
$$;

-- 4. Controlled execution: anonymous callers cannot reach the function.
--    The type tuple below must match the declared signature exactly (order
--    included): uuid, text x3, integer x2, text, text x2, date, text x17.
REVOKE ALL ON FUNCTION public.create_master_member(uuid, text, text, text, integer, integer, text, text, text, date, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_master_member(uuid, text, text, text, integer, integer, text, text, text, date, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text, text) TO authenticated;
