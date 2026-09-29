# Thesis objectives alignment review — September 27, 2026

**Verdict: substantially aligned with the development objectives, with configuration, audit coverage, and evaluation evidence still requiring attention.** The repository supports all six development sub-objectives. This does not establish that the research objectives have all been completed or that the deployed system has passed institutional acceptance.

Reviewed the current working tree, including existing uncommitted changes, against `Development-of-a-Physical-Count-of-Property-and-Equipment-Inventory-Management-System-of-BISU(ongoing) (4).docx`. The objective references below are top-level Word body paragraph numbers, including blank paragraphs. This review supersedes earlier alignment findings where the manuscript or implementation has changed.

## Objective-to-system mapping

| Thesis objective | Assessment | Current evidence and qualification |
| --- | --- | --- |
| 1. Determine current processes, problems, and requirements (paragraph 200) | Documented; research evidence needs separate verification | Data Gathering describes interviews, observations, and document analysis. Chapter II describes the present process; appendices include an interview guide and interview documentation. Source code cannot establish whether findings were validated by participants. Retain the requirements summary and its links to interview findings and implemented functions. |
| 2a. Centralize asset recording, classification, and updates (202) | Implemented | `AssetsController.php` implements asset registration, updates, classification, identification, office/location assignment, and duplicate serial checks. `Assets.jsx` provides the web interface. Backend asset workflow and accepted-registration tests support covered cases. |
| 2b. QR-assisted counting, identification, committee verification, and discrepancy recording (203) | Implemented; device acceptance remains | Web inventory controls, `InventoryCountsController.php`, `PhysicalVerificationsController.php`, and `PhysicalVerification.php` support these functions. Official findings require the assigned Clerk; helpers cannot record committee verification. Tests exercise separation of scans and official findings, completion gates, reopening, and report scope. Flutter implements QR scanning and an offline queue. A physical camera/QR and offline-to-online device demonstration remains necessary. |
| 2c. Transfers, returns, and post-acquisition inspection (204) | Implemented | `TransferRequestsController.php`, `TransferRequestWorkflow.php`, `IssuanceController.php`, `AssetReturnWorkflow.php`, and inspection handlers implement these workflows. Transfer tests verify that accountability changes at completion rather than approval, plus conflict checks and rollback. Return and inspection tests exercise corresponding workflow cases. |
| 2d. Disposal and unserviceable-property processing/reporting (205) | Implemented; institutional form acceptance remains | `DisposalWorkflow.php`, `AssetDisposalPlan.php`, shared/unserviceable report controllers, and report interfaces support review, disposal processing, and report preparation. Tests cover financial fields, permissions, shared reports, and disposal prerequisites. Generated forms still need review by the responsible campus personnel. |
| 2e. Rule-based lifecycle monitoring with supplementary Gemini explanations (206) | Rule engine implemented; live Gemini verification outstanding | `LifecycleAssessment.php` evaluates useful life, condition, repair history, accountability consistency, and count findings. Refresh middleware, configurable rules, notifications, and a scheduled command exist. `AlertsController.php` implements Gemini requests and response checks; six Gemini tests use mocked HTTP responses. Those tests do not establish live model access or explanation quality. |
| 2f. Role-based notifications, audit records, reports, and accountability documents (207) | Substantially implemented; audit coverage incomplete | Lifecycle and transfer notices, account/settings audits, workflow audits, PAR/ICS handling, physical-count reports, disposal reports, and report snapshots exist. `App.jsx` consumes notification feeds. Direct asset mutation handlers have the audit gap described below. Report access and formatting still need representative user acceptance scenarios. |
| 3. Evaluate perceived usability using SUS (208) | Planned; completed results not established | The manuscript specifies 14 participants: 1 Admin, 1 Clerk-Inventory, 1 Property Custodian, 10 End Users, and 1 Inspector, with a questionnaire in Appendix H. Completed responses, individual scores, the mean, and interpretation were not established by the inspected materials. Automated software tests cannot satisfy this objective. |

