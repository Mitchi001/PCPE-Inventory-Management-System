# Asset lifecycle explanation update

The details modal now shows one service-life progress bar. The frontend's fixed 10/25/40% life deductions and 160% display cap were removed. The overview separates the configured benchmark, recorded condition, and latest review decision/date. Exceeding the benchmark does not establish that an asset is unserviceable. Risk rules and stored reviews are unchanged.

AI explanations use the current assessment, latest recorded review, its live linked inspection status and completed findings, the most recent completed inspection, and latest assignment. Batched database reads scope evidence to each asset and exclude unfinished/cancelled inspection findings. Missing optional storage supplies empty evidence; no migration is needed.

The prompt distinguishes age, recorded condition and physical-count verification, respects review decisions and follow-up dates, and does not authorize replacement, disposal, or service-life extension. User-entered findings are treated as evidence, not instructions. The three displayed sections are Current assessment, Evidence and gaps, and Next action. Existing JSON field names remain compatible with configured providers.

The narrative cache includes the complete input, evidence, date and prompt version. The UI retains generated time and marks an explanation outdated when refreshed assessment/evidence or latest review/status differs. Existing 15-second refreshes detect changes; this is not a push notification. Failed regeneration preserves the old explanation and its outdated warning. Actual physical-count dates are distinguished from scheduling baselines.

Validation uses mocked AI responses and synthetic browser records, plus isolated SQLite backend tests. No live AI request is needed for these checks. To check the configured provider manually, open the laptop's details and generate the explanation: it should reflect the completed inspection and latest monitoring decision while keeping any unresolved count issue separate.

## Rule evidence and validation

`LifecycleEvidence` now supplies separate `confirmed_missing`, `physical_count_overdue`, verification status/due date, condition/age validity, and categorized evidence. The existing combined snapshot flag remains for compatibility with risk scoring; it is not presented to the AI as proof of absence. A recent committee finding of not found can therefore coexist with a future scheduled verification date. The configured risk thresholds and escalation weights are unchanged.

Invalid/missing/future acquisition dates and unknown condition records produce `needs_validation`. Snapshot numeric columns retain legacy-compatible storage, while the API returns null age/progress when age is unknown. The UI hides that progress bar, avoids a Normal/Good interpretation, labels the rating provisional, and routes the asset to Needs review. Correcting source records clears validation on reassessment. A validation review does not change the source data automatically.

Rule evidence separates age, condition, maintenance, verification and record discrepancies, including configured thresholds, acquisition/baseline dates and verification due dates where available. These are monitoring criteria, not a validated prediction of physical failure.

`LifecycleNarrativeGuard` checks generated references, ISO dates, follow-up dates, inspection/date associations, explicit risk/condition/decision statements, confirmed-absence claims and approval claims. Rejected fields use recorded evidence fallbacks, identified in the UI. The next-action field is composed from the recorded decision whenever a review exists; incomplete records always require validation. These deterministic and pattern checks improve grounding but cannot prove the truth of arbitrary generated prose. Institutional review remains necessary for policy thresholds and actual replacement decisions.

No schema migration or live AI request is required. The prompt/cache version changes automatically invalidate older provider responses.
