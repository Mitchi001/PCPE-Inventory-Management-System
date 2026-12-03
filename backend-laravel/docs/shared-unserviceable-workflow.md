# Shared inventory, inspection, and unserviceable reports

Implemented 2026-09-20.

## Existing behavior and corrections

Inventory scans already preserve the clerk's observed condition and create an assigned inspection for a condition mismatch or a Poor/Unserviceable observation when an inspector is available. The inspector completes that assignment in My Inspections. The clerk's observation is never overwritten by the inspector.

Verified inventory inspections now update the asset's confirmed condition and operational status:

- New, Good, Fair: serviceable, In Stock or Issued according to active accountability.
- Poor: Maintenance hold and a Repair Assessment request, without a disposal recommendation.
- Unserviceable: Maintenance hold pending a separate custodian disposal decision; the inventory source becomes inspector_reviewed.

An active issuance stays active until the existing physical return/receipt process closes it. Lost, condemned, disposed, transferred through an open request, and superseded inventory observations cannot be restored by this inventory inspection path. Verification of identity, location, and condition is required before changing the asset. Existing lifecycle middleware refreshes lifecycle assessments after successful inspection updates. There is no historical backfill.

The separate condition-discrepancy review confirms or rejects a scan finding; a completed physical inspection is required to update condition and attach shared-report findings.

## Screens and workflow

- Clerk: Reports ? Shared Unserviceable Property Report. Prepare the inventory section from the latest Poor/Unserviceable scans made by that clerk. Choose PPE or semi-expendable, fill header and verified financial inputs, save a draft, then submit.
- Inspector: My Inspections or Inspection History ? Shared Unserviceable Reports — Inspection and Disposal. Finish the linked physical inspection, then attach its verified findings and optional appraisal. Only assigned inspectors can attach their own item findings. A report with several inspectors remains submitted until every item's findings are attached.
- Custodian: Reports ? Shared Unserviceable Property Report, or Unserviceable Property ? Shared reports from inventory clerks. Review the whole report, return it for correction, enter printed signatory names, finalize its snapshot, and print the complete form.

Report states: draft ? submitted ? inspected ? finalized ? completed. Inspector/custodian review can return a report to the clerk before finalization. A returned report can be edited and resubmitted. Only confirmed unserviceable items can appear in a finalized report; remove serviceable/repairable items after returning the draft for correction. Every save or transition stores a separate immutable version with actor and timestamp. Older versions can be reopened. Concurrent edits require reloading the current version.

Finalized means the report snapshot is locked, not that disposal is authorized. The existing custodian disposal decision and actual disposal recording remain separate. A completed report version can be created only after actual disposal records exist for every item and their assets are Disposed. The earlier finalized version remains available. Custodian records optional OR/sales details in the completed version. Printed signatory names are not electronic signatures or approvals.

PPE prints Appendix 74; semi-expendable prints Annex A.10 without accumulated depreciation. Blank financial inputs remain blank. The older custodian report snapshots remain available separately.

## Database installation

Migration: `2026_09_20_000001_create_shared_unserviceable_reports.php` adds only `shared_unserviceable_reports` and `shared_unserviceable_report_versions`.

The normal targeted migration was attempted locally. MySQL's existing migrations-table tablespace conflict (1813) still prevents use of Laravel's migration ledger. The new migration's idempotent `up()` was executed directly through the bootstrapped application; both tables were verified. This installation is not recorded in the ledger. Once that existing issue is repaired, the normal targeted migration safely registers the migration. No asset records or existing report snapshots were modified during installation.

## Validation

`SharedUnserviceableReportTest` uses an isolated in-memory SQLite database. It checks role and assignment scopes, actual-inspection requirements, repair versus disposal, preservation of clerk observations and accountability, optimistic version checks, historical snapshots, correction/resubmission, and actual-disposal completion guards. Report-rendering tests verify the two template column layouts and escaped text.

Device/camera operation and interactive browser use are not automated by these tests.

Validation result: all 166 backend tests passed (778 assertions) using a temporary process-only test encryption key; both report-rendering tests, targeted frontend ESLint checks, and the production frontend build passed. The build retains existing advisory warnings about mixed imports and older Browserslist data.

## Report location and asset disposal actions

Printable Appendix 74 and Annex A.10 forms are now in **Reports ? Unserviceable Property Reports**, together with shared reports and the saved snapshot generator. Unserviceable Property contains asset actions and links to the report snapshot supporting each approved method.

Custodian approval now requires a saved report containing the exact asset/source item and an approved method: Sale, Transfer, Destruction, or Others. Shared reports must be finalized; standalone custodian reports can be generated from inspector-reviewed assets before approval. Transfer requires a receiving external entity; Others requires a description. Internal accountability transfers continue through the existing transfer workflow.

Approval leaves the asset For Disposal (existing Condemned status). Actual completion requires the same approved method plus the existing date, reference and remarks, active-issuance and inspection guards. Sale OR/amount can be recorded. Completion sets Disposed and uses the existing Assets ? Archive view. The linked report snapshot is preserved with the plan. Completed report versions use the recorded method details and available sale information. Existing already-approved items require recording a method/report link before completion; no existing asset was archived during this installation.

The idempotent migration `2026_09_20_000002_create_asset_disposal_plan.php` was applied directly through Laravel locally because of the documented migration-ledger tablespace issue. It adds the plan table and missing nullable sale/method-detail columns on disposal. The ledger remains unchanged.

Validation: 171 backend tests passed (788 assertions), including approved-method matching, finalized-report source matching, preservation of linked snapshots, no archiving on plan save, required transfer details, and missing-plan completion rejection. Frontend lint and build passed. Browser/device operation has not been exercised interactively.

## Custodian acceptance before report inspection (2026-09-20)

This supersedes the earlier immediate assignment and manual attach-findings steps for unserviceable inventory reports:

1. Poor/Unserviceable inventory scans preserve observations and wait for report preparation. They no longer create automatic inspection assignments. Other inventory discrepancies and separate return/maintenance inspections retain their existing workflows.
2. Clerk saves inventory details and submits for custodian review (`submitted`).
3. Custodian returns for correction or chooses an active inspector, scheduled date and instructions, then selects **Accept and Assign Inspection** (`inspection`). Acceptance neither updates asset condition nor approves disposal.
4. Acceptance creates one assignment per asset. An existing active assignment blocks acceptance unless the custodian explicitly permits reuse and it belongs to the same inventory item and selected inspector. Assignments already linked to another accepted report cannot be reused. Assignment creation and report transition are transactional.
5. Completing a linked physical inspection automatically records verified findings, condition, date, optional appraisal and recommended action in a new report version. The printed inspector name is filled when all results are complete. No separate attachment action is needed. Unverified results cannot advance the report.
6. Once every item is inspected, the report becomes Ready for Review (`inspected`). Existing repair, disposal decision and actual-disposal rules remain separate. Only confirmed unserviceable items may appear in a finalized unserviceable form; return mixed-result reports for correction before finalization.
7. Returning an accepted report for correction cancels its unfinished linked assignments and preserves history. Resubmission requires fresh acceptance. Older submitted reports and existing assignments were not silently changed during installation; compatible active assignments can be explicitly reused.

Inspector assignment and completed-report notifications use the application's notification records. Urgent return/maintenance assessments remain available separately. Standalone assignment of a Poor/Unserviceable inventory-count item directs the custodian to report acceptance.

Migration `2026_09_20_000003_create_report_inspection_assignment.php` adds report-to-assignment links and an optional inspection appraisal column. Applied locally through its idempotent up() because of the previously documented migration-ledger problem; existing asset/report records were not backfilled or rewritten.
