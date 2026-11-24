# Registered observed locations in inspections - 18 October 2026

Inspectors now select the observed location from registered locations when submitting an inspection. The selected ID is saved in `inspection_record.observed_location_id`, referencing `location.location_id`. This records an inspection observation; it does not change the asset's officially assigned location or bypass the transfer workflow.

The existing `observed_location` text column remains a readable historical snapshot. For new submissions the server derives this text from the selected registered location, ignoring client-supplied location text. The saved label combines the building and location name (or room name), with a location-number fallback; it is bounded to the existing 255-character column. Dropdown options also show room and office context. Renaming or deleting a registered location does not rewrite saved inspection text.

## Interface and validation

The inspection form defaults to the asset's assigned location only when that ID is present among registered choices. Inspectors can select another registered location to record where they actually found the asset. Changing the choice resets the location-verification checkbox. Missing, invalid, or unavailable choices block submission; failed loading and empty lists provide a refresh/retry path.

The backend requires an existing location ID and locks the selected location inside the submission transaction before saving its ID and text. Current and previous inspection results expose the selected ID and saved text after the existing assignment access check. Historical results continue displaying their saved text.

## Database deployment and preservation

Migration `2026_10_18_000002_add_inspection_observed_location` was applied in batch 11 at `2026-10-18T20:14:18+08:00`. It adds one nullable signed `INT(11)` column at the end of `inspection_record`, ordinary index `idx_inspection_record_observed_location`, and foreign key `fk_inspection_record_observed_location` with `ON UPDATE CASCADE` and `ON DELETE SET NULL`.

All 16 existing inspection records retain their original values and have a NULL selected location ID. No historical ID was guessed from text or from the asset's current assignment. The new submission path requires a registered selection even though the database column permits NULL for historical records and deleted locations. A new assessment's selected ID participates in evidence freshness checks; changing or clearing it requires reviewing dependent report evidence. Existing NULL-ID assessment fingerprints remain compatible.

Application requests were briefly paused for deployment and resumed after checks passed. Runtime credentials and privileges were unchanged. Asset, inspection, issuance, dashboard, alert, and report file-cache versions were refreshed afterward.

The private full schema/data backup is `.tmp/inspection-observed-location-20261018-201417/database-before.json`, SHA-256 `b4799206ee836e4d457d79f8cade3993b1d4e15129b96d448322b786091f18e2`. It contains private business data and must not be published. Removing recorded selections requires the verified backup and matching application code; the migration deliberately refuses an automatic destructive rollback.

## Verification

- **406 backend tests, 2,727 assertions** passed. Coverage includes required/invalid selections, ignoring forged location text, saving a server-derived snapshot, retaining historical labels after catalog changes, authorized detail options, report/return inspection processing, and preserving the asset's assigned location. Eight changed PHP files passed syntax checks.
- **12 focused frontend tests**, focused ESLint, and the production build passed. The mock browser smoke test covered valid-ID defaults, distinguishing room/office labels, ID-only submissions, verification reset, failed refresh/initial-load retries, unavailable choices, historical text, and desktop/mobile controls. Browser tests did not modify live records.
- A disposable restored MariaDB database passed the exact schema/CREATE delta, migration retry, and preservation of every pre-existing business value, ID, and AUTO_INCREMENT counter across all 57 business tables. Real foreign key tests rejected an invalid location, cascaded a parent-key update, set the reference to NULL on deletion, and preserved historical text. All fixtures were rolled back before checking conservation again; the disposable database was removed.
- Live read-only checks using normal application credentials passed all 57 business schema contracts. Custodian and inspector lists, 15 assignment details, 16 historical inspection records, all 16 registered location choices, and the disposal summary remained accessible. Final checks confirmed the new FK, all 16 historical NULL IDs, refreshed file caches, and the application online.
- Current dictionaries, schema exports, and ERDs were regenerated and independently validated against the reviewed additive delta. Historical baseline packages and dated snapshots remain unchanged.

Current business totals: **57 tables, 528 columns, 57 primary keys, 28 additional unique indexes, 144 ordinary indexes, 148 foreign keys, and 3 CHECK constraints**. The migration registry is separate.

Evidence: [rehearsal](inspection-observed-location-rehearsal.json), [deployment](inspection-observed-location-applied.json), [verified schema snapshot](schema-after-inspection-observed-location.json), and [current database documentation](database-current.md).
