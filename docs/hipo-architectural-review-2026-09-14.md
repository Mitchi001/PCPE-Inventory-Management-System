# Read-Only Architectural Review for HIPO and Database Schema Verification

**Project:** Development of a Physical Count of Property and Equipment Inventory Management System of BISU  
**Review date:** September 14, 2026  
**Purpose:** Evidence-based preparation for the approved HIPO diagram and subsequent thesis database-schema verification.

The approved eight-module structure can be retained, but the implementation does not yet fully match it. The most consequential differences concern additional roles, helper scanning, missing-asset recording, return completion, maintenance condition updates, lifecycle processing, and retained procurement structures.

The review was read-only. Source files were inspected and the local database was queried using `SELECT`, `SHOW`, and `information_schema`. No application workflows, migrations, tests, or modifications were executed for the review. This document was subsequently saved at the user's request; no application source or database changes were made.

Database findings describe the local `pcpe_inventory_db` inspected on September 14, 2026. They do not establish the state of another deployment. Links are relative to this document. Database observations are recorded below; no new database dump was created.

## SECTION 1 – IMPLEMENTATION OVERVIEW

### 1.1 Technology and architecture

| Area | Actual implementation | Evidence |
|---|---|---|
| Web frontend | React 19 application built with Vite; Axios API calls; page switching and access checks in application code. | [package.json](../inventory-frontend/package.json), [App.jsx](../inventory-frontend/src/App.jsx), [api.js](../inventory-frontend/src/api.js) |
| Scanner application | Flutter/Dart application with configurable API address, authenticated requests, QR scanning, helper access, and locally queued scans. | [pubspec.yaml](../pcpe_scanner_app/pubspec.yaml), [main.dart](../pcpe_scanner_app/lib/main.dart), [api_service.dart](../pcpe_scanner_app/lib/api_service.dart) |
| Backend | Laravel 12/PHP. Most business operations use query-builder or raw SQL queries inside controllers and services. | [composer.json](../backend-laravel/composer.json), [API routes](../backend-laravel/routes/api.php) |
| Database | **MariaDB 10.4.32**, accessed through Laravel's `mysql` connection. The inspected database contains **54 base tables**. | Local configuration and direct `SELECT VERSION()`, `SHOW FULL TABLES`. |
| Authentication | Custom session authentication plus custom bearer tokens. Login stores session identity and a SHA-256 token hash in `scanner_api_token`; tokens expire after 12 hours. | [AuthController.php](../backend-laravel/app/Http/Controllers/Api/AuthController.php): `store`, `persistScannerToken`; [Controller.php](../backend-laravel/app/Http/Controllers/Controller.php): `apiTokenUser` |
| Authorization | Controller capability checks, direct role/role-ID checks, and role/user page-disable records. Frontend navigation and page guards provide additional checks. | `Controller::roleCan`, `ensureCan`; [access.js](../inventory-frontend/src/access.js): `canAccessStaffPage`; `App.jsx` |
| Models | Business tables are accessed directly rather than through corresponding Eloquent models. The repository's `User` model is the Laravel-style model for the conventional `users` structure; actual authentication queries singular **`user`**. | [User.php](../backend-laravel/app/Models/User.php), `AuthController::findUserByUsername` |
| Notifications | Backend workflows insert into `notification`. The main web notification interface separately derives notifications from request, issuance, inventory, and risk data; read-state is stored in browser `localStorage`. | `AlertsController::notifyMaintenanceStakeholders`; `InspectionsController::notify`; `App.jsx`: `fetchNotifications`, `markNotificationsSeen` |
| Audit trail | `audit_trail` exists and selected return, inspection, and disposal operations write entries. The Admin interface retrieves the latest ten entries through `/users`. Account/settings mutations do not have corresponding audit writes in the inspected handlers. | `UsersController::recentActivity`; [AuditLogs.jsx](../inventory-frontend/src/AuditLogs.jsx); `AssetReturnWorkflow::audit` |
| Background processing | No lifecycle scheduler was found in Laravel's console routes. The local queue configuration is synchronous. Database metadata returned no triggers, stored routines, or events. | [console.php](../backend-laravel/routes/console.php); local metadata queries |
| Schema management | Some request handlers create or alter schema, including GET handlers. Migrations alone therefore do not describe all possible runtime schema changes. | `InventorySessionsController::ensureInventoryTables`, `AlertsController::ensureMaintenanceLogTable`, `Controller::ensureUserFeaturePermissionsTable` |

**Architectural implication:** the approved HIPO modules are logical groupings, not a one-controller-per-module structure. In particular, `AlertsController` combines lifecycle, maintenance, and return-request operations.

### 1.2 Actual implemented roles

The live `user_type` table contains:

| ID | Actual role | Approved status |
|---:|---|---|
| 1 | Admin | Approved |
| 2 | Property Custodian | Approved |
| 3 | End User | Approved |
| 4 | Clerk Inventory | Corresponds to approved **Clerk-Inventory** |
| 6 | Technician | Approved |
| 7 | Inspector | Approved |
| 8 | Head Technician - IT | **EXTRA/OUT-OF-SCOPE** |
| 9 | Head Technician - Non-IT | **EXTRA/OUT-OF-SCOPE** |

The two additional roles are supported by backend permissions, user management, maintenance logic, and frontend navigation. They are not merely historical labels.

Evidence: `Controller::roleCan`, `UsersController::ensureHeadTechnicianRoles`, `AlertsController::headTechnicianSpecialization`, `access.js`, and [the Head Technician migration](../backend-laravel/database/migrations/2026_08_29_000000_add_head_technician_roles.php).

No Supply Officer or Inventory Committee row was present in the inspected role table.

However, **helpers can obtain token-based scanning access without a six-role user account**. This does not create another `user_type` role, but it does introduce another system actor who can write physical-count records.

### 1.3 Current AI configuration

| Aspect | Finding |
|---|---|
| Implemented providers | OpenAI Responses API and GitHub Models |
| Default provider selection | `openai` |
| Default OpenAI model | `gpt-5-mini` |
| Alternative GitHub model | `microsoft/phi-4` |
| Local `.env` | GitHub Models enabled and its token present; `AI_NARRATIVE_PROVIDER` absent; OpenAI key absent |
| Configuration cache | Not present |
| Result from inspected local configuration | Code selects the OpenAI default, but the required OpenAI key is absent. Enabling GitHub Models alone does not select it. |
| Successful live AI generation | **NOT CONFIRMED**; no external request was made |
| AI authority | Narrative generation returns supplementary text. The inspected narrative path does not approve disposal, transfer assets, or update asset-management decisions. |

Evidence: [services.php](../backend-laravel/config/services.php), `AlertsController::getAiNarrativeServiceConfig`, `isAiAssistantEnabled`, `requestOpenAiNarrative`, `requestGitHubModelsNarrative`, `getAiNarrativeSystemPrompt`.

External process-level environment overrides were not established. The conclusion above concerns the inspected local files. No credential values are reproduced in this report.

### 1.4 Evidence references used below

These identifiers refer to actual code, not manuscript assumptions:

