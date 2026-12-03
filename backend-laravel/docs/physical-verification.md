# Physical verification and inventory reports

QR scans are preliminary observations. RPCPPE and RPCSP use the Clerk's separately recorded committee verification for the selected inventory session, rather than the presence of a scan.

## Clerk workflow

Open **Scanned Assets → Physical Verification**. Select the main inventory session and search its expected assets by property number or description. No scan is required, allowing damaged/missing labels and genuinely missing assets to be handled.

- **Found:** record observed condition, actual location, accountability findings, committee remarks, and confirmation that these are the committee's findings. A location/accountability discrepancy or poor condition does not change a found asset's quantity of one.
- **Not Found:** record the committee's findings. The report records zero physically counted and a shortage of one for the registered asset.
- **Needs Recheck:** leaves the quantity unresolved and does not create a shortage.
- Changing a confirmed result requires **Reopen for recheck** and a reason. The previous decision remains in the append-only history. A stale form cannot overwrite another Clerk's newer decision.

Only assigned Clerks can record these results; helpers, Inspectors, Property Custodians and other users cannot use this endpoint to confirm a count. The database records the Clerk's ID and timestamp. Committee confirmation is a human attestation; the software does not independently prove physical existence.

## Reporting

The year selects the canonical annual inventory where one exists. An explicit main session can be selected from that year's sessions. Child helper sessions use their parent count for verification. Decisions from other sessions/years and later raw scans never replace the chosen session's verification.

The preview is marked **Draft**. Pending and recheck quantities are shown as **Pending**, with blank shortage fields. Print/PDF exports retrieve fresh report data with `final=1`; the server refuses this request until every expected asset in the selected inventory scope has a Found or Not Found result. Search, classification and fund filters cannot bypass this whole-scope check. Inventory completion uses the same verification requirement, so missing assets do not need fictitious scans.

Final export readiness is a validation at export time, not institutional certification or a permanently frozen approved document. A later explicit recheck blocks subsequent final exports. Existing report signatory fields remain available for the institution's review process.

Expected assets retain the existing current-master-data approach, constrained by session office/department scope, acquisition year cutoff and recorded disposal cutoff. This change does not create historical snapshots of asset classifications, office assignments or values.

## Installation and legacy records

Run only the additive migration for this feature:

```powershell
php artisan migrate --path=database/migrations/2026_09_14_000001_create_inventory_physical_verifications.php --force
```

Existing scans and discrepancy decisions are **not** automatically promoted to physical verification. Previously scanned inventories appear as pending until an assigned Clerk records the committee's results. The new `inventory_physical_verification` table stores decision history separately from scans. No existing asset, scan or verification data is deleted.

Local installation on 2026-09-14: Artisan could not create the migration registry because MySQL reported an existing orphaned `migrations` tablespace (error 1813). The application was bootstrapped and this migration's idempotent `up()` method was applied directly. The verification table was confirmed present with zero initial records. The migration registry was not repaired or modified; a future normal migration run can safely encounter the already-created table. Live report reads returned 7 PPE and 67 semi-expendable assets, with all 74 still awaiting physical verification.

## Validation

Feature tests cover manual verification, role/session restrictions, required evidence, duplicate scans, year/scope isolation, Found and Not Found report quantities, pending shortages, explicit rechecks, stale updates, and export/completion gating. Frontend report tests cover Pending display and draft labeling.
