# Return and disposal workflow

## Staff flow

1. The end user submits Return or **Disposal Assessment** from My Assets or My Requests. Disposal assessment requires a reason and is available for currently assigned assets without a prior beyond-repair finding. The API retains the existing `Disposal Evaluation Request` type for compatibility. Submission only creates a pending request; it does not change asset status or accountability. Photo/document uploads are not part of the current request form.
2. In Return Requests, the Property Custodian sends the request for inspection. After inspection, the custodian can approve handover or decline the request. The original issuance remains active through inspection and approval.
3. **Receive Asset** opens a receipt form. Enter or scan the matching QR/property/serial number, record the receiving location, and describe the condition and accessories received or missing.
4. **Confirm Physical Receipt** closes the original issuance and holds the asset from issuance. The custodian and receipt time are recorded automatically.
5. An inspector is assigned if one is available and no other inspection is open for the asset. Otherwise the request remains **Received - Awaiting Inspector**, with **Assign Inspector** to retry. Cancelling an assigned return inspection puts the return back in this queue.
6. An inspector must verify identity, location, and condition. Serviceable returns become available; repairable returns create a Repair Assessment request; replacement recommendations create a disposal case and remain unavailable until the custodian decides.
7. In Disposal Verification, only the custodian can approve an inspector-reviewed case. Rejection holds the asset and creates a Repair Assessment request for maintenance staff.
8. Finalization requires approval, a date no later than today, a mode, a reference, and remarks. Active issuance or inspection blocks finalization. Disposed assets cannot be reopened or finalized again through another disposal source.

An approved return can be cancelled before receipt using **Cancel Approval** in the receipt dialog. Received returns cannot be cancelled this way. Completed return inspections remain historical records; new assessments are separate inspections.

## API and data

The existing `/alerts` API supports `accept_return_request`, `receive_return_asset`, `retry_return_inspection`, and `cancel_return_approval`, with `maintenance_log_id` identifying the request. Receipt additionally requires `asset_identifier`, `received_location`, and `receipt_notes`.

`asset_return` records the original issuance/accountability document, approval, receipt, and current inspection assignment. New request progress uses explicit inspection and disposal-case links. Pre-existing requests retain their legacy history; receipt events are not inferred or backfilled.

The old `/issuance` `return` action now returns HTTP 409 and directs callers to the request/receipt workflow. The scanner's existing inspection API remains compatible and enforces the same return-inspection checks.

The return receipt/assignment and disposal decisions run in transactions. Disposal validation locks the source record and asset before writing, including checks for a disposal already recorded through another source.

## Installation and validation

Normal installation:

```shell
php artisan migrate --path=database/migrations/2026_09_05_000000_create_asset_return_workflow.php
php vendor/phpunit/phpunit/phpunit
```

Build the frontend with `npm run build` in `inventory-frontend`.

On this local installation, the `asset_return` table was installed by invoking this migration directly because the pre-existing MySQL `migrations` tablespace prevents Laravel from creating its migration-history table (error 1813). Inventory tables and the new workflow table were verified readable. No existing inventory records or migration-history files were repaired or removed. Normal migration commands remain blocked until that database issue is resolved; this migration safely skips table creation if the table already exists.

Regression tests use a separate in-memory SQLite database. They cover approval versus receipt, identifier mismatch, missing inspectors, retry and duplicate submissions, changed accountability, cancellation, repair assessment creation, inspection verification, the direct-return bypass, and disposal guards across sources. Actual parallel MySQL requests and camera/device operation are not simulated by these tests.
