# Disposal report batches and consolidated summary

New shared and custodian-prepared reports support a named batch with multiple asset rows (maximum 200 per report). PPE and semi-expendable property remain in their respective forms. The selector offers assets from one fund and supports bulk selection.

On submission or saving a custodian-prepared report, the server requires:

- A batch name and explicit confirmation of the selected activity and header/signatory scope.
- One recorded asset fund, matching the report fund header; supplied item fund values are ignored in favor of server asset data.
- An accountable officer and station for the batch.
- The existing eligibility, property classification, financial, date, and inspection checks.

The accountable officer is the named person responsible for the batch, not automatically the last assigned end user. There is no authoritative per-asset batch-officer or batch-activity field in this schema. The officer, station, activity, and signatory coverage are therefore confirmed by the preparer; they are not inferred from an issuance. The custodian reconfirms a new batch when finalizing the inspected report. This is an application grouping control, not a claim of regulatory certification.

Drafts can be saved without confirmation. Selection and header changes reset the on-screen confirmation. The snapshot stores the batch name, header scope, confirming user, and time. New batch metadata uses existing snapshot storage and needs no database migration. Existing completed reports and versions are not rewritten; older finalized reports can still complete their existing workflow.

## Consolidated summary

Property custodians can open **Unserviceable Property → Disposal Summary**. The summary lists actual dated disposal records across inventory sessions, including records with no linked report. Filters cover fund, officer, type, disposal dates, and property/report/batch search. Counts and sale proceeds are calculated once per disposal ID, independently of the number of report links.

Links identify completed reports using disposal IDs (or the asset/date for older snapshots without an ID). A finalized report can also be linked through the recorded approved disposal plan and is labeled as not yet containing completion. The linked report opens read-only and retains its original print form. Officer filtering uses linked report headers; a disposal without such a link has no inferred accountable officer.

The summary is a current view of disposal and asset records. Individual reports remain preserved snapshots. It does not merge or replace signed forms or mutate historical reports.

## Validation

- 30 report feature tests, 269 assertions: multi-asset batches, fund/type enforcement, missing fund/station, unconfirmed submissions, draft progression, preserved history, access controls, and deduplicated summary links/counts.
- Six financial-presentation and print-template tests.
- Frontend build and ESLint checks for changed components.
- Mocked Chromium checks at desktop and phone widths: matching-fund bulk selection, confirmation, draft save/submit, summary filtering and report links, direct batch selection, original print/preview, and historical views. No live records were written during these checks.
- Read-only live service check found four distinct disposal records and three with report links at validation time.

Browser check: from `inventory-frontend`, run `node scripts/shared-report-browser-smoke.mjs --screenshots` with a local Chromium installation.
