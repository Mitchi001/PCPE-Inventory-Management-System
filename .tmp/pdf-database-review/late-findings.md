# PDF data-dictionary review: printed pages 133–151

Reviewed the full definitions starting on physical pages 147–164, including `inventory_report_snapshots` continuation on physical page 165 (printed page 151). Printed page numbers below are the numbers printed on the manuscript, not the PDF viewer's page index. Comparison source: `docs/schema-after-inspection-observed-location.json`, which parent agent independently verified against the live database. Read both the original `-layout` extraction and a second `pdftotext -table` extraction. The second extraction resolves apparent vertical interleaving; do not report those extraction artifacts as incorrect field types or row alignment.

## Required content changes

| Printed page (PDF page) | Table / field | Current PDF definition | Required edit to match database |
|---|---|---|---|
| 137 (151) | `asset_transfer_logs.created_at` | Omitted; table ends at row 7, `approved_by`. | Add row 8: `created_at`, reference `-`, data type `TIMESTAMP`, no width, description “Date and time when the transfer log was created.” Actual database definition is nullable, default NULL; no automatic update attribute. |
| 137 (151) | `asset_transfer_logs.updated_at` | Omitted. | Add row 9: `updated_at`, reference `-`, `TIMESTAMP`, no width, description “Date and time when the transfer log was last updated.” Actual database definition is nullable, default NULL; no automatic update attribute. |
| 141–142 (155–156), append on 142 | `inspection_record.observed_location_id` | Omitted; table ends at row 17, `unserviceable_reason`. | Add row 18: `observed_location_id (FK)`, reference `location` (specifically `location.location_id`), `INT`, width `11`, nullable/default NULL. Description “References the registered location physically observed by the Inspector.” FK update CASCADE/delete RESTRICT. Retain the existing row 6 `observed_location VARCHAR(255)`; both columns exist. |
| 142 (156) | `report_inspection_assignment.report_id` | `BIGINT(20)`, FK reference `shared_unserviceable_reports`; description references a shared report. | Change referenced table to `unserviceable_reports` / `unserviceable_reports.id`; update description to “References the related unserviceable-property report.” Exact type is `BIGINT(20) UNSIGNED`. |
| 142 (156) | `disposal_type.description` | Omitted; only PK and `mode_of_disposal` documented. | Add row 3: `description`, reference `-`, `TEXT`, no width, nullable/default NULL. Description “Stores explanatory details about the disposal method.” |
| 145 (159) | First block titled `unserviceable_reports` | Obsolete standalone seven-column definition: `id`, `report_number`, `form_type`, `as_at`, `created_by`, `snapshot`, `created_at`. | Remove this obsolete standalone definition. This is not the definition of the current table with that name. `form_type` and `as_at` are not columns in the current table. Keep the current table by applying the next row's rename to the existing workflow block. |
| 145–146 (159–160) | Block titled `shared_unserviceable_reports` | Eight-column workflow definition under retired table name. | Rename to `unserviceable_reports`. Its eight listed fields are the current fields: `id BIGINT(20) UNSIGNED PK`, `report_number VARCHAR(255)`, `created_by INT(11) FK user.user_id`, `status VARCHAR(255)`, `version INT(10) UNSIGNED`, `snapshot LONGTEXT`, `created_at TIMESTAMP`, `updated_at TIMESTAMP`. Describe unified unserviceable report workflow, verification status, versions and saved snapshots. |
| 146 (160) | `shared_unserviceable_report_versions` | Retired name; `report_id` FK points to `shared_unserviceable_reports`. | Rename table to `unserviceable_report_versions`; change `report_id` reference to `unserviceable_reports.id`. Keep all seven listed fields. `id` and `report_id` are `BIGINT(20) UNSIGNED`; `version` is `INT(10) UNSIGNED`. Update description to “Stores the version history of unserviceable-property reports.” |
| 147 (161) | `replacement_rule_latest.downtime_score`, current row 11 | `INT`, width 11; score contribution based on downtime. | Remove this row; column was removed from the live table. |
| 147 (161) | `replacement_rule_latest.downtime_hours_12m`, current row 15 | `DECIMAL`, width `10,2`; 12-month downtime hours. | Remove this row; column was removed from the live table. Renumber the remaining rows across printed pages 147–149. The table has 35 columns, not 37. |

The standalone report block removal and the two table renames reduce these three PDF report definitions to the two actual report tables. Do not delete the current `unserviceable_reports` or the current `unserviceable_report_versions` definitions. No other complete table in this reviewed region should be removed. In particular, keep `asset_maintenance_log.downtime_started_at`, `resolved_at`, and `downtime_hours`: these three maintenance fields still exist; the downtime cleanup only removed the two replacement-assessment fields identified above.

