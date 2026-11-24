# Simplified latest lifecycle assessments - 18 October 2026

`replacement_rule_latest` is now `asset_lifecycle_assessment`. The table retains one latest assessment per asset, with `asset_id` as its primary key and a foreign key to `asset.asset_id`. It has **33 columns instead of 35**. The copied `property_number` and `asset_name` columns were removed; lifecycle monitoring reads the current property number from `asset` and the name from `article`.

All scores, useful-life results, recommendations, rule parameters/version, timestamps, custody evidence, and alert explanations remain in the table. Existing latest assessments were preserved without recalculation during deployment. `asset`, maintenance records, lifecycle rule versions, reviews, and notifications retain their structures and records.

The fixed 12-month repair totals and the configurable repair-window totals were reviewed and retained. They represent different periods when the policy window differs from 12 months. Fixed-period totals support the existing maintenance score, assistant context, and end-user asset details; configurable totals support policy thresholds and alert explanations. Combining these columns would change behavior.

## Application behavior

Assessment refreshes, alert risk lists/counts, notification synchronization, lifecycle rule previews, and issuance/end-user asset views use the canonical table. The runtime no longer chooses between legacy snapshot table names. Public response fields remain compatible, so frontend components need no changes.

Assessment calculation still includes current asset identity in memory for notifications, previews, and saved review evidence, while persistence excludes those copied identity fields. Renaming a property number or article is reflected in the latest monitoring view without rewriting its scores or assessment timestamp. Historical review and notification contents are preserved.

## Deployment and conservation

Migration `2026_10_18_000003_simplify_asset_lifecycle_assessment` was applied in batch 12 at `2026-10-18T22:48:50+08:00`. One ALTER drops the two copied columns and renames the table. Existing index and foreign key names remain unchanged. The migration rejects conflicting alternate/both-table states, unexpected copied-column types, and an incomplete retry shape.

Application requests were briefly paused and resumed after successful checks. Runtime database credentials and privileges were unchanged. File-cache versions for assets, inspections, issuance, dashboard, alerts, and reports were refreshed afterward.

The full private pre-deployment backup, including the removed copied values, is `.tmp/lifecycle-assessment-simplification-20261018-224849/database-before.json`, SHA-256 `22fa40808aa0aa644989c85c6a0ab4326cd1ecf4b32ab34a312b55fdbff3baf2`. It contains private business data and must not be published. Restoring the previous layout and copied values requires the verified backup and matching application code; automatic rollback deliberately refuses to invent those values.

All 57 business tables retained identical fingerprints of every retained value, and their IDs and AUTO_INCREMENT counters were preserved, accounting for the table rename. This includes **81 assessments, 2 lifecycle reviews, and 55 lifecycle notifications**. Exact metadata and normalized CREATE statements matched only the intended rename, two-column removal, and subsequent ordinal changes.

## Validation

- Backend: **408 tests, 2,775 assertions** passed; six changed backend PHP files passed syntax checks. New coverage verifies the smaller canonical table, persisted results matching calculation, current source labels without an assessment rewrite, notification identity, and distinct fixed/configured repair-window metrics. Historical migration fixtures and immutable baseline files remain preserved.
- Frontend: **12 focused lifecycle presentation tests** and the production build passed. A read-only consumer review confirmed unchanged API fields and separate fixed/configured repair-period displays; no frontend source changes or additional browser runs were required for this change.
- Restored MariaDB rehearsal: clone restoration, exact schema/DDL delta, migration retry, every retained business value, and all migration IDs/counters passed. A transactional assessment refresh evaluated 81 assets on the disposable clone and exercised notification synchronization. Business changes were rolled back. InnoDB consumed notification sequence values despite rollback; this was recorded only on the disposable clone, after the migration's counter-preservation check. The clone was discarded. The live migration performed no refresh or counter changes.
- Live read-only checks using normal application credentials passed all 57 schema contracts, 81 monitoring rows with current master labels and risk/rule evidence, risk counts, and 27 issuance rows across 17 recipients. The preserved risk counts were 76 Normal, 4 Near EOL, 1 Replacement Due, and 0 Critical Condition.
- Final live checks confirmed the canonical table, 33 columns, absence of the two copied columns and both alternate table names, all 81/2/55 retained records, refreshed file caches, and the application online.
- Current dictionaries, schema metadata/SQL/HTML/DOCX, relationship exports, and ERDs were regenerated and independently validated. Dated snapshots and the immutable installation baseline remain unchanged.

Current business totals: **57 tables, 526 columns, 57 primary keys, 28 additional unique indexes, 144 ordinary indexes, 148 foreign keys, and 3 CHECK constraints**. The migration registry is separate.

Evidence: [rehearsal](lifecycle-assessment-simplification-rehearsal.json), [deployment](lifecycle-assessment-simplification-applied.json), [verified schema snapshot](schema-after-lifecycle-assessment-simplification.json), and [current database documentation](database-current.md).
