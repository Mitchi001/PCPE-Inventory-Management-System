# PCPE Inventory Management System

A web and mobile system for the Physical Count of Property and Equipment. It supports asset registration, accountability and issuance, physical inventory, QR scanning, inspections, maintenance, unserviceable property, disposal, and asset lifecycle review.

## Tech Stack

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

- **Git** and access to this private repository.
- **PHP 8.2+ and Composer**, available from the terminal. Enable Composer's required PHP extensions, including PDO MySQL; PDO SQLite is also needed for the backend tests below.
- **Node.js and npm**, with Node.js satisfying `^20.19.0 || >=22.12.0`, as required by the installed Vite package.
- **MariaDB** compatible with the supplied schema. The database baseline was verified with MariaDB 10.4.32; compatibility with a different server version needs validation.
- **Apache/XAMPP** for the local upload URLs used by the web frontend.
- Optional: **Flutter** with Dart compatible with `^3.12.0`, plus the platform tools needed for the target device.

The commands below use PowerShell and a Windows/XAMPP checkout under `C:\xampp\htdocs`. Adjust paths for your computer. If PHP is absent from PATH, use `& C:\xampp\php\php.exe` in place of `php`. The `npm.cmd` spelling avoids PowerShell's npm script execution-policy issue.

## Setup

These steps use a new Windows/XAMPP development checkout. Existing installations should retain their environment files, application key, database, and uploads.

Clone the complete working branch:

```powershell
cd C:\xampp\htdocs
git clone --branch branch_1 https://github.com/Mitchi001/PCPE-Inventory-Management-System.git
cd PCPE-Inventory-Management-System
```

### 1. Database

1. Start your intended MariaDB service. Confirm its host and port; the examples below use `127.0.0.1:3306`.

2. Open the SQL client using an authorized schema-deployment account. Replace `YOUR_SCHEMA_ACCOUNT` with that account's username:

   ```powershell
   & C:\xampp\mysql\bin\mysql.exe --host=127.0.0.1 --port=3306 --user=YOUR_SCHEMA_ACCOUNT --password
   ```

3. For a structure-only review, create a **new empty development database**:

   ```sql
   CREATE DATABASE pcpe_inventory_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   USE pcpe_inventory_dev;
   ```

4. Import the shared [schema snapshot](backend-laravel/database/exports/pcpe-schema.sql) from the SQL client:

   ```sql
   SOURCE C:/xampp/htdocs/PCPE-Inventory-Management-System/backend-laravel/database/exports/pcpe-schema.sql;
   ```

5. Provision the approved reference data, settings, permissions, and development accounts before testing login or business workflows. Configure an authorized runtime application account separately from the schema-deployment account.

**Database scope:** the snapshot contains **59 tables**, indexes, and constraints, with no application rows, reference data, user accounts, or scanner tokens. Its migration registry is empty. Importing it alone does not create a working demo login.

The snapshot already includes changes newer than the immutable baseline. Establish the correct migration history through the documented deployment workflow before running migrations. The existing `composer setup` script invokes migrations automatically; the backend steps below use `composer install` instead.