## Documentation precision: UNSIGNED

The PDF lists base integer types and display widths but omits `UNSIGNED`. This is a precision omission in the data dictionary, separate from the added/deleted columns above. If documenting actual physical SQL types, add `UNSIGNED` to these current definitions:

| Printed pages | Current table | Fields and actual type |
|---|---|---|
| 134 | `inventory_rescan` | `rescan_id BIGINT(20) UNSIGNED` |
| 135 | `inventory_physical_verification` | `verification_id BIGINT(20) UNSIGNED` |
| 136 | `asset_transfer_request` | `transfer_request_id BIGINT(20) UNSIGNED` |
| 137 | `asset_return` | `asset_return_id INT(10) UNSIGNED` |
| 138 | `return_receipts` | `id BIGINT(20) UNSIGNED`; `asset_return_id INT(10) UNSIGNED` |
| 139 | `return_receipt_sequences` | `year INT(10) UNSIGNED`; `last_number INT(10) UNSIGNED` |
| 142 | `report_inspection_assignment` | `id BIGINT(20) UNSIGNED`; `report_id BIGINT(20) UNSIGNED` |
| 144 | `asset_disposal_plan` | `id BIGINT(20) UNSIGNED`; `source_id INT(10) UNSIGNED` |
| 145–146, after rename | `unserviceable_reports` | `id BIGINT(20) UNSIGNED`; `version INT(10) UNSIGNED` |
| 146, after rename | `unserviceable_report_versions` | `id BIGINT(20) UNSIGNED`; `report_id BIGINT(20) UNSIGNED`; `version INT(10) UNSIGNED` |
| 146 | `lifecycle_rule_version` | `version BIGINT(20) UNSIGNED` |
| 149 | `asset_lifecycle_review` | `review_id BIGINT(20) UNSIGNED` |
| 150 | `lifecycle_notification` | `lifecycle_notification_id BIGINT(20) UNSIGNED`; `revision INT(10) UNSIGNED` |
| 150 | `inventory_report_snapshots` | `id BIGINT(20) UNSIGNED`; `revision_number INT(10) UNSIGNED` |

The integer widths 10/11/20 in this MariaDB schema are display-width metadata, not character capacities. Do not replace signed `INT(11)` references with `BIGINT` solely because another surrogate key elsewhere is BIGINT. The report-ID and return-ID FK/PK pairs above must preserve their actual unsigned types.

## Optional completeness: UNIQUE and other constraints

The PDF marks all existing primary keys in these definitions correctly (all are single-column PKs; `replacement_rule_latest.asset_id` is both PK and FK). No missing composite primary key was found in this section. However, the PDF does not give a constraint section. For a physical database design/data dictionary, add the following existing uniqueness rules, preserving the distinction between composite UNIQUE keys and primary keys:

| Printed pages | Table | Current UNIQUE rule(s), separate from PK |
|---|---|---|
| 133–134 | `inventory_count` | `(inventory_count_session_id, asset_id)` |
| 134–135 | `inventory_rescan` | `(open_inventory_count_id)` |
| 136–137 | `asset_transfer_request` | `(open_asset_id)`; `(completed_transfer_id)`; `(legacy_maintenance_log_id)` |
| 137–138 | `asset_return` | `(maintenance_log_id)`; `(inspection_assignment_id)` |
| 138 | `return_receipts` | `(asset_return_id)`; `(maintenance_log_id)`; `(receipt_number)` |
| 142 | `report_inspection_assignment` | `(inspection_assignment_id)` |
| 144–145 | `asset_disposal_plan` | `(source_type, source_id)` |
| 145–146, renamed | `unserviceable_reports` | `(report_number)` |
| 146, renamed | `unserviceable_report_versions` | `(report_id, version)` |
| 149 | `asset_lifecycle_review` | `(submission_key)` |
| 150 | `lifecycle_notification` | `(asset_id, user_id)` |

If adding nullability/defaults/auto-increment and FK delete/update actions, copy exact metadata from the verified current schema rather than infer these from descriptions. Not every FK is required, not every timestamp updates automatically, and not every “version” is a foreign key. For example, `replacement_rule_latest.lifecycle_rule_version` is `INT(11)` and is not an enforced FK to `lifecycle_rule_version.version BIGINT(20) UNSIGNED`; retain its current reference-table `-` and, if desired, clarify “Stores the rule version number used for this assessment.”

