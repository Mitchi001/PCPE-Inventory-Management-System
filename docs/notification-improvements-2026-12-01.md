# Notification improvements

The clerk's bell and Notifications page now use one feed for the current annual inventory. The bell shows the full unread count and previews five items. All / Unread filters, a read dot, short relative timestamps with Philippine-time tooltips, Mark all as read, and a fixed View all footer keep the dropdown compact.

Routine matched scans stay in the dashboard's recent activity. A finding appears once, even when the same record is supplied as both a scan and a discrepancy. Recheck requests take priority over routine unread updates. Main-inventory started, paused and completed notices describe the recorded state and open the corresponding inventory year. Duplicate active/joined session notices are removed.

Finding notices include the property number and current review outcome. They open that record's details in its own inventory session. The target is loaded afresh; missing records and failed requests have separate messages and retry behavior. Marking a notification read never completes or changes a finding. Notification keys change with review state/evidence so a later review update can become unread again.

The feed retains its last successful result when a refresh fails. A retry message replaces a misleading empty state. Known items remain usable during background refresh.

## Account read state

Authenticated GET and POST `/api/notification-read-state` store read receipts for the authenticated user only. A client-supplied user ID cannot select another account. The additive `notification_read_receipt` table stores the user ID, notification key and read time, with a composite primary key and a foreign key to `user`. Repeated reads are idempotent; reading does not modify inventory, inspection or report records.

The client synchronizes on load, each minute, and when the window regains focus. Existing browser read IDs are imported. If synchronization is unavailable, read state stays on that device and an explicit Retry message remains. Retry sends unsynchronized reads to the account. Notifications themselves remain derived from current source records; this change does not introduce an archived event log.

Apply only the following migration using an authorized schema-deployment connection. Keep the runtime application's database credentials and grants unchanged:

```powershell
# From backend-laravel, with the authorized deployment connection configured:
C:\xampp\php\php.exe artisan migrate --path=database/migrations/2026_12_01_000001_create_notification_read_receipts.php --force
```

Local deployment status: **pending deployment access**. The existing runtime connection has no schema privileges. The new table has not been installed in the live database. Account synchronization is ready in code and verified using isolated databases and browser fixtures; device-local read state works until installation.

## Verification

- Five read-state API tests cover authentication, user isolation, cross-session persistence, idempotency, unchanged finding status, invalid batches and missing storage.
- Five notification unit tests cover complete counts, deduplication, priority, exact targets, changing event identity, session states and UTC / Philippine timestamps.
- Full-app browser checks use an isolated read-state server and separate browser profiles. They cover a 13-item unread count with five previews, the shared full list, direct finding details, account isolation, persistence across profiles, mark all including hidden rows, later unread updates, refresh retention, local read fallback and sync retry, unavailable targets, keyboard focus, and desktop/mobile layouts.
- The existing clerk dashboard browser checks continue to pass. The full account-shell browser checks also pass for all eight roles.
- Final validation: 187 frontend unit tests, 435 backend tests (3,013 assertions), targeted notification lint, and the production build pass.

Run the browser checks from `inventory-frontend` with `node scripts/notifications-browser-smoke.mjs`. Set `PCPE_NOTIFICATION_EVIDENCE_DIR` to retain screenshots. No live inventory writes are used by these tests.
