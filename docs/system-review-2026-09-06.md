# PCPE system review ? 6 September 2026

Scope: code review of the React web app, Laravel APIs and workflow services, Flutter scanner, and UI shown in this conversation. This is not an exhaustive live acceptance test or security audit. No inventory, issuance, disposal, or user records were changed for this review. Database tests used isolated test databases. Findings below describe code paths and their consequences; concurrent requests, disabled-account login, and cross-account cache scenarios were not exercised against the live system.

## Validation

- Laravel suite: 29 tests passed, 73 assertions.
- PDF and pagination suites: 9 tests passed.
- Web production build: passed.
- Full frontend lint: failed with 23 errors and 2 warnings. Includes unused variables, synchronous state updates in effects, and missing hook dependencies. A passing build does not imply a passing full lint check.
- Flutter test command produced no output before it was stopped. Mobile tests are unverified; the existing test file covers the login screen only.
- Authenticated browser navigation, physical camera scanning, offline synchronization, mobile breakpoints, and actual printer output still need hands-on acceptance testing.

## Highest priorities

### 1. Historical physical-count reports do not use a historical data scope ? high

Evidence: `backend-laravel/app/Http/Controllers/Api/ReportsController.php:499` accepts the year. The query at lines 507?580 selects the latest count per asset across all sessions, current holders, and current asset values. The year is returned as `as_at` at line 631 rather than used to restrict the query. The asset query has no acquisition/disposal cutoff.

Impact: selecting a previous year can put current inventory and later scans under a historical heading. An old scan can count as a successful physical count for a different year/session. Disposed or not-yet-acquired assets can enter an inappropriate reporting period.

Improvement: select an inventory session and reporting cutoff; scope scans to that session, apply explicit acquisition/disposal rules, and freeze finalized reports. Test an asset acquired after the cutoff, one disposed before it, one counted in an older session only, and one transferred afterward. Both detailed and summary PDFs should reconcile to the same frozen dataset.

### 2. Inactive accounts are not rejected by authentication ? high

Evidence: `backend-laravel/app/Http/Controllers/Api/AuthController.php:52` checks credentials, but `findUserByUsername` at line 147 does not select or filter user status. `backend-laravel/app/Http/Controllers/Controller.php:13` trusts an existing session user ID, and token lookup at line 42 checks expiry without checking account status. User status is editable in `UsersController.php`.

Impact: marking an account inactive does not appear to block password login or invalidate existing sessions/tokens through these paths. Session roles also remain the values stored at login until renewed.

Improvement: enforce active status during login and authenticated requests, revoke tokens/sessions on deactivation or role changes, rotate the session ID after successful login, and add explicit login throttling. Test with disabled users and existing sessions in an isolated environment.

### 3. Disabled pages are not enforced as API permissions ? high

Evidence: `Controller.php:159` checks role capabilities only. Disabled-feature readers at lines 219 and 236 feed `disabled_pages` in auth/settings responses; they are not consulted by `ensureCan`.

Impact: hiding/disabling a module in the UI does not necessarily prevent its API operations for a role that normally has that capability.

Improvement: define whether these settings are navigation preferences or actual permissions. For permissions, enforce a shared server-side capability policy and test direct API access, not only sidebar visibility.

### 4. Issuance can race between simultaneous requests ? high

Evidence: `backend-laravel/app/Http/Controllers/Api/IssuanceController.php:314` reads availability before the transaction at line 332. Bulk issuance similarly validates before the transaction. The asset/current issuance rows are not locked and revalidated inside these transactions.

Impact: two clients issuing the same available asset at the same time can both pass the initial check. Disabling a button in one browser does not protect against another browser or a repeated API request. Form snapshot locking occurs later and does not lock the asset before this decision.

Improvement: lock the asset, recheck eligibility and recipient status inside the transaction, and enforce a single active issuance. Add idempotency and a concurrent-request regression test. Use a database-safe sequence for generated reference numbers rather than relying only on document counts.

### 5. Web API cache survives account changes ? high

Evidence: `inventory-frontend/src/api.js:96` keys cached responses by URL, params and credentials flag, not user identity. `App.jsx:811` and `App.jsx:837` handle login/logout without clearing this module cache. Invalidating an in-flight entry also does not prevent the original promise from repopulating the cache later.

