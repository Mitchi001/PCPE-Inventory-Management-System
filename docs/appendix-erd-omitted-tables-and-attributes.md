# Appendix: Database tables and attributes omitted from the supplied ERD

Source: Phase 1B-7 baseline plus the deployed downtime cleanup, unit normalization, transfer log timestamps, disposal type descriptions, inventory session normalization, single-clerk assignments, account status/index cleanup, asset registration-inspection link removal, unserviceable-report workflow unification, registered inspection observation locations and lifecycle assessment simplification, verified on 18 October 2026. This appendix compares the supplied 25-box ERD image with the 57-table, 526-column business schema. The cleanups removed `replacement_rule_latest.downtime_score`, `replacement_rule_latest.downtime_hours_12m`, `asset.unit_of_measure`, `asset_batch.unit_of_measure` and `asset.registration_inspection_assignment_id`. The October 15 migrations added `asset_transfer_logs.created_at`, `asset_transfer_logs.updated_at` and `disposal_type.description`; retained business data and direct asset-inspection history links were preserved.

PK = primary-key member; FK = enforced foreign-key member. Composite-key members must be read together; an individual member is not necessarily unique. Attribute names below use the physical database spelling.

## A. Tables absent from the ERD

The following 33 business tables are absent from the supplied image. All attributes of each omitted table are listed in database column order.

