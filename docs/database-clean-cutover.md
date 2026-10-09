# Clean production database cutover — Phase 1B-3C

> Historical phase record. For the current post-Phase-1B-6 schema, runtime boundary and privileges, use [Current database architecture](database-current.md) and the [Phase 1B-7 ERD](manuscript-database-erd.md). Statements below describe their dated phase, not the current deployment.

The application connection changed on 2026-10-07 at 16:38:19 +08:00 after a new final backup, exact restore comparison, successful baseline adoption and repeat safe no-op.

| Item | Active production | Preserved rollback source |
| --- | --- | --- |
| Endpoint | 127.0.0.1:33318 | 127.0.0.1:3306 |
| Database | pcpe_phase1b2_clean_production_20261007 | pcpe_inventory_db |
| Service | PCPEMariaDBClean, Automatic | Existing XAMPP MySQL process |
| Data directory | C:/Users/datah/PCPE-MariaDB/production-clean-20261007/data | C:/xampp/mysql/data |
| Application account | pcpe_app, scoped to the clean database | Original connection retained privately for rollback |

The `pcpe_phase1b2_` name prefix preserves compatibility with the reviewed adoption guard. It does not make this live database disposable. Do not run rehearsal fixtures or cleanup against it.

Laravel `.env` and `includes/db_connect.php` now point to the active endpoint. Frontend and scanner API URLs did not change. No configuration cache existed, and Apache was restarted after the switch. The XAMPP MySQL button controls the old instance; the clean instance is managed by the Windows `PCPEMariaDBClean` service.

Keep old-database writers stopped. External/direct jobs must use the clean endpoint/account before they resume; never resume an old port-3306 writer. No old database/dictionary/file/privilege repair or deletion was performed. The old instance remains running for rollback/read-only verification, under the confirmed external-writer freeze.

All 51 historical migration filenames and hashes are preserved in `backend-laravel/database/migrations-history/pre-baseline/`. Laravel's active directory contains only `2026_10_01_000000_pcpe_phase1a_v1.php`, already recorded in batch 1. Future changes must be reviewed incremental migrations. Do not replay archived up()/down() methods or use migrate:fresh/reset on production.

Runtime initializers remain unchanged. Production smoke requests attempted 27 CREATE and 6 ALTER statements; schema definitions and business AUTO_INCREMENT values remained identical. Removing those helpers or changing privileges belongs to a later authorization.

All 36 production smoke checks passed. Registration/rescan checks covered read paths and input validation; successful mutation paths were exercised during the preceding isolated rehearsal, not repeated with artificial business records in live production. Physical scanner hardware was unavailable: **PHYSICAL SCANNER HARDWARE TEST NOT PERFORMED**.

The normal `/api/alerts` lifecycle refresh updated two existing `replacement_rule_latest` records: age-derived percentages/scores and updated_at only. Counts, statuses, other 57 table fingerprints, all schema definitions and AUTO_INCREMENT values remained unchanged. Login created four scanner tokens and logout removed those same tokens. These are recorded smoke DML, not restore drift.

Private backup, report and rollback evidence directory:

`C:/Users/datah/PCPE-Database-Backups/phase1b3c-cutover-20261007-161340/`

It includes the final old-production dumps, exact pre-cutover configuration/source copies, hashes, state comparisons and `PRODUCTION-CUTOVER-REPORT.md`. Keep credentials and raw SQL logs private.

If rollback is required, stop writers first and preserve any new clean-target writes. Restore the recorded previous connection configuration and source migration layout, restart application services and verify old identity/fingerprints. After accepted new business writes, reconcile them before switching back to the older snapshot; do not silently discard them. Preserve the clean target for investigation. Never invoke historical migration down() methods or repair the orphan as a rollback step.
