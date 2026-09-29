# Lifecycle review validation and acceptance guide

Validation date: September 27, 2026. **Automated validation passed; institutional/user acceptance is pending.**

Open [the printable validation pack](lifecycle-review-validation.html) for the diagram, test matrix, screenshots and Custodian checklist. The existing thesis Word manuscript has not been edited.

## Completed checks

- Backend: **10 tests, 98 assertions, zero failures/errors** in `LifecycleReviewsTest`. Machine-readable results: [JUnit XML](lifecycle-review-test-results.xml).
- Browser: the actual React lifecycle components passed checks with a mocked API and synthetic records, including all three outcomes, completed-inspection display, review history, overdue follow-ups and rescheduling, failed-save retention, retry submission keys, filtering, desktop/mobile layout, all-normal display and load-error handling.
- No production asset, review, inspection, audit, notification or disposal record was created or changed during this validation. Backend tests use SQLite in memory. Browser scenarios use fixture data. Date progression is simulated in those fixtures.

These checks supplement the earlier implementation validation. They are not evidence of a complete authenticated browser-to-MariaDB run, actual physical inspection, campus acceptance, or SUS results. The inspection integration test invokes the real submission handler directly because its public entry point initializes MySQL-specific tables; creation and history retrieval use the actual review API routes.

## Four workflow cases

| ID | Scenario | Expected result | Automated result | User acceptance |
|---|---|---|---|---|
| LR-01 | Warning asset: continue monitoring | Save findings, remarks, reviewer and next date; retain risk and useful life | Passed; backend and browser | Pending |
| LR-02 | Critical/Overdue asset: refer for inspection | Create/link assignment; notify Inspector; accept inspection findings; display Completed status and findings in review history | Passed; backend handler integration and browser display | Pending |
| LR-03 | Recommend replacement assessment | Record recommendation; no purchase, disposal case, useful-life extension or automatic risk/status change | Passed; backend and browser | Pending |
| LR-04 | Follow-up becomes due | Latest due review enters queue and responsible Custodian feed; next recorded review clears that reminder while preserving history | Passed; backend notification endpoint and browser queue | Pending |

Additional backend coverage checks unauthorized access, disabled lifecycle access, invalid fields/dates, retired and new Normal assets, mismatched asset links, inactive/non-Inspector recipients, duplicate requests, stale history, active-inspection reuse and reminder fallback when the reviewer account is inactive.

One initial Warning fixture was correctly classified Critical because its physical-count verification was overdue. The fixture was corrected to include a recent verified count. Application rules were not changed to force the expected result.

## Run with the Property Custodian

Use an isolated acceptance-test deployment with synthetic assets and test Custodian/Inspector accounts. Do not change real acquisition dates, condition findings, server time or live review dates to force a test scenario. Record the deployment URL, build identifier, date, browser and tester names before testing.

1. **LR-01 — Monitoring.** Select a Warning asset under Asset Life Cycle → Service-Life Review → Record review. Choose Continue monitoring. Enter assessment findings, supporting remarks and a future next review date. Save, close and reopen Review / History. Confirm the saved content, reviewer and date; compare the asset's risk and useful life before/after.
2. **LR-02 — Inspection.** Select an eligible asset under Replacement Review → Record review. Choose Refer for inspection and select a test Inspector, or link an active inspection for the same asset. Save. Sign in as that Inspector and locate the assignment in the existing assigned-inspections workspace. Complete the test inspection with findings. Sign back in as Custodian, reopen Review / History and confirm Completed status and the findings. Record the next follow-up. Do not treat this fixture as evidence that a real physical inspection occurred.
3. **LR-03 — Recommendation.** Choose Recommend replacement assessment on another eligible asset. Enter the reason and next-review date. Confirm the saved recommendation appears in history and the asset has not been marked disposed, its useful life extended, or a purchase approved. Any later disposal assessment continues through the established workflow.
4. **LR-04 — Follow-up.** Use a prepared due review in the isolated deployment, or wait for a test review's scheduled date. Confirm the Custodian's in-app reminder and Follow-ups status. Record another review with a future date. After the feed refreshes, verify that this review's reminder clears, other due reminders remain, and earlier reviews remain visible.
5. **Usability and role check.** Have the Custodian and Inspector perform the tasks without developer intervention. Record confusing labels, missing information, time taken if measured, and the exact action that caused any error. Verify keyboard use and the expected device size. These observations are separate from SUS questionnaire results.

## Custodian decisions to record

- Are Continue monitoring, Refer for inspection and Recommend replacement assessment appropriate outcomes?
- Are findings, supporting remarks and the next-review date sufficient and clearly named?
- Is the recording Custodian the correct person to receive follow-up reminders?
- Does the Inspector referral and return of findings match the actual campus process?
- Is the distinction between recommendation, procurement approval and disposal processing clear?
- What review intervals should staff follow for Warning, Critical and Overdue assets? The system currently requires a future date; it does not prescribe an institutional interval.

Record **Accepted / Accepted with changes / Not accepted**, the reviewer name/role/date, and requested changes. Leave the decision pending until the responsible personnel actually review it.

## Thesis wording draft

“The lifecycle monitoring module supports documented review by the Property Custodian. Based on rule-based assessment results, the custodian records findings, supporting remarks, a review outcome and a next-review date. Outcomes include continued monitoring, referral to an Inspector and recommendation for replacement assessment. The system retains review history and audit records, links applicable inspection findings and provides in-app follow-up reminders. Recording a review does not independently revise useful life or calculated risk and does not authorize procurement or disposal.”

This supports objectives 2e (lifecycle monitoring), 2c (post-acquisition inspection) and 2f (notifications/audit records). Describe replacement as a recommendation for assessment; procurement planning and budgeting remain outside the stated scope. Add [the workflow diagram](lifecycle-review-workflow.mmd) and these functional cases to the relevant design/testing sections. Do not describe user acceptance or SUS evaluation as complete based on the automated results.

## Reproduce the automated validation

From `backend-laravel`:

```powershell
php vendor/bin/phpunit --filter LifecycleReviewsTest --no-progress --log-junit ../docs/lifecycle-review-test-results.xml
```

From `inventory-frontend`:

```powershell
node scripts/lifecycle-browser-smoke.mjs --screenshots
```

The browser script requires an installed Chromium browser and prints its screenshot directory. The pack's archived screenshots are in [lifecycle-review-evidence](lifecycle-review-evidence/). They show synthetic fixtures with mocked responses; backend persistence is evidenced separately by the tests.
