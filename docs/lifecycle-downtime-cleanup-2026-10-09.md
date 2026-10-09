# Lifecycle downtime attribute cleanup — 9 October 2026

Removed `replacement_rule_latest.downtime_score` and `replacement_rule_latest.downtime_hours_12m` from the deployed database at 17:41 Singapore time. Active application source contained no explicit calculation or reading of these fields. All other 35 attributes remain.

The table contained 81 assessment rows, including eight rows with historical values in the removed fields. The full table definition, all original rows and the pre-change migration registry were backed up and the backup hash verified before the ALTER. Private recovery evidence is under the Apache-denied `.tmp/lifecycle-downtime-cleanup-20261009-174152` directory; it contains business data and must not be committed or published. Re-adding empty columns would not recover the historical values.

The explicit administrator operation checked the database name, port 33318 and server data directory, validated the immutable baseline, and locked business tables during backup and cleanup. Retained-value fingerprints and row counts matched across all 58 business tables. Post-change metadata differed only by the two removed columns and the resulting ordinal positions. Keys and relationships were unchanged. The runtime account's privileges were not changed.

Migration `2026_10_09_000001_remove_unused_lifecycle_downtime_columns` is recorded in batch 2. The immutable `pcpe-phase1a-v1` package remains unchanged; fresh installs import/adopt that baseline and then apply the incremental cleanup. Running the old baseline-only validator against the upgraded database will correctly report column drift; do not attempt to repair it by importing the old schema. Old Phase 1B-7 verification and comparison artifacts describe the October 8 state.

Current business totals: **58 tables, 540 attributes, 148 foreign keys**. With the separate migrations registry: **59 tables, 543 attributes**. Current Markdown, HTML, DOCX, schema SQL, metadata, ERD coverage and appendix have been refreshed. The Mermaid diagrams display keys only; their entity/relationship content and rendered SVGs are unaffected by removal of these non-key fields.

Validation: migration PHP syntax passed; the complete lifecycle assessment suite, including the new isolated cleanup test, passed (21 tests, 124 assertions), preserving retained assessment values and confirming lifecycle refresh after removal. Documentation validation checks the exact two-column delta from the immutable package, 540 exported columns, all 148 relationships, module coverage and ten rendered diagrams. No application HTTP request or production lifecycle refresh was invoked as a test.

For the thesis appendix, describe this table as storing one latest derived lifecycle assessment per asset, used for lifecycle alerts and inspection/replacement recommendations. The appendix lists its 35 deployed attributes.
