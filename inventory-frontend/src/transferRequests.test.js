import test from 'node:test';
import assert from 'node:assert/strict';
import { transferNotification, transferRequestView } from './transferRequests.js';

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
