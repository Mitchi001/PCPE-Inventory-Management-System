# Database baseline adoption

> Historical phase record. For the current post-Phase-1B-6 schema, runtime boundary and privileges, use [Current database architecture](database-current.md) and the [Phase 1B-7 ERD](manuscript-database-erd.md). Statements below describe their dated phase, not the current deployment.

Current deployment: Phase 1B-3C cut over on 2026-10-07 to the separate `PCPEMariaDBClean` service at `127.0.0.1:33318`, database `pcpe_phase1b2_clean_production_20261007`. The retained name prefix supports the existing tested target guard; this database is now the live production write target. It contains the verified baseline marker in batch 1. The 51 historical migrations are archived under `backend-laravel/database/migrations-history/pre-baseline/`; only the reviewed marker is active. Never replay the archived migrations against production.

The old `pcpe_inventory_db` on port 3306 is preserved for rollback and must receive no application writes. Its orphaned tablespace has not been repaired. See [clean cutover operations](database-clean-cutover.md). Runtime initializers remain active and their removal requires a separate phase.

The following Phase 1B-2 record describes the earlier isolated implementation and rehearsal; its statements about production authorization and the then-current file layout are historical.

## Phase 1B-2: isolated baseline adoption

Scope: implement and rehearse migration tracking for `pcpe-phase1a-v1`. Production adoption is not authorized. The frozen five-file package remains unchanged. No historical migration is moved in the working application, no runtime initializer is removed, and no seed/configuration/privilege/ERD changes are made.

## Marker and repository

Canonical semantic baseline ID: **pcpe-phase1a-v1**. Laravel filename/repository name:

```text
2026_10_01_000000_pcpe_phase1a_v1
```

The marker is staged at `backend-laravel/database/migration-markers/2026_10_01_000000_pcpe_phase1a_v1.php`, outside Laravel's current default discovery path. It means the installation already contains the full approved schema. Its up() validates the frozen package and target structure only. Its down() always throws before any database mutation. It does not create business tables, seed/backfill records or call historical migrations.

Immediately after controlled adoption, Laravel's standard `migrations` repository contains exactly:

| id | migration | batch |
| --- | --- | --- |
| 1 | 2026_10_01_000000_pcpe_phase1a_v1 | 1 |

No historical rows are fabricated. The first genuine future migration is recorded in batch2; later migration runs use Laravel's normal batch semantics. The canonical baseline ID maps to the one filename above, not a second registry row. The repository is the only new table: totals become 59 tables, 545 columns and 59 PKs; business-table indexes/FKs/checks remain 30 additional unique, 144 ordinary, 148 FK and 4 CHECK constraints.

## Tool contract and limits

`database:baseline verify --target=<name>` and `database:baseline adopt --target=<name>` require an explicit target. Phase 1B-2 code permits **only `pcpe_phase1b2_*` database names**, rejects production and malformed/missing names before establishing a target connection, and checks SELECT DATABASE() against that target. There is no --force or production override. Credentials come from the configured direct MySQL connection, with its database replaced explicitly; URL/read-write/prefix overrides are rejected. This is an operational guard, not a replacement for separate scoped credentials and controlled test configuration.

The validator pins the Phase1B-1 manifest SHA-256 and checks all four artifact hashes. It compares the exact table set, column order/types/signedness/nullability/defaults/EXTRA/collations, all PK/unique/ordinary indexes, FKs/actions, CHECKs, database defaults and normalized SHOW CREATE statements. It rejects unexpected views, triggers, routines or events. The required rescan/canonical lifecycle tables and nine corrected timestamps are covered by exact comparison. It never repairs drift.

`verify` performs SELECT/SHOW reads and reports whether the registry is absent or exactly adopted. It does not imply that migration paths have been isolated. `adopt` additionally requires path isolation, acquires an advisory deployment lock, validates the full business schema and existing repository, fingerprints business rows and AUTO_INCREMENT state twice, creates only Laravel's repository when absent, logs the single marker and compares the full business snapshot afterward. Raw business values are never printed. Fingerprints use primary-key ordering and length-delimited JSON rows; sessions use UTC for stable TIMESTAMP rendering.

An exact existing marker produces SAFE NO-OP, but the schema is still revalidated first. An unexpected/empty repository, wrong marker/batch/ID, extra rows or nonstandard repository structure is rejected. Adoption is intentionally a baseline-only operation; once future migrations change the schema or registry, do not use it as a general upgrade/audit command.

