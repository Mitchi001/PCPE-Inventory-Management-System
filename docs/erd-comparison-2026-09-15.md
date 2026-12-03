# Existing ERD compared with the live database

> Historical phase record. For the current post-Phase-1B-6 schema, runtime boundary and privileges, use [Current database architecture](database-current.md) and the [Phase 1B-7 ERD](manuscript-database-erd.md). Statements below describe their dated phase, not the current deployment.

Date: September 15, 2026.

Compared [Copy of ERD.png](reference/Copy%20of%20ERD.png) with the configured live database using read-only SHOW CREATE TABLE queries. All 46 live table definitions match the captured manuscript schema, ignoring changing AUTO_INCREMENT counters. The PNG was visually transcribed; labels such as `technician [user_id (FK)]` are interpreted as aliases and called out below.

## Conclusion

Update the manuscript ERD to match the implemented database. These findings are documentation corrections, not instructions to rename, add, or drop production database tables. The image contains 25 entities: 24 have current counterparts (including maintenance_log under a different name), one is absent, and 22 live tables are missing from the image.

## 1. Rename and remove diagram entities

- Rename `maintenance_log` to `asset_maintenance_log`. Its primary key is `maintenance_log_id`, not `maintenance_logs_id`.
- Remove `chat_message` from the current physical ERD: no such table exists in the configured live database. This finding does not prescribe deleting application features.

## 2. Update fields in existing entities

The table below lists diagram-label changes. Additions and removals refer to fields in the ERD, not database mutations.

| Entity | Rename diagram fields | Add to diagram | Remove from diagram |
| --- | --- | --- | --- |
| `classification` | `standard_useful_life_year` -> `standard_useful_life_years` | None | None |
| `asset` | None | `unit_of_measure`, `registration_status`, `registration_requested_by_user_id`, `registration_inspection_assignment_id`, `registration_submitted_at`, `registration_reviewed_at`, `registration_remarks`, `registration_correction_note`, `asset_image` | `asset_name` |
| `inventory_count` | `scanned_by` -> `scanned_by_user_id`; `scanned_location` -> `scanned_location_text` | `inventory_session_helper_id` | None |
| `asset_batch` | None | `unit_of_measure`, `asset_image` | None |
| `inventory_count_session` | `assigned_clerk_id` -> `assigned_clerk_user_id` | `assigned_inspector_user_id`, `scheduled_start_date`, `scheduled_end_date`, `parent_inventory_session_id` | None |
| `issuance` | None | `inspected_by_user_id`, `inspected_at`, `inspection_remarks` | None |
| `maintenance_log -> asset_maintenance_log` | `maintenance_logs_id` -> `maintenance_log_id`; `technician` -> `technician_user_id`; `work_down` -> `work_done` | `maintenance_type`, `technician_name`, `technician_contact` | None |
| `user` | None | `technician_specialization` | `created_at`, `updated_at` |
| `notification` | None | `updated_at` | None |
| `user_type` | None | None | `created_at`, `updated_at` |
| `transaction_type` | `transaction_name` -> `type_name` | None | None |
| `condition_rate` | `condition` -> `condition_label` | None | None |

Existing entities whose field lists match: `article`, `office`, `department`, `inventory_user_session_join`, `audit_trail`, `accountability_document`, `asset_transfer_logs`, `status`, `delivery`, `supplier`, `location`, `unit_of_measure`. Their key labels and connectors still need the review below.

## 3. Add the 22 missing entities

Use the linked dictionary for the complete field types, nullability, defaults, and constraints.