Impact: a quick account switch in one browser can reuse another account's cached response. This is a client-side data-isolation risk; it does not by itself prove a server authorization bypass.

Improvement: scope caches to user/session identity, clear them on login/logout/expiry, and prevent previous-session requests from publishing results. Test account A ? logout ? account B with delayed responses.

## Workflow and reliability improvements

### 6. Transfers overwrite the existing issuance ? high

Evidence: `IssuanceController.php:463?510` accepts `current_user_id` from the request, writes it as `transfer_from`, then updates the same issuance's document ID and transaction type. It does not replace the original issuance date with a new transfer issuance date or derive the sender from the current document.

Impact: the new holder can appear to have held the asset since the original issue date; transfer logs can record an incorrect sender supplied by the client. Original document snapshots help preserve print content but do not replace a complete issuance history.

Improvement: close the prior issuance and create a new linked issuance for the recipient, with transfer time and server-derived sender. Preserve prior documents and show an asset accountability timeline. Block same-person transfers, inactive recipients, and conflicting open returns.

### 7. Mobile logout and offline queue need stronger identity handling ? high

Evidence: `pcpe_scanner_app/lib/api_service.dart:112` deletes local credentials without calling the logout endpoint. The server supports token deletion on logout and gives tokens a 12-hour expiry. `main.dart:18` uses one offline queue key; queued data near line 4258 stores session information but no normal user/server identity, and synchronization near line 4088 uses the currently loaded API credentials.

Impact: locally logging out leaves the server token valid until expiry. On a shared device or after a server change, pending scans can be retried under a different account/server. Permanent API errors are retained in the same retry queue as connection failures.

Improvement: revoke credentials server-side on logout, store secrets using platform secure storage, bind each queued item to account/server/session, preserve the original capture time and a unique scan ID, and classify retryable versus permanent errors. Provide a Pending Sync screen showing error reasons and safe retry/discard actions. Add network timeouts and explicit expired-session handling.

### 8. Chat stops showing new messages after 300 ? medium

Evidence: `backend-laravel/app/Http/Controllers/Api/MessagesController.php:38?57` orders ascending with `LIMIT 300`, then marks all incoming messages from that peer read.

Impact: long conversations repeatedly load the oldest 300 messages while later messages can be marked read without being shown.

Improvement: load the latest page, support older-message pagination, and mark only displayed message IDs read. Test at least 301 messages.

### 9. Pagination improves appearance but not large-data performance ? medium

Evidence: `inventory-frontend/src/PaginatedTable.jsx:7?23` receives all rendered rows and hides off-page rows using a CSS class. APIs generally return complete lists.

Impact: even with 10 visible rows, thousands of rows can remain mounted in the browser and downloaded from the API.

Improvement: paginate/filter/sort on the server and render only the requested page. Keep totals separate from page rows. Generate full exports from a dedicated endpoint or background job so export completeness does not depend on hidden browser rows. Decide explicitly whether Select All means the current page or every filtered match.

### 10. Page errors can blank the entire app ? medium

Evidence: `inventory-frontend/src/App.jsx` uses lazy imports and Suspense but no error boundary was found in the frontend. The recent stale pagination import demonstrated this failure mode.

Improvement: wrap the app and each routed page with error boundaries; show a clear error message, Retry, and Back to Dashboard. Log a diagnostic ID. Add smoke tests that open every module in both the development and production builds.

### 11. Dashboard counts and click-through filters need a shared definition ? medium

Evidence: `DashboardController.php:42?51` still counts total assets system-wide while Poor excludes archived records. Condition categories include status-based Condemned as well as condition-based Poor, so an asset can belong to both. `Dashboard.jsx:296` opens all issued assets for Issued Over 90 Days rather than applying an age filter.

Improvement: define active vs archived scope once, separate condition from disposal status, and use the same criteria for each card and its destination. Make Needs Attention either a unique asset count or explicitly a count of alerts. Apply the 90-day filter automatically and show an active-filter chip.

### 12. Database setup and migration reliability need attention ? medium

