# Admin lifecycle rule configuration

Open **Settings → System → Lifecycle Rules** as Admin. Enter proposed parameters, select **Preview Impact**, review the affected assets, supply a reason/approval reference, confirm, then select **Apply Rules and Recalculate**.

| Parameter | Default | Allowed integer range |
|---|---|---|
| Useful-life warning percentage | 80 | 1–99 |
| Completed repairs triggering escalation | 3 | 1–50 |
| Repair-history period in months | 12 | 1–60 |

These ranges are input limits, not an assertion that every permitted value is institutionally appropriate. Admins should enter approved values. The base Critical boundary remains 100% and Overdue remains above 100%; condition escalation remains fixed. Physical-count and accountability findings require separate action without increasing physical lifecycle risk. See [asset custody and lifecycle](asset-custody-and-lifecycle.md). No rule change authorizes disposal or replacement. Default useful life and physical-count frequency remain in their existing settings; asset-specific and classification life take precedence over the default. Legacy aging/critical/predictive controls, which were not used by the assessment engine, have been removed from the settings form. Their old stored keys are not interpreted as the new rule parameters.

## Storage and safeguards

- `lifecycle_rule_version` is append-only through this API. Each version records all three parameters, actor, time and reason. Initial version 1 preserves the old behavior. The latest version is active.
- GET `/api/lifecycle-rules` returns the active version and latest 30 history entries. POST accepts `preview` or `apply`. Both endpoints require the Admin `settings.manage` capability.
- Preview recalculates current and proposed results without saving assessments, audit entries or notifications. It reports assets whose risk, findings or selected-window repair count would change. A private cache token binds parameters, actor, version and computed findings for ten minutes.
- Apply requires the token, reason and explicit confirmation. Expired, reused, other-user, stale-version and changed-finding previews are rejected. Values submitted alongside an apply request cannot replace the previewed parameters.
- Apply uses the refresh lock and a database transaction; it records the new version and audit event, then recalculates all active snapshots and synchronizes notices. Persistence failure rolls back the version, audit, assessments and notifications. Source asset records are not edited. A no-op parameter change is rejected.
- Each snapshot stores rule version, thresholds, selected repair period and selected-period metrics. Existing `_12m` metrics retain their literal twelve-month meaning. Rule assessment uses `repair_count_window` for the configurable threshold.
- Notifications retain their current fingerprint/revision semantics: a version change alone does not repeat an unchanged finding.
- Lifecycle screens show the configured warning threshold, repair period and snapshot version. AI prompts and normalization use the snapshot's threshold; rule parameters/version participate in narrative cache keys. Stale browser narratives are removed on polling when the snapshot timestamp or version changes.

The preview is an estimate at a point in time. Apply verifies the assessment inputs again and locks asset rows while saving. Arbitrary external SQL writers that bypass application locking and very large datasets are outside the tested concurrency/load scope. Preview/recalculation currently run synchronously and share the existing 120-second refresh lock; assess performance before scaling this to a much larger inventory.

## Installation and verification

On a normal installation, run the earlier lifecycle storage migrations first, then:

```powershell
php artisan migrate --path=database/migrations/2026_09_17_000004_create_lifecycle_rule_versions.php
php artisan lifecycle:refresh
```

The configured local database was updated through the targeted migration `up()` because its existing migration registry has MariaDB tablespace error 1813. Before installation, snapshots/notices were backed up to `backups/lifecycle-before-configurable-rules-20260917-073842.json` at the repository root. Version 1 retained 80%, 3 repairs and 12 months. All 75 active snapshots received version metadata; risk levels and notifications were unchanged. The next refresh changed zero snapshots. Evidence: root `docs/lifecycle-rules-installed.json`.

Validation passed: 161 backend tests (736 assertions), 57 frontend tests and Vite production build. After the final decimal-comparison fix, the 29 lifecycle/AI-focused tests (141 assertions) passed again; MariaDB repeated-refresh and Admin/risk-query smoke checks also passed. Tests cover permissions, bounds, preview purity, confirmation, stale/expired/other-user tokens, version races, selected-period versus twelve-month metrics, unchanged notifications, rollback, AI prompt thresholds and narrative-cache invalidation. Full backend tests used a temporary process-only application key. No live AI request or interactive browser/concurrency load test was performed.

For Chapter 1, describe the enhancement as “Admin-configurable lifecycle monitoring parameters, with impact preview, version history and audit recording.” Add configuration, access-control, preview/apply and recalculation cases to the study's functional/security evaluation.
