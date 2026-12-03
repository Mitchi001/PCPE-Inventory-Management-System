# ERD discrepancies against the final deployed schema — 2026-10-08

Documentation corrections only. No database tables, columns or constraints were added, removed or renamed by this phase.

## Sources and limits

The original [Copy of ERD.png](reference/Copy%20of%20ERD.png) was visually inspected. It contains 25 entity boxes, 24 current counterparts after the maintenance alias correction, and one absent entity. Dense unlabeled image connectors cannot establish exact constraint names; the final physical graph is derived from verified metadata. The September 16 Mermaid source and 47-table metadata are retained under [database-history/2026-09-16](database-history/2026-09-16/). Current authority is the live-verified frozen baseline, not either older diagram.

## Compared with the 47-table Mermaid/dictionary

| Measure | September 16 | Current |
| --- | --- | --- |
| Business tables | 47 | 58 |
| Columns | 426 | 542 |
| Declared FKs | 42 | 148 |

Add these 11 entity boxes: `asset_disposal_plan`, `asset_lifecycle_review`, `asset_transfer_request`, `inventory_rescan`, `lifecycle_notification`, `lifecycle_rule_version`, `report_inspection_assignment`, `return_receipt_sequences`, `return_receipts`, `shared_unserviceable_report_versions`, `shared_unserviceable_reports`. No old entity is removed; all 42 old FK endpoints remain and **106 enforced relationships must be added**. The FK catalog provides every exact name and child → parent endpoint. No old endpoint is reversed in the retained Mermaid; the issue is incomplete enforcement coverage with optionality rechecked. Solid identifying connectors now distinguish FK columns in the child PK.

All 42 retained Mermaid edge endpoint cardinalities already agree with the current constraints. No reversal or cardinality change is claimed for those retained edges. The 106 added edges receive constraint-derived cardinalities.

PK/FK/UK labels must be rebuilt from current constraints. The old Mermaid omitted all additional unique identifiers and lacked FK labels for the 106 missing edges. Composite UK membership is not individual uniqueness. Old statements that session/helper/return/inspection/disposal structures have no FKs, or that unit IDs/transfer actors are application-only links, are superseded where current FK definitions exist.

## Compared with the original image

Rename only the diagram entity `maintenance_log` to `asset_maintenance_log`; correct its PK `maintenance_logs_id` to `maintenance_log_id`. Omit diagram-only `chat_message` and its connectors because it is absent from the current schema. This is not a database deletion or a claim that the deployed table was renamed in this phase.

Add the following **34 current entities** missing from the image: `asset_component`, `asset_disposal_plan`, `asset_lifecycle_review`, `asset_return`, `asset_transfer_request`, `disposal`, `disposal_case`, `disposal_type`, `fund_source`, `inspection_assignment`, `inspection_record`, `inventory_helper_invitation`, `inventory_helper_scope_member`, `inventory_helper_session_scope`, `inventory_physical_verification`, `inventory_report_snapshots`, `inventory_rescan`, `inventory_session_clerk`, `inventory_session_helper`, `inventory_year_count`, `issuance_form_snapshots`, `lifecycle_notification`, `lifecycle_rule_version`, `replacement_rule_latest`, `report_inspection_assignment`, `return_receipt_sequences`, `return_receipts`, `scanner_api_token`, `shared_unserviceable_report_versions`, `shared_unserviceable_reports`, `system_settings`, `unserviceable_reports`, `user_feature_permission`, `user_type_feature_permission`.

Correct image field labels:

| Entity | Diagram correction |
| --- | --- |
| classification | standard_useful_life_year → standard_useful_life_years |
| asset | Remove absent asset_name; include current unit, registration, image and location_assignment_type fields in the detailed dictionary |
| asset_batch | Include current unit/image metadata |
| inventory_count | scanned_by → scanned_by_user_id; scanned_location → scanned_location_text; retain scanned_location_id separately; include helper and version fields |
| inventory_count_session | assigned_clerk_id → assigned_clerk_user_id; include inspector/schedule/parent/revision/reopened fields |
| asset_maintenance_log | technician alias → technician_user_id; work_down → work_done; include completion/evidence/resulting condition fields |
| transaction_type | transaction_name → type_name |
| condition_rate | condition → condition_label |
| user / user_type | Remove absent created_at/updated_at labels; add user.technician_specialization |
| notification | Include updated_at |
| audit_trail | Include existing details; do not describe this table as lacking a detail column |
| issuance | Include inspection actor/time/remarks |
| inventory_user_session_join | user_id is the sole PK and FK; session is a separate FK, not part of a composite PK |

Use parent-left/child-right notation consistently: department ← office.department_id; office ← location.office_id; classification ← article.classification_id; asset_batch ← asset.asset_batch_id; session ← inventory_count.inventory_count_session_id; asset ← asset_maintenance_log.asset_id. Do not infer direction from old connector verbs such as “have” or “appear”. Optional organization, asset and actor links remain optional.

## Exact attribute delta against September 16 metadata

The full current dictionary includes all fields; diagrams intentionally show only keys/important unique identifiers. New-table fields are included in this delta.