| Reference | Files and principal functions |
|---|---|
| **AUTH** | [AuthController](../backend-laravel/app/Http/Controllers/Api/AuthController.php): `show`, `store`; [base Controller](../backend-laravel/app/Http/Controllers/Controller.php): authentication and capabilities |
| **USER** | [UsersController](../backend-laravel/app/Http/Controllers/Api/UsersController.php): account CRUD, permissions, `recentActivity`; [SettingsController](../backend-laravel/app/Http/Controllers/Api/SettingsController.php) |
| **REF** | [DataManagementController](../backend-laravel/app/Http/Controllers/Api/DataManagementController.php): reference-data retrieval and maintenance |
| **ASSET** | [AssetsController](../backend-laravel/app/Http/Controllers/Api/AssetsController.php): `index`, `save`, `receiveBatch`; [PropertyTags.jsx](../inventory-frontend/src/PropertyTags.jsx): `createQrUrl`, `buildPrintDocument` |
| **ISSUE** | [IssuanceController](../backend-laravel/app/Http/Controllers/Api/IssuanceController.php): `issue`, `issueBulk`, `transfer`, `endUserAssets`; [IssuanceForm](../backend-laravel/app/Services/IssuanceForm.php): `capture` |
| **SESSION** | [InventorySessionsController](../backend-laravel/app/Http/Controllers/Api/InventorySessionsController.php); [YearInventory](../backend-laravel/app/Services/YearInventory.php); [InventoryCoverage](../backend-laravel/app/Services/InventoryCoverage.php) |
| **COUNT** | [InventoryCountsController](../backend-laravel/app/Http/Controllers/Api/InventoryCountsController.php): `preview`, `scan`, `records`, review actions; [InventoryFindingReview](../backend-laravel/app/Services/InventoryFindingReview.php) |
| **HELPER** | [HelperInvitation](../backend-laravel/app/Services/HelperInvitation.php), [HelperSessionLifecycle](../backend-laravel/app/Services/HelperSessionLifecycle.php), scanner `ApiService` |
| **REQUEST** | [EndUserRequests.jsx](../inventory-frontend/src/EndUserRequests.jsx), [AssetRequestModal.jsx](../inventory-frontend/src/AssetRequestModal.jsx), [Maintenance.jsx](../inventory-frontend/src/Maintenance.jsx) |
| **ALERT** | [AlertsController](../backend-laravel/app/Http/Controllers/Api/AlertsController.php): lifecycle reads, AI narratives, maintenance and return actions |
| **RETURN** | [AssetReturnWorkflow](../backend-laravel/app/Services/AssetReturnWorkflow.php): `sendForInspection`, `approve`, `decline`, receipt processing; [ReturnReceiptDialog.jsx](../inventory-frontend/src/ReturnReceiptDialog.jsx) |
| **INSPECT** | [InspectionsController](../backend-laravel/app/Http/Controllers/Api/InspectionsController.php): retrieval, assignment, scanning, submission, history |
| **REPORT** | [ReportsController](../backend-laravel/app/Http/Controllers/Api/ReportsController.php): `index`, `physicalCountPpeReport`; [Reports.jsx](../inventory-frontend/src/Reports.jsx), [RpcspReport.jsx](../inventory-frontend/src/RpcspReport.jsx), [reportPdf.js](../inventory-frontend/src/reportPdf.js) |
| **DB** | Direct inspection of `SHOW FULL TABLES`, `information_schema.COLUMNS`, and `KEY_COLUMN_USAGE`. The September 9 schema backup, `backups/mysql/pcpe_inventory_db-schema-20260909.sql` (private local archive, excluded from Git), provides supporting historical DDL, but is not the complete current schema. |

## SECTION 2 – HIPO TOP-LEVEL HIERARCHY

The following hierarchy contains functions supported by code that fit within the approved scope. It **does not imply that every approved workflow is complete**.

Unapproved actors, acquisition processing, and additional return steps are reported separately rather than inserted into this hierarchy.

```text
0.0 Physical Count of Property and Equipment Inventory Management System of BISU

    1.0 User Account and System Management
        1.1 Authenticate Users
        1.2 Maintain User Accounts
        1.3 Assign Access Permissions
        1.4 Provide Account Credentials
        1.5 Maintain Settings and Reference Data
        1.6 View Audit Entries

    2.0 Asset and Accountability Recording
        2.1 Register and Update Assets
        2.2 Generate Property QR Tags
        2.3 Record Asset Accountability
        2.4 Retrieve Asset and Accountability Records

    3.0 Physical Count and Discrepancy Handling
        3.1 Start Physical Count
        3.2 Retrieve Assets and Previous Counts
        3.3 Scan and Record Physical Count
        3.4 Review Discrepancies
        3.5 Display Count Results

    4.0 Asset Transfer and Return Processing
        4.1 Submit Transfer or Return Request
        4.2 Review Return Request
        4.3 Record Asset Transfer
        4.4 Display Request Status

    5.0 Maintenance and Repair Processing
        5.1 Submit Maintenance Request
        5.2 Retrieve Asset and Maintenance History
        5.3 Schedule and Start Maintenance
        5.4 Record Work and Follow-Up
        5.5 Display Maintenance Status

    6.0 Asset Inspection and Verification
        6.1 Retrieve Asset and Inspection History
        6.2 Verify Asset Details
        6.3 Record Inspection Findings

    7.0 Lifecycle Monitoring and Notification
        7.1 Retrieve Lifecycle and Maintenance Information
        7.2 Display Lifecycle Assessment
        7.3 Generate Supplementary Assessment Narrative
        7.4 Display Lifecycle Alerts

    8.0 Inventory Report Generation
        8.1 Select Report and Filters
        8.2 Compile Asset and Count Information
        8.3 Generate RPCPPE
        8.4 Generate RPCSP
```

Important qualifications:

- **3.4** includes the Property Custodian's implemented discrepancy-review capability. Actual Inspector involvement is separately flagged.
- **4.3** is implemented as a custodian transfer transaction. Integration with the End User's transfer request is incomplete.
- **5.4** means recording maintenance work and outcomes; it does not claim an implemented asset-condition update.
- **7.2** displays existing assessments. Fresh assessment generation and persistence are not established.
- **7.3** is implemented in code but not ready under the inspected local configuration.
- **7.4** is confirmed for the Property Custodian interface. Accountable End User lifecycle-alert delivery is not confirmed.
- No Event 7 branch or approved input connects to Physical Count Records.

## SECTION 3 – HIPO INPUT-PROCESS-OUTPUT MATRIX

**Role abbreviations:** A = Admin; C = Clerk-Inventory; P = Property Custodian; E = End User; T = Technician; I = Inspector.

`—` means no business-table write is required by that subfunction. Interface output is not a database table.

### 1.0 User Account and System Management

| Subfunction / responsible role | Input | Process | Output | Source → destination | Evidence |
|---|---|---|---|---|---|
| **1.1 Authenticate Users** / six approved roles | Username and password | Validate credentials and active account; establish authenticated identity | Login result and authorized session | `user`, `user_type` → session storage, `scanner_api_token` | AUTH: `store`, `persistScannerToken`; scanner `ApiService.login` |
| **1.2 Maintain User Accounts** / A | Identity, username, role, account status | Validate and create/update account | Saved account and status response | `user`, `user_type`, `status` → `user` | USER: `create`, `update`; `Admin.jsx` |
| **1.3 Assign Access Permissions** / A | User/role and disabled pages | Validate target and save access restrictions | Updated available functions | `user`, `user_type` → `user_feature_permission`, `user_type_feature_permission` | USER: `updateUserPermissions`, `updateRolePermissions`; `Controller::roleCan` |
| **1.4 Provide Account Credentials** / A; recipient E/C/P/T/I/A | New account or reset instruction | Generate or set temporary password; return it to account manager | Credentials for distribution | `user` → `user`; credential response | USER: `create`, `resetPassword`. Direct delivery to the corresponding user is not implemented here. |
| **1.5 Maintain Settings and Reference Data** / A | Settings and reference details | Validate and save configuration/reference entries | Updated system/reference information | `system_settings` and reference tables → corresponding tables | USER: `updateSystemSettings`; REF: `add`, `update`, reference-specific methods |
| **1.6 View Audit Entries** / A | Audit page request | Retrieve recent recorded activities and acting user | Recent audit list | `audit_trail`, `user` → — | USER: `recentActivity`; `AuditLogs.jsx` |

**Gap:** recording an account/settings audit entry is an approved requirement, but not a confirmed subfunction of the inspected account/settings mutation handlers.

### 2.0 Asset and Accountability Recording

| Subfunction / responsible role | Input | Process | Output | Source → destination | Evidence |
|---|---|---|---|---|---|
| **2.1 Register and Update Assets** / P | Existing accepted asset details, classification, office/location, acquisition references | Validate identifiers/reference data; save individual or batch asset records | Registered asset and property number | Reference tables; existing `asset`/`delivery` → `asset`; batch path also `delivery`, `asset_batch`, `asset_component` | ASSET: `save`, `receiveBatch`; `Assets.jsx` |
| **2.2 Generate Property QR Tags** / P | Selected asset/property number | Use stored QR value to render and print tag | Asset QR/property tag | `asset` and displayed asset/holder references → — | ASSET: QR value creation; `PropertyTags.jsx`: `createQrUrl`, `buildPrintDocument` |
| **2.3 Record Asset Accountability** / P | Asset, accountable End User, ICS/PAR reference, remarks | Validate availability; create document and issuance; capture form | Assigned asset and accountability document | `asset`, `user`, condition/reference data → `accountability_document`, `issuance`, `asset`, `issuance_form_snapshots` | ISSUE: `issue`, `issueBulk`, `IssuanceForm::capture` |
| **2.4 Retrieve Asset and Accountability Records** / P; E for own records; C for inventory asset information | Asset/user/document selection | Retrieve permitted asset and accountability information | Asset list, assigned assets, accountability history | `asset`, `issuance`, `accountability_document`, `user`, references; count history where applicable → — | ASSET: `index`; ISSUE: `endUserAssets`, history; SESSION: `targetAssets` |

