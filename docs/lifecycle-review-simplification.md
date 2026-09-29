# Simplified lifecycle review interface

The previous validation pack records the original interface. The current interface uses:

- **Needs review:** initial flagged assets, completed/cancelled referrals, replacement recommendations, increased monitoring risk, and due follow-ups.
- **Awaiting inspection:** active referrals whose follow-up is not yet due.
- **Monitoring / Follow-ups:** continued monitoring with a future review date and no increase in risk.

Assets belong to one action queue, while current lifecycle risk remains independent. An Overdue asset with a recorded monitoring decision can therefore appear in Monitoring / Follow-ups.

View review opens the latest decision, current risk, next date and linked inspection status. Record follow-up opens the editor. Decision and reason is required; Additional observations is optional. View earlier reviews expands retained history. View inspection opens one evidence section shared by the review history. Follow-ups preselect the last linked inspection when appropriate.

No database migration or changes to existing review records were needed. The API now permits empty observations and supplies the live linked inspection status. New inspection referrals use the decision/reason as assignment instructions.

Verification: 11 backend tests / 109 assertions, 3 queue-classification tests, frontend lint, and browser checks with synthetic data. Browser checks cover exclusive queue membership, completed inspection handoff, due-date transition, summary-first opening, explicit editing/cancel, optional observations, retry safety, automatic inspection links, preserved history, single inspection evidence and mobile layout. Institutional acceptance remains separate.
