# PCPE Inventory Management System

A web and mobile system for the Physical Count of Property and Equipment. PCPE supports asset registration, accountability and issuance, physical inventory, inspections, maintenance, unserviceable property, disposal, and asset lifecycle review.

The React frontend, Laravel backend, and Flutter scanner are maintained in this repository. The backend is a regular tracked folder; a separate backend repository or submodule checkout is no longer required.

## Main features

- Asset records, property tags, accountability documents, issuance, transfers, and returns.
- Annual physical inventory, QR scanning, helper invitations, findings, discrepancies, and rechecks.
- Inspection assignments, technician work, IT and Non-IT head workspaces, and maintenance planning.
- Unserviceable asset flags, shared report review, disposal planning, and completion checks.
- Lifecycle assessments, review history, notifications, and optional AI narrative explanations.
- User management, role and feature permissions, reference data, audit history, and printable reports.

## Tech stack

| Layer | Technology |
| --- | --- |
| Web frontend | React 19, Vite 7, Axios, CSS |
| Backend | Laravel 12, PHP 8.2+ |
| Database | MariaDB using Laravel's MySQL connection |
| Mobile scanner | Flutter, Dart, mobile_scanner |
| Reports and QR codes | jsPDF, jsPDF AutoTable, QR code libraries |
| Authentication | Web sessions and scanner API tokens |
| Optional AI narratives | Gemini, OpenAI, or GitHub Models through backend configuration |

## Prerequisites

- Git and access to this private repository.
- PHP 8.2+ and Composer, available from the terminal. Enable Composer's required PHP extensions, including PDO MySQL; PDO SQLite is also needed for the backend tests below.
- Node.js satisfying `^20.19.0 || >=22.12.0`, with npm, as required by the installed Vite package.
- A compatible MariaDB server. The database baseline was verified with MariaDB 10.4.32; compatibility with a different server version needs validation.
- Apache/XAMPP for the local upload URLs used by the web frontend.
- Optional: Flutter with Dart compatible with `^3.12.0`, plus the platform tools needed for the target device.

The commands below use PowerShell and a Windows/XAMPP checkout under `C:\xampp\htdocs`. Adjust paths for your computer. If PHP is absent from PATH, use `& C:\xampp\php\php.exe` in place of `php`. The `npm.cmd` spelling avoids PowerShell's npm script execution-policy issue.

## Setup

These instructions are for a new development checkout. Existing installations should retain their environment files, application key, database, and uploads.

### 1. Clone the project

~~~powershell
cd C:\xampp\htdocs
git clone --branch branch_1 https://github.com/Mitchi001/PCPE-Inventory-Management-System.git
cd PCPE-Inventory-Management-System
~~~

`branch_1` contains the full working project and top-level documentation. `main` contains the integrated application code without the top-level `docs/` folder.

### 2. Install and configure the backend

~~~powershell
cd backend-laravel
composer install
Copy-Item .env.example .env
php artisan key:generate
~~~

The supplied Laravel environment template defaults to SQLite. Configure the new `backend-laravel/.env` for the PCPE MariaDB database instead:

~~~dotenv
APP_NAME="PCPE Inventory"
APP_ENV=local
APP_DEBUG=true
APP_URL=http://127.0.0.1:8000

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=pcpe_inventory_dev
DB_USERNAME=pcpe_app
DB_PASSWORD=your_local_database_password

SESSION_DRIVER=file
CACHE_STORE=file
QUEUE_CONNECTION=sync

FRONTEND_URLS=https://localhost:5173,https://127.0.0.1:5173
~~~

Use your actual database port and an existing authorized application account. The file session/cache drivers and synchronous queue avoid requiring Laravel's default framework tables in the local example. Keep schema-deployment credentials separate from the normal application account.

### 3. Prepare the database and accounts

For an existing provisioned development database, configure its approved connection and confirm that its schema and migration registry match the application.

For a structure-only review database, the shareable export is [pcpe-schema.sql](backend-laravel/database/exports/pcpe-schema.sql). It contains **59 tables**, their indexes and constraints, and an **empty migration registry**. It contains no application records, reference rows, user accounts, or scanner tokens.

Open the MariaDB/MySQL client using an authorized schema account:

~~~powershell
& C:\xampp\mysql\bin\mysql.exe --host=127.0.0.1 --port=3306 --user=YOUR_SCHEMA_ACCOUNT --password
~~~

In that SQL client, create a new empty development database and import the snapshot:

~~~sql
CREATE DATABASE pcpe_inventory_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE pcpe_inventory_dev;
SOURCE C:/xampp/htdocs/PCPE-Inventory-Management-System/backend-laravel/database/exports/pcpe-schema.sql;
~~~

**Importing the snapshot alone does not produce a working login.** A usable installation also needs approved role, status, organization, settings and permission records, plus securely provisioned accounts. Arrange a sanitized development dataset and first-admin provisioning before testing those workflows.