Paths without directories in this table refer to `backend-laravel/app/Http/Controllers/Api`, `backend-laravel/app/Services`, or `inventory-frontend/src`, as appropriate.

## Findings to address

1. **Configure the application encryption key before acceptance testing.** The initial backend run produced three `MissingAppKeyException` errors: the example application response and two encrypted helper-invitation cases. All tests passed with a valid temporary process-only key. The application's persistent configuration was not changed. Establish the appropriate persistent key for the intended deployment and verify helper invitations/session behavior there; a passing isolated test does not repair deployment configuration.

2. **Extend or explicitly bound asset audit coverage.** In [AssetsController.php](../backend-laravel/app/Http/Controllers/Api/AssetsController.php), `delete()` directly deletes the record (line 218), and `save()` directly updates/inserts records (lines 312 and 330). No audit write was found in these handlers. The registered lifecycle middleware refreshes assessments rather than recording those changes. This is a gap in the broad transparency/accountability goal, although other audit functions are implemented. Add attributed asset create/update/delete events and verify them, or accurately identify the operations covered by the current audit trail. Database-level triggers were not inspected, so this finding concerns application-level coverage.

3. **Retain live Gemini evidence.** Demonstrate successful generation using the deployed configuration, confirm explanations match computed facts, and record provider-error behavior. The adapter and manuscript name `gemini-3.5-flash-lite`; this review did not contact the provider or independently verify model availability. Do not count a mocked response as a successful live integration test.

4. **Verify unattended lifecycle refresh.** [Console routes](../backend-laravel/routes/console.php) register `lifecycle:refresh` daily at 00:10 in the application timezone. The inspected code also refreshes after relevant mutations and on authorized lifecycle reads. A running host scheduler was not established. Demonstrate an unattended run if automatic time-based monitoring is claimed.

5. **Complete the research evidence.** Retain role-based black-box and security test records, the planned SUS responses/results, and campus review of report outputs. The general objective's intended improvements in accuracy and efficiency are not measured by source inspection or SUS alone; if claiming measured improvement, provide suitable task/error measurements.

## Manuscript alignment

Several issues in the older reviews are already corrected in this manuscript:

- Scope distinguishes automated depreciation/accounting exclusions from entering accounting-supplied deductions and calculating report carrying amounts (232).
- Supplementary maintenance access is described as authorized access (220), and its integration with lifecycle, returns, and disposal is included in testing (275).
- Offline synchronization is accurately tied to the Sync action or scanning-screen initialization (263).
- Evaluation uses future tense, identifies the 14 intended participants, and states one-decimal rounding for functional scores (251, 277, 285).

One useful remaining wording change: the final specific objective mentions only SUS, while the methodology promises functional and security evaluation too. Consider: **“Evaluate the developed system through functional testing, security testing, and perceived usability assessment using the System Usability Scale (SUS).”** This improves traceability between objectives and methodology; the existing wording does not itself invalidate the implemented functions.

## Verification performed

| Check | Result |
| --- | --- |
| Backend `php vendor/bin/phpunit --no-progress` with SQLite in memory | Initial run: 232 tests, 1,060 assertions, 3 missing-key errors. Final run with valid process-only encryption key: **232 tests, 1,081 assertions passed**. An intermediate reviewer-supplied key had an incorrect length and was corrected; that was a test setup error. |
| Frontend `node --test --test-reporter=dot src/*.test.js` | **87 tests passed**. |
| Frontend `npm.cmd run build` | **Passed**, including PWA generation. Nonfatal warnings concern a mixed static/dynamic import and outdated Browserslist data. |
| Flutter existing tests, `test --no-pub --reporter compact` | **11 tests passed** after allowing access to the installed SDK cache. Covers API payloads, queue isolation, selected helper behavior, logout, and basic widgets. |

No application source, manuscript, persistent credentials, or intended production database records were changed. This report is the review deliverable; test/build tools also generated their normal artifacts. No browser end-to-end session, physical mobile-device exercise, live AI call, full security audit, regulatory certification, or participant evaluation was performed. Tests support only their covered cases.