The advisory lock serializes these adoption operations; it does not stop other application writers. Writers must be stopped for an eventual deployment. Stable consecutive fingerprints detect some concurrency, not a universal substitute for a maintenance window.

## Historical migration isolation

Selected deployment method: archive the 51 historical files outside the default directory, and retain only the reviewed marker and later migrations in `database/migrations`. This makes ordinary Artisan migrate/rollback discovery safe without relying on operators remembering a --path argument.

For this phase the method is applied **only to copies in a disposable application workspace**. The real 51 source files remain where they were. The guard requires an exact copy of the reviewed marker in the active directory, rejects older/unrecognized filenames and refuses additional registered migration paths. It permits only the marker and timestamped later files; later files still require code review. It does not sandbox arbitrary PHP or deliberate explicit --path execution of archived files.

**Generic migrate/setup commands remain unsafe in the current production working tree.** Adding this command does not intercept existing Artisan/composer commands or isolate historical files there. Do not run migrate, migrate:install, migrate:fresh, migrate:reset, schema:dump --prune, or historical rollback commands against production. migrate --pretend can create a missing repository in the installed Laravel implementation, so it is not a production read-only check.

## Rehearsal harness

The opt-in integration harness is `backend-laravel/tests/DatabaseBaseline/AdoptionRehearsal.php`. Run explicitly with a private JSON configuration file outside the served repository. Required keys are host, port, username, password, mysql_binary, production_dump, workspace and output. The workspace must be new and named `pcpe-phase1b2-copy-<hex>`. Do not commit the configuration or clone dump.

The harness creates only randomly named `pcpe_phase1b2_*` databases, imports either the private verified clone dump or frozen schema, and boots Artisan in a separate application copy with isolated environment/cache paths. It copies the 51 historical files to an archive in that copy without executing them. It uses the installed vendor autoloader and reviewed source classes; no separate dependency installation is needed.

It proves existing-clone adoption, fingerprint/DDL/AUTO_INCREMENT preservation, exact one-row registry, repeated adoption, fresh empty-schema tracking, validation-only marker up(), ordinary rollback refusal, and a disposable future migration's once-only execution and batch2 recording. It rolls that fixture back and deletes the fixture file from the disposable workspace; the fixture never becomes a final migration file in the application.

Failure cases cover changed column, missing FK, extra table, alternate lifecycle table, missing canonical lifecycle table, regressed Phase1A timestamp, unexpected/empty registry, marker with wrong schema, missing/wrong/production target, missing JSON check, missing ordinary index, and an unisolated historical path. Each rejection compares before/after target state to prove no repair or registry mutation occurred. On success, only the databases created by that run are dropped. On failure, names and diagnostics are retained for inspection; cleanup requires checking those explicit target identities.

Reference data is not seeded: it is unnecessary to prove structural migration tracking and seed ownership is outside this phase. The unit-catalog and lifecycle provisioning decisions from Phase1B-1 remain deferred.

Package and guard tests can be run without booting Laravel or connecting to any database:

```text
C:\xampp\php\php.exe vendor/phpunit/phpunit/phpunit --no-configuration --bootstrap vendor/autoload.php --do-not-cache-result tests/DatabaseBaseline/BaselinePackageTest.php tests/DatabaseBaseline/BaselineAdoptionSafetyTest.php
```

Run the integration harness separately from backend-laravel:

```text
C:\xampp\php\php.exe tests/DatabaseBaseline/AdoptionRehearsal.php <private-config.json>
```

## Rollback and interruption

Immediately after isolated adoption, ordinary `php artisan migrate:rollback` discovers the active marker, invokes down(), and fails with the forward-only refusal. The marker row and business tables must remain intact. Later reversible migrations can roll back their own batches; a rollback reaching baseline must stop. These guarantees depend on the tested path isolation.

Repository creation is DDL and cannot be treated as transactionally reversible. A crash between createRepository and marker logging can leave an empty repository. The tool deliberately refuses that partial state. Stop, verify the backup/preflight record, prove no business changes or later migrations occurred, and obtain an explicit recovery decision to remove only the newly introduced empty repository or complete adoption. Do not automatically repair it or invoke historical down() methods.

Baseline down() is not protection from migrate:fresh/reset or manual SQL issued with privileged credentials. Such commands are prohibited operationally on production. After any genuine later migration, use its reviewed rollback/recovery plan; never drop the registry merely to hide migration history.

