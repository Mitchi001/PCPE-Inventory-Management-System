# PCPE Inventory Management System

PCPE means **Physical Count of Property and Equipment**. This system helps staff register assets, issue and return property, count inventory, record inspections and repairs, and manage unserviceable property and disposal.

It includes a React web dashboard, a Laravel API, and an optional Flutter mobile scanner.

[First-time setup](#first-time-setup) · [Daily startup](#daily-startup) · [Demo accounts](#demo-accounts) · [Troubleshooting](#troubleshooting) · [Advanced details](#advanced-technical-details)

## Requirements

These examples use **Windows, PowerShell, and XAMPP**. Install the tools before starting.

| Tool | What you need it for |
| --- | --- |
| Git | Download the project; your GitHub account needs access to this private repository |
| PHP 8.2+ and Composer | Install and run the Laravel backend |
| Node.js 22.12+ and npm | Install and run the React frontend |
| MariaDB | Store the application's records |
| Apache/XAMPP | Serve the asset and profile images under `uploads/` |
| Flutter with Dart compatible with `^3.12.0` | Optional: run the mobile scanner |

PHP needs PDO MySQL and the extensions required by Composer. PDO SQLite is needed only for the backend test examples.

The examples assume the project is under `C:\xampp\htdocs\PCPE-Inventory-Management-System`. Adjust paths for your computer. Older compatible Node versions and other technical details are listed under **Advanced Technical Details**.

## Database Requirements

> **The included SQL file contains database structure only. It does not contain demo accounts or the starting records needed to use the system.**

For a working login, use a prepared development database with account roles, statuses, offices, settings, permissions, and user accounts. Obtain a sanitized development dataset or have the project maintainer prepare those records.

The shared [SQL snapshot](backend-laravel/database/exports/pcpe-schema.sql) contains **59 tables** and can be used to review the structure in a new empty database. It is not a complete demo database.

It also omits the record of which database updates have already run. A maintainer must establish that migration history before applying further migrations. The setup below uses `composer install`; `composer setup` automatically runs migrations.

If you already have a prepared development database, use its approved connection settings. Expand **Database Snapshot and Migration Notes** below only if you need the structure-import instructions.

## First-Time Setup

Run this section **once for a new checkout**. If the project is already installed, go to [Daily Startup](#daily-startup). Keep an existing installation's `.env`, application key, database, and uploads.

### 1. Download the project

```powershell
cd C:\xampp\htdocs
git clone --branch main https://github.com/Mitchi001/PCPE-Inventory-Management-System.git
cd PCPE-Inventory-Management-System
```

The guide uses `main` for the application checkout. The development branch and its documentation are explained in **Branch Workflow** below.

### 2. Install the backend

From the project folder:

```powershell
cd backend-laravel
composer install
Copy-Item .env.example .env
php artisan key:generate
```

The copy and key-generation commands are for a **new installation**.

### 3. Configure the backend database connection

Open `backend-laravel/.env`. The template starts with SQLite; change it to use your prepared MariaDB database:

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

Replace the database name, port, username, and password with the actual development connection. `pcpe_app` is an example account name, not an account created by these commands.

The file-based session and cache settings avoid requiring Laravel's default framework tables in this local setup. Use the normal application account here; a separate schema-deployment account handles reviewed database changes.

### 4. Install the frontend

In a terminal, open the frontend folder:

```powershell
cd C:\xampp\htdocs\PCPE-Inventory-Management-System\inventory-frontend
npm.cmd ci
```

Create `inventory-frontend/.env.local` with:

```dotenv
VITE_LARAVEL_API_BASE_URL=/api
```

This uses Vite's existing proxy to reach the local backend.

### 5. Start and check the system

Follow [Daily Startup](#daily-startup), then try an account from [Demo Accounts](#demo-accounts) **if its records exist in your development database**.

Flutter and AI provider setup are optional; expand their sections under **Advanced Technical Details** when needed.

## Daily Startup

Once setup is complete, start the configured services and open **two terminals** in VS Code. Run each command from the folder shown.

| Service | Where | What to run |
| --- | --- | --- |
| Database | Your configured MariaDB service | Start the database instance specified in `backend-laravel/.env` |
| Image server | XAMPP Control Panel | Start **Apache** |
| Backend | Terminal 1: `backend-laravel/` | `php artisan serve --host=127.0.0.1 --port=8000` |
| Frontend | Terminal 2: `inventory-frontend/` | `npm.cmd run dev` |

Keep both terminals open while using the system.

1. Check the API at [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health).
2. Open the HTTPS address printed by Vite, normally [https://localhost:5173](https://localhost:5173).
3. Trust the certificate for your local development server and allow camera access when testing scanning.
4. Sign in with an account that exists in the configured database.

The health endpoint confirms that the API is reachable; it does not confirm database readiness or account availability. Use **Ctrl + C** in each terminal to stop its development server.

## Demo Accounts

Use these development credentials with a prepared demo database containing the matching accounts:

| Role | Username | Password |
| --- | --- | --- |
| Property Custodian | `juan_custodian` | `password123` |
| Clerk Inventory | `clerk_inventory` | `password123` |
| End User | `maria_clara` | `password123` |
| Admin | `admin` | `admin123` |
| Technician | `tech_legacy_3` | `password123` |
| Head Technician | `headtech` | `password123` |

**The shared SQL export does not create these accounts.** Existing sample seeders depend on other PCPE records and are not a complete first-admin installer. See [Database Requirements](#database-requirements) if login is unavailable.

## Project Structure

```text
PCPE-Inventory-Management-System/
├── inventory-frontend/     React web interface
├── backend-laravel/        Laravel API, database files, and backend tests
├── pcpe_scanner_app/       Optional Flutter mobile scanner
├── uploads/                Asset and profile pictures
└── README.md
```

The backend is included directly in this repository. A separate backend clone or submodule initialization is not required.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| `php` is not recognized | Add `C:\xampp\php` to PATH and reopen the terminal. For a direct PHP command, use `& C:\xampp\php\php.exe` in place of `php`. |
| PowerShell blocks `npm.ps1` | Use `npm.cmd`, as shown in this guide. |
| Demo username/password is rejected | Confirm that the application points to the intended prepared database and that the matching account, role, and active status exist. Importing the schema alone does not create them. |
| The page opens but API calls fail | Keep the backend running on port 8000. Set the frontend's `VITE_LARAVEL_API_BASE_URL=/api` and restart Vite after changing its environment file. |
| Asset/profile images are missing | Start Apache, check that the `uploads/` files exist, and use the expected XAMPP project path. The local upload proxy is explained below. |
| A phone cannot connect | Use the server computer's LAN IP, not the phone's `localhost`. Run the backend with `--host=0.0.0.0` and allow its API port on the intended network. Expand **Mobile Scanner** below. |
| Migrations fail after importing the snapshot | The snapshot already includes later schema changes but no migration history. Have the maintainer establish the correct history before applying updates; see **Database Snapshot and Migration Notes** below. |

## Advanced Technical Details

Expand only the sections you need.

<details>
<summary>Tech Stack, Versions, and Local Proxies</summary>

| Layer | Technology |
| --- | --- |
| Web frontend | React 19, Vite 7, Axios, CSS |
| Backend | Laravel 12, PHP 8.2+ |
| Database | MariaDB using Laravel's MySQL connection |
| Mobile scanner | Flutter, Dart, mobile_scanner |
| Reports and QR codes | jsPDF, jsPDF AutoTable, QR code libraries |
| Authentication | Web sessions and scanner API tokens |
| Optional AI narratives | Gemini, OpenAI, or GitHub Models through backend configuration |

The installed Vite package accepts Node.js `^20.19.0 || >=22.12.0`; the main setup guide uses Node.js 22.12+ for one clear path.

The baseline was verified with MariaDB 10.4.32. A different database server version needs compatibility validation.

The development server uses HTTPS. Its `/api` proxy targets `http://127.0.0.1:8000`; its `/PCPE-Inventory-Management-System/uploads` proxy targets Apache at `http://127.0.0.1`. The production build requires its own API and image URL mappings.

Optional AI narratives are configured through `AI_NARRATIVE_PROVIDER` and the matching provider's key/token fields in the private backend `.env`. See [config/services.php](backend-laravel/config/services.php). Narratives supplement recorded evidence and rule-based lifecycle assessments.

</details>

<details>
<summary>Database Snapshot and Migration Notes</summary>

Use the following steps only for a **structure-only review database**. They do not create the records needed to sign in.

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

</details>

<details>
<summary>Mobile Scanner (Optional)</summary>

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

</details>

<details>
<summary>API Endpoint Reference</summary>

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

</details>

<details>
<summary>Security Features</summary>

- Backend role and feature-permission checks for protected operations.
- Active-account checks and login throttling at 10 requests per minute.
- Session regeneration at login, with HttpOnly and SameSite=Lax cookie defaults.
- Hashed scanner tokens with expiration checks.
- Laravel password hashing and successful-login upgrades for supported legacy credentials.
- Asset-image MIME checks for JPG, PNG, GIF, and WebP, with a 5 MB application limit.
- Profile-picture MIME validation and request-field validation in the corresponding controllers.
- Apache deny files for private backup directories and retired maintenance paths.

Workspaces include Admin, Property Custodian, Clerk Inventory, Inspector, Technician, Head Technician - IT, Head Technician - Non-IT, and End User. Invited helpers use their assigned scanner scope.

</details>

<details>
<summary>Production Deployment</summary>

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

</details>

<details>
<summary>Verification Commands</summary>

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

</details>

<details>
<summary>Branch Workflow</summary>

| Branch | Purpose |
| --- | --- |
| [main](https://github.com/Mitchi001/PCPE-Inventory-Management-System/tree/main) | Integrated application source without the top-level docs folder |
| [branch_1](https://github.com/Mitchi001/PCPE-Inventory-Management-System/tree/branch_1) | Working source plus the complete documentation |

The top-level documentation stays on `branch_1` and is excluded from `main`. Preserve this separation when merging future changes.

Recovery backups under `backups/`, temporary files under `.tmp/`, browser caches, actual environment files, installed dependencies, and retired PHP prototype sources are excluded from Git. Existing local copies can remain on disk. Apache protection files for private and retired paths remain tracked.

</details>

<details>
<summary>Recommended Improvements</summary>

- Provide a sanitized demo dataset and repeatable first-admin provisioning.
- Add CI checks at the repository root for the frontend, backend, and documentation.
- Expand automated browser and physical-device workflow coverage.
- Automate validation of shareable schema snapshots and their installation instructions.
- Package a reproducible development environment after the database provisioning workflow is defined.

</details>
