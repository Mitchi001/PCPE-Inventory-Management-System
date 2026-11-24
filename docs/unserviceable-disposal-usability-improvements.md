# Unserviceable assessment and disposal: usability improvements

Implemented on 9 October 2026. This change improves the existing web workflow; it adds no tables, columns, migrations, or new approval roles. Existing transactional disposal checks remain authoritative.

## What users can now do

| Improvement | Result |
| --- | --- |
| Separate mixed inspection outcomes | After inspection, the Property Custodian can retain confirmed unserviceable items for disposal and preserve repairable/serviceable items in a separate outcomes section. If none require disposal, the report closes without disposal. |
| See the next responsible person | Reports show preparation, custodian review, inspection, reviewed report locking, method approval, actual disposal, and completed reporting as distinct steps. |
| Open the relevant task | Report links open the assignments or disposal source records belonging to that report. Inspectors still see only their own assignments. |
| Resolve requirements before submitting | Reports explain locking/completion blockers. Approved disposal candidates show requirements such as cleared accountability, closed inspections/transfers, and a valid supporting report. |
| Record actual disposal deliberately | Completion displays the approved method and requires confirmation that physical disposal occurred, along with the existing required completion evidence. |
| Suggest the accountable officer | A new report uses the named recipient from active issuance only when every included asset identifies the same person. Missing or conflicting custody records require manual confirmation. |
| Put accounting entry in custodian review | Clerks prepare observations; the Property Custodian confirms the officer and enters depreciation and impairment during submitted or inspected report review. |
| Create reports from a compact table | The Reports page shows saved reports and a Create report action. Choose an inventory batch, then prepare compact details and one asset table. |
| Review saved reports through tabs | Overview, Assets, History, and Print preview separate the saved content. Asset details expand on demand, and the full workflow is available under View workflow. |

## Workflow and preserved evidence

```mermaid
flowchart TD
    A[Clerk prepares reported Poor / Unserviceable list] --> B[Custodian reviews and assigns inspections]
    B --> C[Inspector records confirmed findings]
    C --> D[Custodian reviews outcomes]
    D --> E[Serviceable: preserve findings; no disposal]
    D --> F[Poor: repair assessment; no disposal approval]
    D --> G[Unserviceable: retain disposal items]
    G --> H[Custodian confirms and locks reviewed report]
    H --> I[Record approved method for each asset]
    I --> J[Resolve custody and completion requirements]
    J --> K[Record actual disposal after it occurs]
    K --> L[Create completed disposal report]
```

Separating outcomes creates a new report version. Earlier versions are preserved. Excluded rows retain their original observations, inspector findings, and separation reason/actor/time; separation itself does not transfer an asset, close accountability, or approve disposal. Existing inspection processing handles repair referrals.

The same excluded observation is not offered again as a new automatic disposal list. A genuinely newer inventory observation may be assessed again. A separated report returned for correction retains its disposal membership and excluded history.

Current workflow counts are displayed separately from saved report contents. Viewing or printing an earlier version preserves that version's report values. A locked reviewed report is supporting evidence; an asset remains For Disposal until actual disposal is recorded.

Shared inventory reports must be finalized before supporting disposal approval. Return/legacy inspection cases may use an eligible saved standalone report, which has no shared-report finalization step.

## Committee findings can start an assessment without a QR scan

Automatic report lists now include an asset when its latest confirmed committee finding is **Found** and its observed condition is **Poor** or **Unserviceable**, within an inventory assigned to the clerk. A QR scan is optional for this path. Pending, Needs Recheck, Not Found, and serviceable findings do not qualify. Eligible legacy scan observations remain supported.

For example, the committee physically finds a damaged desk and the assigned clerk records **Found / Unserviceable**. It can enter the clerk's report list even if its QR label could not be scanned. The report marks the evidence **Committee finding** and, when known, **No QR scan recorded**. A scanned asset can still show **Committee finding** if the committee's confirmation is its assessment evidence; the QR status stays separate.