| No. | Table | Attributes |
| --- | --- | --- |
| 1 | `asset_component` | `asset_component_id` (PK), `asset_id` (FK), `component_name`, `description`, `serial_number`, `component_image`, `quantity`, `created_at`, `updated_at` |
| 2 | `asset_disposal_plan` | `id` (PK), `source_type`, `source_id`, `asset_id` (FK), `method`, `details`, `report_reference`, `report_snapshot`, `recorded_by` (FK), `created_at`, `updated_at` |
| 3 | `asset_lifecycle_review` | `review_id` (PK), `asset_id` (FK), `reviewed_by` (FK), `reviewer_name`, `submission_key`, `outcome`, `findings`, `remarks`, `next_review_date`, `risk_level`, `assessment_json`, `inspection_assignment_id` (FK), `disposal_case_id` (FK), `created_at` |
| 4 | `asset_return` | `asset_return_id` (PK), `maintenance_log_id` (FK), `asset_id` (FK), `issuance_id` (FK), `accountability_document_id` (FK), `status`, `approved_by_user_id` (FK), `approved_at`, `received_by_user_id` (FK), `received_at`, `received_location`, `receipt_notes`, `inspection_assignment_id` (FK), `created_at`, `updated_at` |
| 5 | `asset_transfer_request` | `transfer_request_id` (PK), `asset_id` (FK), `requested_by` (FK), `current_issuance_id` (FK), `proposed_recipient_id` (FK), `reason`, `status`, `open_asset_id` (FK), `reviewed_by` (FK), `reviewed_at`, `review_remarks`, `completed_transfer_id` (FK), `completed_document_id` (FK), `completed_at`, `legacy_maintenance_log_id` (FK), `created_at`, `updated_at` |
| 6 | `disposal` | `disposal_id` (PK), `date_disposed`, `iirup_number`, `appraised_value`, `or_number`, `asset_id` (FK), `disposal_type_id` (FK), `inventory_count_id` (FK), `finalized_by_user_id` (FK), `reference_number`, `remarks`, `created_at`, `updated_at`, `method_details`, `sale_amount` |
| 7 | `disposal_case` | `disposal_case_id` (PK), `asset_id` (FK), `source`, `source_reference_id`, `recommended_by_user_id` (FK), `reviewed_by_user_id` (FK), `finalized_by_user_id` (FK), `reason`, `inspector_findings`, `validation_remarks`, `status`, `date_disposed`, `mode_of_disposal`, `reference_number`, `final_remarks`, `disposal_id` (FK), `created_at`, `updated_at` |
| 8 | `disposal_type` | `disposal_type_id` (PK), `mode_of_disposal`, `description` |
| 9 | `fund_source` | `fund_source_id` (PK), `fund_code`, `fund_name`, `created_at`, `updated_at` |
| 10 | `inspection_assignment` | `inspection_assignment_id` (PK), `inventory_count_id` (FK), `delivery_id` (FK), `supplier_id` (FK), `po_number`, `inspection_scope`, `asset_id` (FK), `assigned_to_user_id` (FK), `assigned_by_user_id` (FK), `assigned_date`, `reason_for_inspection`, `priority`, `status`, `clarification_reason`, `clarification_requested_by_user_id` (FK), `clarification_requested_at`, `started_at`, `completed_at`, `created_at`, `updated_at` |
| 11 | `inspection_record` | `inspection_id` (PK), `asset_id` (FK), `inspector_user_id` (FK), `inspection_assignment_id` (FK), `inspection_date`, `observed_location`, `observed_condition_rate_id` (FK), `identity_verified`, `location_verified`, `condition_verified`, `findings`, `remarks`, `inspection_status`, `created_at`, `updated_at`, `appraised_value`, `unserviceable_reason`, `observed_location_id` (FK) |
| 12 | `inventory_helper_invitation` | `id` (PK), `inventory_count_session_id` (FK), `office_id` (FK), `helper_name`, `token_hash`, `created_by_user_id` (FK), `inventory_session_helper_id` (FK), `expires_at`, `revoked_at`, `created_at`, `updated_at` |
| 13 | `inventory_helper_scope_member` | `inventory_session_helper_id` (PK/FK), `invitation_id` (FK) |
| 14 | `inventory_helper_session_scope` | `invitation_id` (PK/FK), `scope_session_id` (FK), `encrypted_qr` |
| 15 | `inventory_physical_verification` | `verification_id` (PK), `inventory_count_session_id` (FK), `asset_id` (FK), `result`, `observed_condition_rate_id` (FK), `observed_location`, `accountability_findings`, `remarks`, `recorded_by_user_id` (FK), `recorded_at`, `custody_json` |
| 16 | `inventory_report_snapshots` | `id` (PK), `inventory_count_session_id` (FK), `revision_number`, `report_type`, `created_by_user_id` (FK), `created_at`, `payload` |
| 17 | `inventory_rescan` | `rescan_id` (PK), `inventory_count_id` (FK), `open_inventory_count_id` (FK), `submitted_by_user_id` (FK), `base_version`, `previous_observation`, `corrected_observation`, `reason`, `status`, `reviewed_by_user_id` (FK), `review_remarks`, `created_at`, `reviewed_at` |
| 18 | `inventory_session_helper` | `inventory_session_helper_id` (PK), `inventory_count_session_id` (FK), `helper_name`, `device_id`, `token_hash`, `last_seen_at`, `created_at`, `updated_at` |
| 19 | `inventory_year_count` | `inventory_year` (PK), `inventory_count_session_id` (FK) |
| 20 | `issuance_form_snapshots` | `accountability_document_id` (PK/FK), `payload`, `created_at` |
| 21 | `lifecycle_notification` | `lifecycle_notification_id` (PK), `asset_id` (FK), `user_id` (FK), `fingerprint`, `revision`, `active`, `risk_level`, `title`, `message`, `rules_json`, `created_at`, `updated_at` |
| 22 | `lifecycle_rule_version` | `version` (PK), `parameters_json`, `created_by` (FK), `reason`, `created_at` |
| 23 | `asset_lifecycle_assessment` | `asset_id` (PK/FK), `useful_life_years`, `age_years`, `life_percent`, `risk_score`, `age_score`, `condition_score`, `maintenance_score`, `maintenance_count_12m`, `repeated_fault_count_12m`, `repair_cost_12m`, `last_physical_count_date`, `missing_in_physical_count`, `location_mismatch_flag`, `condition_mismatch_flag`, `status_inconsistent_flag`, `maintenance_overdue_flag`, `triggered_rules_json`, `alert_tags_json`, `condition_rate_id` (FK), `status_id` (FK), `risk_level`, `recommendation`, `predicted_replacement_year`, `updated_at`, `lifecycle_rule_version`, `warning_threshold_percent`, `frequent_repair_threshold`, `repair_window_months`, `repair_count_window`, `repeated_fault_count_window`, `repair_cost_window`, `custody_json` |
| 24 | `report_inspection_assignment` | `id` (PK), `report_id` (FK), `inspection_assignment_id` (FK) |
| 25 | `return_receipt_sequences` | `year` (PK), `last_number` |
| 26 | `return_receipts` | `id` (PK), `asset_return_id` (FK), `maintenance_log_id` (FK), `receipt_number`, `ics_number`, `end_user`, `property_number`, `receipt_date`, `payload`, `created_at` |
| 27 | `scanner_api_token` | `token_hash` (PK), `user_id` (FK), `expires_at`, `created_at`, `updated_at` |
| 28 | `unserviceable_report_versions` | `id` (PK), `report_id` (FK), `version`, `actor_id` (FK), `action`, `snapshot`, `created_at` |
| 29 | `unserviceable_reports` | `id` (PK), `report_number`, `created_by` (FK), `status`, `version`, `snapshot`, `created_at`, `updated_at` |
| 30 | `system_settings` | `setting_key` (PK), `setting_value`, `updated_at` |
| 31 | `user_feature_permission` | `user_id` (PK/FK), `page` (PK), `enabled`, `updated_at` |
| 32 | `user_type_feature_permission` | `user_type_id` (PK/FK), `page` (PK), `enabled`, `updated_at` |
| 33 | `inventory_session_office` | `inventory_count_session_id` (PK/FK), `office_id` (PK/FK) |

## B. Attributes omitted from tables already shown

