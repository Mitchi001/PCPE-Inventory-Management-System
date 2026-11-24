# Asset transfer log timestamps — 15 October 2026

Added nullable `created_at` and `updated_at` timestamp columns to `asset_transfer_logs` in the configured local database, `pcpe_phase1b2_clean_production_20261007`, on port 33318. Migration `2026_10_15_000001_add_timestamps_to_asset_transfer_logs` is recorded in batch 4.

New direct transfers and transfers completed through approved requests explicitly save both timestamps alongside `transfer_date`. `transfer_date` describes the transfer event; `created_at` describes recording the log entry; `updated_at` describes its latest modification. On creation, all three use the same instant. The current workflow does not edit completed transfer log entries; any future edit implementation must set `updated_at` explicitly.

The new columns default to NULL and have no automatic `ON UPDATE` behavior. The migration leaves historical recording/edit times unknown rather than deriving them from a transfer date. Preflight found zero existing transfer log rows. Retained value fingerprints matched across all 58 business tables after deployment. The runtime account and immutable baseline were unchanged.

A pre-migration backup of the transfer table definition and rows, schema metadata and migration registry is stored privately under `.tmp/transfer-log-timestamps-20261015-084901/before.json`. SHA-256: `a36cb4613bd6724431f0336ceb3272fe6f14c984ac5c8d60e03d8695e7eac6b8`.

Current totals are 58 business tables, 540 columns and 148 foreign keys. Schema metadata, SQL, Markdown, HTML and Word documentation have been refreshed. The diagrams show key attributes, so their entities, attributes and relationships are unchanged.

Verification: 35 focused transfer and issuance tests passed with 266 assertions, including direct and approved-request transfers saving both timestamps. PHP syntax checks passed for the migration and controller. Offline documentation validation passed for all 540 columns, 148 foreign keys and Markdown/HTML/DOCX/SQL exports, including the exact expected delta from the immutable baseline. Deployment evidence is in [transfer-log-timestamps-applied.json](transfer-log-timestamps-applied.json), and the metadata snapshot is [schema-after-transfer-log-timestamps.json](schema-after-transfer-log-timestamps.json).

For another installation, apply the new migration using authorized schema credentials before deploying the updated transfer writer. The application continues to use its existing runtime credentials.