## Verification ledger

All retained fields, base types/widths, PK markings and FK referenced tables were checked. The findings above are the only semantic mismatches in these full table definitions. Unsigned precision and omitted UNIQUE metadata are discussed separately. The current definition set checked was:

| Printed pages | PDF table | Result |
|---|---|---|
| 133–134 | `inventory_count` | All 26 fields/types/widths and nine FK endpoints match. Both `scan_datetime` and `scanned_at` exist; retain both. `created_at` and `updated_at` are DATETIME, and `scanned_location_text` is VARCHAR(255). |
| 134–135 | `inventory_rescan` | All 13 fields/types/widths and four FK endpoints match; add unsigned precision if desired. `previous_observation` and `corrected_observation` are LONGTEXT, `reason`/`review_remarks` are TEXT, and `created_at`/`reviewed_at` are DATETIME. |
| 135–136 | `inventory_physical_verification` | All 11 fields/types/widths and four FK endpoints match; unsigned precision omitted. `recorded_at` is TIMESTAMP. |
| 136–137 | `asset_transfer_request` | All 17 fields/types/widths and nine FK endpoints match; unsigned precision omitted. Reviewed/completed/created/updated timestamps are TIMESTAMP. |
| 137 | `asset_transfer_logs` | Seven documented fields/types/widths and four FK endpoints match; add two timestamp fields. |
| 137–138 | `asset_return` | All 15 fields/types/widths and seven FK endpoints match; unsigned precision omitted. Approved/received timestamps are DATETIME; created/updated are TIMESTAMP. |
| 138 | `return_receipts` | All 10 fields/types/widths and two FK endpoints match; unsigned precision omitted. Payload is LONGTEXT; created_at TIMESTAMP. |
| 139 | `return_receipt_sequences` | Both fields/types/widths and PK match; both columns unsigned. |
| 139–140 | `asset_maintenance_log` | All 22 fields/types/widths and five FK endpoints match. `completed_at` is TIMESTAMP while `created_at`/`updated_at` are DATETIME. |
| 140–141 | `inspection_assignment` | All 20 fields/types/widths and seven FK endpoints match. All recorded timestamp fields in this table are DATETIME. |
| 141–142 | `inspection_record` | Existing 17 fields/types/widths and four FK endpoints match; append observed_location_id as fifth FK. |
| 142 | `report_inspection_assignment` | All three field names/types/widths/PK match; change report FK table name and add unsigned precision. |
| 142 | `disposal_type` | Two documented fields/types/widths/PK match; append description. |
| 142–143 | `disposal_case` | All 18 fields/types/widths and five FK endpoints match. |
| 143–144 | `disposal` | All 15 fields/types/widths and four FK endpoints match. `appraised_value` and `sale_amount` are DECIMAL(15,2). |
| 144–145 | `asset_disposal_plan` | All 11 fields/types/widths and two FK endpoints match; unsigned precision omitted. |
| 145 | Old standalone `unserviceable_reports` | Obsolete definition; remove block. |
| 145–146 | `shared_unserviceable_reports` | All eight retained columns/types/widths and created_by FK match current renamed table; rename block and add unsigned precision. |
| 146 | `shared_unserviceable_report_versions` | All seven retained columns/types/widths/PK and actor_id FK match current renamed table; rename block and report_id FK target; add unsigned precision. |
| 146 | `lifecycle_rule_version` | All five fields/types/widths/PK and created_by FK match; unsigned precision omitted. |
| 147–149 | `replacement_rule_latest` | All 35 retained fields/types/widths/PK and three FK endpoints match. Remove only downtime_score/downtime_hours_12m and renumber. All five flags on p148 are TINYINT(1); text extraction initially interleaved them but -table shows correct alignment. |
| 149 | `asset_lifecycle_review` | All 14 fields/types/widths/PK and four FK endpoints match; unsigned precision omitted. |
| 150 | `lifecycle_notification` | All 12 fields/types/widths/PK and two FK endpoints match; unsigned precision omitted. |
| 150–151 | `inventory_report_snapshots` | All seven fields/types/widths/PK and two FK endpoints match; unsigned precision omitted. |

Long field names and occasional `TIMESTAM` / `P` line breaks are presentation-only. No semantic type changes are required to fix line wrapping. The severe apparent row/type misalignment in `-layout` output is not evidence of PDF layout damage and should not be included as a finding. Visual inspection of rendered physical pages 148 and 162 (printed pages 134 and 148) confirms the correct row/type alignment.
