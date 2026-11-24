# Asset registration inspection link removal — 16 October 2026

Removed `asset.registration_inspection_assignment_id`, its foreign key, and its ordinary index through migration `2026_10_16_000002_remove_asset_registration_inspection_link` in batch 9. Asset registration continues to record already accepted assets. Normal inspections and their results use their existing direct `asset_id` associations.

The four historical registration links referred to four completed assignments that already identified the same assets. All six associated inspection results also identified those assets directly. The original links are preserved in the private pre-deployment backup; assignments and results remain in the live database and accessible through inspection details/history.

Controller changes remove the retired field from asset inspection summaries and inspection queries. Existing response fields remain compatible (`group_assets: []`, `group_asset_count: 0`). Acquisition inspection submissions remain outside system scope, identified using the existing delivery scope or registration/delivery reason. Normal inventory, return, and report inspection links remain in use.

Runtime schema checks and relationship metadata now describe the removed field. The asset and batch checks also account for the earlier reviewed unit normalization; this fixes stale checks that still expected the removed text unit column. No additional database changes were made for that correction. The immutable baseline package and historical documentation snapshots remain unchanged.

Deployment briefly paused application requests and resumed the application afterward. The complete private schema/data backup is `.tmp/registration-inspection-link-removal-20261016-132732/database-before.json`, SHA-256 `208b713e4d47ca81ad4da10c932e1a90d196be86c53cfdd3f4758e2336dded54`. It contains private business data and must not be published. Runtime database credentials and privileges were unchanged.

Verification:

- All 58 business tables retained identical row counts and SHA-256 fingerprints of every retained column. This includes 85 assets, 15 inspection assignments, and 16 inspection records. Business AUTO_INCREMENT values were preserved.
- Exact metadata and normalized CREATE definitions changed only for the intended asset column, foreign key, index, and subsequent column ordinals.
- A disposable restored MariaDB database passed mismatch/open-inspection safeguards, retry behavior, and forward-only rollback protection. Guard fixtures were rolled back and the disposable database was removed.
- Asset listings, inspection assignment/history lists, and all four historical inspection details passed read-only checks on both the restored copy and the live database using normal application credentials. All six historical inspection results remained visible.
- The full application suite passed: **397 tests, 2,612 assertions**. Regression coverage includes asset summaries/history without the retired field, acquisition submission restrictions, registration, report inspections, and ordinary inspection submissions.
- Current dictionaries, schema SQL/metadata, and ERDs were regenerated and validated against the reviewed schema delta. All ten SVG diagrams passed validation; the removed field and relationship are absent from current exports.

Current business totals: **58 tables, 534 columns, 58 primary keys, 29 additional unique indexes, 144 ordinary indexes, 148 foreign keys, and four CHECK constraints**. Recovery of the original registration links requires the verified backup; the migration deliberately refuses to invent those values in `down()`.

Evidence: [rehearsal](registration-inspection-link-removal-rehearsal.json), [deployment](registration-inspection-link-removal-applied.json), and [verified schema snapshot](schema-after-registration-inspection-link-removal.json).