Recognizable field aliases in the image are mapped to their physical names before comparison, so spelling corrections are not counted as additional attributes.

| Existing table | Attributes absent from the image |
| --- | --- |
| `asset` | `registration_status`, `registration_requested_by_user_id` (FK), `registration_submitted_at`, `registration_reviewed_at`, `registration_remarks`, `registration_correction_note`, `asset_image`, `location_assignment_type` |
| `asset_batch` | `asset_image` |
| `asset_maintenance_log` | `maintenance_type`, `technician_name`, `technician_contact`, `resulting_condition_rate_id` (FK), `completed_by_user_id` (FK), `completed_at` |
| `asset_transfer_logs` | `created_at`, `updated_at` |
| `audit_trail` | `details` |
| `inventory_count` | `inventory_session_helper_id` (FK) |
| `inventory_count_session` | `department_id` (FK), `assigned_inspector_user_id` (FK), `scheduled_start_date`, `scheduled_end_date`, `parent_inventory_session_id` (FK), `revision_number`, `reopened_at` |
| `issuance` | `inspected_by_user_id` (FK), `inspected_at`, `inspection_remarks` |
| `notification` | `updated_at` |
| `user` | `technician_specialization` |

## C. Corrections to the existing ERD

| Image label | Current database label or correction |
| --- | --- |
| `maintenance_log` | `asset_maintenance_log` |
| `maintenance_logs_id` | `maintenance_log_id` |
| `classification.standard_useful_life_year` | `classification.standard_useful_life_years` |
| `transaction_type.transaction_name` | `transaction_type.type_name` |
| `condition_rate.condition` | `condition_rate.condition_label` |
| `inventory_count.scanned_by` | `inventory_count.scanned_by_user_id` |
| `inventory_count.scanned_location` | `inventory_count.scanned_location_text`; `scanned_location_id` remains a separate attribute |
| `inventory_count_session.assigned_clerk_id` | `inventory_count_session.assigned_clerk_user_id` |
| `asset_maintenance_log.technician` | `asset_maintenance_log.technician_user_id` |
| `asset_maintenance_log.work_down` | `asset_maintenance_log.work_done` |
| `asset_transfer_logs.transfer_from [user_id]` | `asset_transfer_logs.transfer_from` |
| `asset_transfer_logs.transfer_to [user_id]` | `asset_transfer_logs.transfer_to` |
| `asset_transfer_logs.approved_by [user_id]` | `asset_transfer_logs.approved_by` |
| `chat_message` and its attributes | Absent from the current database; exclude from the current schema appendix |
| `asset.asset_name` | Absent from the current database |
| `user.created_at`, `user.updated_at` | Absent from the current database |
| `user_type.created_at`, `user_type.updated_at` | Absent from the current database |
| `inventory_user_session_join.user_id` | Sole PK and also FK; `inventory_count_session_id` is a separate FK |

The inventory session cleanup also removed `start_date`, `end_date`, `scope_id`, `scope_value` and `scope_meta` from `inventory_count_session`. Actual dates remain in `started_at`/`ended_at`; department scope uses `department_id`, office selections use `inventory_session_office`, and labels are derived.

The single-clerk cleanup retired `inventory_session_clerk`. Each session uses its existing `assigned_clerk_user_id` foreign key for clerk assignment.

The October 16 registration-inspection cleanup removed the asset's dedicated registration assignment backlink and its FK/index. `inspection_assignment.asset_id` and `inspection_record.asset_id` remain; the inspection tables and their history are retained.

The October 18 unserviceable-report simplification retired the empty standalone report table and renamed the established workflow and version-history tables to `unserviceable_reports` and `unserviceable_report_versions`. Existing report, version and inspection-assignment links were preserved.

The October 18 observed-location update added nullable `inspection_record.observed_location_id` referencing the registered location. The existing `observed_location` label remains a historical snapshot, and existing text observations were not assigned inferred location IDs.

The October 18 lifecycle simplification renamed `replacement_rule_latest` to `asset_lifecycle_assessment` and removed only its copied `property_number` and `asset_name` fields. The remaining 33 columns, original key/index names, relationships and stored assessment values were retained; current asset identifiers are resolved from master data.

## D. Coverage and references

- Business schema: 57 tables and 526 attributes.
- Image counterparts: 24 current tables after alias correction; 33 current tables omitted.
- Omitted-table attributes: 303.
- Additional attributes omitted from the 24 represented tables: 31.
- `migrations` is a framework registry, outside the business ERD: `id`, `migration`, `batch`. Including this registry, the verified database has 58 tables and 529 columns.

Full types, defaults, nullability, indexes and constraints: [Detailed database dictionary](manuscript-database-schema.md). Source metadata: [Verified schema metadata](manuscript-schema-metadata.json). Historical comparison: [ERD discrepancy report](erd-comparison-2026-10-08.md).
