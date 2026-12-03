# Admin workspace improvements

User Management now has three account-wide counts: Active, Inactive, and Temporary password issued. Each count applies its matching filter. Search, role, account status, and password status can be combined; Reset Filters restores the complete list. Unknown password history stays distinct from a known temporary password. Add User is the primary action. Failed account refreshes retain the previous list, and initial failures show Unavailable rather than false zero totals.

Access Permissions replaces Function Settings. Related pages are grouped, with an enabled-page count and separate saved and draft values. Save permissions persists the draft; Discard restores the saved values. Closing or changing the expanded account prompts before discarding unsaved changes. Failed saves retain the draft and show a persistent error. Mobile permission panels fit the viewport inside the horizontally scrollable account table.

Deactivation and reactivation use a native dialog with assigned-asset, inspection, and repair counts. An account with active responsibilities cannot be submitted for deactivation. Failed responsibility checks can be retried. The server remains authoritative for linked responsibilities, self-deactivation, the final active administrator, and role changes. In-flight submissions cannot be dismissed or submitted twice. Password resets use the same dialog presentation and retain the existing one-time temporary-password handoff.

System Settings exposes the working Asset lifecycle, Physical count, Security, and System information sections. Unavailable configuration controls appear in a collapsed Planned features section. Their stored values and implementation status are unchanged. General settings retain their own Save and Discard controls; lifecycle rules retain their separate impact preview and approval controls.

Reference Data is organized into Organization, Asset Setup, and Funds & Suppliers. A category selector retains all eight existing categories and their counts. Category changes clear the previous category's search. Existing record forms, archive actions and in-use deletion protections remain in place; edit icons have explicit accessible labels.

Audit Trail resolves role names from the current role reference data and presents before/after access changes in readable text. An unknown historical role remains labeled with its ID. The details dialog retains the original stored fields. An action selector, search, date filters, pagination and explicit retry are available. Timestamps use Philippine time. The backend converts selected Philippine calendar days into inclusive-start/exclusive-end UTC query boundaries, so the displayed date and filtered date agree. Stored audit timestamps and records are unchanged.

No database migration is required for these admin changes. The audit response adds a read-only role-label map; existing account and permission writes retain their authorization and audit checks. The separate notification read-status migration remains outside this change.

## Verification

- 193 frontend unit tests pass, including six admin presentation tests covering password-state counts, combined filters, permission grouping/draft identity, role labels, unknown history and Philippine timestamps.
- 437 backend tests pass with 3,019 assertions. The focused account/audit suite includes Philippine-day boundary checks and role-label responses, alongside existing account responsibility and access protections.
- The production build and targeted lint checks pass.
- The admin browser fixture checks counts and filters; permission draft/save/discard, failures and focus; linked responsibility blocks and retry; server rejections; guarded deactivation/reactivation; password handoff; account refresh failures; working/planned settings; reference groups; audit labels, timestamps, filters and retry; and desktop/mobile layouts. It uses isolated Axios responses and changes no live accounts or settings.
- Account layout and navigation browser checks pass for all eight roles.

Run `node scripts/admin-workspace-browser-smoke.mjs` from `inventory-frontend`. Set `PCPE_ADMIN_EVIDENCE_DIR` to retain screenshots.