This observation requests further assessment. It does not condemn an asset, approve disposal, clear accountability, or archive it. The custodian reviews the submitted report, the inspector confirms the actual condition, and only confirmed unserviceable outcomes proceed through report locking, method approval, and actual disposal.

Batch selection explains when filters have no matches separately from having no eligible observations. When nothing qualifies, check the inventory assignment, committee result/condition, and existing draft or active reports. Assets already covered by an active report are excluded from new batches; continue the existing report instead. Asset details offer **Create report** for confirmed Found / Poor or Unserviceable findings and preselect that inventory.

Committee report rows preserve `source_type = inventory_physical_verification`, the verification's `source_id` and `physical_verification_id`, and the inventory session. `scan_source_id` records optional scan evidence. After an inspector confirms Unserviceable, the report row links its `disposal_case_id`; report-specific disposal navigation uses that case ID. A physical verification ID is never treated as an inventory scan ID or disposal case ID. Shared inventory report finalization still applies to these cases. Return cases keep their existing standalone-report path.

No schema change is needed for these report sources; the existing finding, assignment, case, and saved report metadata retain their identities.

Inspectors see these explicitly linked assignments as **Inventory report**, including assignments without a scan ID. An issued asset still requires physical receipt and the required return inspection before actual disposal. A completed, verified return confirming the same condition preserves the original report assessment; an incomplete return, different condition, unrelated newer inspection, or newer committee finding blocks disposal. The original finding and report versions remain preserved.

The isolated backend suite passed **360 tests with 2,263 assertions**. Five full-flow tests exercise the real in-process inspection and disposal endpoints using a private SQLite fixture, covering no-scan report completion, report finalization requirements, changed findings, inspector permissions, active accountability, and the completed return inspection. Eligibility and inspection service tests also cover helper scans, clerk assignments, Good/Missing/Recheck exclusions, report claims, optional scan evidence from the correct inventory, and retained history. MariaDB metadata verification is replaced only within the fixture; business guards stay active.

All **144 frontend tests**, targeted lint, and the production build passed. The tests cover an unscanned committee finding's linked case, exclusion of an unlinked finding from disposal navigation, separate committee/scan evidence, shared-report prerequisites, and inspector classification. The browser walkthrough below remains necessary because automated rendering is unavailable in the current environment.

A changed finding after a report is locked stops disposal. The current interface does not provide an audited way to reopen a finalized report and withdraw its associated approvals; that correction workflow remains a separate improvement. Do not bypass the evidence checks or edit saved report history to resolve it.

## Create report: compact preparation

As **Clerk Inventory**, open **Reports > Unserviceable Property Reports > Create report**. The main page shows saved reports; eligible batches appear in the creation dialog. Filter by inventory activity, form, fund, year, or search. Choose **Use batch** to include the entire batch. Different activities, funds, forms, and recorded holders stay separate, with up to 200 assets per batch. An invalid cost or unregistered fund must be corrected before its batch can be used.

The preparation dialog shows the batch name, report date, form, fund, accountable officer, preparer, and station together. One table shows **Property number**, **Asset / Description**, **Acquired / Cost**, **Reported condition**, and **Findings**. The count, acquisition total, and confirmation are below it; **Save draft** and **Submit for review** stay in the footer. The three numbered sections and duplicate asset listings are removed. Depreciation and impairment remain in custodian review.

Searching the table changes only displayed rows; every included asset remains in the report. Refreshing a separated report preserves its retained subset. Existing manual drafts still allow explicit selection in the same table. **Choose another batch** is available before the first save and asks before discarding changed details. Selecting a new batch clears saved-report filters so the new draft remains visible after saving.

The **Create report** action in committee finding details opens batch selection for that inventory, including both forms. Saved reports, print output, historical versions, and submitted workflow progress retain their existing views. Switching from batch selection to preparation stays in one dialog and moves focus to the form. Loading failures show a retry action in the dialog.

