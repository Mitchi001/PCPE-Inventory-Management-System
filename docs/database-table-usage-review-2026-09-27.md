# Database table usage review

Checked: 2026-09-27T17:20:34+08:00. Database: `pcpe_inventory_db`.

No unused table was identified among the 56 live base tables. Each has a current application query reference, a dynamically selected table reference, or an enforced database dependency. 17 tables currently have zero rows; their implemented features still use them.

## Method and limits

Read-only queries inspected live table names, exact row counts, foreign keys, views, triggers, stored routines, and events. Current Laravel application code and API routes were compared against the live inventory. Archived PHP, backups, migrations, and tests were not treated as evidence of current feature usage. The frontend API configuration points to the Laravel backend. No database records or schema were changed.

This establishes implementation dependencies, not how frequently each feature is used. No production query history was collected and workflows were not executed. No views, triggers, stored routines, or database events were present in the inspected schema. Session and cache storage are configured as files; queue execution is synchronous.

## Tables that could look unused

- `transaction_type` has no direct lookup query in current application code, but `issuance.transaction_type_id` has an enforced foreign key to it. Issuance creation writes ID 1 and transfers write ID 4 (`IssuanceController.php`, lines 368, 448, and 561). It is a required lookup dependency. Dashboard references to a similarly named column are not evidence of querying this table.
- `delivery` remains queried and written by asset registration; `asset_batch.delivery_id` also references it. Retirement of the procurement module does not make this table unused.
- `replacement_rule_latest` is selected dynamically by `LifecycleAssessment::table()` and read/written during lifecycle refresh. The alternative name `asset_lifecycle_snapshot` is absent from this database.
- `inventory_physical_verification` is also queried through `PhysicalVerification::TABLE`, so literal-name searches alone undercount its usage.
- Empty tables support components, transfers, physical counts, verification, report snapshots, return receipts, disposal plans, helper membership, and permission overrides. Their zero row counts are not removal evidence.

## Thesis documentation difference

The September 16 schema metadata lists 47 tables; the live database now has 56. The following 9 tables are absent from that older inventory:

- `asset_disposal_plan`
- `asset_transfer_request`
- `lifecycle_notification`
- `lifecycle_rule_version`
- `report_inspection_assignment`
- `return_receipt_sequences`
- `return_receipts`
- `shared_unserviceable_report_versions`
- `shared_unserviceable_reports`

Tables in the older inventory now absent: none.

For the thesis, a diagram labeled Core Database Schema can show a selected set of main entities, while a complete physical schema/data dictionary should include the current supporting tables. Diagram simplification does not require deleting database tables.

## Table-by-table evidence

Source links below show representative implementation references, not a count of executions. Row counts reflect the audit time.