QR distinction: the backend stores the QR string. `PropertyTags.jsx` obtains the QR image through `api.qrserver.com`; it is not evidence of a stored QR-image table.

### 3.0 Physical Count and Discrepancy Handling

| Subfunction / responsible role | Input | Process | Output | Source → destination | Evidence |
|---|---|---|---|---|---|
| **3.1 Start Physical Count** / C | Inventory year and applicable count/session scope | Create or activate count; associate clerk and current session | Active count/session | `user`, office/scope data, existing sessions → `inventory_count_session`, `inventory_year_count`, `inventory_session_clerk`, `inventory_user_session_join` | SESSION: `startInventory`, `start`; `YearInventory::start` |
| **3.2 Retrieve Assets and Previous Counts** / C | Session, search value, scope | Retrieve target assets, prior scans, and count progress | Asset details and previous count information | `asset`, `inventory_count`, `inventory_count_session`, reference tables → — | SESSION: `targetAssets`, monitor methods; COUNT: `preview`, `records` |
| **3.3 Scan and Record Physical Count** / C | QR/search value, observed condition/location, remarks | Check active session and scope; compare observations; store scan and flags | Saved count and discrepancy indicators | `asset`, `inventory_count_session`, `inventory_count`, references → `inventory_count` | COUNT: `scan`; `ClerkInventoryScan.jsx`; scanner `ApiService` |
| **3.4 Review Discrepancies** / P; C views results | Finding, verification decision, remarks | Record review of condition or other discrepancy | Reviewed discrepancy and remarks | `inventory_count`, `user` → `inventory_count` | COUNT: `reviewFinding`, `updateDiscrepancyStatus`, `updateConditionStatus`; `InventoryFindingReview::review` |
| **3.5 Display Count Results** / C, P | Session/review selection | Aggregate scans, discrepancies, and remaining assets | Physical-count results and asset-count information | `asset`, `inventory_count`, `inventory_count_session`, scope tables → — | SESSION: monitor/summary methods; COUNT: `records`; `ClerkInventoryScannedAssets.jsx`, review interfaces |

**Not claimed:** institutional committee verification is not captured as a distinct mandatory approval before a count record is saved. Likewise, an unregistered QR scan is not the same thing as an existing asset being Not Found/Unlocated.

### 4.0 Asset Transfer and Return Processing

| Subfunction / responsible role | Input | Process | Output | Source → destination | Evidence |
|---|---|---|---|---|---|
| **4.1 Submit Transfer or Return Request** / E | Assigned asset, request type, reason, proposed recipient for transfer | Check asset accountability; save request | Pending request | `issuance`, `accountability_document`, `asset`, `user` → `asset_maintenance_log` | REQUEST: submission handler; ALERT: `addMaintenanceLog` |
| **4.2 Review Return Request** / P | Return request and review decision | Retrieve accountability and inspection result; approve or decline permitted return state | Current return decision | `asset_maintenance_log`, `asset_return`, `issuance`, `inspection_assignment` → request/return records; notifications/audit where implemented | ALERT: return actions; RETURN: `approve`, `decline` |
| **4.3 Record Asset Transfer** / P | Asset, new accountable user, accountability reference | Close former issuance; record transfer; create new issuance/document | Updated accountability and transfer history | `asset`, `issuance`, `accountability_document`, `user`, `asset_return` → `asset_transfer_logs`, `issuance`, `accountability_document`, `issuance_form_snapshots` | ISSUE: `transfer` |
| **4.4 Display Request Status** / E, P | Request/asset selection | Retrieve request and return-stage information | Current request status | `asset_maintenance_log`, `asset_return`, inspection/disposal records where linked → — | ALERT: `getMaintenanceLogs`; `EndUserRequests.jsx`, return interfaces |

The additional inspection-before-approval and receipt-completion sequence is documented in Section 6. It is not silently added as an approved thesis subfunction.

### 5.0 Maintenance and Repair Processing

| Subfunction / responsible role | Input | Process | Output | Source → destination | Evidence |
|---|---|---|---|---|---|
| **5.1 Submit Maintenance Request** / E | Assigned asset and problem description | Verify requester accountability; store request | Requested maintenance | `asset`, `issuance`, `accountability_document` → `asset_maintenance_log` | ALERT: `addMaintenanceLog`, `userCanRequestMaintenanceForAsset`; REQUEST |
| **5.2 Retrieve Asset and Maintenance History** / E for own assets; T for permitted work | Asset/request selection | Retrieve asset details and applicable prior maintenance | Asset context and maintenance history | `asset`, `asset_maintenance_log`, `article`, `classification`, `user`, accountability data → — | ALERT: `getMaintenanceLogs`, `getMaintenanceAssetOptions`, scan lookup |
| **5.3 Schedule and Start Maintenance** / T | Eligible request, schedule, asset verification | Claim/schedule permitted work; start maintenance | Scheduled/ongoing work | `asset_maintenance_log`, `asset`, `user`, classification → `asset_maintenance_log`, `notification` | ALERT: `scheduleMaintenanceRequest`, `verifyMaintenanceAssetScan`, `updateMaintenanceStatus` |
| **5.4 Record Work and Follow-Up** / T | Work performed, outcome, cost, resolution date, follow-up date | Validate and save repair outcome and follow-up | Maintenance record and resulting request status | `asset_maintenance_log`, `asset` → `asset_maintenance_log`, `notification`; limited asset status change for beyond-repair outcome | ALERT: `resolveMaintenanceLog`; `Maintenance.jsx` |
| **5.5 Display Maintenance Status** / E, T | Request/history selection | Retrieve current maintenance progress | Request status and work history | `asset_maintenance_log`, `asset`, `user` → — | ALERT: `getMaintenanceLogs`; REQUEST; `App.jsx` notification derivation |

The Property Custodian is deliberately excluded from this **approved HIPO role assignment**. Actual backend visibility, notifications, and repair-assessment initiation involving that role are discrepancies.

### 6.0 Asset Inspection and Verification

| Subfunction / responsible role | Input | Process | Output | Source → destination | Evidence |
|---|---|---|---|---|---|
| **6.1 Retrieve Asset and Inspection History** / I | Assigned inspection or existing asset selection | Retrieve asset, assignment, and previous inspection records | Inspection context | `asset`, `inspection_assignment`, `inspection_record`, reference/accountability tables; maintenance history where requested → — | INSPECT: `detail`, `assetDetail`, `assetInspectionHistory`, `maintenanceHistory` |
| **6.2 Verify Asset Details** / I | QR/search value and physical observations | Match asset identity; record verification of identity, location, and condition | Verification results | `asset`, `inspection_assignment`, `condition_rate` → results submitted with inspection | INSPECT: `scan`, `submit`; `InspectorModule.jsx`, scanner interfaces |
| **6.3 Record Inspection Findings** / I | Inspection date, observations, verification flags, findings, remarks | Validate findings; save inspection and assignment completion | Stored inspection and completion information | `asset`, `inspection_assignment`, `condition_rate` → `inspection_record`, `inspection_assignment`, `notification`, `audit_trail`; linked workflow records where applicable | INSPECT: `submit`, `applyInspectionResultToInventoryCount` |

These are inspections of existing assets. Supplier acceptance and IAR processing are excluded.

### 7.0 Lifecycle Monitoring and Notification

