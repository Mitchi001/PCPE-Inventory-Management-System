# Dedicated transfer requests

End Users submit transfers from My Assets or My Requests. My Requests shows their transfer history and allows cancellation while Pending. The Property Custodian reviews requests under **Issuance → Transfer Requests**, approves or rejects them, and completes approved requests after confirming handover and entering a new PAR/ICS reference. Approval alone does not change accountability. A Custodian may reject an approved request to withdraw approval before completion, with a required reason.

`asset_transfer_request` stores the asset, original issuance, requester, proposed recipient, reason, decision, reviewer, and completion links. `open_asset_id` is a unique nullable key: one open request per asset, cleared on rejection, cancellation, or completion. Legacy IDs are reserved for reviewed imports; no legacy transfer records existed in the configured local database at installation.

`GET /api/transfer-requests` returns requests to the Custodian or their requester. A recipient can see completed transfers to them for notifications. `POST /api/transfer-requests` accepts `create`, `approve`, `reject`, and `cancel`. Approval and completion recheck accountability and eligibility. Only active End Users can be proposed recipients. Open returns/disposal cases and pending return/disposal requests block transfer requests. New return/disposal requests and workflow decisions cannot proceed while a transfer request remains open.

Completion uses the existing `POST /api/issuance` transfer action with `transfer_request_id` and `handover_confirmed: true`. A database transaction closes the previous issuance, creates the new accountability document and issuance, preserves forms, records transfer history, closes the request, and writes audit/notification records. Failure rolls back the entire transaction. Direct Custodian transfers remain available when there is no open transfer request. The maintenance endpoint rejects new transfer-log submissions.

Both End User and Custodian notification feeds include transfer-request updates. Completed transfers also notify the recipient. Request notifications use distinct IDs for each status so a previously read notification does not hide a later decision.

## Installation

On a normally managed database, run from `backend-laravel`:

```powershell
C:\xampp\php\php.exe artisan migrate --path=database/migrations/2026_09_17_000001_create_asset_transfer_requests.php
```

On the configured local `127.0.0.1 / pcpe_inventory_db`, this table was already installed by invoking only this migration's `up()` through Laravel bootstrap. The normal migration registry has the pre-existing MariaDB error 1813 (migrations tablespace exists). The registry was not repaired or reset and older migrations were not run. The migration safely skips an existing request table when the registry is subsequently repaired. See `transfer-request-migration-applied.json` for installation evidence.

Existing maintenance records were preserved. A different installation with legacy transfer logs should review and convert them before rollout; this change does not guess recipients from free-text remarks or automatically declare historical requests completed.

## Validation

Backend tests cover private access, request ownership, active recipients, duplicate submissions, decision permissions, cancellation/rejection, unchanged accountability on approval, linked completion, handover confirmation, stale accountability, return/disposal conflicts, repeated completion, direct-transfer compatibility, notifications, and transaction rollback. Frontend tests cover request identity, approval/completion presentation, notification updates, and recipient navigation. The production frontend build is also checked. Browser interaction and concurrent MariaDB load testing were not performed.

Final checks: 129 backend tests passed (573 assertions), 57 frontend tests passed, and the Vite production build passed. Read-only controller smoke checks against the configured MariaDB returned HTTP 200 for active Custodian and End User accounts. No sample requests or accountability changes were written to the local inventory during verification.
