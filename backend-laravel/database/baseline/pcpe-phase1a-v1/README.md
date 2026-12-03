# pcpe-phase1a-v1 baseline contract

This is the frozen, schema-only representation of the approved current BISU PCPE database, after Phase 1A timestamp correction. Strategy B is verified baseline SQL followed by future incremental migrations.

**This package alone does not modify an existing production database.** It contains declarative artifacts, not an installer, migration marker, registry-adoption command or runtime behavior change. Do not import it into an existing database.

## Schema contract

The baseline has 58 business tables, 542 columns, 58 primary keys, 30 additional unique indexes, 144 ordinary indexes, 148 foreign keys and 4 CHECK constraints. `inventory_rescan` is included. `replacement_rule_latest` is authoritative; `asset_lifecycle_snapshot` is excluded. A `migrations` table is not included.

`schema.sql` contains only CREATE TABLE statements and session-level import settings. It contains no INSERT/UPDATE/DELETE, DROP, CREATE DATABASE, USE, account statements, business rows, credentials, token values, stored settings or sample/demo records. User/password/token column definitions remain because those are required parts of the schema; no values are exported. The SQL preserves current mixed table/column collations rather than replacing them with one collation.

Only table-level AUTO_INCREMENT next counters are omitted from SHOW CREATE output: they are production data state, not schema. Column AUTO_INCREMENT attributes are preserved. Existing-install adoption must preserve the existing counters.

`schema.json` contains the complete information_schema metadata, current CREATE definitions without sequence counters, and exact CHECK clauses. Preserve COLUMN_DEFAULT values as recorded: JSON null and strings representing SQL literals are not interchangeable. Index/FK arrays contain one row per column, with ordinal positions. The exact table set, types/signedness, order, nullability, defaults, EXTRA, collation, indexes, FK names/actions and CHECK expressions define equivalence. Counts alone do not.

## Phase 1A timestamps

The following nine fields retain `TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP` without `ON UPDATE CURRENT_TIMESTAMP`:

| Table | Field |
| --- | --- |
| inventory_helper_invitation | expires_at |
| asset_lifecycle_review | created_at |
| inventory_physical_verification | recorded_at |
| inventory_report_snapshots | created_at |
| issuance_form_snapshots | created_at |
| lifecycle_rule_version | created_at |
| return_receipts | created_at |
| shared_unserviceable_report_versions | created_at |
| unserviceable_reports | created_at |

They come from verified current DDL, never regenerated from historical migrations. MariaDB's spelling `current_timestamp()` is semantically the same explicit default. Other intentionally auto-updating fields remain unchanged. The original server has explicit_defaults_for_timestamp=0, making these explicit definitions essential.

## Reference-data boundary

`reference-data.json` includes only reviewed fixed status, role, condition and transaction references, GF/STF defaults and five disposal-mode defaults. Each entry declares identifier/value, required status, mutability, safe-to-seed scope and preserve-existing behavior. It is a declaration, not a seeder. Existing reference conflicts must stop later adoption; no silent overwrite is allowed.

The unit catalog is deferred because explicit approval to distribute its administrator-managed values is unresolved. Custom disposal modes (including the observed Sale value), organization catalogs, stored settings, live lifecycle rule versions, users, assets, issuances, inventory records, reports and audit data are excluded. Later fresh-install work must resolve needed unit configuration and initial lifecycle-rule provisioning; this package does not claim a fully seeded, usable application install.

## Fresh installation concept (later authorization)

Use an explicitly selected empty MariaDB database, with utf8mb4/utf8mb4_general_ci database defaults and compatible server/session modes. Reject nonempty targets before import. The SQL temporarily disables FOREIGN_KEY_CHECKS on that import connection to handle dependency cycles and restores its previous value; verify the final FK definitions afterward. Import failure must discard/recover the isolated target and close the connection. This is not an adoption path for populated databases.

Compare the resulting full structure against schema.json; all tables must initially contain zero rows. A future separately approved reference installer and secure first-admin provisioning establish usable application data. Future tracking tooling can then record one baseline marker and permit only newer incremental migrations. No schema construction should depend on HTTP requests after later runtime-DDL retirement is approved and tested.

## Existing-install adoption concept (later authorization)

Do not import schema.sql. Stop writers, take a fresh verified backup and fingerprint all 58 current tables. Validate exact schema and references before any changes. Future tooling may add only a Laravel migrations repository and one baseline marker; verify every business table's metadata, rows, timestamps and sequence state is unchanged. No historical execution history is fabricated. Registry/adoption tooling is not supplied by Phase 1B-1.

All 51 historical migration files are excluded from baseline execution. They remain in their current source location during Phase 1B-1; moving them out of active migration paths is a later authorized unit. Until then, do not run generic Artisan migrate/setup flows expecting this package to protect production. The installed Laravel code can create a repository even during migrate --pretend; that command is not a read-only safety check here.

## Phase 1B-1 limits and validation

No registry is created, no migration is run or archived, no runtime initializer is removed, no seeder/composer/environment/routes/privileges are changed, and no ERD redesign is included. A later unit must remove request-time DDL before restricted runtime privileges can be adopted.

Run the package-only PHPUnit test from backend-laravel without booting Laravel or connecting to a database:

```text
C:\xampp\php\php.exe vendor/phpunit/phpunit/phpunit --no-configuration --bootstrap vendor/autoload.php --do-not-cache-result tests/DatabaseBaseline/BaselinePackageTest.php
```

The test reads local artifacts only. A separate authorized isolated MariaDB import validates actual parse/import behavior and exact metadata equality. Never point validation at production for an import. Production safety checks use SELECT/SHOW only and compare immediate pre/post fingerprints. The October 1 backup is schema provenance, not the current business-data recovery point.

The package is immutable by convention: any approved future correction requires a reviewed new artifact hash/version decision. Manifest hashes detect accidental artifact drift; they are not a cryptographic signature or deployment authorization. Rollback of this package means reverting its files; historical down() methods must never be used to undo baseline adoption.