| Subfunction / responsible role | Input | Process | Output | Source → destination | Evidence |
|---|---|---|---|---|---|
| **7.1 Retrieve Lifecycle and Maintenance Information** / P | Asset selection | Retrieve existing lifecycle snapshot and latest maintenance date | Lifecycle context | `asset`, `replacement_rule_latest`, `asset_maintenance_log`, `classification`, `article`, `office`, `system_settings` → — | ALERT: `getRiskAssets`, `resolveLifecycleSnapshotTable` |
| **7.2 Display Lifecycle Assessment** / P | Existing assessment and permitted lifecycle inputs | Normalize and present stored risk information | Assessment for human review | Existing lifecycle snapshot and asset/settings information → — | ALERT: `deriveNormalizedRiskLevel`, `getRiskAssets`; `Alerts.jsx` |
| **7.3 Generate Supplementary Assessment Narrative** / P | Existing rule-based assessment | Request explanatory text from configured provider; sanitize response | Supplementary narrative | Lifecycle/asset/maintenance context → narrative response and application cache | ALERT: `generateAiRiskNarrative`, `buildAiNarrative`, provider methods |
| **7.4 Display Lifecycle Alerts** / P | Assets flagged for attention | Present risk-derived attention items | In-system lifecycle alert | Lifecycle API response → frontend notification display | `App.jsx`: `criticalAssetItems`; `Alerts.jsx` |

**Boundary:** the approved matrix above does not authorize Physical Count Records as Event 7 inputs. The actual implementation consumes physical-count-derived snapshot fields; that conflict is explicitly documented below.

Fresh lifecycle assessment persistence and lifecycle notification delivery to the accountable End User are **not confirmed**.

### 8.0 Inventory Report Generation

| Subfunction / responsible role | Input | Process | Output | Source → destination | Evidence |
|---|---|---|---|---|---|
| **8.1 Select Report and Filters** / P | RPCPPE/RPCSP, year, classification, fund, search | Select report mode and retrieval criteria | Selected report criteria | Reference/asset filter options → — | REPORT: `index`; `Reports.jsx`, `RpcspReport.jsx` |
| **8.2 Compile Asset and Count Information** / P | Report criteria | Join assets with latest non-null-asset count for selected year; calculate count/shortage values | Report dataset | `asset`, `inventory_count`, `article`, `classification`, `condition_rate`, `office`, `department`, `issuance`, `accountability_document`, `user`, `disposal` → — | REPORT: `physicalCountPpeReport` |
| **8.3 Generate RPCPPE** / P | PPE dataset and report fields | Format and render PPE physical-count report | RPCPPE display, print, PDF | Compiled dataset → document output | REPORT: mode `physical_count_ppe`; `Reports.jsx`, `reportPdf.js` |
| **8.4 Generate RPCSP** / P | Semi-expendable dataset and report fields | Format and render semi-expendable physical-count report | RPCSP display, print, PDF | Compiled dataset → document output | REPORT: mode `physical_count_rpcsp`; `RpcspReport.jsx`, `rpcspReport.js`, `reportPdf.js` |

No RPCPPE/RPCSP database destination was found. Browser-saved report fields are not an Inventory Reports table.

## SECTION 4 – ROLE-TO-MODULE MATRIX

This matrix uses only the six approved roles. It describes actual access, including deviations.

**R = read; W = write; RW = both.**

| Approved role | Module access and permitted functions evidenced in code |
|---|---|
| **Admin** | **1 RW:** accounts, role/user permissions, settings, reference data. **1 R:** recent audit entries. Backend `roleCan` does not make Admin an unrestricted asset/accountability manager. |
| **Clerk-Inventory** | **2 R:** asset details through count interfaces. **3 RW:** start/manage assigned counts, scan, record observations and discrepancies; **3 R:** results. **8 R/generate:** reports are permitted in both backend and navigation, exceeding the stated primary Property Custodian report role. |
| **Property Custodian** | **2 RW:** asset and accountability recording; QR tags. **3 R/W:** review count discrepancies and verification remarks. **4 RW:** returns and actual transfers. **6 RW:** assignment management; inspection write paths also accept the inspection manager, exceeding Inspector-only findings entry. **7 R/execute:** lifecycle display and narrative request. **8 R/generate:** inventory reports; separate unserviceable reports can be saved. **5 deviation:** maintenance-log visibility, notification receipt, and repair-assessment initiation exist. |
| **End User** | **1 RW, own profile only:** profile/password changes. **2 R:** own accountability. **4 W/R:** submit transfer/return requests and view status. **5 W/R:** submit maintenance requests and retrieve applicable history/status. In-system request/assignment notifications are displayed. Event 7 lifecycle-alert delivery is not confirmed. |
| **Technician** | **2 R:** asset details needed for work. **5 RW:** view eligible/assigned work, schedule own permitted work, claim/start work, record outcome/cost/follow-up. Ordinary Technician cannot decline maintenance through `updateMaintenanceStatus`; that action is reserved for Head Technician in code. |
| **Inspector** | **2 R:** inspection asset context. **3 R/W deviation:** inventory findings review and verification. **6 RW:** assigned inspections, QR lookup, findings/history. Additional unserviceable-property review interfaces exist. |

Evidence: AUTH/base `Controller::roleCan`; `access.js`; COUNT authorization helpers; ALERT maintenance guards; INSPECT `ownedAssignment`; REPORT `index`.

Two qualifications matter:

1. `InspectionsController::ownedAssignment` returns an assignment to the Property Custodian without requiring it to be assigned to that user. The `start`, `scan`, and `submit` paths use this helper. The Inspector-only boundary is therefore not fully enforced.
2. `EndUsersController::store` checks `users.manage`. Because Head Technician roles possess that capability, the message “Only Admin” is narrower than the actual capability check.

**Unapproved access outside this matrix:** Head Technician - IT, Head Technician - Non-IT, and helper-token scanning. Helpers must not be renamed “Inventory Committee” in the thesis without resolving the workflow conflict.

## SECTION 5 – MODULE-TO-DATABASE-TABLE MATRIX

### 5.1 Reading the database evidence

The following uses actual live table names.

- **No business Eloquent model was found for these tables.** Controllers/services query them directly.
- `FK` means the live database enforces the relationship.
- `L` means code uses a logical relationship, but the inspected database does not enforce it as a foreign key.
- Access describes the confirmed relevant functions, not blanket table access for every role.
- Procurement and additional disposal structures are identified without creating new HIPO modules.

### 5.2 Module 1.0 and shared reference tables

| Table / primary key | Purpose and module access | Key relationships |
|---|---|---|
| `user` / `user_id` | Accounts; 1 RW; identity references across modules | FK: `user_type_id`, `status_id`, `office_id`, `department_id` |
| `user_type` / `user_type_id` | Role lookup; 1 R and runtime role-creation helpers | Referenced by `user` |
| `user_feature_permission` / (`user_id`, `page`) | Individual page restrictions; 1 RW | L: `user_id → user` |
| `user_type_feature_permission` / (`user_type_id`, `page`) | Role page restrictions; 1 RW | L: `user_type_id → user_type` |
| `scanner_api_token` / `token_hash` | Bearer authentication; 1 RW | L: `user_id → user` |
| `system_settings` / `setting_key` | Configuration; 1 RW, 7 R | Key/value store |
| `audit_trail` / `audit_trail_id` | Audit display in 1 R; selected other workflows W | FK: `user_id → user` |
| `department` / `department_id` | Organization reference; 1 RW; 2/3/8 R | FK: `department_head → user` |
| `office` / `office_id` | Assignment/count scope reference; 1 RW; 2/3/6/7/8 R | FK: `department_id → department`, `head_of_office → user` |
| `location` / `location_id` | Physical location reference; 1 RW; 2/3/6 R | FK: `office_id → office` |
| `classification` / `classification_id` | Asset classification/useful-life reference; 1 RW; 2/5/7/8 R | Referenced by `article`, `asset`, `asset_batch` |
| `article` / `article_id` | Article master; 1 RW; asset/count/inspection/report reads | FK: `classification_id → classification` |
| `fund_source` / `fund_source_id` | Fund reference; 1 RW; 2 R | `fund_code` unique; asset linkage uses text code, not FK |
| `unit_of_measure` / `unit_of_measure_id` | Unit reference; 1 RW; 2 R | Asset/batch unit IDs are logical links without FK |
| `supplier` / `supplier_id` | Supporting supplier reference; 1 RW; 2 R | Referenced by `asset`, `delivery` |
| `status` / `status_id` | Shared status lookup; workflow R | Referenced by user/asset/issuance; inconsistent context-specific use noted below |
| `condition_rate` / `condition_rate_id` | Condition lookup; multiple modules R | FK references from asset/count/issuance; inspection condition is logical |
| `transaction_type` / `transaction_type_id` | Issuance/transfer transaction lookup; 2/4 R | FK from `issuance.transaction_type_id` |

