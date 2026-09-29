import test from 'node:test';
import assert from 'node:assert/strict';
import { filterReturnRequests, getReturnWaitLabel } from './returnRequestRows.js';

const rows = [
  { maintenance_log_id: 1, _returnStage: 'disposed', created_at: '2025-01-01', asset_name: 'Desktop' },
  { maintenance_log_id: 2, _returnStage: 'declined', created_at: '2025-02-01', asset_name: 'Printer' },
  { maintenance_log_id: 3, _returnStage: 'awaiting_receipt', created_at: '2026-02-01', asset_name: 'Laptop' },
  { maintenance_log_id: 4, _returnStage: 'requested', created_at: '2026-01-01', asset_name: 'Desktop' },
];
test('all statuses includes completed records and places active requests first', () => {
  assert.deepEqual(filterReturnRequests(rows).map(row => row.maintenance_log_id), [4, 3, 1, 2]);
  assert.deepEqual(rows.map(row => row.maintenance_log_id), [1, 2, 3, 4]);
});
test('status and search filters apply together', () => {
  assert.deepEqual(filterReturnRequests(rows, 'completed', 'desktop').map(row => row.maintenance_log_id), [1]);
  assert.deepEqual(filterReturnRequests(rows, 'receipt', 'desktop'), []);
  assert.equal(filterReturnRequests(rows, 'all', 'desktop').length, 2);
  assert.deepEqual(filterReturnRequests(rows, 'all', '#3').map(row => row.maintenance_log_id), [3]);
});
test('explicit date sorting and empty lists work across statuses', () => {
  assert.deepEqual(filterReturnRequests(rows, 'all', '', 'newest').map(row => row.maintenance_log_id), [3, 4, 2, 1]);
  assert.deepEqual(filterReturnRequests(rows, 'all', '', 'oldest').map(row => row.maintenance_log_id), [1, 2, 4, 3]);
  assert.deepEqual(filterReturnRequests([]), []);
});

test('receipt waiting time starts at approval, not request creation', () => {
  const now = Date.parse('2026-09-26T12:00:00Z');
  assert.equal(getReturnWaitLabel({ _returnStage: 'awaiting_receipt', created_at: '2026-09-01T12:00:00Z', return_approved_at: '2026-09-23T12:00:00Z' }, now), 'Waiting 3 days');
  assert.equal(getReturnWaitLabel({ _returnStage: 'requested', created_at: '2026-09-25T12:00:00Z' }, now), 'Waiting 1 day');
  assert.equal(getReturnWaitLabel({ _returnStage: 'requested', created_at: '2026-09-26T10:00:00Z' }, now), 'Waiting less than a day');
});

test('waiting labels do not guess missing stage dates or count completed requests', () => {
  const now = Date.parse('2026-09-26T12:00:00Z');
  for (const row of [
    { _returnStage: 'awaiting_receipt', created_at: '2026-09-01T12:00:00Z' },
    { _returnStage: 'requested', created_at: 'invalid' },
    { _returnStage: 'requested', created_at: '2026-09-27T12:00:00Z' },
    { _returnStage: 'inspected', created_at: '2026-09-01T12:00:00Z' },
    { _returnStage: 'for_approval', created_at: '2026-09-01T12:00:00Z' },
  ]) assert.equal(getReturnWaitLabel(row, now), '');
});
