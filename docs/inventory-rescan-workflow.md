# Inventory rescan corrections

Assigned inventory clerks can select **Rescan** from Assets & Findings, Scan Log, or Session Scans in the web Scanned Assets screen. The dialog supports a camera QR scan or exact property-number entry, checks the selected asset, and requires a correction reason. It also displays correction history.

Unreviewed observations are corrected in the existing inventory_count row. Its asset/session identity and original creation timestamp remain unchanged, so coverage continues to count the asset once. inventory_rescan preserves the previous observation, proposed observation, reason, submitting user, and review outcome. Original duplicate/unregistered scan records are not eligible for correction.

An observation with a final review, a final committee finding, or a linked inspection requires approval in **Inventory Review → Scan corrections awaiting approval**. Submission leaves the current observation unchanged. Approval updates the scan and resets its finding review fields; an existing final committee finding is preserved and a new recheck entry is appended. Rejection preserves the current observation. Asset master values and completed downstream documents are not rewritten.

Only ongoing sessions or paused sessions explicitly reopened for correction accept changes. Stale forms, a different QR, concurrent pending proposals, and repeated review submissions are rejected. Helpers must ask an assigned clerk to correct a scan. Current clerk assignment and existing inventory-review permissions govern access.

## Installation

The additive migration is `backend-laravel/database/migrations/2026_09_30_000001_create_inventory_rescans.php`. It creates only inventory_rescan, with four restrictive foreign keys, a unique pending-count reference, and explicit event timestamps.

On September 30, 2026, this migration's up method was applied directly to the local pcpe_inventory_db after verifying its name and parent column types. The existing installation has no migrations repository. No general migration command was run. The new table was verified empty with all four foreign keys; existing inventory records were not modified for setup or testing. The migration is safe to encounter later through the normal migration runner.

## Validation

- InventoryRescanTest covers identity, authorization, single-count preservation, correction history, stale submissions, approval/rejection, scope, session state, missing setup, and committee recheck.
- Existing inventory review, scope, completion, and physical-verification tests were run as regression checks.
- The frontend production build and targeted component lint pass.
- `node scripts/inventory-rescan-browser-smoke.mjs` provides an isolated Chromium test with mocked APIs. Browser verification could not complete in this environment: the sandbox run timed out and automatic approval review for an outside-sandbox retry failed due to the account usage limit. Camera hardware was not tested.

The Flutter scanner is unchanged; this feature is available through the web Scanned Assets screen.
