import test from 'node:test';
import assert from 'node:assert/strict';
import { filterTransferRequests, formatTransferDate, transferNotification, transferPersonName, transferRequestView } from './transferRequests.js';

const request = { transfer_request_id: 12, asset_id: 7, requested_by: 2, proposed_recipient_id: 3, status: 'approved', reason: 'Reassignment', recipient_first_name: 'New', recipient_last_name: 'Holder' };

test('approval remains awaiting transfer, with an identity distinct from maintenance requests', () => {
  const view = transferRequestView(request);
  assert.equal(view.request_key, 'transfer-12');
  assert.equal(view.status_tone, 'pending');
  assert.equal(view.status_label, 'Approved - Awaiting Transfer');
  assert.equal(view.transfer_target, 'New Holder');
  assert.equal(view.fault_type, 'Reassignment');
});

test('new transfer decisions produce separate notification identities and open the correct request', () => {
  const approved = transferNotification(request, 2);
  const completed = transferNotification({ ...request, status: 'completed' }, 2);
  assert.notEqual(approved.id, completed.id);
  assert.deepEqual(completed.target, { type: 'endUserRequests', requestId: 'transfer-12' });
});

test('the receiving user opens their asset list instead of another users request', () => {
  const notification = transferNotification({ ...request, status: 'completed' }, 3);
  assert.deepEqual(notification.target, { type: 'endUserAssets' });
  assert.equal(notification.title, 'Asset Transfer Completed to You');
});

const queue = [
  { ...request, transfer_request_id: 21, status: 'completed', created_at: '2026-10-01' },
  { ...request, transfer_request_id: 22, status: 'approved', created_at: '2026-10-02' },
  { ...request, transfer_request_id: 23, status: 'pending', created_at: '2026-10-04', first_name: 'Maria', last_name: 'Clara', property_number: 'PCPE-23' },
  { ...request, transfer_request_id: 24, status: 'pending', created_at: '2026-10-03' },
  { ...request, transfer_request_id: 25, status: 'cancelled', created_at: '2026-10-05' },
  { ...request, transfer_request_id: 26, status: 'rejected', created_at: '2026-10-06' },
  { ...request, transfer_request_id: 27, status: 'unknown', created_at: '2026-10-07' }
];

test('open queue excludes closed and unknown statuses and puts pending review before handover', () => {
  const original = queue.map(record => record.transfer_request_id);
  assert.deepEqual(filterTransferRequests(queue).map(record => record.transfer_request_id), [24, 23, 22]);
  assert.deepEqual(filterTransferRequests(queue, 'closed').map(record => record.status), ['cancelled', 'rejected']);
  assert.deepEqual(queue.map(record => record.transfer_request_id), original);
});

test('transfer search combines with status and finds names, property numbers and request identities', () => {
  assert.deepEqual(filterTransferRequests(queue, 'pending', '  MARIA CLARA ').map(record => record.transfer_request_id), [23]);
  assert.equal(filterTransferRequests(queue, 'approved', 'Maria Clara').length, 0);
  assert.equal(filterTransferRequests(queue, 'pending', 'pcpe-23').length, 1);
  assert.equal(filterTransferRequests(queue, 'all', 'TR-21')[0].status, 'completed');
  assert.equal(filterTransferRequests(queue, 'open', 'New Holder').length, 3);
});

test('date sorting keeps missing dates last and all history remains searchable', () => {
  const records = [...queue, { ...request, transfer_request_id: 28, created_at: null }];
  const oldest = filterTransferRequests(records, 'all', '', 'oldest');
  const newest = filterTransferRequests(records, 'all', '', 'newest');
  assert.equal(oldest[0].transfer_request_id, 21);
  assert.equal(newest[0].transfer_request_id, 27);
  assert.equal(oldest.at(-1).transfer_request_id, 28);
  assert.equal(newest.at(-1).transfer_request_id, 28);
  assert.equal(newest.length, records.length);
  assert.equal(filterTransferRequests([], 'all').length, 0);
});

test('missing people and dates are shown without invented values', () => {
  assert.equal(transferPersonName({}), 'Not recorded');
  assert.equal(transferPersonName({ recipient_first_name: 'Maria' }, true), 'Maria');
  assert.equal(formatTransferDate(null), 'Not recorded');
  assert.equal(formatTransferDate('not-a-date'), 'Not recorded');
});
