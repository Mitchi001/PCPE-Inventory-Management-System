# Single clerk per inventory session — 15 October 2026

Applied at 22:41 Singapore time to `pcpe_phase1b2_clean_production_20261007` on port 33318. Migration `2026_10_15_000004_use_single_clerk_per_inventory_session` is recorded in batch 7.

Removed `inventory_session_clerk`. The existing `inventory_count_session.assigned_clerk_user_id` foreign key is the single clerk assignment for each session. All five existing sessions already named the same valid Clerk Inventory user, so their assignments and other values were unchanged. The old table's six membership rows are retained in the private backup. One additional shared membership on the main inventory no longer grants control or scanner access; its user account was preserved.

## Application behavior

Session visibility, control, scanner selection, physical verification, rescan requests and report candidate queries use the session's assigned clerk. New sessions use the authenticated clerk, and submitted assignment fields cannot replace that user. Another clerk cannot take over an existing annual count by starting or resuming it. A helper session must have the same assigned clerk as its parent inventory before it can start.

Inventory helpers, office coverage, parent-session links, saved reports, assets and all existing user accounts remain in place. The existing plural API display fields for clerk names/IDs are derived from the one assigned clerk, preserving the frontend response shape. Normal requests perform no membership-table creation or migration.

## Migration and recovery

The migration validates every session before changing data or dropping the table. An existing valid named clerk remains authoritative. If an assignment is missing, it can be recovered from exactly one valid clerk membership; zero, multiple or invalid candidates stop the migration before any writes. Backfills preserve the session's audit timestamp. Reapplying the completed migration preserves assignments.

Deployment paused application writers briefly and resumed the application afterward. A complete pre-deployment schema/data backup is stored privately at `.tmp/single-inventory-clerk-20261015-224154/database-before.json`; SHA-256: `582f6a4ce985904fcf15b5abb6236534ec93b2acbfd3775370c07267073e4c32`. The backup includes the retired membership rows and timestamps and must not be published. The immutable baseline and runtime credentials/permissions were unchanged.

This migration is forward-only. Original shared assignments and membership audit dates must be recovered from the backup into a separate recovery database and reviewed alongside any subsequent writes before restoring multi-clerk behavior.

## Verification

- The focused inventory suite passed **91 tests and 682 assertions**, including assignment-only access, scanner exclusion, physical verification, rescan ownership, helper boundaries, report candidates, missing-assignment recovery, ambiguity refusal and repeat migration.
- The full backend suite passed **394 tests and 2,579 assertions**.
- A complete MariaDB schema/data copy passed the actual migration before deployment. Session list, current-session and scanner reads passed. The named clerk retained control of every session, and the retired shared assignment was denied control and main-scanner access.
- Before/after fingerprints matched for all values across the 58 retained business tables, including session assignments/audit dates, office links, saved snapshots and user accounts. No live inventory scan, verification or report export was submitted.
- Read-only schema, session-list, current-session and scanner checks passed with the normal runtime SQL account. The retired table was absent, all five sessions had the same assigned clerk, and the application was out of maintenance mode.
- Offline documentation validation passed for all 535 columns, 149 foreign key relationships, eight modules, ten SVG diagrams and Markdown/HTML/DOCX/SQL exports.

Current totals are **58 business tables, 535 columns and 149 foreign keys**; including the migration registry gives 59 tables and 538 columns. The current dictionary, SQL, metadata and ERD have been refreshed.

Evidence: [rehearsal](single-inventory-clerk-rehearsal.json), [deployment](single-inventory-clerk-applied.json), and [schema snapshot](schema-after-single-inventory-clerk.json).
