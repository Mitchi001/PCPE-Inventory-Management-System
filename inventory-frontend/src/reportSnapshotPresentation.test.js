import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshotCondition, snapshotInspectionStatus, snapshotMoney, snapshotSignatory } from './reportSnapshotPresentation.js';

test('pending accounting amounts distinguish an unknown value from recorded zero', () => {
  const report = { form_type: 'ppe', status: 'submitted' };
  for (const value of [null, undefined, '', ' ', 'invalid']) {
    assert.equal(snapshotMoney(report, { depreciation: value }, 'depreciation'), 'Awaiting custodian entry');
  }
  assert.equal(snapshotMoney(report, { depreciation: 0 }, 'depreciation'), '₱0.00');
  assert.equal(snapshotMoney(report, { carrying_amount: '100.50' }, 'carrying_amount'), '₱100.50');
  assert.equal(snapshotMoney(report, {}, 'appraised_value'), 'Not recorded');
});

test('reviewed or finished snapshots keep absent accounting values explicitly unknown', () => {
  for (const status of ['finalized', 'completed', 'closed']) {
    assert.equal(snapshotMoney({ status, form_type: 'ppe' }, {}, 'impairment'), 'Not recorded');
  }
  assert.equal(snapshotMoney({ status: 'submitted', custodian_review: { reviewed_by: 2 } }, {}, 'carrying_amount'), 'Not recorded');
  assert.equal(snapshotMoney({ status: 'inspected' }, { financial_review: { reviewed_by: 2 } }, 'depreciation'), 'Not recorded');
});

test('semi-expendable depreciation is not applicable even when older saved data contains a value', () => {
  assert.equal(snapshotMoney({ form_type: 'semi', status: 'submitted' }, { depreciation: 5 }, 'depreciation'), 'Not applicable for this form');
  assert.equal(snapshotMoney({ form_type: 'semi', status: 'submitted' }, { impairment: 0 }, 'impairment'), '₱0.00');
});

test('signatories are pending before locking and explicitly absent in finished versions', () => {
  assert.equal(snapshotSignatory({ status: 'inspected', fields: {} }, 'witness'), 'To be completed before report locking');
  assert.equal(snapshotSignatory({ status: 'finalized', fields: {} }, 'witness'), 'Not recorded');
  assert.equal(snapshotSignatory({ status: 'completed', fields: { witness: 'Saved witness' } }, 'witness'), 'Saved witness');
});

test('inspection completion requires saved inspector identity rather than a reported condition', () => {
  assert.equal(snapshotInspectionStatus({ clerk_condition_id: 5, inspector_condition_id: 5 }), 'Not yet assigned');
  assert.equal(snapshotInspectionStatus({ inspection_assignment_id: 7, inspector_condition_id: 5 }), 'Assigned — awaiting inspection');
  assert.equal(snapshotInspectionStatus({ inspection_assignment_id: 7, inspected_by: 5 }), 'Completed');
  assert.equal(snapshotCondition(4), 'Poor / Needs repair');
  assert.equal(snapshotCondition(5), 'Unserviceable');
  assert.equal(snapshotCondition(null, 'Pending inspection'), 'Pending inspection');
});
