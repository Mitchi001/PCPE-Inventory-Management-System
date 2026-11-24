import test from 'node:test';
import assert from 'node:assert/strict';
import { refreshRetainedReportRows, reportActionBlockers, reportNextStep, reportObservationEvidence, reportStages, reportStatusLabels, reportTaskTarget, workflowStage } from './reportWorkflowPresentation.js';

const reviewed = () => ({
  id: 7, report_number: 'SHARED-TEST', status: 'inspected',
  fields: { entity: 'Campus', station: 'Station', designation: 'Accountable officer' },
  batch: { name: 'Equipment assessment' },
  workflow: { can_finalize: true, finalize_blockers: [], can_complete: false, complete_blockers: [] },
});

test('a custodian can complete locally missing header details without waiting for another saved version', () => {
  const report = reviewed();
  report.fields.designation = '';
  assert.deepEqual(reportActionBlockers(report, { confirmed: true }).finalize, ['Accountable officer designation is required in the final report header.']);
  report.fields.designation = 'Office head';
  assert.deepEqual(reportActionBlockers(report, { confirmed: true }).finalize, []);
  assert.deepEqual(reportActionBlockers(report).finalize, ['Review the batch details and confirm this report.']);
});

test('fresh header values cannot clear stale inspection evidence or mixed-outcome blockers', () => {
  const report = reviewed();
  report.workflow = { can_finalize: false, finalize_blockers: ['An inspection changed.', 'Separate repairable and serviceable outcomes.'] };
  assert.deepEqual(reportActionBlockers(report, { confirmed: true }).finalize, ['An inspection changed.', 'Separate repairable and serviceable outcomes.']);
});

test('actual disposal completion is driven by live metadata rather than the preserved row snapshot', () => {
  const report = { ...reviewed(), status: 'finalized', rows: [{ asset_id: 1, date_disposed: null }], workflow: { can_complete: false, complete_blockers: ['Record actual disposal for asset 1.'] } };
  assert.deepEqual(reportActionBlockers(report).complete, ['Record actual disposal for asset 1.']);
  report.workflow = { can_complete: true, complete_blockers: [] };
  assert.deepEqual(reportActionBlockers(report).complete, []);
  delete report.workflow;
  assert.deepEqual(reportActionBlockers(report).complete, ['Refresh this report to check actual disposal progress.']);
});

test('historical versions remain read-only even if live-looking action flags are supplied', () => {
  const report = reviewed();
  assert.ok(reportActionBlockers(report, { confirmed: true, historical: true }).finalize.includes('Open the current version before changing this report.'));
  report.workflow.is_historical = true;
  assert.ok(reportActionBlockers(report, { confirmed: true }).finalize.includes('Open the current version before changing this report.'));
});

test('task navigation retains report identity and includes only current disposal rows', () => {
  assert.deepEqual(reportTaskTarget({ ...reviewed(), rows: [{ asset_id: 11, source_id: 42 }], excluded_rows: [{ asset_id: 12, source_id: 43 }] }, 'assets'), {
    tab: 'assets', reportId: 7, reportNumber: 'SHARED-TEST', assetIds: [11], recordKeys: ['inventory_count:42'],
  });
});

test('committee-finding report disposal links use linked case IDs rather than physical or scan observation IDs', () => {
  const report = { ...reviewed(), rows: [
    { asset_id: 11, source_type: 'inventory_physical_verification', source_id: 42, physical_verification_id: 42, scan_source_id: null, disposal_case_id: 90 },
    { asset_id: 12, source_type: 'inventory_physical_verification', source_id: 43, physical_verification_id: 43, scan_source_id: 91 },
    { asset_id: 13, source_type: 'inventory_count', source_id: 44 },
  ] };
  assert.deepEqual(reportTaskTarget(report, 'assets'), {
    tab: 'assets', reportId: 7, reportNumber: 'SHARED-TEST', assetIds: [11, 12, 13], recordKeys: ['disposal_case:90', 'inventory_count:44'],
  });
});

