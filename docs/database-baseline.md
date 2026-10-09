# Database baseline: Phase 1B-1

> Historical phase record. For the current post-Phase-1B-6 schema, runtime boundary and privileges, use [Current database architecture](database-current.md) and the [Phase 1B-7 ERD](manuscript-database-erd.md). Statements below describe their dated phase, not the current deployment.

The approved baseline is **pcpe-phase1a-v1**, using Strategy B: verified schema SQL plus future incremental migrations.

The package is in [backend-laravel/database/baseline/pcpe-phase1a-v1](../backend-laravel/database/baseline/pcpe-phase1a-v1/README.md). Its README is the installation/adoption contract, schema.json is the exact structural contract, and manifest.json records provenance and hashes. The previous September 29 export is historical evidence; it omits the rescan table and the subsequent Phase 1A timestamp corrections.

Expected schema: 58 tables, 542 columns, 58 PKs, 30 other unique indexes, 144 ordinary indexes, 148 FKs and 4 JSON CHECK constraints. Preserve replacement_rule_latest and exclude asset_lifecycle_snapshot. All nine corrected timestamps have explicit CURRENT_TIMESTAMP defaults without automatic update.

This package alone does not modify an existing production database. It includes no production business rows, credentials or stored installation settings. Reference rows are separately declared and are not executed. Unit catalog distribution and fresh lifecycle-rule provisioning remain documented decisions for later fresh-install work.

## Current scope

Phase 1B-1 freezes and validates the five package files and provides one pure PHPUnit package test. It does not create tracking commands/services/markers/registries, move the 51 historical migrations, change seeders or composer behavior, remove runtime initializers, modify .env/routes/grants, or implement a redesigned schema. Ordinary application behavior remains unchanged.

The package test lives in backend-laravel/tests/DatabaseBaseline/BaselinePackageTest.php and is run explicitly with PHPUnit as documented in the package README. The existing PHPUnit configuration and application bootstrap are unchanged. Do not run the whole existing suite as a substitute: some existing feature tests execute historical migrations against their own SQLite fixtures.

## Later adoption boundaries

Fresh installation will require an empty isolated target, exact schema import/equivalence checks, approved references, secure first-admin setup and separately authorized migration tracking. Existing-install adoption will validate the live schema and add only a registry/marker; it must never import schema.sql or rewrite reference/business rows on a matching database. Historical up()/down() are excluded from both paths.

Before later production adoption, stop writers and take a new backup and immediate pre/post row fingerprints. Existing business data has evolved since the original October 1 schema capture; that older dump must not be used as the current recovery point. Verify current exact metadata, all original rows/timestamps and AUTO_INCREMENT state are preserved. After a later standard Laravel registry is added, total counts would become 59 tables/545 columns/59 PKs; the original 58-table contract remains the comparison boundary.

Only after later isolated fresh/adoption and DML-only request tests pass can runtime DDL removal and privilege reduction be approved. Package validation does not claim those later tests are complete. Phase 1B-2 requires explicit authorization.
