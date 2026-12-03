# RRSP — Annex A.6

Property custodians can access saved receipts through **Reports → RRSP (Annex A.6)** or **Return Requests → View Return Record → View RRSP**. The receive dialog automatically opens the new receipt after successful handover. Preview, Download PDF, and Print use the same saved data.

An RRSP is created only when `AssetReturnWorkflow::receive` confirms physical receipt of an asset whose original accountability document is ICS. PAR and unlinked legacy returns keep their existing workflow without creating an RRSP. There is no dependency on an inventory session or physical-count completion. Approval alone does not create a receipt; historical returns are not automatically backfilled or renumbered.

The supplied `Annex A.6 - Receipt of Returned Semi-Expendable Property.xls` provides the form headings, five item columns, and signature labels. Each tagged asset contributes quantity one. Printed names do not represent electronic signatures.

The server captures the original ICS reference, original accountable end-user, asset description/property number, actual receiving user, handover date, return reason, location, and receipt notes. Existing issuance snapshots take precedence over mutable asset/person data. New receipts are immutable JSON snapshots in `return_receipts`. Read endpoints never regenerate them. Missing required ICS number or signatory names cause the entire physical receipt transaction to roll back.

Numbering uses the application convention `RRSP-YYYY-NNNNNN`, sequential within each year. A locked sequence row and unique request/return/number indexes prevent duplicate numbers. Reprinting uses the saved number. One return request currently produces one individually tagged item receipt.

API: authenticated `GET /api/return-receipts`, requiring `accountability.manage`. Optional `id` returns a saved snapshot; `request_id` returns the original ICS source preview without creating a receipt. List filters: `search`, `date_from`, `date_to`, `page` (10 records per page). Search covers RRSP number, ICS number, end-user, and property number. There are no update/delete or arbitrary receipt-creation endpoints.

Deployment: run migration `2026_09_26_000001_create_return_receipts.php`. On the current local installation, the existing MySQL migration-history tablespace error 1813 prevents `artisan migrate`; the new migration's idempotent `up()` was applied directly on 2026-09-26. Both new tables were verified and no historical return records were changed. The migration remains safe to run normally when the existing history-table problem is repaired.

Validation: `php vendor/phpunit/phpunit/phpunit tests/Feature/ReturnReceiptTest.php`; frontend `node --test src/rrspReport.test.js`; production build; browser smoke check of the actual components with mocked saved receipt data at desktop and mobile sizes. Tests use SQLite in memory, not production inventory records.
