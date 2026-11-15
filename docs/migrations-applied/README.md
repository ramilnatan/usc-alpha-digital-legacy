# USC Alpha — Applied Migration Archive

This folder records SQL changes applied to the existing Supabase project.

## Registration Claim Management V3

- Project: `yipzfgwarhroshymsths`
- Migration name: `add_member_registration_claim_management_v3`
- Remote migration history version: `20261113200048`
- Applied functions:
  - `get_admin_member_registration_status(text)`
  - `generate_member_registration_claim_by_member_id(text)`
  - `revoke_member_registration_claim_by_member_id(text)`

The companion SQL file is a deployment-status-updated copy of the reviewed
V3 source. Only its deployment metadata comments were changed. The original
review draft remains preserved in `docs/migrations-for-review/`.

### Verification record

- All three functions were found in the live database.
- All three use `SECURITY DEFINER` and an empty search path.
- `anon` execution is denied; `authenticated` execution is granted.
- Admin #1 status-read test returned the expected three indicators.
- Generation, revocation, replacement generation, and second revocation
  were tested within a transaction that was rolled back.
- Post-rollback verification found zero persisted registration claims
  and zero registration-claim audit events.
- Master Member counts remained 5 total, 5 active, 0 inactive.
- One linked Auth account remained present.

The status-read test used a simulated JWT subject in a database transaction.
It is not a substitute for a browser/PostgREST integration test.

## Existing Master Member Lifecycle Migration — Reconciliation Required

The remote migration history contains:

- Name: `20261112103700_add_master_member_lifecycle`
- Version: `20261112101332`
- Stored SQL statement size: 10,516 bytes
- Stored SQL SHA256: `3801478ddde6f16194d3dae4644a0192bb7f8c4bcfa05b72e738af345769ac08`

The local review draft has:

- Size: 15,329 bytes
- SHA256: `BDC370859EB69BF31B40C948CC3FA786D1342F10F76A50000CC61D04CAAA2B24`

These are not identical. The local lifecycle draft remains in
`docs/migrations-for-review/` and is intentionally NOT copied here as an
applied migration. Its contents must be reconciled against the remote
migration history before creating an applied-source archive.

The lifecycle migration was not applied during the V3 deployment operation.

## Preservation rules

- Keep original drafts and backups in `docs/migrations-for-review/`.
- Do not reapply V3.
- Do not treat the local lifecycle draft as an exact copy of the applied
  remote migration until reconciliation is complete.
- No member records or lifecycle statuses were changed by this archival task.