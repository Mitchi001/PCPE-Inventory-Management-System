# Report workflow corrections - 2026-09-24

These rules supersede the correction and sales-entry behavior in shared-unserviceable-workflow.md.

- Custodians may close an inspected report as `closed` with a reason when every current finding is serviceable or repairable. Closure preserves history and does not dispose assets, end accountability, or cancel maintenance.
- Header/financial corrections retain findings for unchanged items only when the linked completed inspection, latest inventory source, and current asset condition still match. Custodian acceptance rechecks them and assigns only remaining items. All retained results return the report directly to `inspected`. New observations or changed physical details require inspection again.
- Mixed-result reports can be returned for removal of serviceable/repairable rows without repeating valid inspections of retained assets. Removed rows remain in prior versions.
- Inventory items in a clerk report cannot use the separate generator or a standalone report for disposal approval. Separate generation remains available for return cases and legacy inventory items without a clerk report. Earlier snapshots remain readable and unchanged.
- Completed report OR numbers and sale amounts come exclusively from the disposal record. This also applies to the separate generator. Report payloads cannot override these values. Earlier saved versions remain immutable.
- Maintenance hold may retain one active issuance while awaiting physical return. Lifecycle checks permit this and still flag duplicate issuances and in-stock assets with active issuance.
- Asset filters distinguish Poor from Unserviceable. The dashboard aggregate is labeled Poor / Unserviceable. Unserviceable assets on hold display Pending Disposal Review.
- New report entity/station defaults use the configured campus name. Existing snapshots retain their original headers.

No schema change or historical data backfill is required.
