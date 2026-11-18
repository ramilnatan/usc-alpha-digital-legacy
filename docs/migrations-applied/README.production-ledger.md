# USC Alpha — Applied Production Migration Archive

Project: `yipzfgwarhroshymsths`

This folder contains the exact SQL statements retrieved from the production
`supabase_migrations.schema_migrations` ledger for the four migrations listed
below. The SQL content was checked against the production ledger using MD5
fingerprints after UTF-8 decoding.

| Production version | Recorded migration name |
|---|---|
| `20261112101332` | `20261112103700_add_master_member_lifecycle` |
| `20261113200048` | `add_member_registration_claim_management_v3` |
| `20261116134402` | `preserve_unused_registration_claims_on_deactivation` |
| `20261116140415` | `create_usc_alpha_media_bucket` |

## Important handling notes

- **Archive only. Do not reapply these SQL files to production.** They are a
  historical record of changes already applied.
- This folder is not the Supabase CLI migration directory. The local project
  did not have a `supabase/migrations` folder at the time of inspection.
- The November 12 lifecycle migration is retained exactly as originally
  applied, including its initial behavior that revoked active registration
  claims on deactivation. The November 16 correction is a separate later
  migration that changed this behavior so deactivation no longer modifies
  registration claims. Do not rewrite the earlier migration to show the
  later corrected behavior.
- The registration-claim V3 SQL includes comments saying it was a draft and
  not applied. Those comments are part of the exact SQL stored in the
  production migration ledger; the ledger independently confirms that the
  migration was applied on production version `20261113200048`.
- The original files in `docs/migrations-for-review/` are not replaced or
  modified by this archive.

## Verification fingerprints

MD5 fingerprints of the exact archived SQL files:

- Lifecycle: `544a95e93027440dd52c2d20fbb3e50a`
- Registration claim management V3: `dcf961a3692cba7562644d5f583c3be2`
- Preserve unused registration claims on deactivation: `f24605a6a321ef07f08d0eaada963dea`
- Create private `usc-alpha-media` bucket: `2633c011c02a950ad3498824a6ef8254`