test('an uninspected committee finding cannot fall back to a different case for the same asset', () => {
  const report = { ...reviewed(), rows: [{ asset_id: 11, source_type: 'inventory_physical_verification', source_id: 42, disposal_case_id: null }] };
  assert.deepEqual(reportTaskTarget(report, 'assets').recordKeys, []);
});

test('observation evidence distinguishes committee confirmation from QR scan availability', () => {
  assert.deepEqual(reportObservationEvidence({ source_type: 'inventory_physical_verification', physical_verification_id: 42, scan_source_id: null }), { evidence: 'Committee finding', scanLabel: 'No QR scan recorded' });
  assert.deepEqual(reportObservationEvidence({ source_type: 'inventory_physical_verification', physical_verification_id: 42, scan_source_id: 8 }), { evidence: 'Committee finding', scanLabel: 'QR scan recorded' });
  assert.deepEqual(reportObservationEvidence({ source_type: 'inventory_physical_verification', physical_verification_id: 42 }), { evidence: 'Committee finding', scanLabel: null });
  assert.deepEqual(reportObservationEvidence({ source_type: 'inventory_count', source_id: 8 }), { evidence: 'Scan observation', scanLabel: 'QR scan recorded' });
  assert.deepEqual(reportObservationEvidence({ source_type: 'inventory_count', source_id: 8, physical_verification_id: 42 }), { evidence: 'Committee finding', scanLabel: 'QR scan recorded' });
});

test('report locking has a separate stage and next action from actual disposal', () => {
  assert.equal(reportStatusLabels.finalized, 'Reviewed report locked');
  assert.equal(workflowStage('inspected'), 3);
  assert.equal(workflowStage('finalized'), 4);
  assert.equal(reportStages[4], 'Approve disposal method');
  assert.equal(reportStages[5], 'Record actual disposal');
  assert.equal(workflowStage('completed'), 6);
  assert.equal(reportNextStep('finalized').owner, 'Property Custodian');
  assert.match(reportNextStep('finalized').instruction, /actual disposal/);
  assert.equal(workflowStage('closed'), -1);
});

test('refreshing a separated report keeps its retained subset and financial entries', () => {
  const refreshed = refreshRetainedReportRows([{ asset_id: 11, depreciation: 20, impairment: 3 }], [
    { asset_id: 11, property_number: 'Updated property' },
    { asset_id: 12, property_number: 'Previously excluded or newly eligible' },
  ]);
  assert.deepEqual(refreshed, { rows: [{ asset_id: 11, property_number: 'Updated property', depreciation: 20, impairment: 3 }], missing: [] });
  const unavailable = { asset_id: 11, property_number: 'Unavailable retained asset' };
  assert.deepEqual(refreshRetainedReportRows([unavailable], [{ asset_id: 12 }]), { rows: [unavailable], missing: [unavailable] });
});

test('a new disposal case for an asset cannot replace the source evidence of a retained report', () => {
  const original = { asset_id: 11, source_type: 'disposal_case', source_id: 20, depreciation: 0 };
  assert.deepEqual(refreshRetainedReportRows([original], [{ asset_id: 11, source_type: 'disposal_case', source_id: 21 }]), { rows: [original], missing: [original] });
  assert.deepEqual(refreshRetainedReportRows([original], [{ asset_id: 11, source_type: 'disposal_case', source_id: 20, remarks: 'Updated findings' }]), {
    missing: [], rows: [{ asset_id: 11, source_type: 'disposal_case', source_id: 20, remarks: 'Updated findings', depreciation: 0, impairment: null }],
  });
});

test('return and earlier inspection evidence is not described as a QR scan', () => {
  assert.deepEqual(reportObservationEvidence({ source_type: 'disposal_case', source_id: 20, source_label: 'Return inspection' }), { evidence: 'Return inspection', scanLabel: null });
  assert.deepEqual(reportObservationEvidence({ source_type: 'inventory_count', source_id: 20, source_context: 'legacy_inspection' }), { evidence: 'Legacy inspection', scanLabel: null });
});
