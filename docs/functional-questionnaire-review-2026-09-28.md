# Functional and security test instrument review

Reviewed `Functional-Security-Testing-Questionnaire.docx` against the current application source and the Testing and Evaluation section of `Development-of-a-Physical-Count-of-Property-and-Equipment-Inventory-Management-System-of-BISU(ongoing) (4).docx`.

**Verdict: a useful, substantially aligned draft, but not ready to use unchanged as the final test instrument.** The instrument covers the main workflows and separates supplementary maintenance from primary evaluation. It needs reproducible test procedures, actual-result/evidence fields, updated lifecycle coverage, and resolution of conflicting permission expectations.

This was a document/source review, not execution of the questionnaire. No test outcomes were filled in and the original Word document was not modified. Source behavior is not automatically the intended requirement: if a documented denial is the approved requirement, retain it and fix the implementation instead of changing the test to pass.

## Counts and scoring

The current functional scenario counts match their denominators:

| Table | Scenarios | Scoring scope |
| --- | ---: | --- |
| X.1 User accounts and reference data | 14 | Primary |
| X.2 Asset registration and accountability | 8 | Primary |
| X.3 Physical count and discrepancy handling | 13 | Primary |
| X.4 Transfer | 6 | Primary |
| X.5 Return | 8 | Primary |
| X.6 Maintenance | 6 | Supplementary integration |
| X.7 Inspection | 6 | Primary |
| X.8 Disposal | 5 | Primary |
| X.9 Lifecycle | 6 | Primary |
| X.10 Reports | 7 | Primary |

Primary total is **73**, excluding the six maintenance cases. Security has **25 primary** and **7 supplementary** cases. These counts describe the current rows; additions or split cases require updated denominators.

Add explicit instructions: mark each executed case Passed only when the observed result meets every specified expected result, otherwise Failed. Record unexecuted/blocked cases separately; do not treat them as passed or silently remove them to improve a score. Report execution completion and explain any approved scope exclusions. Functional, security, supplementary integration, and SUS results stay separate.

The manuscript requires one-decimal rounding (body paragraph 277), but this standalone instrument does not state it. Include: `Functional Score = Passed primary cases / Total primary cases x 100`, rounded to one decimal before interpreting the existing bands. Apply an explicit denominator and formula to each separately reported score. The bands 0-25, 25.1-50, etc. work for one-decimal scores; alternatively use continuous intervals. Identify the quality rubric's source or label it researcher-defined, rather than implying it is a standardized validated scale.

## Corrections and ambiguities

| Location | Finding | Suggested correction |
| --- | --- | --- |
| All functional tables | Only scenario, expected result and status are supplied. The manuscript (paragraph 273) also promises procedure/input and actual result. Repeated feature numbers do not uniquely identify test cases. | Add unique case ID, tester role, prerequisites/test data, steps/input, actual result, Passed/Failed status, evidence reference and defect/retest reference. Tester, date, build and platform can be recorded once per execution sheet. |
| Security: Property Custodian access control | The blanket denial of account **and reference-data management** is ambiguous. Custodians with asset-management access can read and add article, classification/category, fund, office, location, supplier and unit reference values. They cannot use that exception to update/delete reference data. | Split Admin-only account/permission access from allowed asset-registration reference additions and denied reference updates/deletes. If all reference creation is intended to be Admin-only, document and fix the current exception. |
| Security: Clerk access control | The instrument combines denial of inventory finalization, disposal finalization and valuation. Current inventory report endpoints permit Clerk final exports and preserved versions when physical verification requirements are satisfied. Disposal access is separately restricted. | Separate authorized physical-count report generation from disposal processing/valuation. Define whether "finalize" means software export/version generation or institutional authorization; these are different actions. |
| Security: Head Technician access control | Expected denial of all Technician account management conflicts with backend access allowing Technician accounts within the Head Technician's specialization. Permission administration has separate Admin checks. | Split account administration from permission administration and confirm the intended role matrix. Do not assume a hidden UI control proves the corresponding API is denied. |
| X.1 Audit Trail | "Applicable account or reference-data action" does not identify the operation. Account changes have explicit audit recording; no audit write was found in the reference-data controller inspected. | Name a specific audited account operation and required actor/action/time/details. Test reference-data auditing separately if it is required; treat missing logging as an implementation gap, not a passed case. |
| X.2 Accountability document | Expected PAR/ICS selection says "based on asset classification." The current issuance code selects ICS below an asset value of 50,000 and PAR at/above 50,000. | State the implemented value criterion and test the boundary with suitable fixture records, or explicitly establish a different approved requirement. This is a code-alignment observation, not a validation of accounting policy. |
| X.3 Offline scanning | "Synchronized when connectivity becomes available" may imply continuous automatic reconnection behavior. The mobile implementation invokes sync at scanning-screen initialization and through the Sync action. | Restore connectivity, tap Sync (or reopen the scanning screen), then confirm successful upload, no duplicate count and an updated queue state. |
| X.9 Gemini explanation | "Returned when available" does not define a reproducible pass result and can conceal provider failure. | Separate configured-provider success from provider unavailable/error cases. Success requires a returned, evidence-grounded explanation; failure requires a clear error while required actions, responsibilities and follow-up remain available. |
| X.9 Lifecycle notification | Only the concerned End User is mentioned. Current lifecycle notices also serve active Property Custodians and use current issuance ownership. | Check Custodian and current accountable End User recipients, unchanged-finding deduplication, and removal of prior recipient access after transfer. |
| X.9 Lifecycle audit | "Applicable lifecycle-monitoring action" could be mistaken for merely reading or recalculating an assessment. | Use a specific action such as recording a lifecycle review or applying an Admin rule change; verify the attributable audit event. |
| X.6 Maintenance integration | Most rows exercise maintenance alone, although the manuscript excludes standalone maintenance from the primary evaluation and promises integration with lifecycle, returns and disposal. | Retain these as supplementary checks, and add explicit repair-to-lifecycle, resulting-condition update, maintenance-hold accountability, and beyond-repair-to-review integration cases. |
| Security: direct restricted access | Redirecting/hiding a page does not establish protection of the underlying data/action endpoint. | Pair UI checks with direct requests under the tested role. Verify no protected data is returned and rejected mutations leave records unchanged. |

