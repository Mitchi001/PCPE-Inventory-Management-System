import test from 'node:test';
import assert from 'node:assert/strict';
import { completionChecklist, disposalCompletionReadiness, disposalNextStep, isCommitteeDisposalRecord, matchesDisposalReportScope, normalizeDisposalAssetIds } from './disposalWorkflow.js';

test('report asset scope normalizes IDs and ignores invalid or duplicate entries', () => {
  assert.deepEqual(normalizeDisposalAssetIds(['11', 11, 12, null, 'invalid', -1, 1.5, Infinity]), [11, 12]);
  assert.deepEqual(normalizeDisposalAssetIds([]), []);
  assert.deepEqual(normalizeDisposalAssetIds(undefined), []);
});

test('report scope retains inspection source so another record for the same asset is excluded', () => {
  const scope = { assetIds: [11], recordKeys: ['disposal_case:9'] };
  assert.equal(matchesDisposalReportScope({ asset_id: 11, source_type: 'disposal_case', disposal_case_id: 9 }, scope), true);
  assert.equal(matchesDisposalReportScope({ asset_id: 11, source_type: 'inventory_count', inventory_count_id: 9 }, scope), false);
  assert.equal(matchesDisposalReportScope({ asset_id: 11, source_type: 'disposal_case', disposal_case_id: 10 }, scope), false);
  assert.equal(matchesDisposalReportScope({ asset_id: 11 }, { assetIds: ['11'] }), true);
  assert.equal(matchesDisposalReportScope({ asset_id: 11 }, { assetIds: [11], recordKeys: [] }), false);
});

test('completing one asset does not remove other records from report scope', () => {
  const scope = { assetIds: [11, 12], recordKeys: ['disposal_case:9', 'inventory_count:4'] };
  const records = [
    { asset_id: 11, source_type: 'disposal_case', disposal_case_id: 9, disposal_verification_status: 'disposed' },
    { asset_id: 12, source_type: 'inventory_count', inventory_count_id: 4, disposal_verification_status: 'candidate' },
  ];
  assert.deepEqual(records.filter((record) => matchesDisposalReportScope(record, scope) && record.disposal_verification_status !== 'disposed').map((record) => record.asset_id), [12]);
});

test('approval alone never permits completion without current backend readiness', () => {
  const candidate = { disposal_verification_status: 'candidate', disposal_plan: { method: 'Sale' } };
  assert.equal(disposalCompletionReadiness(candidate).can_complete, false);
  assert.equal(disposalNextStep(candidate).action, 'Resolve completion requirements');
  assert.deepEqual(completionChecklist(candidate), []);
  candidate.disposal_readiness = { can_complete: true, blockers: [] };
  assert.equal(disposalCompletionReadiness(candidate).can_complete, true);
  assert.equal(disposalNextStep(candidate).action, 'Record completed disposal');
});

test('active accountability and unfinished inspection identify separate completion requirements', () => {
  const record = { disposal_readiness: { can_complete: false, blockers: [
    { code: 'active_issuance', message: 'Receive the issued asset first.' },
    { code: 'active_inspection', message: 'Complete the ongoing inspection first.' },
  ] } };
  const checks = completionChecklist(record);
  assert.deepEqual(checks.filter((check) => !check.complete).map((check) => check.label), ['Asset received and accountability cleared', 'Transfers and inspections closed']);
  assert.equal(checks.find((check) => check.label === 'Disposal approval recorded').complete, true);
  assert.equal(disposalCompletionReadiness(record).can_complete, false);
});

test('unfinished linked report blocks completion even when other prerequisites are complete', () => {
  const record = { disposal_readiness: { can_complete: false, blockers: [{ code: 'report_not_finalized', message: 'Finalize the linked report.' }] } };
  assert.equal(completionChecklist(record).find((check) => check.label === 'Linked report meets approval requirements').complete, false);
  assert.equal(disposalCompletionReadiness(record).can_complete, false);
});

test('a corrected and locked report requires reviewing its linked method approval again', () => {
  const record = { disposal_readiness: { can_complete: false, blockers: [{ code: 'report_plan_changed', message: 'Review and save the linked method again.' }] } };
  assert.equal(completionChecklist(record).find(check => check.label === 'Linked report meets approval requirements').complete, false);
  assert.equal(disposalCompletionReadiness(record).can_complete, false);
});

test('inconsistent or incomplete readiness metadata keeps completion unavailable', () => {
  assert.equal(disposalCompletionReadiness({ disposal_readiness: { can_complete: true, blockers: [{ code: 'open_transfer', message: 'Resolve transfer.' }] } }).can_complete, false);
  assert.equal(disposalCompletionReadiness({ disposal_readiness: { can_complete: false, blockers: [] } }).blockers[0].code, 'readiness_unavailable');
});

test('stage guidance identifies the correct owner and separates approval from actual disposal', () => {
  assert.equal(disposalNextStep({ disposal_verification_status: 'pending' }).owner, 'Inspector');
  assert.equal(disposalNextStep({ disposal_verification_status: 'inspector_reviewed' }).owner, 'Property Custodian');
  assert.match(disposalNextStep({ disposal_verification_status: 'inspector_reviewed' }).detail, /report must be finalized/);
  assert.match(disposalNextStep({ disposal_verification_status: 'inspector_reviewed', source_type: 'disposal_case' }).detail, /report must be finalized/);
  assert.equal(disposalNextStep({ disposal_verification_status: 'disposed' }).action, 'Disposal complete — view history');
});

test('committee, return and legacy inspection sources require the same finalized report', () => {
  const committeeCase = { source_type: 'disposal_case', case_source: 'inventory_verification', disposal_verification_status: 'inspector_reviewed' };
  assert.equal(isCommitteeDisposalRecord(committeeCase), true);
  assert.match(disposalNextStep(committeeCase).detail, /report must be finalized/);
  assert.equal(disposalNextStep(committeeCase).detail, disposalNextStep({ ...committeeCase, case_source: 'return_inspection' }).detail);
  assert.equal(isCommitteeDisposalRecord({ source_type: 'disposal_case', case_source: 'return_inspection' }), false);
  assert.match(disposalNextStep({ ...committeeCase, case_source: 'return_inspection' }).detail, /report must be finalized/);
});