Evidence: USER, REF, AUTH and DB. Reference-data updates can also synchronize dependent asset/batch values; they are not acquisition processing.

### 5.3 Module 2.0

| Table / primary key | Purpose / access | Key relationships |
|---|---|---|
| `asset` / `asset_id` | Registered asset master; 2 RW; other approved modules read/use it | FK to article, classification, location, office, status, supplier, batch, condition |
| `asset_batch` / `asset_batch_id` | Groups registered units; 2 RW | FK: `delivery_id → delivery`, article and classification |
| `asset_component` / `asset_component_id` | Components of an asset; 2 RW | FK: `asset_id → asset` |
| `delivery` / `delivery_id` | Supporting acquisition/delivery reference used during batch registration; 2 RW | FK: `supplier_id → supplier`; referenced by `asset_batch` |
| `accountability_document` / `accountability_document_id` | ICS/PAR header and accountable parties; 2/4 RW; 8 R | FK: `issued_to_user_id`, `issued_by_user_id → user` |
| `issuance` / `issuance_id` | Asset accountability episodes; 2/4 RW; 5/6/8 R | FK: asset, accountability document, transaction type, status, issued/returned condition |
| `issuance_form_snapshots` / `accountability_document_id` | Saved form payload; 2/4 RW | L: key → `accountability_document`; no FK |

Evidence: ASSET, ISSUE, DB.

`delivery` is not automatically proof of an active acceptance workflow. The current registration handler uses it to record/reuse supporting references and creates assets directly as `Registered`.

### 5.4 Module 3.0

| Table / primary key | Purpose / access | Key relationships |
|---|---|---|
| `inventory_count_session` / `inventory_count_session_id` | Inventory period, scope, assigned people and progress; 3 RW | L: actor IDs → `user`; parent ID → same table; status → `status`; scope depends on `scope_type` |
| `inventory_count` / `inventory_count_id` | Individual scans, observations and review results; 3 RW; 6 linked updates; 8 R | FK: session, asset, scanned location, observed condition, scanning user |
| `inventory_year_count` / `inventory_year` | Annual count-to-session mapping; 3 RW | L: `inventory_count_session_id → inventory_count_session`; unique session |
| `inventory_session_clerk` / (`inventory_count_session_id`, `user_id`) | Clerk/session bridge; 3 RW | L: session and user |
| `inventory_user_session_join` / `user_id` | Current joined session per user; 3 RW | L: user and session |
| `inventory_session_helper` / `inventory_session_helper_id` | Helper/device/token identity; extra helper workflow RW | L: session |
| `inventory_helper_invitation` / `id` | Scoped helper invitation and expiry; extra workflow RW | L: session, office, creator, helper |
| `inventory_helper_scope_member` / `inventory_session_helper_id` | Helper-to-invitation membership; extra workflow RW | L: helper and `invitation_id` |
| `inventory_helper_session_scope` / `invitation_id` | Invitation-to-scope mapping and encrypted QR; extra workflow RW | L: invitation and `scope_session_id` |

Additional actual writes: scan discrepancies can create `inspection_assignment` and `notification` records. These are cross-module implementation behavior, not justification for making Inspector a primary Event 3 actor.

**Asset Records and Physical Count Records are separate.**

```text
asset.asset_id
    └── inventory_count.asset_id
          └── inventory_count.inventory_count_session_id
                → inventory_count_session.inventory_count_session_id
```

A registered asset can have count records across sessions. `inventory_count.asset_id` is nullable; the scan handler also deliberately stores duplicate/unregistered scans with a null asset link and retains the scanned QR string.

The database enforces `inventory_count.asset_id → asset.asset_id` with `ON DELETE CASCADE`. Thus deleting an asset can also delete its linked physical-count records.

Evidence: COUNT: `scan`; SESSION schema definitions; DB foreign-key metadata.

### 5.5 Module 4.0

| Table / primary key | Purpose / access | Key relationships |
|---|---|---|
| `asset_return` / `asset_return_id` | Return approval, inspection and receipt state; 4 RW | L: maintenance request, asset, issuance, accountability document, inspection assignment, approving/receiving users |
| `asset_transfer_logs` / `asset_transfer_logs_id` | Transfer history; 4 W/R | FK: `asset_id → asset`; L: `transfer_from`, `transfer_to`, `approved_by → user` |
| `asset_maintenance_log` / `maintenance_log_id` | Also stores return and transfer request types; 4 RW | FK: asset, requester and technician |
| `issuance`, `accountability_document`, `issuance_form_snapshots` | Close/reassign accountability; 4 RW | As above |
| `inspection_assignment`, `inspection_record` | Additional return inspection dependency; 4 R and cross-workflow writes | Relationships detailed under 6.0 |
| `notification`, `audit_trail` | Selected return updates; W | Recipient/actor → user |

Evidence: RETURN, ALERT return actions, ISSUE `transfer`.

### 5.6 Module 5.0

| Table / primary key | Purpose / access | Key relationships |
|---|---|---|
| `asset_maintenance_log` / `maintenance_log_id` | Request, schedule, work, outcome, cost, downtime and follow-up; 5 RW | FK: `asset_id → asset`, `requested_by_user_id → user`, `technician_user_id → user` |
| `asset` | Asset context; R; limited status W | No confirmed maintenance-result write to `condition_rate_id` |
| `issuance`, `accountability_document` | Establish requester accountability; R | Document recipient identifies accountable user |
| `user`, `user_type`, `article`, `classification` | Technician identity and specialization matching; R | Existing relationships above |
| `notification` / `notification_id` | Maintenance stakeholder notification; W | FK: `user_id → user` |

There is **no separate maintenance-request table**. Request and maintenance history share `asset_maintenance_log`, which also holds non-maintenance request types.

Evidence: ALERT maintenance methods and DB.

### 5.7 Module 6.0 and additional disposal implementation

| Table / primary key | Purpose / access | Key relationships |
|---|---|---|
| `inspection_assignment` / `inspection_assignment_id` | Assigned inspection and progress; 6 RW | L: asset, assigned/assigning users, count record; retained delivery/supplier references |
| `inspection_record` / `inspection_id` | Inspection observations, flags, findings and remarks; 6 RW | L: asset, assignment, inspector, observed condition |
| `asset`, accountability/reference tables | Existing asset context; R; selected inspection/return paths W | Existing relationships above |
| `inventory_count` | Linked verification results; actual 6 R/W | Assignment's `inventory_count_id` is logical |
| `asset_return` | Return inspection progression; actual 6 RW | Logical assignment link |
| `disposal_case` / `disposal_case_id` | Additional disposal-review workflow; RW | L: asset, actor IDs, disposal; `source_reference_id` depends on `source` |
| `disposal` / `disposal_id` | Completed disposal details; additional workflow RW, report R | Logical asset/type/count/finalizer links; no live FKs |
| `disposal_type` / `disposal_type_id` | Disposal method reference; additional workflow RW | Logical link from `disposal` |
| `notification`, `audit_trail` | Inspection updates; W | Recipient/actor → user |

The disposal tables are **actual implementation**, but the supplied eight-event workflow does not authorize a separate disposal processing branch. Their final thesis placement needs resolution.

Evidence: INSPECT; COUNT disposal actions; [DisposalWorkflow.php](../backend-laravel/app/Services/DisposalWorkflow.php); DB.

### 5.8 Module 7.0

| Table / primary key | Purpose / access | Key relationships |
|---|---|---|
| `replacement_rule_latest` / `asset_id` | Actual live lifecycle snapshot; 7 R | FK: `asset_id → asset` |
| `asset` | Asset context; 7 R | Existing asset relationships |
| `asset_maintenance_log` | Latest maintenance date; 7 R | Asset link |
| `system_settings` | Risk/display settings; 7 R | Key/value settings |
| `article`, `classification`, `office` | Display/reference context; 7 R | Asset references |
| `notification` | Intended logical notification store; lifecycle-specific active W/R path **not confirmed** | FK: recipient → user |

`asset_lifecycle_snapshot` is the preferred table name in code and a rename migration, but **it is absent from the inspected database**. Runtime code falls back to `replacement_rule_latest`.

