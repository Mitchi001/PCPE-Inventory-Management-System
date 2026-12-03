# Database relationship finalization

Applied to `pcpe_inventory_db` on 2026-09-29. This change enforces the application's explicit table references and protects inventory history. It does not restructure polymorphic references or JSON report snapshots.

## Applied changes

- Added 102 foreign keys; the database now has 144 in total.
- Normalized 37 referencing columns to the parent column's type or collation, retaining values, nullability, valid defaults, and comments.
- Removed the invalid `0` default from `inventory_count_session.created_by_user_id`. New sessions already supply the authenticated creator.
- Changed three existing delete rules to `RESTRICT`: `asset_maintenance_log.asset_id`, `inventory_count.asset_id`, and `inventory_count.inventory_count_session_id`. Deleting an asset or count session must not erase its recorded maintenance/count history.
- Used `RESTRICT` for newly protected business records and historical actor references. Only scanner tokens, permission overrides, and temporary user/session joins use `CASCADE` on deletion.
- Fund codes reference `fund_source.fund_code`, with `ON UPDATE CASCADE`, preserving the existing fund-code rename operation.
- API errors 1451 and 1452 now return clear HTTP 409/422 messages without exposing the SQL.

The explicit relationship manifest is `database/schema/relationships.php`. New constraint names have the deterministic `fk_final_` prefix. The installation report maps every constraint's SQL to its table and column.

## Independent and application-managed references

`system_settings` and `return_receipt_sequences` remain independent. A primary key or an `id` suffix does not itself imply a foreign key.

`inventory_count_session.scope_id` can identify an office or department. Disposal source IDs can identify different source tables. These require their type discriminator and application validation; a single ordinary foreign key cannot represent those alternatives. Embedded IDs and descriptive text inside preserved JSON report snapshots remain historical snapshots. Ordinary parent/creator columns on snapshot tables are protected.

## Audit and deployment

From `backend-laravel`:

```shell
php artisan database:relationships
php artisan database:relationships --json
```

These commands are read-only. A fully installed schema reports 105 reviewed relationships and zero planned changes. Orphan checks include zero-valued references; they are not silently treated as null.

After backing up and validating a restored copy, apply with:

```shell
php artisan database:relationships --apply
```

The command checks all required columns, engines, types, existing constraints, defaults, and orphaned references before any DDL. It refuses invalid data, does not delete or repair records, keeps foreign-key checks enabled, serializes finalizers with a database advisory lock, and verifies the installed result. It is safe to rerun after partial DDL completion. Database DDL commits implicitly; application writes must be paused during deployment and a verified backup is required.

The migration `2026_09_29_000001_finalize_database_relationships.php` invokes the same finalizer for installations with a functioning Laravel migration history. This legacy installation has no visible migration-history table and previously documented tablespace problems. The direct finalizer was used without fabricating migration-history entries or running unrelated migrations. It expects the current legacy inventory schema and is not a complete blank-database installer.

SQLite feature tests use minimal schemas and skip this MySQL/MariaDB-specific migration. Native constraint behavior is verified against a restored MariaDB database instead.

## Validation and recovery

The repository-level artifacts are:

- `docs/database-relationships-applied.json`: exact SQL, backup SHA-256, and counts/content fingerprints for all 57 tables.
- `docs/database-relationship-validation.json`: MariaDB integration test results.
- `docs/database-finalized-schema.sql`: structure-only export after installation.
- `backups/mysql/foreign-keys-before-apply-20260929-133019.sql`: full pre-installation backup; retain privately because it contains application data.

Validation passed 279 Laravel tests with 1,477 assertions. On a restored MariaDB copy, 227 assertions covered all 105 reviewed relationships rejecting missing parents, 55 nullable references accepting null, four history deletion cases, fund-code cascading, preflight rejection of orphaned data, idempotent reapplication, and migration replay. Fixtures covered currently empty workflow tables and were rolled back. All 989 live records had identical content fingerprints before and after installation. A full post-installation audit of all 144 foreign keys found zero orphaned references.

Reproduce native validation only on a disposable database restored from the pre-installation backup:

```shell
php tests/Integration/verify_database_relationships.php pcpe_fk_validation_YYYYMMDDHHMMSS
```

The runner requires that database-name pattern, overrides the connection to that database, and leaves existing records unchanged. It does modify the disposable schema and may advance fixture auto-increment counters. The validation copy used for this installation was removed after verification.

Automatic migration rollback intentionally refuses to remove protections or narrow columns blindly. For recovery, pause writes, preserve any data written since deployment, restore the full backup into a separate database, validate it, then deliberately switch connections. Do not overwrite a database containing newer work with the old backup.

In DBeaver, refresh the connection and reopen the schema diagram to reload the newly enforced relationships.
