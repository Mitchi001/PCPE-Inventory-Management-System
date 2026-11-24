# Asset unit of measure cleanup — 14 October 2026

Applied at 11:37 Singapore time to the configured local database, `pcpe_phase1b2_clean_production_20261007`, on port 33318.

Removed `asset.unit_of_measure` and `asset_batch.unit_of_measure`. Both tables retain `unit_of_measure_id` and its existing foreign key to `unit_of_measure.unit_of_measure_id`. Unit names remain in the reference table's `unit_name` column. ID nullability and all existing keys and relationships are unchanged.

## Application behavior

Asset registration and batch registration save only the reference ID. Invalid or nonexistent submitted IDs return validation errors. Older clients that submit a recognized unit name can still resolve it to the reference ID; unknown names are rejected.

Asset lists, available assets, end-user accountability records, inventory sessions, physical verification, property cards, disposal reports, physical-count reports, and semi-expendable issuance reports retrieve the name from the reference table. Responses retain the `unit_of_measure` display field, so the existing frontend and PDF generators remain compatible. Renaming a unit updates the reference table and invalidates existing asset/issuance/report caches; there is no duplicated text to synchronize.

New issuance forms resolve the selected unit through its ID. Previously saved issuance and inventory report snapshots retain their recorded labels and payloads.

## Database preservation

Preflight found 85 assets and 22 asset batches. Every row already had a valid ID and its text matched the reference name, so deployment required no backfill or catalog changes.

A fresh full schema/data backup was saved in the Apache-denied, Git-ignored directory `.tmp/unit-of-measure-cleanup-20261014-113708`. Its `database-before.json` contains original CREATE definitions, every original row, metadata, and the migration registry; it contains private business data and must not be published. SHA-256: `fb4ebd1b09b53d136de71b30c833b4dc7eb8bcda6b1ba9aa63bee10e47d81003`.

The cleanup checked the configured database, server port, and data directory, verified pre-change metadata, and locked the business tables during backup and column removal. All retained row counts and value fingerprints matched across all 58 business tables. Post-change metadata differed only by the two removed columns and subsequent ordinal positions. The runtime account's privileges were unchanged.

Migration `2026_10_14_000001_normalize_asset_units_of_measure` is recorded in batch 3. Current business totals are **58 tables, 538 columns, 148 foreign keys**; including the technical migrations registry, there are **59 tables and 541 columns**. Current schema metadata and the Markdown, HTML, DOCX, SQL, and ERD documentation have been refreshed. The key-only Mermaid/SVG diagrams retain the same entities and relationships.

## Installation and recovery

The immutable `pcpe-phase1a-v1` baseline and historical migrations remain unchanged. Installations using that baseline apply the later downtime cleanup and then this unit migration with authorized schema credentials while application writers are stopped.

The migration preflights both asset tables before writing, backfills missing/unresolved IDs from existing names, preserves custom names in the reference table, and rejects conflicts between valid IDs and stored names. It verifies references before dropping columns and supports rerunning after partial column removal. MariaDB DDL is not transactionally reversible; `down()` deliberately refuses automatic recovery. Restore original text from the private pre-cleanup backup into a separate recovery database and review any later writes before switching or recovering data.

## Verification

- The isolated backend suite passed **383 tests, 2,520 assertions**. Focused coverage includes ID-only registration and batch registration, validation, display/rename behavior, saved issuance labels, migration backfill, conflict refusal, repeat application, and partial completion.
- A full MariaDB copy of the source schema and data passed the actual migration with all retained business values preserved. The disposable database was removed afterward.
- Asset list/available-asset queries and seven issuance/report reads passed on the copy and after deployment. Controller checks ran inside transactions that were rolled back; no live issuance, asset registration, or inventory count was submitted.
- Offline documentation validation passed for all 538 columns, 148 foreign keys, eight modules, ten SVG diagrams, and Markdown/HTML/DOCX/SQL exports. The immutable baseline hashes remain valid.

Deployment evidence: [unit-of-measure-cleanup-applied.json](unit-of-measure-cleanup-applied.json), [unit-of-measure-rehearsal.json](unit-of-measure-rehearsal.json), and [schema-after-unit-of-measure-cleanup.json](schema-after-unit-of-measure-cleanup.json).