The live snapshot contains physical-count-derived fields. That is a prohibited input dependency in the current implementation, **not an approved Event 7-to-Physical Count Records connection**.

### 5.9 Module 8.0

| Table / primary key | Purpose / access | Key relationships |
|---|---|---|
| `asset` | Registered property information; R | Asset reference relationships |
| `inventory_count` | Selected-year physical count; R | FK: asset and session |
| `article`, `classification`, `condition_rate` | Report description/classification/condition; R | Asset/count references |
| `office`, `department` | Accountable organizational information; R | Office → department |
| `issuance`, `accountability_document`, `user` | Accountability at report cutoff; R | Issuance → document → recipient |
| `disposal` | Exclude assets disposed on/before cutoff; R | Logical asset link |
| `unserviceable_reports` / `id` | Persisted additional IIRUP/IIRUSP reports; RW through separate route | L: `created_by → user`; asset/source details reside in JSON snapshot |

**RPCPPE/RPCSP generation does not use `unserviceable_reports` as its storage.** The existence of that table does not establish a general Inventory Reports data store.

Evidence: REPORT; [UnserviceableReportsController](../backend-laravel/app/Http/Controllers/Api/UnserviceableReportsController.php).

## SECTION 6 – APPROVED WORKFLOW VS ACTUAL IMPLEMENTATION

| Approved module/requirement | Actual implementation | Status | Evidence | Recommended action |
|---|---|---|---|---|
| Exactly six roles | Eight live role records, with working Head Technician permissions and navigation | **EXTRA/OUT-OF-SCOPE** | DB; USER; `access.js`; ALERT | Reconcile code and approved six-role design before finalizing actors. Do not add the two roles to HIPO. |
| Event 1 account creation/update and permissions | Implemented with validation and stored role/page restrictions | **ALIGNED** | USER, AUTH | Retain the confirmed account/access functions. |
| Event 1 credentials to authorized users | Credentials returned to account manager; direct recipient delivery not confirmed | **PARTIALLY ALIGNED** | `UsersController::create`, `resetPassword` | State whether Admin distributes credentials outside the application. |
| Event 1 audit entry for account/system change | Recent audit display exists; inspected account/settings mutations do not write audit entries | **PARTIALLY ALIGNED** | USER; audit-write search; DB has no triggers | Keep audit recording as an unresolved requirement, separate from audit viewing. |
| Event 1 complete audit retrieval | Audit page receives latest ten entries | **PARTIALLY ALIGNED** | `recentActivity` uses `LIMIT 10`; `AuditLogs.jsx` | Describe the present limitation; do not claim complete searchable audit history. |
| Event 2 registers existing accepted assets | Save/batch paths create `Registered` assets directly | **ALIGNED** | ASSET: `save`, `receiveBatch` | Use “Register Assets,” not delivery acceptance. |
| Acquisition references only | Supplier/PO/invoice/delivery references remain in registration | **ALIGNED** for current reference use | ASSET | Keep them as supporting information. |
| Event 2 accountability visibility | Custodian and own End User views exist; Clerk gets inventory asset data, not a full accountability-management interface | **PARTIALLY ALIGNED** | ISSUE `index`; SESSION | Clarify which accountability information Clerk must receive. |
| Separate asset/count stores | `asset` and `inventory_count` are separate tables with an FK | **ALIGNED** | DB; COUNT | Draw separate logical stores in the later DFD/schema work. |
| Clerk records committee-verified count | Clerk scanning exists, but helpers can write count records directly; no required committee-verification gate found | **PARTIALLY ALIGNED** | HELPER; COUNT `scan` | Resolve helper writes and the meaning of “verified” before diagramming. |
| Property Custodian discrepancy verification | Custodian can review, but Inspector also reviews and may be assigned automatically | **PARTIALLY ALIGNED** | COUNT review guards and automatic assignment | Preserve approved Property Custodian responsibility; document actual Inspector extension. |
| Record Not Found/Unlocated | No corresponding persistent action found; session completion requires every target asset to be scanned | **NOT IMPLEMENTED** | `InventoryCoverage::assertComplete`; SESSION `close` | Resolve missing-asset recording and count completion together. |
| Send asset count/discrepancies to Custodian | Shared review/count retrieval exists; explicit count-submission/acknowledgment transaction not confirmed | **PARTIALLY ALIGNED** | SESSION monitor; COUNT review; `App.jsx` | Decide whether permitted retrieval/display satisfies “send.” |
| Event 4 thesis-level return processing | Return requires inspection before approval, then separate physical receipt before accountability ends | **PARTIALLY ALIGNED** | RETURN; ALERT return actions; receipt UI | Explicitly reconcile manuscript and implementation. |
| Event 4 End User transfer request through Custodian to completion | Request is stored in maintenance log; proposed recipient is text in `remarks`; actual transfer is a separate issuance action without request linkage | **PARTIALLY ALIGNED** | REQUEST submission; ISSUE `transfer` | Resolve request-to-transfer association and status completion. |
| Event 5 direct Technician workflow | Ordinary Technician can view eligible work, claim/schedule/start it, and document completion | **ALIGNED** for this portion | ALERT maintenance methods | Retain direct Technician functions. |
| No Head Technician workflow | Coordination and decline actions still depend on Head Technician logic | **EXTRA/OUT-OF-SCOPE** | ALERT: scheduling/status guards | Reconcile these actions with the six-role requirement. |
| Property Custodian excluded from maintenance | Custodian can read maintenance logs, receives maintenance notifications, and can trigger repair assessment through disposal rejection | **EXTRA/OUT-OF-SCOPE** | ALERT `getMaintenanceLogs`, `notifyMaintenanceStakeholders`; COUNT; `RepairAssessment::request` | Resolve these dependencies; do not insert Custodian into approved Event 5. |
| Technician updates resulting asset condition | Completion saves work/outcome/follow-up; does not update `asset.condition_rate_id` | **NOT IMPLEMENTED** | ALERT `resolveMaintenanceLog`; maintenance form | Retain the condition-update requirement as a gap. |
| Follow-up maintenance information | Date is validated and stored | **ALIGNED** | ALERT `resolveMaintenanceLog` | Include recording follow-up; do not claim automatic future work creation. |
| Inspector verifies existing assets | Existing-asset QR lookup, verification flags, observations and findings exist | **ALIGNED** for core function | INSPECT | Retain post-acquisition verification functions. |
| Inspector-only findings responsibility | Custodian manager can pass `ownedAssignment` and reach submission | **PARTIALLY ALIGNED** | INSPECT `ownedAssignment`, `submit` | Resolve backend writer permissions. |
| No acquisition inspection/IAR/PO workflow | PO/IAR controllers/services/pages remain, but no API routes or main application imports expose them; registration inspection submission has a scope-rejection guard | **EXTRA/OUT-OF-SCOPE** retained implementation | API routes; PO/IAR controllers; INSPECT `submit` | Keep excluded from HIPO; account for retained files/tables in schema reconciliation. |
| Event 7 excludes physical-count information | Snapshot query, risk normalization and narrative context use last count, missing-count and mismatch flags | **EXTRA/OUT-OF-SCOPE** | ALERT `getRiskAssets`, `isMissingCountDue`, narrative input | Resolve prohibited dependency; do not draw it into approved Event 7. |
| Event 7 fresh rule-based assessment and storage | Laravel reads existing snapshots and normalizes display risk; active refresh/persistence path not found | **PARTIALLY ALIGNED** | ALERT; console routes; DB routine/event/trigger metadata | Identify or complete the authorized assessment-generation path before claiming it. |
| Lifecycle data current | Eleven live snapshots; latest timestamp **2026-04-07 14:22:17** | **PARTIALLY ALIGNED** | Direct snapshot aggregate query | Verify assessment freshness and data source. |
| AI supplementary, not decision-making | Narrative path produces supplementary text; no asset decision write found | **ALIGNED** structurally | ALERT provider/prompt methods | Retain AI as optional explanatory assistance. |
| Manuscript references Phi-4 | Code supports both providers, defaults to OpenAI; local selection/key combination does not enable working generation | **PARTIALLY ALIGNED** | `services.php`; local configuration; ALERT | Establish intended provider and document the actual configuration. |
| Notify Custodian and accountable End User of lifecycle review need | Custodian risk-derived UI alerts exist; End User notification branch derives requests/assignments, not lifecycle alerts | **PARTIALLY ALIGNED** | `App.jsx`: notification branches | Preserve both recipients as requirements; record End User delivery gap. |
| In-system notifications included; text messaging excluded | Notification interfaces exist; no messaging route in current API; legacy messaging file remains | **ALIGNED** for active route scope | API routes; `App.jsx`; `api_legacy_backup/messages.php` | Keep notifications; do not add a messaging module. |
| RPCPPE and RPCSP required | Both have backend report modes and frontend display/print/PDF paths | **ALIGNED** | REPORT | Include both in HIPO. RPCSP is not an implementation gap here. |
| Check report completeness | Report code substitutes defaults and calculates shortages; no comprehensive completeness gate before generation found | **PARTIALLY ALIGNED** | `physicalCountPpeReport`; RPCSP export controls | Define and verify required completeness checks. |
| Physical-count report uses verified count information | Selects latest count by asset/year, without requiring completed session or confirmed review status | **PARTIALLY ALIGNED** | REPORT latest-count SQL | Resolve which records qualify for official reporting. |
| Report role is Property Custodian | Clerk also has report generation permission | **PARTIALLY ALIGNED** | REPORT guard; `Controller::roleCan`; navigation | Clarify whether Clerk reporting is permitted. |
| No invented Inventory Reports store | RPCPPE/RPCSP are generated without such a table; additional unserviceable reports are persisted separately | **ALIGNED** for RPCPPE/RPCSP | REPORT; unserviceable controller | Keep the distinction in thesis diagrams. |
| Approved workflow does not specify disposal finalization/report branches | Active disposal decisions, finalization, IIRUP/IIRUSP reports exist | **EXTRA/OUT-OF-SCOPE** relative to supplied events | COUNT disposal methods; unserviceable controller | Resolve placement/authorization without adding a ninth module. |