For an existing provisioned database, use its approved connection and reviewed upgrade plan. Keep the [frozen baseline](backend-laravel/database/baseline/pcpe-phase1a-v1/README.md) intact. See the [database architecture](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/database-current.md) and [baseline/adoption history](https://github.com/Mitchi001/PCPE-Inventory-Management-System/blob/branch_1/docs/database-baseline-adoption.md) for installation boundaries.

### 2. Backend (Laravel API)

1. Navigate to the backend directory:

   ```powershell
   cd backend-laravel
   ```

2. Install the backend dependencies:

   ```powershell
   composer install
   ```

3. Copy the environment template for this new checkout:

   ```powershell
   Copy-Item .env.example .env
   ```

4. Edit `backend-laravel/.env` with your local database connection. The supplied Laravel template defaults to SQLite; PCPE uses MariaDB through the MySQL driver:

   ```dotenv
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
   ```

   Use your actual database port and an existing authorized application account. These local file session/cache drivers and the synchronous queue avoid requiring Laravel's default framework tables.

5. Generate the application key for the new checkout:

   ```powershell
   php artisan key:generate
   ```

6. Optional: configure `AI_NARRATIVE_PROVIDER` and the matching provider's key/token fields in the private `.env`. Gemini, OpenAI, and GitHub Models configuration is defined in [config/services.php](backend-laravel/config/services.php). AI narratives supplement the recorded evidence and rule-based lifecycle assessment.

7. Start the development API:

   ```powershell
   php artisan serve --host=127.0.0.1 --port=8000
   ```

8. Check [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health). This confirms API reachability, not database readiness or successful account provisioning.

### 3. Frontend (React)

1. Open a new terminal in the frontend directory:

   ```powershell
   cd C:\xampp\htdocs\PCPE-Inventory-Management-System\inventory-frontend
   ```

2. Install dependencies from the lockfile:

   ```powershell
   npm.cmd ci
   ```

3. Create `inventory-frontend/.env.local` with:

   ```dotenv
   VITE_LARAVEL_API_BASE_URL=/api
   ```

4. Start the development server:

   ```powershell
   npm.cmd run dev
   ```

5. Open the HTTPS address printed by Vite, normally [https://localhost:5173](https://localhost:5173). Trust the local development certificate and allow camera access when testing scanning.

Vite proxies `/api` to `http://127.0.0.1:8000` and `/PCPE-Inventory-Management-System/uploads` to Apache at `http://127.0.0.1`. Start Apache and retain the corresponding XAMPP checkout path for the supplied local image URLs. The development proxy is separate from production hosting.

### 4. Mobile Scanner (Flutter, Optional)

1. Open a terminal in the scanner project:

   ```powershell
   cd C:\xampp\htdocs\PCPE-Inventory-Management-System\pcpe_scanner_app
   ```

2. Install dependencies, select a connected device, and run:

   ```powershell
   flutter pub get
   flutter devices
   flutter run
   ```

3. For a phone on the local network, restart the API from `backend-laravel` with:

   ```powershell
   php artisan serve --host=0.0.0.0 --port=8000
   ```

4. In the scanner login screen, open **Server settings**. Enter the server computer's actual URL, such as `http://192.168.1.50:8000/api`, then select **Test** and **Save**. The example IP is a placeholder; the phone must be able to reach the server's API port.

See the [scanner guide](pcpe_scanner_app/README.md) for clerk, helper, inspector, technician, and network behavior.

## Project Structure

```text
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
```

The backend is a regular tracked folder in this repository; no separate backend checkout or submodule initialization is required.

Local recovery material under `backups/`, scratch files under `.tmp/`, browser caches, environment files, dependencies, and retired PHP prototype sources are excluded from Git. Existing local copies can remain on disk. Apache protection files for private and retired paths remain tracked.

## API Endpoints

All paths include Laravel's `/api` prefix. Many POST endpoints select operations through an `action` field; consult the corresponding controller for the accepted payload and permission checks.

### Authentication and Dashboard

- `GET /api/health` - API reachability.
- `GET /api/auth` - Current authentication state.
- `POST /api/auth` - Login with `username` and `password`.
- `POST /api/auth` - Logout with `action=logout`.
- `GET /api/dashboard` - Role-specific dashboard.

### Assets and Accountability

- `GET, POST /api/assets` - Asset records and actions.
- `GET, POST /api/issuance` - Issuance, returns, and accountability actions.
- `GET, POST /api/transfer-requests` - Asset transfer requests.

### Inventory and Scanning

- `GET, POST /api/inventory-sessions` - Inventory sessions and assignments.
- `GET, POST /api/inventory-counts` - Scans and findings.
- `GET, POST /api/inventory-rescans` - Recheck requests and decisions.
- `GET, POST /api/physical-verifications` - Physical verification records.

### Inspection, Maintenance, and Lifecycle

- `GET, POST /api/inspections` - Inspection assignments and results.
- `GET, POST /api/alerts` - Lifecycle and maintenance actions.
- `GET, POST /api/lifecycle-rules` - Lifecycle configuration.
- `GET, POST /api/lifecycle-reviews` - Lifecycle reviews.
- `GET /api/lifecycle-notifications` - Lifecycle notices.

### Unserviceable Property and Reports

- `GET, POST /api/unserviceable-assets` - Flagged assets and inspection queue.
- `GET, POST /api/unserviceable-reports` - Unified report workflow.
- `GET, POST /api/reports` - Reports and saved versions.
- `GET /api/return-receipts` - Return receipt records.

### Administration and Notifications

- `GET, POST /api/users` - User account management.
- `GET, POST /api/end-users` - End-user account management.
- `GET, POST /api/data-management` - Reference data.
- `GET, POST /api/settings` - System and profile settings.
- `GET, POST /api/notification-read-state` - Account-level notification read state.

View the complete registered route list from `backend-laravel`:

```powershell
php artisan route:list --path=api
```

## Security Features

- Backend role and feature-permission checks for protected operations.
- Active-account checks and login throttling at 10 requests per minute.
- Session regeneration at login, with HttpOnly and SameSite=Lax cookie defaults.
- Hashed scanner tokens with expiration checks.
- Laravel password hashing and successful-login upgrades for supported legacy credentials.
- Asset-image MIME checks for JPG, PNG, GIF, and WebP, with a 5 MB application limit.
- Profile-picture MIME validation and request-field validation in the corresponding controllers.
- Apache deny files for private backup directories and retired maintenance paths.

Workspaces include Admin, Property Custodian, Clerk Inventory, Inspector, Technician, Head Technician - IT, Head Technician - Non-IT, and End User. Invited helpers use their assigned scanner scope.

## Production Deployment

### 1. Environment

Configure the backend's private production `.env` using your actual deployment values:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://api.inventory.example

DB_CONNECTION=mysql
DB_HOST=your_database_host
DB_PORT=3306
DB_DATABASE=your_database_name
DB_USERNAME=your_runtime_account
DB_PASSWORD=your_runtime_password

SESSION_SECURE_COOKIE=true
SESSION_HTTP_ONLY=true
SESSION_SAME_SITE=lax

FRONTEND_URLS=https://inventory.example
```

These example frontend/API domains are same-site. Match cookie and CORS settings to your actual origin layout. Retain the installation's application key and keep provider keys in private configuration.

### 2. PHP Configuration

Enable the required PHP extensions, including PDO MySQL and Fileinfo. Configure PHP upload limits for the intended request sizes. For example:

```ini
file_uploads = On
upload_max_filesize = 5M
post_max_size = 16M
```

The application caps each asset picture at 5 MB. Adjust the total POST limit for batch uploads; profile uploads also depend on PHP and web-server limits.

### 3. Web Server (Apache/Nginx)

- Point the backend web root at `backend-laravel/public`.
- Serve the frontend's built `dist/` directory.
- Configure HTTPS, the deployed API URL, frontend origins, and upload URL mappings.
- Serve uploads as static content and keep environment files, Git metadata, backups, and maintenance scripts outside public access.
- Configure equivalent access protection for the selected server; Apache `.htaccess` rules do not configure Nginx.

### 4. Frontend Build

From `inventory-frontend`:

```powershell
npm.cmd ci
npm.cmd run build
```

Deploy the generated `dist/` directory. Configure `VITE_LARAVEL_API_BASE_URL` for the deployed API **before building**. The Vite development proxy is not part of the production build.

### 5. Database

- Use a separately authorized schema account for reviewed schema deployments.
- Keep the runtime account restricted to its required application operations.
- Back up and verify the database before an approved upgrade.
- Provision the correct reference data, permissions, accounts, and migration registry.
- Keep full live exports in the ignored private backup location, with separate recovery copies as required.

## Demo Credentials

The following development accounts match the **Demo Accounts** shown on the login screen:

| Role | Username | Password |
| --- | --- | --- |
| Property Custodian | `juan_custodian` | `password123` |
| Clerk Inventory | `clerk_inventory` | `password123` |
| End User | `maria_clara` | `password123` |
| Admin | `admin` | `admin123` |

These credentials work only in a demo database where the corresponding accounts and role/reference records have been provisioned. **The shared schema-only SQL export does not create these accounts.** Available sample seeders depend on existing PCPE data and are not a complete first-admin installer. Use these accounts for a prepared development/demo environment.

## Recommended Improvements

- Provide a sanitized demo dataset and repeatable first-admin provisioning.
- Add CI checks at the repository root for the frontend, backend, and documentation.
- Expand automated browser and physical-device workflow coverage.
- Automate validation of shareable schema snapshots and their installation instructions.
- Package a reproducible development environment after the database provisioning workflow is defined.

## Verification

Run these focused checks from `backend-laravel` with PDO SQLite enabled:

```powershell
php vendor/phpunit/phpunit/phpunit --filter "ExampleTest|AccessHardeningTest" --do-not-cache-result
```

They cover the basic application response and selected access checks using SQLite test fixtures.

From `inventory-frontend`:

```powershell
node --test src/assetTransfer.test.js
npm.cmd run build
```

These check transfer validation/photo URL behavior and build the frontend into `inventory-frontend/dist/`. They do not replace device testing or verification of a provisioned MariaDB installation.

## Documentation and Branch Workflow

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