The current snapshot already contains schema changes newer than the immutable baseline, but excludes the migration-history rows. Establish the correct migration registry through the documented deployment workflow before running migrations. The existing `composer setup` script invokes migrations automatically, so this guide uses `composer install` instead.

Keep the frozen [baseline package](backend-laravel/database/baseline/pcpe-phase1a-v1/README.md) and existing migrations intact. See the [current database architecture](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/database-current.md) and [baseline/adoption history](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/database-baseline-adoption.md) for their scope and limits. Existing databases require a reviewed upgrade plan rather than importing either schema over their data.

### 4. Start the backend

In a terminal inside `backend-laravel`:

~~~powershell
php artisan serve --host=127.0.0.1 --port=8000
~~~

Check [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health). This reports API reachability; it does not validate database contents or confirm that an account can sign in.

### 5. Start the web frontend

Open another terminal:

~~~powershell
cd C:\xampp\htdocs\PCPE-Inventory-Management-System\inventory-frontend
npm.cmd ci
~~~

Create `inventory-frontend/.env.local` with:

~~~dotenv
VITE_LARAVEL_API_BASE_URL=/api
~~~

Then start Vite:

~~~powershell
npm.cmd run dev
~~~

Open the HTTPS address printed by Vite, normally [https://localhost:5173](https://localhost:5173). Trust the local development certificate and allow camera access when testing scanning.

The existing Vite configuration proxies `/api` to `http://127.0.0.1:8000` and `/PCPE-Inventory-Management-System/uploads` to Apache at `http://127.0.0.1`. Start Apache and keep the checkout at the corresponding XAMPP path for the supplied local image URLs. This development proxy is separate from production hosting.

### 6. Run the Flutter scanner (optional)

~~~powershell
cd C:\xampp\htdocs\PCPE-Inventory-Management-System\pcpe_scanner_app
flutter pub get
flutter devices
flutter run
~~~

For a phone on the local network, restart the backend with:

~~~powershell
php artisan serve --host=0.0.0.0 --port=8000
~~~

Run that command from `backend-laravel`. In the scanner login screen, open **Server settings** and enter the server computer's actual URL, such as `http://192.168.1.50:8000/api`, then select **Test** and **Save**. The example IP is a placeholder. The phone must be able to reach the server and its API port.

See the [scanner guide](pcpe_scanner_app/README.md) for clerk, helper, inspector, technician, and network behavior.

## Project structure

~~~text
PCPE-Inventory-Management-System/
├── inventory-frontend/             React web application
│   ├── src/                        Screens, workflows, and frontend tests
│   ├── public/                     Frontend static assets
│   └── vite.config.js              HTTPS development server and proxies
├── backend-laravel/                Laravel backend
│   ├── app/                        Controllers, services, and authorization
│   ├── routes/api.php              API routes
│   ├── database/baseline/          Immutable database baseline
│   ├── database/exports/           Shareable structure-only SQL snapshot
│   ├── database/migrations/        Baseline marker and later migrations
│   ├── database/schema/            Versioned schema contracts
│   └── tests/                      Backend and baseline checks
├── pcpe_scanner_app/               Flutter scanner application
├── uploads/                        Asset and profile images used by the app
├── docs/                           Documentation on branch_1
│   ├── forms/                      Spreadsheet report templates
│   ├── thesis/                     Manuscripts and testing questionnaire
│   └── reference/                  Original ERD reference image
└── README.md
~~~

Local recovery material under `backups/`, scratch files under `.tmp/`, browser caches, environment files, dependencies, and retired PHP prototype sources are excluded from Git. Existing local copies can remain on disk. Apache protection files for private and retired paths remain tracked.

## API endpoints

All paths below include Laravel's `/api` prefix. Many POST endpoints select an operation through an `action` field; consult the corresponding controller for its payload and permission requirements.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | API reachability |
| GET | `/api/auth` | Current authentication state |
| POST | `/api/auth` | Login with username/password; logout with `action=logout` |
| GET | `/api/dashboard` | Role-specific dashboard |
| GET, POST | `/api/assets` | Asset records and actions |
| GET, POST | `/api/issuance` | Issuance, return, and related accountability actions |
| GET, POST | `/api/transfer-requests` | Asset transfer requests |
| GET, POST | `/api/inventory-sessions` | Inventory sessions and assignments |
| GET, POST | `/api/inventory-counts` | Inventory scans and findings |
| GET, POST | `/api/inventory-rescans` | Recheck requests and decisions |
| GET, POST | `/api/physical-verifications` | Physical verification records |
| GET, POST | `/api/inspections` | Inspection assignments and results |
| GET, POST | `/api/alerts` | Lifecycle and maintenance actions |
| GET, POST | `/api/unserviceable-assets` | Flagged assets and inspection queue |
| GET, POST | `/api/unserviceable-reports` | Unified unserviceable report workflow |
| GET, POST | `/api/reports` | Reports and saved versions |
| GET | `/api/return-receipts` | Return receipt records |
| GET, POST | `/api/users`, `/api/end-users` | Account management |
| GET, POST | `/api/data-management`, `/api/settings` | Reference data and settings |
| GET, POST | `/api/lifecycle-rules`, `/api/lifecycle-reviews` | Lifecycle configuration and review |
| GET | `/api/lifecycle-notifications` | Lifecycle notices |
| GET, POST | `/api/notification-read-state` | Account-level notification read state |

View the complete registered route list from `backend-laravel`:

~~~powershell
php artisan route:list --path=api
~~~

## Roles and authentication

The application provides workspaces for Admin, Property Custodian, Clerk Inventory, Inspector, Technician, Head Technician - IT, Head Technician - Non-IT, and End User. Invited helpers use their assigned scanner scope.

Web requests use sessions; scanner clients can use the returned API token. Login checks account status, regenerates the session, and is throttled to 10 requests per minute. Scanner tokens are stored as hashes and checked for expiration. Backend role and feature checks govern access to protected operations.

### Demo accounts

The shared SQL export contains no login accounts. Development hints on the login screen and sample seeders do not establish that those accounts exist in a new database. The sample seeders depend on existing PCPE reference data and records; they are not a complete first-admin installer. Use credentials issued for a separately provisioned demo environment.

## Optional AI narratives

Configure the provider in the backend's private `.env` using `AI_NARRATIVE_PROVIDER` and its corresponding key/token fields from `.env.example`. Provider configuration is defined in [config/services.php](backend-laravel/config/services.php).

AI narratives supplement the recorded lifecycle evidence and rule-based assessment. Keep provider keys in local configuration; the environment template leaves provider secrets empty.

## Verification

Run these focused checks from `backend-laravel` with PDO SQLite enabled:

~~~powershell
php vendor/phpunit/phpunit/phpunit --filter "ExampleTest|AccessHardeningTest" --do-not-cache-result
~~~

They cover the basic application response and selected access checks using SQLite test fixtures.

From `inventory-frontend`:

~~~powershell
node --test src/assetTransfer.test.js
npm.cmd run build
~~~

These check transfer validation/photo URL behavior and build the frontend into `inventory-frontend/dist/`. They do not replace device testing or verification of a provisioned MariaDB installation.

## Deployment

Build the frontend with `npm.cmd run build` and serve its `dist/` output through the web server. Point the backend web root at `backend-laravel/public`. Configure the deployed API URL, frontend origins, HTTPS, and upload URL mappings; the Vite development proxy does not supply these in production.

Set `APP_ENV=production` and `APP_DEBUG=false`, retain the installation's application key, and configure secure cookies for the HTTPS deployment. Use a separate authorized schema account for reviewed migrations and keep the runtime account restricted to its required application operations.

Keep private environment files, Git metadata, recovery backups, and maintenance scripts outside public access. Serve uploads as static content. Deployment requires the provisioned database, reference data, permissions, and accounts described above.

## Documentation and branch workflow

| Branch | Purpose |
| --- | --- |
| [main](https://github.com/Mitchi001/PCPE-Inventory-Management-System/tree/main) | Integrated application source without the top-level docs folder |
| [branch_1](https://github.com/Mitchi001/PCPE-Inventory-Management-System/tree/branch_1) | Working source plus the complete documentation |

Documentation links point to `branch_1` so they also work from `main`. Review documentation changes and conflicts when merging future work; the top-level docs folder is intentionally excluded from `main`.

| Reference | Link |
| --- | --- |
| Database architecture and deployment boundaries | [Database guide](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/database-current.md) |
| ER diagrams | [ERD guide](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/manuscript-database-erd.md) |
| Data dictionary | [Database dictionary](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/database-data-dictionary.md) |
| Report templates | [Spreadsheet forms](https://github.com/Mitchi001/PCPE-Inventory-Management-System/tree/branch_1/docs/forms) |
| Thesis and questionnaire | [Thesis documents](https://github.com/Mitchi001/PCPE-Inventory-Management-System/tree/branch_1/docs/thesis) |
| Original ERD | [Reference image](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/reference/Copy%20of%20ERD.png) |
| Unserviceable asset list | [Workflow and deployment checks](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/unserviceable-asset-list-2026-11-24.md) |
| Notification read synchronization | [Notification notes](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/notification-improvements-2026-12-01.md) |
| Admin workspace | [Admin notes](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/admin-workspace-improvements-2026-12-01.md) |
| Head technician workspace | [Technician notes](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/head-technician-improvements-2026-12-01.md) |

Unserviceable flags and synchronized notification reads require their corresponding additive migrations on older installations; the linked deployment notes identify them. Schema changes belong to the controlled deployment workflow, using schema-deployment credentials rather than the normal runtime account. Dated reports remain historical records.
