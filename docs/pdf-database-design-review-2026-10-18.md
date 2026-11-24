# PDF database-design review — 18 October 2026

Compared Appendix L, **printed pages 118–151** (PDF viewer pages **132–165**), in `Development-of-a-Physical-Count-of-Property-and-Equipment-Inventory-Management-System-of-BISUongoing-to-be-check.pdf` with the configured live database, `pcpe_phase1b2_clean_production_20261007`. Page numbers below refer to the numbers printed in the manuscript. Add 14 to locate the corresponding page in the PDF viewer.

The live database has **57 application tables, 528 application columns, and 148 foreign keys**. Its application schema exactly matches [the current schema metadata](schema-after-inspection-observed-location.json), including column definitions, defaults, nullability, indexes, foreign keys, and checks. Laravel's separate `migrations` table brings the physical total to 58 tables and 531 columns; exclude it from the manuscript's application-table count or identify it separately as framework infrastructure.

The PDF currently contains **58 application-table descriptions**. The required changes below bring those descriptions into agreement with the 57 current application tables. This review does not change the PDF, application, or database.

## Required edits and removals

| Printed page | Table | What to edit or remove |
| --- | --- | --- |
| 120 | `classification` | For `classification_id (PK)`, change **Reference Table** from `classification` to `-`. This primary key has no self-referencing foreign key. |
| 124 | `asset_batch` | Remove row 11, **`unit_of_measure VARCHAR(50)`**. Keep `unit_of_measure_id` and its FK. Renumber the remaining rows. The current table has **14 columns**. |
| 125–126 | `asset` | Remove **`unit_of_measure VARCHAR(50)`** (row 6) and **`registration_inspection_assignment_id`** (row 19), including the latter's reference to `inspection_assignment`. Keep `unit_of_measure_id` and the other registration fields. Renumber the rows across both pages. The current table has **30 columns**. |
| 129–130 | `inventory_count_session` | Remove **`start_date`**, **`end_date`**, **`scope_id`**, **`scope_value`**, and **`scope_meta`**. Add nullable **`department_id INT(11)`**, FK to `department.department_id`, after `scope_type`. Keep `scheduled_start_date`, `scheduled_end_date`, `started_at`, `ended_at`, `scope_type`, and `assigned_clerk_user_id`. The current table has **20 columns**. |
| 130 | `inventory_session_clerk` | Remove this entire four-column table description. The table is absent from the current database. Clerk assignment is stored in `inventory_count_session.assigned_clerk_user_id`. |
| Near 130 | **Missing `inventory_session_office`** | Add this two-column table beside the inventory-session tables. Both columns belong to one composite PK and are also FKs. Copy the definition below. It records the offices included in a session. |
| 137 | `asset_transfer_logs` | Add nullable **`created_at TIMESTAMP`** and **`updated_at TIMESTAMP`**, each with default `NULL`. The table has **9 columns**. `updated_at` has no automatic `ON UPDATE` clause. |
| 141–142 | `inspection_record` | Add nullable **`observed_location_id INT(11)`**, FK to `location.location_id`. Keep **`observed_location VARCHAR(255)`** as the historical text snapshot. The current table has **18 columns**. |
| 142 | `report_inspection_assignment` | Change the Reference Table for **`report_id`** from `shared_unserviceable_reports` to **`unserviceable_reports`**. The referenced key is `unserviceable_reports.id`. Keep the column itself. |
| 142 | `disposal_type` | Add nullable **`description TEXT`**: explanatory details about the disposal method. The current table has **3 columns**. |
| 145 | Old seven-column `unserviceable_reports` block | Remove this obsolete table description. Its standalone `form_type` and `as_at` columns are absent from the current table. Replace it with the eight-column workflow definition described immediately below. |
| 145–146 | `shared_unserviceable_reports` | Rename this existing eight-column description to **`unserviceable_reports`** and use it as the single report-table description. Update its descriptions to cover unserviceable-report workflow records, current status, version, and saved snapshot. The current columns are `id`, `report_number`, `created_by`, `status`, `version`, `snapshot`, `created_at`, `updated_at`. |
| 146 | `shared_unserviceable_report_versions` | Rename it to **`unserviceable_report_versions`**. Change the `report_id` reference to **`unserviceable_reports.id`**. Update the description to “Stores the version history of unserviceable-property reports.” Keep its seven columns. |
| 147–149 | `replacement_rule_latest` | Remove **`downtime_score`** (row 11 on p147) and **`downtime_hours_12m`** (row 15 on p147). Renumber the remaining rows across the continuation pages. The current table has **35 columns**. |

### Add `inventory_session_office`

**Description:** Stores the offices included in each physical inventory count session.

| Field | Field name | Reference table and key | Data type | Width | Description |
| --- | --- | --- | --- | --- | --- |
| 1 | `inventory_count_session_id (PK, FK)` | `inventory_count_session.inventory_count_session_id` | INT | 11 | Identifies the inventory session. Required. |
| 2 | `office_id (PK, FK)` | `office.office_id` | INT | 11 | Identifies an office included in the session. Required. |

The primary key is **`(inventory_count_session_id, office_id)` together**; neither column is individually unique. Both FKs use `ON UPDATE CASCADE` and `ON DELETE RESTRICT`. The table has no timestamp columns.

### Clarify the new inspection-location field

Use this description for `inspection_record.observed_location_id`: “References the registered location observed during inspection; may be NULL for historical observations.” Its FK uses `ON UPDATE CASCADE` and `ON DELETE SET NULL`.