### Report calculation limitations

`physicalCountPpeReport` currently:

- Uses a value threshold of **50,000** to separate PPE and semi-expendable property.
- Treats each registered asset row as one property-card unit.
- Counts the asset as physically present when a qualifying selected-year scan exists.
- Produces shortage quantity/value when no such scan exists.
- Leaves overage quantity/value null.
- Does not require discrepancy approval or session completion.

These are implementation facts, not confirmation that every reporting rule has been institutionally approved.

## SECTION 7 – FINAL HIPO CONTENT RECOMMENDATION

Use the following as the **code-supported draft**. Resolve the Section 6 gaps before presenting it as the final complete implementation.

Do not add missing requirements as though already implemented. Keep them in the discrepancy/action list until resolved.

```text
0.0 Physical Count of Property and Equipment Inventory Management System of BISU

1.0 User Account and System Management
    1.1 Authenticate Users
    1.2 Maintain User Accounts
    1.3 Assign Access Permissions
    1.4 Provide Account Credentials
    1.5 Maintain Settings and Reference Data
    1.6 View Audit Entries

2.0 Asset and Accountability Recording
    2.1 Register and Update Assets
    2.2 Generate Property QR Tags
    2.3 Record Asset Accountability
    2.4 Retrieve Asset and Accountability Records

3.0 Physical Count and Discrepancy Handling
    3.1 Start Physical Count
    3.2 Retrieve Assets and Previous Counts
    3.3 Scan and Record Physical Count
    3.4 Review Discrepancies
    3.5 Display Count Results

4.0 Asset Transfer and Return Processing
    4.1 Submit Transfer or Return Request
    4.2 Review Return Request
    4.3 Record Asset Transfer
    4.4 Display Request Status

5.0 Maintenance and Repair Processing
    5.1 Submit Maintenance Request
    5.2 Retrieve Asset and Maintenance History
    5.3 Schedule and Start Maintenance
    5.4 Record Work and Follow-Up
    5.5 Display Maintenance Status

6.0 Asset Inspection and Verification
    6.1 Retrieve Asset and Inspection History
    6.2 Verify Asset Details
    6.3 Record Inspection Findings

7.0 Lifecycle Monitoring and Notification
    7.1 Retrieve Lifecycle and Maintenance Information
    7.2 Display Lifecycle Assessment
    7.3 Generate Supplementary Assessment Narrative
    7.4 Display Lifecycle Alerts

8.0 Inventory Report Generation
    8.1 Select Report and Filters
    8.2 Compile Asset and Count Information
    8.3 Generate RPCPPE
    8.4 Generate RPCSP
```

Do not interpret this draft as removing the approved requirements for audit recording, Not Found/Unlocated recording, asset-condition updates, fresh lifecycle assessment, or End User lifecycle notifications.

## SECTION 8 – DATABASE SCHEMA PRE-CHECK

### 8.1 Complete live-table inventory

The grouping below accounts for **all 54 observed tables**. Placement identifies the nearest logical responsibility; it does not approve extra workflows.

| Group | Tables |
|---|---|
| **1.0 Accounts/system — 7** | `user`, `user_type`, `user_feature_permission`, `user_type_feature_permission`, `scanner_api_token`, `system_settings`, `audit_trail` |
| **Shared references, maintained mainly under 1.0 — 11** | `department`, `office`, `location`, `classification`, `article`, `fund_source`, `unit_of_measure`, `supplier`, `status`, `condition_rate`, `transaction_type` |
| **2.0 Assets/accountability — 7** | `asset`, `asset_batch`, `asset_component`, `delivery`, `accountability_document`, `issuance`, `issuance_form_snapshots` |
| **3.0 Physical count, including extra helper access — 9** | `inventory_count`, `inventory_count_session`, `inventory_year_count`, `inventory_session_clerk`, `inventory_user_session_join`, `inventory_session_helper`, `inventory_helper_invitation`, `inventory_helper_scope_member`, `inventory_helper_session_scope` |
| **4.0 Transfer/return — 2** | `asset_return`, `asset_transfer_logs`; also shares `asset_maintenance_log` and accountability tables |
| **5.0 Maintenance — 1** | `asset_maintenance_log` |
| **6.0 Inspection — 2** | `inspection_assignment`, `inspection_record` |
| **Additional disposal implementation nearest inspection/return — 3** | `disposal_case`, `disposal`, `disposal_type` |
| **7.0 Lifecycle/notifications — 2** | `replacement_rule_latest`, `notification` |
| **8.0 Additional persisted reports — 1** | `unserviceable_reports`; RPCPPE/RPCSP use shared source tables |
| **Retained out-of-scope procurement/IAR structures — 9** | `purchase_order`, `purchase_order_line`, `purchase_delivery`, `purchase_delivery_unit`, `purchase_order_source`, `purchase_order_expected_asset`, `iar_report`, `iar_report_asset`, `iar_inspection_confirmation` |

### 8.2 Retained procurement/IAR tables

These tables are physically present even though the current API does not expose the corresponding workflow.

| Table / primary key | Retained purpose and logical relationships |
|---|---|
| `purchase_order` / `id` | PO header; supplier, office, inspector, creator references |
| `purchase_order_line` / `id` | Expected items/quantities/cost; `purchase_order_id → purchase_order`; article/classification/unit/location references |
| `purchase_delivery` / `delivery_id` | Purchase receipt metadata; delivery and PO references |
| `purchase_delivery_unit` / `id` | Delivered-unit outcome/findings; delivery, PO line, asset, condition, IAR references |
| `purchase_order_source` / `delivery_id` | Delivery-to-PO bridge |
| `purchase_order_expected_asset` / `asset_id` | Asset-to-expected-PO-line bridge, optional accepted unit |
| `iar_report` / `id` | Acceptance report and JSON snapshot; delivery/creator references |
| `iar_report_asset` / `asset_id` | Asset-to-IAR bridge |
| `iar_inspection_confirmation` / `inspection_id` | Inspection acceptance confirmation; inspection and confirming-user references |

**No live foreign-key constraints were found on these nine tables.**

Evidence: the September 13 [PO migration](../backend-laravel/database/migrations/2026_09_13_000003_create_purchase_order_workflow.php), [expected-purchase link migration](../backend-laravel/database/migrations/2026_09_13_000004_link_expected_purchase_records.php), [IAR migration](../backend-laravel/database/migrations/2026_09_13_000002_create_iar_reports.php), [PurchaseOrdersController](../backend-laravel/app/Http/Controllers/Api/PurchaseOrdersController.php), [IarReportsController](../backend-laravel/app/Http/Controllers/Api/IarReportsController.php), related services, and live metadata.