Practice checks: create a report from one PPE batch and one semi-expendable batch; verify each table includes its full batch. Search for one property number and confirm the full count and submit membership remain unchanged. Try a missing-cost/unregistered-fund batch and a filter with no matches. Check the committee-finding entry point, returning to batch selection with unsaved edits, draft continuation, and the custodian review after submission. Verify keyboard focus, Escape, and horizontal table scrolling on a narrow screen.

## Saved report views

New PPE and semi-expendable reports receive **UPR-YYYYMMDD-XXXXXXXX** numbers on their first save or submission. **UPR** means **Unserviceable Property Report**; the date is the creation date and the final eight characters are the generated identification code. The same saved number is used by the report list, version history, print form, and disposal references. Existing reports retain their original number, including older **SHARED** numbers, when they are edited or processed.

The saved-report list displays a generated batch name as **Inventory 2026 — Batch 1**, with **1 asset · General Fund (GF) · PPE** below it. Asset counts use singular/plural wording; fund names come from registered fund metadata, with GF/STF label fallbacks and other unknown funds shown by their recorded code. Custom batch names retain their wording. This display formatting leaves saved batch names, report versions, and printed forms unchanged.

Opening a submitted or saved read-only report provides four tabs:

| Tab | Contents |
| --- | --- |
| Overview | Current stage, next responsible person, relevant progress counts, asset count and acquisition total, report details, inspection assignment, and collapsed signatories. Custodian review, assignment, correction, separation, locking, and completion actions stay here when the current report is editable. |
| Assets | A compact property number, asset, reported condition, inspection status, and cost table. **View details** expands saved acquisition, accounting, observation, inspection, appraisal, and disposal facts in the same table. Other inspection outcomes remain accessible below. |
| History | One activity and version table, latest first, including draft saves. Actor, recorded time, selected/latest badges, and version navigation replace the separate activity and history sections. |
| Print preview | The original report form for the selected saved version, with its status clearly shown. **Print / Save PDF** stays available in the dialog header. |

The report number appears once in the dialog header. **View workflow** expands the seven stages. Pending custodian review does not show unused inspection/disposal counters; later stages show relevant counts. Historical versions show their saved stage and hide live progress and workflow actions.

Asset rows preserve the saved values. Unknown Accounting amounts show **Awaiting custodian entry** before review, then **Not recorded** when reviewed or locked without a value. Recorded zero stays zero; semi-expendable depreciation remains **Not applicable**. Missing pre-lock signatories say **To be completed before report locking**.

Custodian edits and inspection assignment details stay in memory when switching tabs. Assets and History continue to show the saved baseline until the changes are saved. Printing is blocked while edits remain unsaved; closing, changing versions, refreshing, or navigating away asks before discarding them. **Save review** saves the review fields; **Accept / Assign Remaining Inspections** saves assignment details. **Continue review** resumes the current custodian workflow after viewing History. Clerk drafts retain the compact preparation editor, with **View saved report** available after saving and **Continue editing** available on the current read-only draft.

Practice checks: open a Pending Custodian Review report and check all four tabs; expand an asset and confirm its saved details, including zero and unknown amounts. View an older version and compare its print form with the current version; verify old snapshots have no workflow actions. Enter custodian review or assignment details, switch tabs, and confirm they remain present while Print is blocked. Save or accept as appropriate, then verify the new history entry. Check tab navigation with Left/Right arrows and Home/End, Escape, header controls, and horizontal scrolling on a narrow screen. The preview grows to its form height so the dialog remains the main vertical scroll area.

## Accountable officer and custodian accounting review

The accountable officer is the person responsible for the assets, while **Prepared by** remains the clerk who creates the report. A new automatic report fills the officer from the active issuance's accountability document only when every included asset resolves to the same fully named recipient. An office name, report preparer, incomplete person, or unresolved custody record is not used as a substitute. The clerk can confirm or correct this suggestion before submission. Refreshing observations preserves the entered name.

When no reliable single holder exists, enter the responsible officer manually. Once the custodian confirms the name, it becomes read-only for clerk corrections; the custodian can correct it during the next review. Assets with different recorded holders keep their separate automatic report groups.