| Table | New columns |
| --- | --- |
| asset | location_assignment_type |
| asset_disposal_plan | asset_id, created_at, details, id, method, recorded_by, report_reference, report_snapshot, source_id, source_type, updated_at |
| asset_lifecycle_review | assessment_json, asset_id, created_at, disposal_case_id, findings, inspection_assignment_id, next_review_date, outcome, remarks, review_id, reviewed_by, reviewer_name, risk_level, submission_key |
| asset_transfer_request | asset_id, completed_at, completed_document_id, completed_transfer_id, created_at, current_issuance_id, legacy_maintenance_log_id, open_asset_id, proposed_recipient_id, reason, requested_by, review_remarks, reviewed_at, reviewed_by, status, transfer_request_id, updated_at |
| disposal | method_details, sale_amount |
| inspection_record | appraised_value, unserviceable_reason |
| inventory_physical_verification | custody_json |
| inventory_rescan | base_version, corrected_observation, created_at, inventory_count_id, open_inventory_count_id, previous_observation, reason, rescan_id, review_remarks, reviewed_at, reviewed_by_user_id, status, submitted_by_user_id |
| lifecycle_notification | active, asset_id, created_at, fingerprint, lifecycle_notification_id, message, revision, risk_level, rules_json, title, updated_at, user_id |
| lifecycle_rule_version | created_at, created_by, parameters_json, reason, version |
| replacement_rule_latest | custody_json, frequent_repair_threshold, lifecycle_rule_version, repair_cost_window, repair_count_window, repair_window_months, repeated_fault_count_window, warning_threshold_percent |
| report_inspection_assignment | id, inspection_assignment_id, report_id |
| return_receipt_sequences | last_number, year |
| return_receipts | asset_return_id, created_at, end_user, ics_number, id, maintenance_log_id, payload, property_number, receipt_date, receipt_number |
| shared_unserviceable_report_versions | action, actor_id, created_at, id, report_id, snapshot, version |
| shared_unserviceable_reports | created_at, created_by, id, report_number, snapshot, status, updated_at, version |

Removed columns: None.

Changed existing column definitions:

| Table.column | Property | Old | Current |
| --- | --- | --- | --- |
| asset.registration_inspection_assignment_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| asset.registration_requested_by_user_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| asset_return.accountability_document_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| asset_return.approved_by_user_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| asset_return.asset_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| asset_return.inspection_assignment_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| asset_return.issuance_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| asset_return.maintenance_log_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| asset_return.received_by_user_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inspection_assignment.clarification_requested_by_user_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inspection_assignment.delivery_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inspection_assignment.inventory_count_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inspection_assignment.supplier_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inventory_count_session.created_by_user_id | COLUMN_DEFAULT | 0 | None |
| inventory_count_session.parent_inventory_session_id | COLUMN_TYPE | bigint(20) unsigned | int(11) |
| inventory_helper_invitation.created_by_user_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inventory_helper_invitation.expires_at | EXTRA | on update current_timestamp() |  |
| inventory_helper_invitation.inventory_count_session_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inventory_helper_invitation.inventory_session_helper_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inventory_helper_invitation.office_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inventory_helper_scope_member.inventory_session_helper_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inventory_helper_session_scope.scope_session_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inventory_physical_verification.recorded_at | EXTRA | on update current_timestamp() |  |
| inventory_report_snapshots.created_at | EXTRA | on update current_timestamp() |  |
| inventory_user_session_join.inventory_count_session_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inventory_user_session_join.user_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| inventory_year_count.inventory_count_session_id | COLUMN_TYPE | int(10) unsigned | int(11) |
| issuance_form_snapshots.accountability_document_id | COLUMN_TYPE | bigint(20) unsigned | int(11) |
| issuance_form_snapshots.created_at | EXTRA | on update current_timestamp() |  |
| unserviceable_reports.created_at | EXTRA | on update current_timestamp() |  |
| unserviceable_reports.created_by | COLUMN_TYPE | bigint(20) unsigned | int(11) |

## Important constraint/cardinality corrections

- `issuance_form_snapshots.accountability_document_id` is PK/FK: each saved snapshot requires one document; each document has zero or one snapshot. IDs 2–18 remain the approved no-snapshot exceptions.
- `replacement_rule_latest.asset_id` is PK/FK: one latest assessment per asset at most, not unlimited history.
- `inventory_user_session_join.user_id` is the sole PK: at most one current join row per user. `inventory_session_clerk` uses the full (session,user) PK and represents many-to-many clerk assignments.
- `inventory_helper_session_scope.invitation_id` is the sole PK/FK: at most one scope row per invitation; do not draw unrestricted many-to-many invitation scopes. `inventory_helper_scope_member.inventory_session_helper_id` similarly permits at most one membership row per helper.
- `inventory_count.asset_id` is nullable. Both current (session,asset) unique indexes are retained. NULL asset values do not establish a mandatory registered-asset link.
- `inventory_rescan.inventory_count_id` allows multiple historical proposals per count; its separate nullable unique `open_inventory_count_id` has zero-or-one cardinality and is also an FK. No check is invented to make those two IDs equal.
- `asset.fund_source` and `asset_batch.fund_source` reference unique `fund_source.fund_code`, not the numeric PK. Both allow NULL and have UPDATE CASCADE / DELETE RESTRICT.
- Required/optional FK distinctions, complete composite unique groups and DELETE/UPDATE actions are fully listed in the current catalog.
