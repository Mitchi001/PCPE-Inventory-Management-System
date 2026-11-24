# Inventory session cleanup — 15 October 2026

Applied at 12:18 Singapore time to the configured local database, `pcpe_phase1b2_clean_production_20261007`, on port 33318. Migration `2026_10_15_000003_normalize_inventory_session_scope` is recorded in batch 6.

The session table now stores `scope_type` and a nullable `department_id` foreign key. Office selections are stored in `inventory_session_office`, with a composite primary key on `(inventory_count_session_id, office_id)` and foreign keys to the session and office. All three new relationships use `ON UPDATE CASCADE` and `ON DELETE RESTRICT`.

Removed `scope_id`, `scope_value` and `scope_meta` after validating and migrating the scope relationships. Removed `start_date` and `end_date`; actual activity remains in `started_at` and `ended_at`. The migration fills missing actual dates from legacy values when available and rejects conflicting values before changing the schema. Scheduled dates, parent links, user assignments, status, revisions, created dates and updated dates are preserved.

## Preserved data and application behavior

All five sessions retained their office coverage and eligible asset sets. The three office sessions have one, two and three selected offices respectively, producing six linking rows. The department session retains its department, and the main inventory continues to include all eligible assets, including assets without an office. No legacy start/end date values existed in this database.

Session creation, overlapping-scope validation, scan scope checks, helper invitation boundaries, physical verification, completion, coverage summaries, scanner selection and report candidates now read the relational scope. A helper using its main inventory's scan history retains its own office selection. Missing office selections produce empty coverage rather than widening access.

The existing frontend/API display fields `scope_id`, `scope_value`, `scope_meta` and `scope_label` are computed from office/department records. They are no longer database columns. Reference name changes therefore update session labels without synchronized copies. The scanner's existing display label is preserved.

Normal requests perform no schema creation or migration. Inventory schema prerequisites compare the immutable baseline for unchanged tables and the versioned [inventory scope contract](../backend-laravel/database/schema/inventory-session-scope-v2.json) for the session and office-link tables.

## Deployment and verification

The full backend suite passed **389 tests and 2,554 assertions**. Focused inventory coverage passed **86 tests and 657 assertions**, including migration backfill, invalid references, conflicting source values, repeat migration, relational key enforcement, dynamic labels, unchanged helper boundaries and shared-parent coverage.

A full schema/data copy passed the actual MariaDB migration and read checks before deployment. The application was briefly placed in maintenance mode during deployment and resumed afterward. Source and post-migration fingerprints matched for retained values across all 58 existing business tables, including report snapshots and session audit dates. Session list, current-session and scanner reads passed on the copy and after deployment. Read-only checks with the normal runtime SQL account also passed. Runtime credentials/permissions and the immutable baseline were unchanged.

A complete pre-deployment schema/data backup is stored privately at `.tmp/inventory-session-cleanup-20261015-121849/database-before.json`. SHA-256: `563a41e7e23cf86fd5458f062402d10f0fd063747f7448546d4622b0212d960d`. It contains private business data and must not be published.

Current business totals are **59 tables, 539 columns and 151 foreign keys**. Including the migration registry gives 60 tables and 542 columns. Current SQL, metadata, Markdown, HTML, Word and ERD documentation describe the cleaned schema.

Evidence: [rehearsal](inventory-session-cleanup-rehearsal.json), [deployment](inventory-session-cleanup-applied.json), and [schema snapshot](schema-after-inventory-session-cleanup.json).

## Installation and recovery

Apply the new migration with authorized schema credentials while application writers are paused, then deploy its versioned schema contract and matching application code. Existing source scopes must contain valid office/department references. Unknown scope metadata and conflicting date/ID values require correction before the migration can proceed. A retry after completed or partially completed DDL uses the populated relational references.

The migration is forward-only because original stored labels, JSON and redundant historical date values cannot be reconstructed exactly from the normalized schema. For recovery, restore the private backup into a separate database and review later writes before switching or selectively recovering data.
