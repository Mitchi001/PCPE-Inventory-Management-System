import test from 'node:test';
import assert from 'node:assert/strict';
import { filterReturnRequests } from './returnRequestRows.js';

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
});
test('explicit date sorting and empty lists work across statuses', () => {
  assert.deepEqual(filterReturnRequests(rows, 'all', '', 'newest').map(row => row.maintenance_log_id), [3, 4, 2, 1]);
  assert.deepEqual(filterReturnRequests(rows, 'all', '', 'oldest').map(row => row.maintenance_log_id), [1, 2, 4, 3]);
  assert.deepEqual(filterReturnRequests([]), []);
});