These tables must be flagged in the schema review. They must not become a Procurement or Purchase Order HIPO branch.

### 8.3 Bridge and shared tables

Important structures to preserve as distinct records:

| Structure | Interpretation |
|---|---|
| `issuance` | Links an asset to an accountability document for a particular issuance episode |
| `accountability_document` | Document header and accountable parties; not interchangeable with issuance |
| `inventory_count` | Observation record connecting a session and, when identifiable, an asset |
| `inventory_session_clerk` | Clerk/session bridge |
| `inventory_user_session_join` | Current participation state, not count history |
| Helper membership/scope tables | Extra token-access structures, not approved Committee accounts |
| `asset_return` | Return state layered over a request and original issuance |
| `inspection_assignment` versus `inspection_record` | Assigned task versus submitted findings |
| `issuance_form_snapshots` | Captured form representation, not a second independent issuance |
| `user_*_feature_permission` | Subject/page access matrices |
| `asset_maintenance_log` | Shared request/work table used across Events 4 and 5 |
| `notification`, `audit_trail` | Cross-module records with different purposes |

### 8.4 Orphaned or unreferenced structures

Three different questions must be kept separate.

**Unreferenced by active routed business workflows:**

- PO/IAR tables are referenced by retained controllers/services but not exposed by the current route/application wiring.
- `replacement_rule_latest` is actively read, but its active Laravel writer was not found.
- `notification` has active writers, but the inspected main notification interface does not read those stored rows.

**Actual row-level orphans:**

Read-only checks found zero unmatched non-null references for these sampled relationships:

- Return → asset and maintenance request.
- Inspection record → asset and assignment.
- Session clerk → user.
- Count → helper.
- Asset → unit of measure.
- Transfer source/destination → user.

This was a targeted pre-check, **not an exhaustive orphan audit of all logical links**.

**Migration/model structures absent from the live database:**

- `users`
- `password_reset_tokens`
- `sessions`
- `cache`
- `cache_locks`
- `jobs`
- `job_batches`
- `failed_jobs`
- `asset_lifecycle_snapshot`
- `migrations`

Laravel starter migrations define several of these tables, but local sessions/cache use files and the queue is synchronous. Their absence is not evidence that they belong in the thesis business schema.

The absent migration registry means the applied migration history cannot be reliably reconstructed from that table.

### 8.5 Duplicated-purpose and overlapping structures

| Potential overlap | Assessment |
|---|---|
| `user` versus model/default `users` | Real architecture mismatch: business authentication uses `user`; starter model/migrations describe `users` |
| `replacement_rule_latest` versus `asset_lifecycle_snapshot` | Old/preferred naming split; only the old name exists live |
| Maintenance requests versus maintenance history | Combined in one table rather than duplicated tables |
| Return fields in `issuance`, return-type maintenance logs, and `asset_return` | Overlapping return representations requiring authoritative-state clarification |
| `inspection_assignment` versus `inspection_record` | Legitimately separate task/result records |
| `delivery` versus `purchase_delivery` | Base delivery reference versus retained purchase-workflow extension; not automatically duplicates |
| `notification` rows versus frontend-derived notifications | Two notification representations with different persistence/read-state behavior |
| `asset.fund_source` / `unit_of_measure` text versus master tables and unit IDs | Denormalized values coexist with lookup records |
| `asset.classification_id` and `article.classification_id` | Two classification paths that require consistency |
| Asset/batch copies of value, description, unit and fund | Batch defaults and per-asset values; historical meaning should be documented |
| `issuance_form_snapshots`, `unserviceable_reports.snapshot`, `iar_report.snapshot` | Different document snapshots; do not merge them conceptually into a generic report store |

### 8.6 FK and status inconsistencies

1. **Many important links are indexed or named like FKs but are not constrained.** This includes return, inspection, helper, permission, disposal, and retained PO/IAR relationships.

2. **Signedness/type mismatches obstruct straightforward FK definitions.** Examples:
   - `asset_return.asset_id` is unsigned while `asset.asset_id` is signed.
   - `asset_return.maintenance_log_id` is unsigned while the maintenance PK is signed.
   - `inspection_assignment.inventory_count_id` is unsigned while the count PK is signed.
   - `issuance_form_snapshots.accountability_document_id` is unsigned bigint while the document PK is signed int.
   - `inventory_count_session.parent_inventory_session_id` is unsigned bigint while the session PK is signed int.

3. **Status IDs have conflicting meanings across code and the shared lookup.**
   - Live `status_id = 3` is **Under Inspection**, while issuance return/transfer code uses `3` for closed/returned issuance.
   - Live `status_id = 12` is **Cancelled**, while session creation uses `12` as the initial/planned state.
   - Live `status_id = 16` is **Active**, while inventory code also uses it for paused sessions.

   Evidence: DB status query; ISSUE `transfer`; RETURN receipt processing; SESSION `create`, `pause`, `close`.

4. **Reviewer fields in physical counts lack enforced user relationships.** `discrepancy_verified_by_user_id`, `condition_verified_by_user_id`, and `disposal_verified_by_user_id` are logical references.

5. **Inspection observation relationships lack FKs.** In particular, `inspection_record.observed_condition_rate_id` and inspector/assignment IDs are not enforced.

6. **Nullable count asset references are intentional, but complicate interpretation.** Duplicate and unidentified scans use null `asset_id`. They must not be mistaken for missing registered assets.

7. **Historical count deletion is possible through cascade.** Asset deletion cascades to linked count records. The researchers should resolve whether this matches thesis retention expectations.

8. **Polymorphic references cannot be described as a single ordinary FK.** Examples include `disposal_case.source_reference_id` and session `scope_id`; their target meaning depends on another field.

### 8.7 Thesis data-dictionary comparison

**NOT CONFIRMED.** The supplied request defines logical stores but does not include the thesis data dictionary. No thesis data-dictionary document was identified among the inspected repository documentation.

Therefore:

- “Code tables missing from the thesis dictionary” cannot yet be determined.
- “Thesis dictionary tables missing from code” cannot yet be determined.
- The 54-table inventory above is the actual-code/database side of that future comparison.
- Logical stores such as “Asset Records” must first be mapped to actual tables rather than treated as literal table names.
- “All Users” is an external-entity grouping, not a table.
- “Inventory Reports” must not be invented as a persisted store for RPCPPE/RPCSP.

### 8.8 Procurement/out-of-scope fields

Distinguish permitted reference data from retained workflow structures:

- **Potentially permitted references:** `asset.po_number`, `asset.invoice_number`, `asset.supplier_id`, and delivery reference information used for already accepted assets.
- **Retained acquisition-workflow fields requiring review:** registration-inspection assignment/status fields; inspection `delivery_id`, `supplier_id`, `po_number`, and acquisition-related scope handling.
- **Clearly procurement/IAR-specific retained structures:** the nine tables listed in Section 8.2.
- **Additional scope to reconcile:** disposal decisions/finalization and persisted unserviceable reports, which are implemented but not described as processing branches in the supplied approved events.

No schema redesign or deletion is recommended as an action already authorized by this review.

## Items the researchers must resolve before drawing the final HIPO.

1. Reconcile the two Head Technician roles and helper scanning with the approved six-role workflow.
2. Define committee verification and persistent Not Found/Unlocated recording, including count completion.
3. Resolve Inspector participation in discrepancy review and Custodian access to inspection submission.
4. Reconcile return inspection, approval, physical receipt, and accountability completion with Event 4.
5. Connect transfer requests to actual transfers and their final request status.
6. Enforce the Event 5 role boundary and implement the required resulting-condition update.
7. Resolve account/settings audit recording and audit-history coverage.
8. Establish fresh lifecycle assessment processing, remove prohibited count-derived inputs, and confirm both notification recipients.
9. Set and document the actual AI provider/configuration.
10. Confirm official report completeness, verified-count eligibility, and Clerk report access; retain both RPCPPE and RPCSP.
11. Resolve retained procurement/IAR and additional disposal structures without adding a top-level module.
12. Supply the thesis data dictionary and reconcile live table names, missing FKs, and conflicting status meanings.