## Production adoption runbook — prepared, NOT executable in Phase 1B-2

The current target guard intentionally prevents this runbook from adopting production. A later explicit production-adoption authorization must first review a narrowly scoped production target policy; do not casually remove the guard. Review the then-current schema, code, connection, backup and approved migration-path deployment together. No production authorization is inferred from passing these rehearsals.

1. Stop all HTTP/scanner, scheduler, queue and other database writers. Verify the maintenance condition.
2. Take a fresh schema/data backup and record its hashes. Do not use the October1 dump as a current business-data backup.
3. Restore the backup into a separate isolated target and verify exact schema and row equivalence.
4. Capture production metadata, all58 table fingerprints/counts, timestamp definitions and AUTO_INCREMENT values immediately before adoption.
5. Run read-only full baseline equivalence checks; stop on drift. Do not normalize or repair.
6. Verify no migrations table exists. Unexpected or partial tracking state requires separate review.
7. Deploy the approved path isolation: archive the 51 files outside active discovery; place the exact marker in the default directory; verify no additional migration paths/composer entry points reintroduce history. Preserve source hashes and a code rollback copy.
8. Using the separately approved production-enabled tool and explicit target, create only the standard Laravel migration repository after all preconditions pass.
9. Record the one canonical marker in batch1. Execute no historical migration or business-table SQL.
10. Compare all58 business-table row counts/fingerprints against step4.
11. Verify all AUTO_INCREMENT values are unchanged.
12. Verify the nine Phase1A timestamp definitions and all stored timestamp values are unchanged.
13. Verify all column/index/FK/CHECK/collation definitions remain identical. Only the registry and marker may differ.
14. Repeat adoption and require SAFE NO-OP with the same registry row.
15. Restart the previously stopped services after checks pass.
16. Smoke-test the normal app/scanner paths. Existing runtime initializers remain; do not reduce privileges here. Distinguish expected workflow writes after restart from the zero-business-change adoption boundary.
17. Stop. Do not remove runtime DDL or begin later units without explicit authorization.

If any preservation check fails, keep writers stopped and preserve evidence. DDL rollback is not automatic; use the reviewed interruption/recovery procedure. Never replay historical up()/down() to recover adoption.

## Executed validation record — 2026-10-07

Phase1B-2 rehearsals passed on the local MariaDB 10.4.32 server, entirely in isolated databases. Package/guard PHPUnit tests passed: **19 tests, 5,053 assertions**. The integration harness completed successfully after correcting a Windows-only cache-path issue in its disposable workspace; no adoption ran during that initial failed bootstrap.

| Rehearsal | Result |
| --- | --- |
| Current production dump restore | Exact metadata, all58 row fingerprints, CHECKs and AUTO_INCREMENT state matched the immediate source capture |
| Existing full-clone adoption | Only standard registry plus one marker; all58 business tables/rows/DDL/sequences unchanged |
| Repeated adoption | SAFE NO-OP; registry and full database state unchanged |
| Fresh schema adoption | Same marker; all58 business tables remain empty; no reference seeding required for this tracking test |
| Marker up() through ordinary migrate | Validation only; no business changes |
| Ordinary rollback immediately after adoption | Explicit forward-only refusal; marker and all business state preserved |
| Disposable future migration | Ran once in batch2; rerun no-op; its rollback preserved baseline; fixture file removed |
| Failure cases | All15 cases failed closed without target changes: required A–I plus empty repository, missing CHECK/index and historical-path isolation checks |
| Cleanup | All16 databases created by this task were verified removed, including the first failed-bootstrap clone and separate restore-verification target |

Production was read-only throughout. Immediate capture: **2026-10-07 00:13:20 +08:00**. Final database verification: **2026-10-07 00:26:37 +08:00**. All58 row counts/fingerprints, complete schema/CHECK definitions, nine Phase1A fields and SHOW CREATE including sequence counters matched. Production still had no migrations table. Protected preexisting source/configuration/package files and the 51 historical migrations remained unchanged; runtime initializers remain active.

Readiness: **PHASE 1B-2 SUCCESSFUL WITH WARNINGS**. The warning is operational scope: production adoption is deliberately disabled, and the current working application's historical migration path is deliberately not yet isolated. The documented reference-data decisions also remain deferred. There is no failed acceptance test or unresolved implementation defect from this rehearsal. Phase1B-3 and production rollout require explicit authorization.