As **Property Custodian**, open **Reports > Unserviceable Property Reports**, then open a submitted or inspected report. The **Custodian report review** section lets you confirm the accountable officer and enter depreciation and impairment using amounts verified by Accounting. **Save review** saves a new version without advancing the report stage. Accepting the inspection assignment or locking the reviewed report also saves those review details atomically. Signatories and batch confirmation retain their existing final locking step.

Clerk preparation has no financial inputs. Saved submitted and historical reports display financial amounts as read-only. The server also rejects clerk attempts to enter or change these amounts. Returning a report for correction preserves the custodian's reviewed amounts and signatories when acquisition data remains unchanged.

A blank amount means **Not recorded**; a verified zero is stored as zero. Depreciation is not applicable to the semi-expendable form. Amounts must be non-negative, and depreciation plus impairment cannot exceed acquisition cost, using currency precision. Carrying amount remains blank until the applicable deductions are recorded. This feature does not estimate depreciation or impairment. If acquisition cost or date changed, return the report for correction; refreshed acquisition data clears stale amounts for a new custodian review.

Each review records its actor, time, and action in the saved snapshot and version history. It preserves source observations, inspection findings, appraisals, excluded outcomes, and report membership. Stale versions are rejected. No new table, column, or migration is needed.

Practice checks: use a batch whose assets share one active issuance recipient and confirm auto-fill; repeat with missing and conflicting custody records and confirm manual entry. Submit as a clerk with blank amounts, then save a custodian review with depreciation and a verified zero impairment. Confirm the officer and amounts in an older and current version, return for correction, and verify the clerk cannot change them. Change acquisition cost in the practice environment and verify correction clears stale amounts. Test an invalid deduction total and a stale report version; neither should create a new version. Complete the inspector and final locking steps and compare the saved report with its print output.

## Practice account passwords

Create Active Clerk Inventory, Property Custodian, and Inspector accounts through Admin > User Management > Add User in the practice deployment. A Technician account is optional for repair follow-up.

Account creation and password reset show a **Save temporary password** dialog containing the username and newly generated password. Use **Copy password** or select and copy the password manually, then choose **I saved the password**. The dialog stays open after the success toast disappears. The End Users screen uses the same dialog.

There is no fixed reset password. If the server response omits the generated value, the dialog shows **Temporary password unavailable** with recovery instructions. Refresh the application to load the current version before trying the test account's reset again. Passwords are not saved in browser storage or included in success toasts. Repeated create/reset clicks are blocked while the request is pending.

User Management and End Users also show a password status:

| Status | Meaning |
| --- | --- |
| Temporary password — awaiting user change | A tracked account creation or reset issued the current temporary credential. |
| Password changed by user | The user successfully replaced their password with a different value through the profile/settings password form. |
| Password status unknown | The account has no reliable tracked credential event, including older/imported accounts. |

Use **Refresh accounts** to check status after a user changes their password in another browser. **Reset and show temporary password** replaces the existing password and opens the newly generated value; it cannot retrieve a previously issued password. Resetting again returns the status to awaiting user change. If you only need to check whether the user changed their password, read the status rather than resetting it.

Status tracking starts with new credential events and does not infer the state of existing accounts. It uses structured metadata in `audit_trail.details`; it adds no table or column and records neither plaintext passwords nor password hashes in the audit. Creation/reset paths for User Management, End Users, and technician creation in Data Management record the state atomically with the account write. Login compatibility rehashing does not mark a password as user-changed. Self-service changes reject reuse of the current password.

For a practice check, create an account and confirm its awaiting-change status. Sign in with its temporary password, change it through the profile/settings form, then refresh the administrator's account list and confirm **Password changed by user**. Reset the account once and confirm the status becomes awaiting-change again. Existing untracked accounts should stay **Password status unknown** until a tracked reset or user change occurs.

Password-status verification passed five frontend tests, targeted lint, and the production build. At that implementation stage, the isolated backend suite passed 332 tests with 1,969 assertions; its focused credential, audit, rehash, and authentication checks passed 22 tests with 119 assertions. The latest combined verification is listed below.

