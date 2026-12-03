# Lifecycle detail summary

The asset detail dialog presents useful-life benchmark, recorded condition, latest review decision and committee physical-verification status separately. The existing lifecycle rating remains visible and its calculation is unchanged.

Outstanding actions are generated from current assessment evidence before any AI explanation is requested. They cover incomplete records, confirmed absence or overdue verification, accountability reconciliation, unclassified location assignment, and review of a New condition at or beyond the useful-life benchmark. The condition prompt does not assert deterioration, alter the condition, or increase the risk rating.

The latest completed technical inspection is shown with its reference, date and recorded findings. A technical inspection does not automatically complete committee physical verification. Verification schedules identify whether their baseline is a physical-count record, the asset's recorded last-verification date, or acquisition date; acquisition is not presented as a completed count.

Latest review and follow-up actions are displayed alongside outstanding tasks. Continue monitoring does not clear those tasks. The review button opens the existing review workflow. Detailed assessment evidence starts collapsed; all original evidence remains available.

AI next-action normalization preserves outstanding tasks as well as the latest review and follow-up date. Unsupported generated fields still use recorded-evidence fallbacks, now with a shorter evidence summary and an expandable explanation of corrected sections. Action items participate in the narrative context fingerprint, and the prompt/cache version was advanced to prevent old cached explanations from omitting current tasks.

No migration is required and this change does not modify asset assignments, condition records, useful-life thresholds or review decisions. Rebuild the frontend and refresh the lifecycle screen. Regenerate any previously displayed AI explanation to receive the updated recommendation.

Tests cover monitoring with unresolved tasks, missing versus overdue verification, condition prompts, baseline provenance, date boundaries, mobile layout, collapsed evidence, and navigation from the summary into the review workflow. Browser tests use synthetic records and mocked API responses; live provider output was not requested.

## Optional AI explanation within the checklist

What needs attention now shows a compact list of required actions and responsible roles, plus the recorded follow-up date. Longer deterministic instructions are available under View action details. Explain these actions with AI generates an optional explanation directly beneath the checklist; assessment and follow-up context can be expanded separately. The former separate AI panel is removed.

The provider receives outstanding actions as authoritative context and is asked to explain their basis without adding, waiving or reassigning work. The required checklist never comes from generated text. Existing date, condition, risk and approval checks remain; additional checks reject explicit claims that outstanding verification is complete/unnecessary or that all actions are cleared. These checks are safeguards, not a guarantee that every generated sentence is correct. The prompt/cache version is v8_explain_required_actions. No live provider request was made during validation.

Browser checks cover action ownership and date visibility, collapsed details, one embedded AI section, unchanged checklist after generation and provider failure, stale explanations, regeneration, review navigation and mobile layout.
