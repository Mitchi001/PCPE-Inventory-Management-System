# Unserviceable asset list

Unserviceable Property opens a regular asset table for inventory clerks, inspectors and property custodians. Active Assets and History tabs replace the summary cards. Search, inspection status, office and fund filters, and pagination help locate assets; reported problem, fund source, assigned office, observed location, reporter and flag date appear in separate columns. Fund Source comes from the asset record and displays the registered fund name and code; custom or unregistered codes remain visible, and missing funds show Not recorded. All Funds can be narrowed to a recorded fund or missing values, together with the other filters, within the user's authorized assets. Assigned Office comes from the asset record; Observed Location remains the actual recorded finding, with missing information shown as Not recorded. A report is not required to make a flag visible or start its inspection. Reports remain available for supporting documentation and the existing disposal approval process.

## Workflow

Asset details use a wider, 1080 px dialog with two columns. The left card contains the saved asset-record photo, article, property number, status, description and fund source. The right column groups the next step, flag details, reported problem, current assessment and collapsed history into clearly labeled sections. The larger photo preserves the whole image and opens a full preview. Closing the preview or pressing Escape keeps the asset details open and returns focus to the photo. Missing or unreadable images show No asset photo available. On smaller screens, the asset card stacks above the flag details; the dialog header and footer remain visible while the content scrolls. The flag-entry form retains its original size. No new photo upload or database migration is required.

1. The assigned clerk opens Scanned Assets → Assets & Findings in an ongoing or paused inventory and selects Flag Unserviceable. The clerk records the actual location and problem and confirms the asset was physically found. Recording a committee-confirmed Found / Unserviceable finding also creates a flag.
2. The asset immediately appears as Awaiting Inspection in the shared inspector queue. An active inspector selects Start Inspection to claim it and open the physical assessment in My Inspections. Initial custodian assignment is not required. Competing claims are serialized by locking the asset and flag; only the claiming inspector can continue or submit that assessment. Retrying a successful claim returns the same assignment.
3. The inspector confirms identity, location and condition. An unserviceable result becomes For Custodian Decision; a repairable result creates a repair-assessment referral, and a serviceable result closes the flag. A completed assessment returns the inspector to the flagged-assets list.
4. The custodian can select confirmed assets to prepare their supporting report and continue the existing disposal decision. Finalized report evidence, approved method, physical custody return and actual disposal remain separate requirements.

Flagging alone does not change asset condition, approve disposal or release the end user's accountability. Custodians can monitor flags immediately and close a mistaken flag with a recorded reason. Duplicate flags share one active entry; additional observations remain in history. Details show the current flag's explicitly linked assessment separately from collapsed Previous Inspections. Assigned office and actual observed location remain separate. Clerks can access only assets from their assigned inventories. Existing reports and assignments are continued rather than duplicated, including inspections assigned before this workflow change. A declined earlier case does not block a new assessment for subsequent damage.

## Storage and installation

Migration: `backend-laravel/database/migrations/2026_11_24_000001_create_unserviceable_asset_flags.php`.

The additive `unserviceable_asset_flag` table has 17 columns. Its primary key is `flag_id`; nullable unique `active_asset_id` limits each asset to one active flag. Additional observations reference their root through `parent_flag_id`. Seven foreign keys link the asset, parent flag, inventory session, reporting/reviewing users, inspection assignment and disposal case. Observed location, reason, source, status, outcome and timestamps preserve the review context.

Apply only this migration with authorized schema deployment credentials. Do not grant schema privileges to the runtime application account. Normal requests check for the table and never create it. The direct inspector queue and table improvements reuse this installed schema; no additional migration or existing-record backfill is required.

## Local deployment and verification

Installed on 24 November 2026 in `pcpe_phase1b2_clean_production_20261007` at `127.0.0.1:33318`, migration batch 13. The new table was empty after deployment; no sample flags were written to the live database.

- Value fingerprints and exact CREATE definitions for all 57 existing business tables matched before and after installation.
- Runtime SQL permissions were unchanged, and the application account could read the new table.
- Read-only controller checks returned HTTP 200 with the installed schema for a custodian, clerk and inspector. List details expose the current assessment and previous inspections separately.
- The resulting business schema has 58 tables, 543 columns and 155 foreign keys. The separate migrations registry is excluded from those totals.
- Backend suite: 429 tests, 2,982 assertions passed, including 21 focused flag-list tests covering role/scope checks, direct inspector claims and ownership, preserved assignments, current/history separation, office/fund filters, missing and custom funds, duplicate observations, report-free inspection, stale evidence, custody preservation, repair referrals, subsequent damage and pagination.
- Frontend suite: 182 tests passed. The production build passed.
- Isolated browser checks passed for the regular table, clerk flagging, immediate inspector visibility, claim retry, actual assessment form and submission, current/history separation, linked disposal decisions, selected report preparation, active/history tabs, office/fund/search filters, missing fund display, filter reset, mobile scrolling and error recovery. The full application shell passed navigation/layout checks for all eight roles. Browser checks use fixture data rather than live inventory writes.
- Photo header update: 22 focused backend tests (215 assertions) and four existing photo URL/transfer checks passed. Browser checks also verify the enlarged photo, close/Escape behavior, focus return, mobile stacking, missing/unreadable images and recovery when the saved photo changes.
