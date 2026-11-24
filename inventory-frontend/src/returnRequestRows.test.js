import test from 'node:test';
import assert from 'node:assert/strict';
import { filterReturnRequests, getReturnWaitLabel, returnRequestKind, returnRowPresentation } from './returnRequestRows.js';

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

test('inspection outcomes distinguish receipt, pending disposal and archived disposal', () => {
  const inspected = returnRowPresentation({ _returnStage: 'inspected' });
  assert.equal(inspected.label, 'Inspection Completed');
  assert.match(inspected.hint, /receipt not recorded/);
  const received = returnRowPresentation({ _returnStage: 'inspected', return_received_at: '2026-09-26' });
  assert.equal(received.label, 'Return Received');
  assert.equal(received.tone, 'received');
  assert.equal(returnRowPresentation({ _returnStage: 'disposed' }).label, 'Disposed · Archived');
  assert.equal(returnRowPresentation({ _returnStage: 'disposal_review' }).label, 'For Disposal Review');
  assert.match(returnRowPresentation({ _returnStage: 'for_disposal' }).hint, /not yet recorded/);
});

test('pending disposal outcomes count as work and open their linked disposal record', () => {
  const records = [
    { maintenance_log_id: 10, _returnStage: 'disposed', created_at: '2026-01-01' },
    { maintenance_log_id: 11, _returnStage: 'disposal_review', return_disposal_case_id: 9, created_at: '2026-03-01' },
    { maintenance_log_id: 12, _returnStage: 'inspected', created_at: '2026-02-01' },
    { maintenance_log_id: 13, _returnStage: 'for_disposal', return_disposal_case_id: 10, created_at: '2026-04-01' }
  ];
  assert.deepEqual(filterReturnRequests(records).map(row => row.maintenance_log_id), [11, 13, 10, 12]);
  assert.deepEqual(filterReturnRequests(records, 'action').map(row => row.maintenance_log_id), [11, 13]);
  assert.deepEqual(returnRowPresentation(records[1]).action, { label: 'Review Disposal', target: 'disposal' });
  assert.deepEqual(returnRowPresentation(records[3]).action, { label: 'Record Disposal', target: 'disposal' });
  assert.equal(returnRowPresentation({ _returnStage: 'disposal_review' }).action.target, 'view');
});

test('receipt actions require an approved return and inspection review retains its decision step', () => {
  assert.equal(returnRowPresentation({ _returnStage: 'awaiting_receipt' }).action.target, 'view');
  assert.deepEqual(returnRowPresentation({ _returnStage: 'awaiting_receipt', return_workflow_status: 'approved' }).action, { label: 'Receive Asset', target: 'advance' });
  assert.deepEqual(returnRowPresentation({ _returnStage: 'for_approval' }).action, { label: 'Review Findings', target: 'view' });
  assert.deepEqual(returnRowPresentation({ _returnStage: 'requested' }).action, { label: 'Review Request', target: 'view' });
});

test('request types combine with stage and search without hiding inspection outcomes', () => {
  const records = [
    { maintenance_log_id: 10, _returnStage: 'disposal_review', maintenance_type: 'Disposal Evaluation Request', requested_by_name: 'Maria Clara' },
    { maintenance_log_id: 11, _returnStage: 'inspected', maintenance_type: 'Return Request', requested_by_name: 'Maria Clara' }
  ];
  assert.equal(returnRequestKind(records[0]), 'unserviceable');
  assert.equal(filterReturnRequests(records, 'completed').length, 2);
  assert.deepEqual(filterReturnRequests(records, 'completed', ' MARIA ', 'action', 'unserviceable').map(row => row.maintenance_log_id), [10]);
  assert.deepEqual(filterReturnRequests(records, 'all', 'unserviceable report').map(row => row.maintenance_log_id), [10]);
  assert.equal(filterReturnRequests(records, 'pending', '', 'action', 'return').length, 0);
});

test('return date sorting keeps missing dates last', () => {
  const records = [...rows, { maintenance_log_id: 5, _returnStage: 'disposed' }];
  assert.equal(filterReturnRequests(records, 'all', '', 'oldest').at(-1).maintenance_log_id, 5);
  assert.equal(filterReturnRequests(records, 'all', '', 'newest').at(-1).maintenance_log_id, 5);
});