| Table | Rows | Dependency evidence |
| --- | ---: | --- |
| `accountability_document` | 23 | [AccountPolicy.php:20](../backend-laravel/app/Services/AccountPolicy.php#L20) |
| `article` | 12 | [IssuanceForm.php:18](../backend-laravel/app/Services/IssuanceForm.php#L18) |
| `asset` | 76 | [AssetReturnWorkflow.php:31](../backend-laravel/app/Services/AssetReturnWorkflow.php#L31) |
| `asset_batch` | 13 | [AssetsController.php:136](../backend-laravel/app/Http/Controllers/Api/AssetsController.php#L136) |
| `asset_component` | 0 | [AssetsController.php:87](../backend-laravel/app/Http/Controllers/Api/AssetsController.php#L87) |
| `asset_disposal_plan` | 0 | [AssetDisposalPlan.php:61](../backend-laravel/app/Services/AssetDisposalPlan.php#L61) |
| `asset_maintenance_log` | 10 | [AccountPolicy.php:26](../backend-laravel/app/Services/AccountPolicy.php#L26) |
| `asset_return` | 2 | [AssetReturnWorkflow.php:13](../backend-laravel/app/Services/AssetReturnWorkflow.php#L13) |
| `asset_transfer_logs` | 0 | [IssuanceController.php:548](../backend-laravel/app/Http/Controllers/Api/IssuanceController.php#L548) |
| `asset_transfer_request` | 0 | [TransferRequestWorkflow.php:13](../backend-laravel/app/Services/TransferRequestWorkflow.php#L13) |
| `audit_trail` | 35 | [AssetReturnWorkflow.php:155](../backend-laravel/app/Services/AssetReturnWorkflow.php#L155) |
| `classification` | 4 | [IssuanceForm.php:38](../backend-laravel/app/Services/IssuanceForm.php#L38) |
| `condition_rate` | 5 | [AlertsController.php:45](../backend-laravel/app/Http/Controllers/Api/AlertsController.php#L45) |
| `delivery` | 11 | [AssetsController.php:63](../backend-laravel/app/Http/Controllers/Api/AssetsController.php#L63) |
| `department` | 4 | [AlertsController.php:2603](../backend-laravel/app/Http/Controllers/Api/AlertsController.php#L2603) |
| `disposal` | 1 | [DisposalWorkflow.php:25](../backend-laravel/app/Services/DisposalWorkflow.php#L25) |
| `disposal_case` | 1 | [MaintenanceCompletion.php:20](../backend-laravel/app/Services/MaintenanceCompletion.php#L20) |
| `disposal_type` | 5 | [InventoryCountsController.php:919](../backend-laravel/app/Http/Controllers/Api/InventoryCountsController.php#L919) |
| `fund_source` | 2 | [AssetsController.php:1005](../backend-laravel/app/Http/Controllers/Api/AssetsController.php#L1005) |
| `inspection_assignment` | 7 | [AccountPolicy.php:23](../backend-laravel/app/Services/AccountPolicy.php#L23) |
| `inspection_record` | 9 | [AlertsController.php:1255](../backend-laravel/app/Http/Controllers/Api/AlertsController.php#L1255) |
| `inventory_count` | 0 | [InventoryCoverage.php:12](../backend-laravel/app/Services/InventoryCoverage.php#L12) |
| `inventory_count_session` | 5 | [HelperInvitation.php:48](../backend-laravel/app/Services/HelperInvitation.php#L48) |
| `inventory_helper_invitation` | 3 | [HelperInvitation.php:30](../backend-laravel/app/Services/HelperInvitation.php#L30) |
| `inventory_helper_scope_member` | 0 | [HelperInvitation.php:116](../backend-laravel/app/Services/HelperInvitation.php#L116) |
| `inventory_helper_session_scope` | 3 | [HelperInvitation.php:46](../backend-laravel/app/Services/HelperInvitation.php#L46) |
| `inventory_physical_verification` | 0 | [LifecycleAssessment.php:136](../backend-laravel/app/Services/LifecycleAssessment.php#L136) |
| `inventory_report_snapshots` | 0 | [ReportsController.php:87](../backend-laravel/app/Http/Controllers/Api/ReportsController.php#L87) |
| `inventory_session_clerk` | 5 | [ScannerInventory.php:26](../backend-laravel/app/Services/ScannerInventory.php#L26) |
| `inventory_session_helper` | 0 | [HelperInvitation.php:96](../backend-laravel/app/Services/HelperInvitation.php#L96) |
| `inventory_user_session_join` | 1 | [InventoryCountsController.php:1462](../backend-laravel/app/Http/Controllers/Api/InventoryCountsController.php#L1462) |
| `inventory_year_count` | 1 | [HelperSessionLifecycle.php:16](../backend-laravel/app/Services/HelperSessionLifecycle.php#L16) |
| `issuance` | 25 | [AccountPolicy.php:20](../backend-laravel/app/Services/AccountPolicy.php#L20) |
| `issuance_form_snapshots` | 6 | [IssuanceForm.php:15](../backend-laravel/app/Services/IssuanceForm.php#L15) |
| `lifecycle_notification` | 5 | [LifecycleAssessment.php:82](../backend-laravel/app/Services/LifecycleAssessment.php#L82) |
| `lifecycle_rule_version` | 1 | [LifecycleRules.php:16](../backend-laravel/app/Services/LifecycleRules.php#L16) |
| `location` | 16 | [LifecycleAssessment.php:144](../backend-laravel/app/Services/LifecycleAssessment.php#L144) |
| `notification` | 92 | [AssetReturnWorkflow.php:143](../backend-laravel/app/Services/AssetReturnWorkflow.php#L143) |
| `office` | 13 | [HelperInvitation.php:11](../backend-laravel/app/Services/HelperInvitation.php#L11) |
| `replacement_rule_latest` | 75 | [LifecycleAssessment.php:21](../backend-laravel/app/Services/LifecycleAssessment.php#L21); selected dynamically for lifecycle reads/writes |
| `report_inspection_assignment` | 0 | [ReportInspectionWorkflow.php:20](../backend-laravel/app/Services/ReportInspectionWorkflow.php#L20) |
| `return_receipts` | 0 | [ReturnReceipt.php:17](../backend-laravel/app/Services/ReturnReceipt.php#L17) |
| `return_receipt_sequences` | 0 | [ReturnReceipt.php:27](../backend-laravel/app/Services/ReturnReceipt.php#L27) |
| `scanner_api_token` | 256 | [Controller.php:56](../backend-laravel/app/Http/Controllers/Controller.php#L56) |
| `shared_unserviceable_reports` | 0 | [AssetDisposalPlan.php:14](../backend-laravel/app/Services/AssetDisposalPlan.php#L14) |
| `shared_unserviceable_report_versions` | 0 | [ReportInspectionWorkflow.php:105](../backend-laravel/app/Services/ReportInspectionWorkflow.php#L105) |
| `status` | 20 | [DashboardController.php:203](../backend-laravel/app/Http/Controllers/Api/DashboardController.php#L203) |
| `supplier` | 4 | [AssetsController.php:60](../backend-laravel/app/Http/Controllers/Api/AssetsController.php#L60) |
| `system_settings` | 23 | [AccountPolicy.php:12](../backend-laravel/app/Services/AccountPolicy.php#L12) |
| `transaction_type` | 4 | Foreign key from `issuance.transaction_type_id`; IDs written in [IssuanceController.php:368](../backend-laravel/app/Http/Controllers/Api/IssuanceController.php#L368). |
| `unit_of_measure` | 4 | [IssuanceForm.php:34](../backend-laravel/app/Services/IssuanceForm.php#L34) |
| `unserviceable_reports` | 0 | [UnserviceableReportsController.php:25](../backend-laravel/app/Http/Controllers/Api/UnserviceableReportsController.php#L25) |
| `user` | 27 | [AccountAudit.php:14](../backend-laravel/app/Services/AccountAudit.php#L14) |
| `user_feature_permission` | 0 | [Controller.php:261](../backend-laravel/app/Http/Controllers/Controller.php#L261) |
| `user_type` | 8 | [AccountAudit.php:13](../backend-laravel/app/Services/AccountAudit.php#L13) |
| `user_type_feature_permission` | 0 | [Controller.php:244](../backend-laravel/app/Http/Controllers/Controller.php#L244) |

## Issuance lookup dependency in existing records

| Transaction type ID | Issuance rows |
| --- | ---: |
| 1 | 25 |

Recommendation: retain all current tables based on this review. No table meets the evidence threshold for being unused.
