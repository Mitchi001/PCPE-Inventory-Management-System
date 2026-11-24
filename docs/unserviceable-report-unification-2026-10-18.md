# Unified unserviceable reports - 18 October 2026

The application now has one unserviceable-report list, preparation screen, and review workflow. Inventory findings, returns, and older completed inspections use the same main report table. Existing report numbers, snapshots, versions, and inspection links remain intact.

| Before | Current structure |
| --- | --- |
| `shared_unserviceable_reports` | Renamed to `unserviceable_reports`; retains all 7 collaborative reports. |
| `shared_unserviceable_report_versions` | Renamed to `unserviceable_report_versions`; retains all 21 versions. |
| Old standalone `unserviceable_reports` | Removed after verifying it contained no records and had no incoming foreign keys. |
| `report_inspection_assignment.report_id` | References `unserviceable_reports.id`; all 5 links retained. |

The separate standalone report writer was retired. `/api/unserviceable-reports` serves the unified controller; the former shared-report API URL remains an alias to that controller. Report version history and printing remain available.

## Workflow

The assigned clerk continues to prepare inventory-finding reports. The Property Custodian can prepare return and older-inspection reports from eligible, verified completed assessments. The custodian reviews the report and explicitly confirms reuse of its original inspector's assessment. Legacy batches separate different original inspectors. A verified historical assessment can retain an inactive original inspector without reactivating that account or assigning new work to it.

All pending actual disposals require a finalized unified report matching the asset and inspection source. Existing pending plans that lack this evidence must be linked to a finalized report before completion. Completed disposal records were not changed.

A finalized report can be returned for correction before any included asset has an actual disposal record. Correction appends report versions and preserves earlier history. After correcting and finalizing again, the linked method approval must be reviewed and saved against the latest version; an older approved report snapshot cannot authorize completion.

The custodian can also capture a completed-disposal report from recorded disposal and inspection evidence. These historical reports use the same tables, preserve recorded actual-disposal facts, and cannot authorize a new disposal. The system does not invent a prior review or approval history for them.

## Deployment and preservation

Migration `2026_10_18_000001_unify_unserviceable_report_workflow` was applied in batch 10 at `2026-10-18T18:57:32+08:00`. Application requests were briefly paused and resumed after successful checks. Runtime database credentials and privileges were unchanged. File caches for assets, inspections, issuance, dashboard, alerts, and reports were refreshed afterward.

The private pre-deployment schema/data backup is `.tmp/unserviceable-report-unification-20261018-185731/database-before.json`, SHA-256 `38f412bc320e01f53b2797e3b1536604898e505eea1b98eb49304947679f5329`. It contains private business data and must not be published. The migration is forward-only; restoring the previous standalone structure requires the verified backup and matching application code.

All 57 retained business tables had identical row fingerprints and preserved IDs and AUTO_INCREMENT counters after applying the intended table changes. The removed standalone table had zero rows. Exact metadata and normalized CREATE definitions matched the reviewed delta. The migration refuses to discard a standalone table containing records or referenced by another table, and retry behavior was verified on a restored copy.

Current business totals: **57 tables, 527 columns, 57 primary keys, 28 additional unique indexes, 143 ordinary indexes, 147 foreign keys, and 3 CHECK constraints**. The migration registry is additional to these business totals. Earlier schema corrections remain intact; the immutable baseline and dated historical snapshots remain unchanged.

## Validation

- Backend: **404 tests, 2,699 assertions** passed, including unified preparation, permissions, historical capture, completion guards, correction/relinking, inactive-inspector reuse, and inspector-separated legacy batches. Changed runtime PHP files passed syntax checks.
- Frontend: **45 focused report/disposal tests**, focused ESLint, production build, and the extended browser smoke test passed. Browser checks covered canonical loading, role permissions, preparation, original-assessment reuse, finalized correction, historical versions/printing, completed reporting, and narrow-screen controls. Browser actions used a mock API and did not modify live records.
- Restored MariaDB rehearsal: saved standalone data protection, exact schema delta, preservation of every business row and counter, migration retry, and read-only report/version access passed.
- Live database: all 57 business schema contracts passed using normal application credentials. Clerk, custodian, and inspector report lists/details/history, eligible preparation lists, and disposal summary reads passed. Final checks confirmed the application was online, both former shared table names were absent, all 7 reports/21 versions/5 links remained, and the report inspection foreign key referenced the canonical table.
- Current schema dictionaries, relationship exports, and ERDs were regenerated against the verified snapshot and independently validated.

Evidence: [rehearsal](unserviceable-report-unification-rehearsal.json), [deployment](unserviceable-report-unification-applied.json), [verified schema snapshot](schema-after-unified-unserviceable-reports.json), and [current database documentation](database-current.md).
