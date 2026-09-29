import test from 'node:test';
import assert from 'node:assert/strict';
import { disposalStatusLabel, formatReturnDate, inspectionStatusLabel } from './returnDetailPresentation.js';

test('inspection status is independent of approval and physical receipt', () => {
  assert.equal(inspectionStatusLabel({ return_workflow_status: 'approved', return_inspection_status: 'Completed' }), 'Completed');
  assert.equal(inspectionStatusLabel({ return_workflow_status: 'approved', return_inspection_assignment_id: 10 }), 'Not recorded');
  assert.equal(inspectionStatusLabel({ return_workflow_status: 'approved', return_inspection_completed_at: '2026-09-10' }), 'Completed');
  assert.equal(inspectionStatusLabel({ return_inspection_status: 'Assigned' }, { status: 'Completed' }), 'Completed');
  assert.equal(inspectionStatusLabel({}), 'Not yet assigned');
});

test('return dates use one readable format and missing dates stay explicit', () => {
  assert.equal(formatReturnDate('2026-09-10'), 'Sep 10, 2026');
  assert.equal(formatReturnDate('2026-09-10 14:20:00'), 'Sep 10, 2026');
  assert.equal(formatReturnDate(null), 'Not recorded');
  assert.equal(formatReturnDate('invalid'), 'Not recorded');
});

test('disposal decisions keep their own meaning instead of using the return stage', () => {
  assert.equal(disposalStatusLabel('inspector_reviewed'), 'For custodian decision');
  assert.equal(disposalStatusLabel('candidate'), 'Approved for disposal');
  assert.equal(disposalStatusLabel('not_candidate'), 'Disposal declined — repair assessment');
  assert.equal(disposalStatusLabel('disposed'), 'Disposed');
});
