# Unserviceable property reports

The custodian opens **Unserviceable Property → For Disposal → Generate Report / Saved Reports**. Select Appendix 74 (PPE) or Annex A.10 (semi-expendable), filter the eligible assets, select up to 200 items, review the header and financial fields, preview, then save and print. The print dialog supports saving a PDF. Layout and certification text follow the two Excel templates in the repository root; these are HTML print forms, not generated Excel workbooks.

The reporting list includes approved physical-count and disposal-case assets across sessions. Pending and rejected decisions are ineligible. The latest decision for each asset within each source is considered; each asset appears once. It also checks the current asset status when saving. Classification matches the existing ICS/PAR reports: recorded cost of 50,000 or more is PPE, below 50,000 is semi-expendable. Missing cost requires correction in the asset record. Each tagged asset represents one unit.

Financial inputs are supplied by the preparing custodian; blank depreciation and impairment are not treated as confirmed zero. Carrying amount is calculated only when both inputs are provided. The preparer must select items belonging on the same fund/accountable-officer report and verify the correct entity, station, and signatories. Signature spaces do not constitute electronic approval.

Saving creates an immutable JSON snapshot with a report number, creator, source record IDs, item details, and any recorded disposal IDs. It never changes asset or approval status. Saved reports can be reopened in either tab. After finalizing actual disposal through the existing workflow, use **Disposed** to create a separate completed snapshot that includes the recorded method/date/reference and entered OR/sales details. Earlier reports are retained; no saved report is silently rewritten. The existing finalization requires a reference; the saved report number can be recorded there when appropriate.

Report creation, eligible-item selection, saved report viewing, and the disposal list require `accountability.manage`. Inventory Clerks retain the Inventory Count Form on their Reports page; disposal report tabs are available to the Property Custodian. Clerk scanning and inspector review continue through their existing modules.

## Installation

Run `php artisan migrate --path=database/migrations/2026_09_10_000001_create_unserviceable_reports_table.php` from `backend-laravel`. The migration is idempotent for the report table. Missing storage produces an explicit API error.

Local installation on 2026-09-10: the existing MySQL `migrations` table had a tablespace conflict (error 1813). The new report migration's `up()` was executed directly through the bootstrapped application and the empty report table was verified. No existing asset records were changed. This installation is not yet recorded in Laravel's migration ledger; after the existing ledger is repaired, the normal targeted migration command can safely register it because table creation is idempotent.

## Validation

`php vendor/bin/phpunit tests/Feature/UnserviceableReportTest.php` exercises eligibility, type boundaries, authorization, immutable snapshots, unchanged asset status, financial validation, and completed-disposal dates. Frontend report tests check form labels, template columns, HTML escaping, and blank disposal/sales cells before completion.

## Condition label update

Condition ID 5 is now Unserviceable in the database, web, and scanner. Existing references keep the same ID. Poor (ID 4) and Unserviceable (ID 5) continue to trigger inspection review; condition does not grant disposal approval. The existing dashboard Poor grouping still includes both conditions. The targeted migration `2026_09_10_000002_rename_condition_five_to_unserviceable.php` was applied directly on 2026-09-10 because of the migration-ledger issue above; it can be rerun safely when the ledger is repaired. Saved report snapshots retain their original text.

## Shared preparation workflow (2026-09-20)

The custodian-only snapshot generator described above remains available. Clerk preparation and inspector contributions now use a separate shared report workflow, accessible from Reports and My Inspections/Inspection History. See [shared-unserviceable-workflow.md](shared-unserviceable-workflow.md) for role access, condition transitions, immutable versions, and installation details. Semi-expendable output now omits accumulated depreciation to match the supplied Annex A.10 template.