| Missing entity | Primary key |
| --- | --- |
| `asset_component` | `asset_component_id` |
| `asset_return` | `asset_return_id` |
| `disposal` | `disposal_id` |
| `disposal_case` | `disposal_case_id` |
| `disposal_type` | `disposal_type_id` |
| `fund_source` | `fund_source_id` |
| `inspection_assignment` | `inspection_assignment_id` |
| `inspection_record` | `inspection_id` |
| `inventory_helper_invitation` | `id` |
| `inventory_helper_scope_member` | `inventory_session_helper_id` |
| `inventory_helper_session_scope` | `invitation_id` |
| `inventory_physical_verification` | `verification_id` |
| `inventory_session_clerk` | `inventory_count_session_id`, `user_id` |
| `inventory_session_helper` | `inventory_session_helper_id` |
| `inventory_year_count` | `inventory_year` |
| `issuance_form_snapshots` | `accountability_document_id` |
| `replacement_rule_latest` | `asset_id` |
| `scanner_api_token` | `token_hash` |
| `system_settings` | `setting_key` |
| `unserviceable_reports` | `id` |
| `user_feature_permission` | `user_id`, `page` |
| `user_type_feature_permission` | `user_type_id`, `page` |

## 4. Correct keys and relationships

- `inventory_user_session_join.user_id` is the sole primary key. `inventory_count_session_id` is not part of that key. Neither column has a declared FK. The current structure allows at most one association row per user; do not represent it as an unrestricted many-to-many history.
- `inventory_session_clerk` uses the composite PK (`inventory_count_session_id`, `user_id`). Neither column has a declared FK.
- `inventory_count` has composite uniqueness on (`inventory_count_session_id`, `asset_id`): at most one count row per asset per session. Multiple physical-verification decisions can instead be recorded in `inventory_physical_verification`.
- `accountability_document` has composite uniqueness on (`reference_type`, `accountability_reference_number`); the number alone is not declared unique.
- `replacement_rule_latest.asset_id` is both its PK and an FK to `asset.asset_id`; one asset can have zero or one lifecycle snapshot. Keep the live name `replacement_rule_latest`, not `asset_lifecycle_snapshot`.
- `asset.unit_of_measure_id` and `asset_batch.unit_of_measure_id` are application references without declared foreign keys. Their FK labels in the old image overstate database enforcement.
- `asset_transfer_logs.asset_id` is its only declared FK. `transfer_from`, `transfer_to`, and `approved_by` are not database-enforced FKs.
- `inventory_count_session` has no declared FKs, despite its user, status, and session reference columns.
- In `inventory_count`, only `asset_id`, `inventory_count_session_id`, `scanned_location_id`, `observed_condition_rate_id`, and `scanned_by_user_id` have declared FKs. Review-user fields and the helper reference do not.
- In `issuance`, `return_requested_by_user_id` and `inspected_by_user_id` have no declared FK. The document, asset, status, transaction-type, and two condition references do.
- `asset_maintenance_log` has declared FKs on `asset_id`, `requested_by_user_id`, and `technician_user_id`. Its technician is a user reference, not a separate technician entity.
- `asset_return`, `inspection_assignment`, `inspection_record`, `inventory_physical_verification`, `disposal`, and `disposal_case` currently have no declared FKs. A logical ERD may draw application relationships, but its legend must say that these are logical references rather than physical constraints.
- Draw optionality from actual nullability. For example, `asset.article_id` and `asset.location_id` allow NULL, and `issuance.asset_id` also allows NULL. Use zero-or-many child cardinality unless a unique constraint limits the child reference to one.

## 5. Suggested manuscript organization

Use separate diagrams for (1) property registration and reference tables, (2) accountability, issuance and returns, (3) inventory counting and helper access, (4) inspection, maintenance and disposal, and (5) users and administrative support. Include all 46 tables in the appendix if claiming to present the complete physical database. A smaller chapter diagram should be explicitly labeled as an overview.

The retained `delivery` table and PO/invoice columns document references; their presence does not establish an active procurement module.

## Sources

- [Original ERD image](reference/Copy%20of%20ERD.png)
- [Complete data dictionary](manuscript-database-schema.md)
- [Current database-enforced ER diagrams](manuscript-database-erd.md)
- [Captured schema metadata](manuscript-schema-metadata.json)

No database or application changes were made.
