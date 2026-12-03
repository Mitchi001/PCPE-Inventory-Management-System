# Account and settings audit coverage

Successful account creation, account updates (including role/status), deletion, password reset, role permissions, individual permissions, profile edits, profile picture updates, password changes, and system settings changes now write to `audit_trail` through `WorkflowAudit`.

The actor is taken from the authenticated session, never from a submitted actor ID. Entries include the target user or role, changed field names, and before/after role/status/specialization or effective disabled-page lists where applicable. Passwords, password hashes, temporary passwords, profile field values, uploaded contents and system-setting values are not logged. System settings are normalized through the existing allowlist and only changed setting names are recorded.

Account/settings database mutations and their audit insert share a transaction. Audit storage failure rolls back the associated database mutation. Profile uploads still use the existing filesystem storage; filesystem moves are not part of a database transaction. Failed authorization, validation and wrong-current-password attempts do not produce successful-change entries. This change does not introduce a separate failed-login or security-attempt journal.

Unchanged profiles/settings/permissions do not produce a change entry. Password changes and resets produce entries because the stored credential changes. The existing Admin Audit Logs page displays the new entries with actor, action, timestamp and JSON details. No new frontend page or database migration is required when the existing `audit_trail.details` migration has been applied.

Verification: `tests/Feature/AccountAuditTest.php` exercises account creation/update/reset/deletion, normalized permission changes, system settings and profile/password changes, rejected requests, credential exclusion, and rollback when audit storage is unavailable. These tests use SQLite test data, not live accounts.

To check manually, sign in as Admin, update a test account's status or permissions, and open Audit Logs. Confirm the target ID and changed fields match the edit. Update one system setting and check for `System settings updated`. Existing records are not backfilled: entries describe changes made after this implementation.
