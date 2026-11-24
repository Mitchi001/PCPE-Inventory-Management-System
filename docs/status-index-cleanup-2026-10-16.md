# Account default and inventory index correction — 16 October 2026

Applied migration `2026_10_16_000001_correct_user_status_default_and_inventory_count_index` to the local production database in batch 8.

The changes are limited to:

- `user.status_id` now defaults to `16` (Active), matching existing account creation. Explicit statuses and nullable behavior remain unchanged.
- `inventory_count.uq_session_asset` was removed. `unique_session_asset` still enforces uniqueness of `(inventory_count_session_id, asset_id)` with the existing nullable-asset behavior.
- Runtime schema checks and current documentation now expect these definitions. The immutable installation baseline and historical schema snapshots remain unchanged.

Before deployment, a private complete schema/data backup was captured and verified at `.tmp/status-index-cleanup-20261016-122058/database-before.json`. Backup SHA-256: `772cb01c4348af1b7f3994647d7007f3f73d945aa79b918080dff8654dfe3b57`. It includes private business data and must not be published. The application was briefly paused for deployment and resumed afterward. Runtime database credentials and permissions were unchanged.

Verification:

- All 58 business tables retained identical row counts and SHA-256 row fingerprints, including 31 users and 12 inventory counts. Business AUTO_INCREMENT values were preserved.
- Exact metadata and normalized CREATE definitions changed only in the two intended places. Foreign keys, columns, primary keys, and checks were preserved.
- A restored disposable MariaDB database passed migration retry, rollback/reapply, omitted account status, explicit Disabled/NULL status, duplicate session/asset rejection, the same asset in another session, and multiple NULL-asset observation checks. Fixtures were rolled back and the disposable database was removed.
- Exact runtime inventory/user, technician-account, and authentication schema checks passed using the normal least-privilege application connection.
- The application suite passed: **394 tests, 2,579 assertions** (`php vendor/bin/phpunit --colors=never`).

Current business totals: 58 tables, 535 columns, 58 primary keys, **29 additional unique indexes**, 145 ordinary indexes, 149 foreign keys, and four CHECK constraints.

Evidence: [rehearsal](status-index-cleanup-rehearsal.json), [deployment](status-index-cleanup-applied.json), and [verified schema snapshot](schema-after-status-index-cleanup.json).