Use this description for the existing `observed_location`: “Preserves the location label recorded for the inspection as a text snapshot.” These fields describe the inspector's observation; they do not replace the asset's official `asset.location_id` assignment.

### Correct the report tables together

There must be **one `unserviceable_reports` description and one `unserviceable_report_versions` description** after editing. The old PDF contains a seven-column standalone report table plus a separate shared workflow table. The current database retains the workflow structure under the shorter names.

| Current table | Exact current columns, in order |
| --- | --- |
| `unserviceable_reports` | `id BIGINT(20) UNSIGNED`, `report_number VARCHAR(255)`, `created_by INT(11)`, `status VARCHAR(255)`, `version INT(10) UNSIGNED`, `snapshot LONGTEXT`, `created_at TIMESTAMP`, `updated_at TIMESTAMP` |
| `unserviceable_report_versions` | `id BIGINT(20) UNSIGNED`, `report_id BIGINT(20) UNSIGNED`, `version INT(10) UNSIGNED`, `actor_id INT(11)`, `action VARCHAR(255)`, `snapshot LONGTEXT`, `created_at TIMESTAMP` |

Both `id` columns are auto-increment PKs. The report's `created_by` and version's `actor_id` reference `user.user_id`. Both report-related `report_id` FKs—here and in `report_inspection_assignment`—reference `unserviceable_reports.id`. In the report table, `status` defaults to `'draft'`, `version` defaults to `1`, and both timestamps allow NULL with default NULL. The version table's `created_at` is NOT NULL and defaults to `CURRENT_TIMESTAMP`.

## Improve physical-schema precision

These are documentation refinements, separate from the removed and added columns above:

- **Include `UNSIGNED` where the live type has it.** Examples include `article.article_id`, `unit_of_measure.unit_of_measure_id`, `fund_source.fund_source_id`, the asset and batch article/unit FK columns, `asset_component.asset_component_id`, `asset_component.quantity`, `inventory_count_session.revision_number`, `inventory_year_count.inventory_year`, helper invitation IDs, report/version IDs, and other unsigned IDs listed in the exact dictionary. Keep the recorded integer display widths; do not treat `INT(11)` as an eleven-digit limit.
- On p127, write **`ENUM('ICS','PAR')`** for `accountability_document.reference_type`, specifying the two permitted values.
- On pp124 and 126, clarify that **`asset_batch.fund_source` and `asset.fund_source` reference `fund_source.fund_code`**. They remain `VARCHAR(10)` fields; they do not reference the numeric `fund_source_id`.
- For a complete physical data dictionary, include nullability, defaults, auto-increment, and unique/composite constraints. The current PDF's field/type/reference format omits these details. Copy them from the existing exact dictionary instead of inferring them from field names.
- Improve generic descriptions such as `scanner_api_token.expires_at` (“Date and time when the scanner API token expires”) and `issuance.inspected_at` (“Date and time when the returned asset was inspected”).

The [current detailed dictionary](manuscript-database-schema.md) and [Word version](manuscript-database-schema.docx) supply the full definitions for every current table. The [concise dictionary](database-data-dictionary.md) is useful for checking table purpose and columns.

## Keep these existing definitions

The other existing table field lists, base data types/widths, and PK/FK markings reviewed in Appendix L agree with the current database, subject to the precision refinements above. In particular:

- The `user` table's **15 fields already match**. No user field needs removal.
- Keep the **`unit_of_measure` table** and the asset/batch **`unit_of_measure_id`** FKs. Remove only the duplicated text columns named `unit_of_measure`.
- Keep **`inspection_assignment`** and the remaining asset registration fields. Removing the obsolete asset registration-inspection FK does not remove inspection functionality.
- Keep the existing **`asset_maintenance_log` downtime fields**. Only the two obsolete derived fields in `replacement_rule_latest` listed above need removal.
- Keep the existing key markings on `inventory_user_session_join` (**PK `user_id` only**), `inventory_helper_session_scope` (**PK `invitation_id` only**), and `inventory_helper_scope_member` (**PK `inventory_session_helper_id` only**).
- Keep `replacement_rule_latest.lifecycle_rule_version` as currently documented without an FK mark: the deployed column has no declared FK to `lifecycle_rule_version.version`.

## Also update Appendix K, printed page 117

The ERD image is older than the database-design tables. It includes absent **`chat_message`**, uses **`maintenance_log`** instead of current **`asset_maintenance_log`**, and shows obsolete inventory-session fields. It also contains outdated field names and omits many current tables and relationships.

Replace it with current diagrams from the [ERD viewer](erd/index.html) or [module diagrams](manuscript-database-erd.md). If using the overview, label it as a simplified overview; the complete physical design has 57 application entities and 148 FKs. Check every displayed field and relationship against the current diagram sources.

After updating the source document, renumber table rows, refresh page breaks and continuation headers, and refresh the Table of Contents if pagination changes. Rendered checks confirmed that apparent displaced cells in the initial text extraction were extraction-order artifacts; they are not evidence of incorrect types in the PDF.

## Verification record

- All 58 PDF table sections and their continuations were reviewed, including `inventory_report_snapshots` on printed p151.
- Database inspection used metadata queries in a read-only transaction; no business records were retrieved or changed.
- Captured live metadata and its count summary are stored under `.tmp/pdf-database-review/live-schema.json` and `.tmp/pdf-database-review/live-schema-summary.json`.
- Text was extracted in both layout and table modes. Selected pages were rendered locally to confirm the diagram and distinguish extraction artifacts from real content issues.
- No existing PDF, source document, database, or application file was edited by this review.
