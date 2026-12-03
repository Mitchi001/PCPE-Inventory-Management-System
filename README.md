# PCPE-Inventory-Management-System
Physical Count of Property &amp; Equipment Inventory Management System

## Repository structure

This repository contains the system's source code together:

- `inventory-frontend/`: web frontend.
- `backend-laravel/`: Laravel backend, API, database schema, and migrations.
- `pcpe_scanner_app/`: mobile scanner application.
- `docs/`: system documentation.

Supporting documents are organized into [spreadsheet report forms](docs/forms/), [thesis manuscripts and the testing questionnaire](docs/thesis/), and [the original ERD reference image](docs/reference/Copy%20of%20ERD.png). These retain their original filenames and contents.

Clone this repository normally; `backend-laravel/` is a regular tracked folder and requires no separate repository or submodule initialization. Commit frontend, backend, and mobile changes from this repository.

For a new checkout, install each application's dependencies and configure its local environment. The backend's `.env.example` is included as a configuration template; actual `.env` files, Composer dependencies, and generated storage files remain local.

## Repository housekeeping

The current system uses the React frontend, Laravel API, and Flutter scanner. The retired PHP prototype in `api_legacy_backup/`, `archive_legacy_php/`, `includes/`, `CSS/`, and `img/` is excluded from Git. Existing local copies are retained as historical material; Apache protection files remain tracked for the retired paths.

Browser caches, test screenshots, maintenance scratch files, cookie jars, and private recovery backups under `.tmp/`, `.vite/`, and `backups/` are also excluded. Local backup paths mentioned in dated reports remain private references and are not downloadable from GitHub. Preserve those local copies when they are needed for recovery.

Current application source, database migrations and schema packages, dependency lockfiles, active `uploads/` images, report templates, thesis documents, and documentation remain tracked. Removing a file from Git tracking does not remove its existing local copy or erase earlier commits.


Current database documentation: [verified schema and architecture](docs/database-current.md), [ERD](docs/manuscript-database-erd.md), and [data dictionary](docs/database-data-dictionary.md).

## Unserviceable asset list

Clerks can flag physically found assets from **Scanned Assets → Assets & Findings**. Both clerks and custodians can open **Unserviceable Property** to follow each asset; a report is not required to make a flag visible or assign its inspection. Confirmed Found / Unserviceable committee findings also enter the list. Reports and their saved versions remain under **Reports**.

Install the additive flag/history table from `backend-laravel` using an authorized schema deployment account. The normal application account intentionally has no schema privileges; keep its credentials and grants unchanged.

```powershell
C:\xampp\php\php.exe artisan migrate --path=database/migrations/2026_11_24_000001_create_unserviceable_asset_flags.php --force
```

Only the assigned clerk can record inventory flags. Flags immediately enter the shared inspector queue; an inspector selects **Start Inspection** to claim an asset and open its assessment without initial custodian assignment. Custodians monitor the list, close mistaken flags with a reason, and review inspector-confirmed disposal recommendations. Existing report, approved-method, physical-receipt, and actual-disposal checks still apply. Additional observations share one active asset entry and retain their history.

See the [workflow and local deployment checks](docs/unserviceable-asset-list-2026-11-24.md).

## Notifications

The clerk notification bell and full list share an uncapped feed for the current annual inventory, prioritize rechecks, and open the exact finding. Read actions remain separate from inventory decisions. Account-level read synchronization requires the additive `2026_12_01_000001_create_notification_read_receipts` migration; use authorized schema-deployment credentials. Device-local read state remains available until that table is installed. See [notification behavior, installation and verification](docs/notification-improvements-2026-12-01.md).

## Admin workspace

Admin account counts, Access Permissions drafts, account confirmation dialogs, simplified settings, grouped reference categories and readable audit changes are described in the [admin workspace notes](docs/admin-workspace-improvements-2026-12-01.md). These improvements require no database migration.

## Head technician workspace

IT and Non-IT heads have team dashboards, matching queue filters, technician workload tables, clearer assignment dialogs and daily/monthly maintenance planning. See the [behavior and verification notes](docs/head-technician-improvements-2026-12-01.md). No database migration is required.

## Database structure export

A [schema-only SQL snapshot from the supplied export](backend-laravel/database/exports/pcpe-schema.sql) contains 59 tables and their indexes and constraints. It excludes application records, login accounts, scanner tokens, and migration-history rows; the migration registry is empty. This is a structure reference for a new empty development database. A usable installation still needs the documented baseline/migration workflow and separately prepared reference or demo data.

The original full export is retained privately under the Git-ignored `backups/mysql/` directory. The immutable baseline and existing migrations remain unchanged.
