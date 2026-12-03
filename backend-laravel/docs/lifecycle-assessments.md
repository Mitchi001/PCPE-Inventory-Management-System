# Lifecycle assessments

`App\Services\LifecycleAssessment` recomputes derived snapshots from current asset, classification, repair, issuance and physical-verification records. It supports both `asset_lifecycle_snapshot` and the existing `replacement_rule_latest` table. Migration `2026_09_17_000002_create_lifecycle_snapshot_if_missing.php` creates storage only where neither exists; it does not rename or drop existing storage.

## Rules

- Useful life uses a positive asset-specific value, then classification life, then the configured default (five years by default).
- Life used is rounded elapsed fractional years divided by useful life, expressed as a percentage. Stored `age_years` retains completed whole years for compatibility with the existing schema. Missing/future acquisition dates produce a validation trigger rather than invented elapsed age.
- Base risk follows the existing UI: below 80% Normal; 80–99% Warning; 100% Critical; above 100% Overdue. These are rounded percentage bands, not a claim of accounting precision.
- Poor/unserviceable condition and frequent completed repairs are strong escalation factors. Fair condition on an aging asset is a moderate factor. Accountability, location/condition-record discrepancies and missing/overdue verification are separate actionable findings and do not increase physical risk. Persistence and display share `riskLevel()`. See [asset custody and lifecycle](asset-custody-and-lifecycle.md) for fixed/mobile behavior and committee custody evidence.
- Completed repairs include resolved/completed/beyond-repair records of type Repair, Corrective or Corrective Maintenance. Pending, declined, future-dated, return, disposal and preventive/checkup records do not count as completed repairs. Repeated faults and repair costs are retained as supporting metrics; they do not independently add another escalation.
- Latest committee verification takes precedence over scan observations. Not Found and overdue verification have distinct narrative triggers. A scan alone does not prove absence. Recheck removes superseded committee findings; the age of the count baseline can still indicate overdue verification.
- With no explicit maintenance interval in the source schema, a lack of repair history is not treated as an overdue maintenance schedule.
- Condemned, Lost and Disposed assets (statuses 5, 6, 7) leave active lifecycle monitoring; their source records remain intact.
- Recommendations request review by authorized personnel and do not authorize replacement/disposal. These are deterministic rules, not AI predictions.

## Refresh paths

Authorized lifecycle reads, lifecycle notification reads, and AI narrative generation refresh first. Successful API mutations on assets, issuance, inspections, inventory/count verification, settings, transfers, reference data (including classification useful life), user accounts and maintenance/return actions trigger refresh through API middleware after the workflow returns. If that post-save refresh fails, Laravel reports the error while preserving the committed workflow response; the next lifecycle read or scheduled run retries. Scripts that modify the database directly should run the command below afterward.

Snapshots are updated only when computed facts change, preserving narrative cache fingerprints on identical reads. Changed snapshots invalidate the alerts cache. The browser polls the lifecycle endpoint every 15 seconds, so an already-open screen may take that long to show an update. Previously displayed AI text remains in the browser until regenerated or the page is reloaded.

Manual refresh from `backend-laravel`:

```powershell
php artisan lifecycle:refresh
```

The daily task is registered for 00:10 in the application timezone. Laravel's scheduler must be running to execute unattended tasks. For local development, keep this running in a separate terminal:

```powershell
php artisan schedule:work
```

For deployment, configure the host scheduler to invoke `php artisan schedule:run` every minute. Registering a Laravel schedule does not install a Windows Task Scheduler task. On-demand and post-update refreshes work independently of the scheduler process.

The current implementation refreshes all assets in chunks of 100 and serializes concurrent refreshes with a cache lock. For a larger installation, measure response times and move targeted recalculation to queued jobs if necessary.

## Validation

`tests/Feature/LifecycleAssessmentTest.php` checks elapsed age, classification and asset useful life, threshold bands, condition and issuance changes, repair inclusion/exclusion, verification replacement, retirement, legacy-table support, unchanged refreshes, daily age progression, and successful versus rejected HTTP mutations.

On September 17, 2026, the local derived snapshots were backed up under `backups/lifecycle-before-refresh-20260917-013054.json` before initial recomputation. No source asset, repair or verification records were changed by that refresh.

## Persistent lifecycle notifications

`LifecycleNotifications` stores one current notice per asset and recipient in `lifecycle_notification`. Recipients are active Property Custodians and active End Users who hold an active issuance for the asset. Normal assets without findings do not generate notices. Findings such as committee-confirmed absence still notify recipients even if the combined risk remains Normal; this is labeled Review needed.

Notices contain the rule findings and recommendation, not AI-generated text. A fingerprint of the risk band, sorted rule findings, and recommendation suppresses duplicates. Daily age/cost counter changes within the same findings do not create new unread notices. Changed findings increment a revision used in the notification ID. Resolved findings, retired/deleted assets, inactive recipients, and previous accountable users have their notices deactivated. Recurring findings reactivate the notice with a new revision. Recipient synchronization runs even when the assessment itself is unchanged, so transfers and newly activated Custodians receive the correct notices.

Snapshots and notices for an asset are saved in the same transaction under the asset lock. A persistence failure rolls back both and is retried on subsequent refresh. These notices represent current actionable findings, not an immutable delivery-history log. Existing browser-based read markers apply separately to each revision.

`GET /api/lifecycle-notifications` returns only the authenticated recipient's active notices (up to 200). Unauthenticated and unrelated roles are rejected. End User ownership is also checked at read time; supplying another user ID does not change scope. Disabled Custodian lifecycle access is enforced. End User notices link to My Assets, Custodian notices to Lifecycle Alerts. The existing notification interface now fetches these records and refreshes every 60 seconds while open; manual refresh is also available.

Install on normally managed databases:

```powershell
php artisan migrate --path=database/migrations/2026_09_17_000002_create_lifecycle_snapshot_if_missing.php
php artisan migrate --path=database/migrations/2026_09_17_000003_create_lifecycle_notifications.php
php artisan lifecycle:refresh
```

The configured local database was updated using these migrations' targeted `up()` methods because its migration registry has the previously documented MariaDB tablespace error 1813. Neither the registry nor source asset records were altered. Existing derived data was backed up to `backups/lifecycle-before-notifications-20260917-062159.json`. Installation evidence is in `docs/lifecycle-notifications-installed.json` at the repository root. Initial refresh evaluated 75 active assets and generated five notices; repeat refresh preserved all notification records exactly. Controller checks returned HTTP 200 for active Custodian and End User accounts.

Final verification: 153 backend tests (689 assertions), 57 frontend tests, and the production build passed. Backend tests used a temporary process-only encryption key because the local configuration lacked `APP_KEY`; the actual `.env` was not modified. Browser interaction and concurrent MariaDB load testing were not performed. `schedule:list` confirms 00:10 UTC in this installation (08:10 Asia/Singapore); no operating-system scheduled task or background scheduler was installed by this change.
