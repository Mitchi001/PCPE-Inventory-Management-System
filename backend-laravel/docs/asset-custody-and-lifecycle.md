# Asset custody and lifecycle monitoring

The assigned office (and its department) and the active issuance's accountable person establish responsibility. Physical location is a separate observation. The committee must not infer office custody from the room where an asset is found.

## Using the feature

- In Assets, register or edit an asset and choose **Fixed** or **Mobile / shared** under Location assignment type. Batch registration applies the selected type to all units in that submission; individual records can be edited afterward.
- Fixed assets use their assigned location for mismatch checks. Mobile/shared assets can have an optional home/storage location; movement alone does not create a location mismatch.
- Existing records remain **Not classified** until reviewed. Missing classification does not imply fixed or mobile use, and location mismatch checks wait for an explicit Fixed classification.
- In Physical Verification, record the observed location, verified office custody and verified person holding the asset independently. Observed custody can remain Not established when the committee cannot establish it; existing free-text accountability findings remain required.
- If the committee checked documented transfer or borrowing authorization, record its reference. This is evidence of an existing authorization, not approval or a change to the assigned office/issuance. There is no automatic borrowing-register lookup. An explanation is valid only for that observation and the assignment captured with it.
- Decision history preserves the observed custody, expected assignment, authorization reference, clerk, timestamp and findings. Recheck clears superseded findings from the current assessment without deleting history.

## Assessment rules

Age, useful life, recorded condition and completed repair frequency determine physical lifecycle risk. Location/condition-record mismatches, inconsistent issuance, office/person custody discrepancies, committee-confirmed absence and overdue verification are separate actionable findings. They do not add to the physical risk level or score.

Fixed location mismatches still require reconciliation even if custody is explained: authorization for custody does not automatically validate a changed permanent installation location. Unclassified/mobile assets still receive custody and confirmed-not-found checks.

Committee-confirmed absence requires accountability follow-up. Overdue verification requests a scheduled check and does not establish absence. The stored `missing_in_physical_count` flag now means confirmed absence only; `physical_count_overdue` is exposed separately in assessment evidence.

Lifecycle screens show accountability/verification actions separately, including for Normal assets. Unresolved findings keep the asset in Needs review even after a monitoring review; resolve source records or record the committee's corrected verification. Notices continue to reach the Custodian and current accountable End User. Gemini instructions distinguish reconciliation findings from risk escalation.

This change does not alter useful-life thresholds, the unserviceable-condition escalation threshold, or the age-band labels. Those earlier proposed enhancements are separate from the implemented custody/location design.

## Installation

On databases with a working Laravel migration registry:

```powershell
php artisan migrate --path=database/migrations/2026_09_28_000001_add_asset_custody_verification.php
php artisan lifecycle:refresh
```

The migration adds nullable columns only: asset location assignment type, committee custody evidence JSON, and derived snapshot custody JSON. It preserves existing asset assignments and verification records.

The local XAMPP installation was updated using the migration's idempotent `up()` method, matching the existing documented migration-registry workaround. Installation evidence is in `../../docs/custody-verification-installed.json`; the backup filename is recorded there. The first refresh evaluated 76 active assets and the repeat refresh changed zero snapshots. No test custody decisions or fixed/mobile classifications were inserted into the local inventory.

Validation includes fixed/mobile/unclassified behavior, normal-risk custody discrepancies, authorization-reference validation, unchanged source assignment, invalidated evidence after reassignment, recheck, separate missing/overdue findings, API projection, single/batch registration and the review queue. Automated backend tests use SQLite; browser smoke tests use mocked APIs.