The isolated browser regression script is `inventory-frontend/scripts/temporary-password-browser-smoke.mjs`. It uses mocked account responses and covers the updated action labels and status refresh. Its syntax check passed. The local Edge debugging connection timed out before rendering during the display-fix verification, so the dialog and status still need a manual visual check. No actual accounts were created or reset during verification.

## Recommended acceptance walkthrough

Use a staging database or isolated test environment and test accounts for Clerk Inventory, Property Custodian, Inspector, and Technician. Do not use actual asset disposal records for practice.

1. Prepare one report with three initially flagged assets from the same activity, fund, form, and accountable officer.
2. Submit as the clerk; review and assign as the custodian. Use the report link as the assigned inspector. Confirm another inspector cannot see these assignments.
3. Record one serviceable outcome, one Poor/repair outcome, and one unserviceable outcome. Confirm the Poor asset enters the existing repair assessment process.
4. Separate outcomes as the custodian. Confirm only the unserviceable asset remains for disposal, the other two findings remain visible, and the preceding report version still contains all three original rows.
5. Confirm the retained list stays fixed when refreshed or returned for correction. Check a report with no remaining unserviceable items closes without disposal.
6. Confirm and lock the retained report. Follow its disposal link and record the approved method. Confirm approval does not archive the asset.
7. Check completion requirements. Where test data includes active accountability, inspection, or transfer, confirm both the displayed blocker and the server's rejection. Resolve those holds through their normal workflows.
8. Record the test asset's actual disposal with its date, reference, remarks, and sale evidence where applicable. Confirm the asset becomes archived, then refresh and create the completed report.
9. Compare the reviewed report, completed report, and their print/PDF outputs. Repeat approval with a saved return/legacy report to check its different prerequisite wording.
10. Check keyboard navigation, dialog focus, narrow screens, and recovery after a failed request.

For the committee-finding path, repeat the walkthrough with an assigned inventory containing a Found / Unserviceable asset with **no scan**, a Found / Poor asset with a scan, a serviceable asset, a Not Found asset, and a Needs Recheck asset. Confirm only the first two appear in the assessment list, with committee evidence and independent QR labels. Try a list search with no matches, and check the separate empty-list guidance when all eligible observations already belong to reports. After inspector confirmation, follow the unscanned asset's disposal action and confirm it opens the linked disposal case rather than an unrelated scan or older case for the same asset. Verify return cases still accept their appropriate saved report.

## Best next implementation

Add server pagination and report/source filtering to the disposal queue. Its existing response returns only the newest 200 combined records; client-side filters cannot retrieve older records outside that response. Keep report-specific links reliable by filtering at the server before pagination, and test with more than 200 mixed-source records.

After that, separate requests for clarification from rejection for repair, and add an audited way to withdraw abandoned drafts without losing their history.

## Verification limits

The latest isolated SQLite backend suite, including custodian accounting review, officer suggestions, committee-finding reports, disposal workflow, and password-status changes, passed **369 tests with 2,410 assertions**. The saved-report view update passed all **161 frontend tests**, targeted lint, and the production build. Isolated rendered-markup checks verified compact Overview and Assets views, collapsed workflow, historical action protection, consolidated history, accessible tab/panel relationships, saved print preview, and unchanged snapshots without network requests. Earlier compact-preparation checks also verified one clerk asset table, explicit manual selection, confirmed officer protection, whole-batch filters, legacy inventory-year fallback, invalid-batch blocking, and unavailable-inventory recovery. New review coverage includes missing/conflicting holders, manual names, role restrictions, null versus zero amounts, currency boundaries, stale versions and acquisition data, exact retained membership, transactional rollback, and preserved report history.

Automated browser rendering could not complete because the local Chromium debugging connection timed out before rendering. The role walkthrough and visual checks above remain necessary before deployment or the defense demonstration. No production workflow requests or database migrations were performed for these improvements.
