# Final workflow baseline — implemented September 16, 2026

## Physical counts

- Completion requires the latest committee decision for every eligible scoped asset to be `found` or `not_found`. Missing decisions and `recheck` block completion. Scans alone do not satisfy this requirement.
- Only an assigned Clerk-Inventory records committee findings. Completed counts reject verification changes on the server, including stale forms.
- Discrepancy review remains separate. Physical-count completion does not certify reconciliation or discrepancy clearance.
- In **Scanned Assets → Physical Verification**, select a completed main count and enter a reason to **Reopen count for correction**. Reopening requires the assigned Clerk; no additional approval role was introduced.
- Reopening increments the count revision and records actor, timestamp, reason, and session in the central audit trail. The count is paused for correction; scanner/helper access is not restarted.
- Previous decisions remain append-only. Move a confirmed result to Recheck before recording a corrected decision. Complete the corrected count once all eligible assets have final decisions again.

## Reports and audit

- Final PPE, physical-count summary, and RPCSP exports preserve report rows, filters, signatories, generation time, report ID, and count revision in `inventory_report_snapshots`.
- Reopened counts cannot generate new final reports until completed again. Earlier report snapshots remain available under **Reports → Preserved physical-count report versions**, as PDF or saved JSON data.
- Exported PDFs identify the count revision and report ID on every page. Printed/spreadsheet count outputs also identify the version.
- A report snapshot preserves data and presentation inputs, not the original PDF bytes. Re-export uses the current renderer with the saved inputs.
- Exports downloaded before this change cannot be reconstructed retroactively. Legacy maintenance conditions also remain unknown rather than being inferred from the asset's current condition.
- Admin audit history now uses server pagination and exposes structured workflow details, including reopening reasons.

## Maintenance

- Web and Flutter completion forms require a resulting condition. The existing assigned-Technician/Head-Technician completion permissions are retained.
- The server requires completion evidence even through the status-update shortcut. Direct creation of a completed maintenance entry is rejected for coordinators; End User submissions remain requests.
- Completion records resulting condition, completing user, and actual completion timestamp in maintenance history; it updates the asset condition in the same transaction.
- A repaired asset with active issuance stays Issued. An eligible unissued serviceable asset becomes In Stock only when no inspection, return, disposal-review, or other ongoing-maintenance hold prevents release. Existing Under Inspection status is retained.
- Beyond Repair requires Unserviceable condition. Issued assets enter the existing disposal-evaluation/return-inspection workflow; unissued assets receive a Maintenance inspection assignment. Neither operation approves disposal or closes accountability.
- An active Inspector is required to create the referral. If referral creation fails, completion and condition changes roll back together. An existing open return continues through its established review process.
- Inspection findings for an unissued Maintenance referral can create an inspector-reviewed disposal case; custodian review and the existing disposal safeguards remain required.

## Database and documentation

Migration: `backend-laravel/database/migrations/2026_09_15_000001_add_final_workflow_controls.php`.

| Entity | Additions |
| --- | --- |
| inventory_count_session | revision_number, reopened_at |
| audit_trail | details |
| asset_maintenance_log | resulting_condition_rate_id, completed_by_user_id, completed_at |
| inventory_report_snapshots | New table with seven columns |

The local database now has **47 tables, 426 columns, and 42 declared foreign keys**. The schema dictionary, ERD source, structural metadata, and Lucid update prompt have been refreshed. No new database FK constraints were inferred from application references. No external Lucid document was edited.

The affected tables were backed up to `backups/mysql/final-workflow-before-migration-20260916-024600.sql`. Original row counts were preserved: five sessions, 34 audit entries, and ten maintenance entries. The new snapshot table began empty.

The existing MariaDB `migrations` tablespace error 1813 prevents Laravel from creating its migration registry. Only this migration's `up()` was applied directly; its application is recorded in `final-workflow-migration-applied.json`. The migration tolerates replay after registry repair. Do not run all historical migrations against this database to repair that unrelated issue.

## Verification

- Backend regression tests cover completion, authorized reopening, blank reasons, preserved decisions, immutable report snapshots, condition history, accountability retention, referral rollback, and completion shortcuts.
- Frontend tests cover report rendering and version identification across PDF pages; the production build is checked.
- Flutter API/widget tests include sending the chosen resulting condition.
- Read-only smoke checks against local MariaDB succeed for report history, maintenance history, audit history, and the Clerk session list.

Automated checks do not replace a manual role-by-role demonstration. No APK was built or installed on a device in this change.