Evidence: several API controllers run CREATE/ALTER statements while handling requests (for example `InventoryCountsController.php:1478`). Earlier work in this session encountered an existing MySQL migrations tablespace error; the new snapshot table was created directly as a workaround. The database recovery condition was not re-tested in this review.

Improvement: repair and verify the migration registry using a backup and a tested recovery procedure; move schema setup into versioned migrations. Exercise clean installation and upgrade against a disposable database. Schedule backups and prove restore works, rather than relying on backup files being present.

## UI improvements

- Keep the existing compact tables, filters, and shared pagination. Use sticky headers and prioritize essential columns; move lengthy descriptions into details drawers.
- Show Condition and Status as separate concepts with consistent words/colors. Poor includes Needs Replacement in current logic; make that understandable without a long explanatory paragraph on every page.
- For every dashboard shortcut, display the exact matching list and a removable filter chip.
- Show a single asset timeline: received, inspected, tagged, issued, transferred, returned, inspected again, approved for disposal, disposed. Link the actual supporting records at each step.
- Make saved ICS/PAR documents accessible in issuance history, not only Currently Issued. Add signed-copy attachment and distinguish Generated, Printed, and Signed/Received; generating a form must not imply a signature exists.
- Retain report signatories as reusable settings or saved report metadata; current fields are component state and disappear after a reload.
- Use loading skeletons, a meaningful empty state, and an error with Retry. Avoid displaying failed requests as zero records.
- Make More Actions menus close on outside click/Escape and restore keyboard focus to their trigger. Ensure mobile cards and dialogs are usable with keyboard/screen readers as well as touch.
- In mobile scanning, distinguish Saved to Server, Pending Sync, Failed Validation, and Session Closed. Never imply an offline scan is already recorded centrally.
- Keep confirmation dialogs for consequential actions; display asset, recipient, reference and outcome. Avoid duplicate confirmations for simple viewing/filtering.

## Existing foundations to retain

- Return approval and physical receipt are separate; receipt verifies the asset identifier and uses locking/transactions (`AssetReturnWorkflow.php`).
- Disposal finalization checks approval, open issuance, active inspections and duplicate completion (`DisposalWorkflow.php`).
- Inspection assignment and execution have separate responsibilities and assignment checks.
- Issuance forms preserve a snapshot; completed disposal records remain accessible in Archive.
- PDF generation handles multi-page reports and tests cover totals, page headers and signatories.
- Roles already have a central capability map. Extend it to account status and effective permissions rather than scattering additional UI-only checks.

## Acceptance-test checklist before a full rollout

Use isolated test accounts/data for every role. For each action verify both the UI and a direct unauthorized API request.

1. Login, wrong password, inactive account, role change, session expiry, logout, and rapid account switching.
2. Asset intake with multiple units/components, duplicate property/serial numbers, inspection rejection/correction, acceptance, tagging and archive restrictions.
3. Single/bulk ICS/PAR issuance, mixed funds, two simultaneous requests, repeat submit, form reprint, transfer, and original history.
4. Return request ? approve/decline ? physical receipt ? inspector assignment ? scan ? clarification ? completion. Attempt out-of-order actions and double receipt.
5. Disposal recommendation ? review ? approval/rejection ? finalization. Verify approvals do not prematurely archive; finalization removes attention items and releases no active accountability accidentally.
6. Inventory session creation, assignment, helper access, close/reopen rules, duplicate QR, unregistered QR, wrong location/condition, offline queue, reconnect, and expired helper/account credentials.
7. Physical reports for two different years/sessions, finalized snapshots, missing scans, archived records, totals, signatories, PDF pagination and physical print layout.
8. Messages exceeding 300 entries, unread counts, attachments if supported, and notification links to the exact record.
9. Data management in-use deletion protection, role/user restrictions, profile updates, and audit trail coverage.
10. Desktop/mobile widths, long names/descriptions, keyboard access, pagination after filtering/deleting, 10,000-record performance, failed APIs and failed lazy imports.

Recommended order: reporting correctness and access control first; issuance/transfer and scanner identity second; recovery, automated workflow coverage and error handling third; visual polish and convenience afterward.