Relevant implementation evidence:

- [Custodian reference-data exception](../backend-laravel/app/Http/Controllers/Api/DataManagementController.php): `canManageDataManagement()` permits selected GET/add operations for asset managers.
- [Inventory report generation](../backend-laravel/app/Http/Controllers/Api/ReportsController.php): `store()` checks `inventory_reports.generate`; `physicalCountPpeReport()` checks unresolved verification and reopened-count readiness.
- [Role capabilities](../backend-laravel/app/Http/Controllers/Controller.php): `roleCan()` includes inventory reporting for Clerks.
- [Head Technician account scope](../backend-laravel/app/Http/Controllers/Api/UsersController.php): `ensureUserManager()` and `ensureCanManageTargetUser()`.
- [Issuance document selection](../backend-laravel/app/Http/Controllers/Api/IssuanceController.php): `asset_value < 50000` selects ICS.
- [Mobile synchronization](../pcpe_scanner_app/lib/main.dart): `_syncQueuedScans()` at initialization and the Sync callback.
- [Lifecycle rule application](../backend-laravel/app/Services/LifecycleRules.php) and [review recording](../backend-laravel/app/Http/Controllers/Api/LifecycleReviewsController.php): explicit audit events.

## Lifecycle coverage to add or substitute for the broad X.9 rows

Use independent fixtures and unique case IDs. Threshold cases must record the active configuration and hold unrelated factors constant; avoid relying on today's age of a live asset.

| Suggested case | Procedure / condition | Expected result |
| --- | --- | --- |
| LC-01 | Assess known age, Good condition, no frequent repairs, and reconciled verification/issuance | Computed age, useful life and base risk match the configured rule. Record exact fixture inputs and expected values. |
| LC-02a-d | With default 80% warning threshold, test below 80%, at 80%, at 100%, and above 100%, with unrelated escalation factors absent | Normal, Warning, Critical and Overdue respectively. Treat each boundary as a separate case. |
| LC-03 | Assess a young Good asset with office/person or issuance discrepancy | Accountability action is shown; physical lifecycle risk is unchanged by the discrepancy. |
| LC-04 | Record changed observed room for a Mobile/shared asset without a custody discrepancy | Observation is retained; movement alone does not produce a fixed-location mismatch. |
| LC-05 | Record an unexpected location for a Fixed asset | Reconciliation action appears; the location mismatch alone does not increase physical risk. |
| LC-06 | Compare committee-confirmed Not Found with an overdue verification schedule | Absence follow-up and scheduled-verification action are distinct; overdue verification alone does not establish absence. |
| LC-07 | Open an unclassified asset's lifecycle detail | Fixed/Mobile classification action appears; no type is silently assigned. |
| LC-08 | View a New-condition asset at/past its useful-life benchmark | Condition-review prompt appears, without automatically changing condition or risk. |
| LC-09 | Record Continue monitoring with a future review date while physical verification remains overdue | Review/date are retained and outstanding verification remains visible/actionable. |
| LC-10 | Open What needs attention without requesting AI | Required actions, responsible roles and available review date are visible immediately; detailed instructions can be expanded. |
| LC-11 | Generate Explain these actions with AI with the provider available | Explanation is displayed beneath the checklist; checklist, responsibilities, date and risk remain unchanged. Verify content against evidence, not just that text exists. |
| LC-12 | Simulate provider failure | Error is displayed; checklist/review data remain usable. Existing stale text is not represented as current. |
| LC-13 | Supply a controlled unsupported response claiming required verification is complete | Unsupported text is replaced with recorded-evidence fallback and the correction is identified. This is a controlled integration test, not proof of all possible AI-output safety. |
| LC-14 | Change supporting evidence after generating an explanation | Stale explanation is identified; regeneration uses updated evidence. |
| LC-15 | Preview a valid Admin rule change, then apply with the required reason/confirmation | Preview has no saved effects; apply versions the settings, recalculates affected assessments and records an audit event. Test unauthorized and stale-preview rejection separately. |
| LC-16 | Record a review, refer for inspection, complete inspection, then record follow-up | Appropriate review queues and linked findings update; historical reviews remain preserved. |

Add relevant report cases if these are evaluated outputs: transfer document, returned-property receipt, and semi-expendable-property issued report. The existing X.10 cases already cover the main physical-count and unserviceable reports; additional scope should be traceable to the approved requirements rather than adding every optional screen to the primary score.

## Suggested execution-sheet format

`Case ID | Objective/requirement | Role | Preconditions/test data | Steps/input | Expected result | Actual result | Status | Evidence/defect reference`

Record tester, execution date, build and web/mobile platform in the sheet header. Use designated test accounts and non-sensitive fixtures. Keep this **Functional and Security Test Checklist / Test Case Evaluation Form** distinct from the separate SUS questionnaire; its results come from observed execution, not agreement ratings.
