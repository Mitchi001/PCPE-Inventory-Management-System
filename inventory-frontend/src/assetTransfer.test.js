import test from 'node:test';
import assert from 'node:assert/strict';
import { transferErrors, transferPayload, transferPhotoUrl, transferRecipients } from './assetTransfer.js';

const asset = { asset_id: 7, issuance_id: 12, user_id: 2, reference_type: 'ICS', asset_value: 60000, accountability_reference_number: 'ICS-OLD' };
const recipient = { user_id: 3, first_name: 'Maria', last_name: 'Clara', office_name: 'Accounting Office' };

test('asset uploads use the page origin with a proxied API while separate deployments preserve their supplied URL', () => {
  const photo = { asset_image: 'laptop photo.jpg', asset_image_url: 'http://192.168.100.8/PCPE-Inventory-Management-System/uploads/asset_images/laptop%20photo.jpg' };
  assert.equal(transferPhotoUrl(photo, '/api/issuance'), '/PCPE-Inventory-Management-System/uploads/asset_images/laptop%20photo.jpg');
  assert.equal(transferPhotoUrl(photo, 'https://inventory.example/api/issuance'), photo.asset_image_url);
  assert.equal(transferPhotoUrl({ asset_image_url: 'data:image/png;base64,fixture' }, '/api/issuance'), 'data:image/png;base64,fixture');
  assert.equal(transferPhotoUrl({}, '/api/issuance'), '');
});

test('recipient search excludes the holder, inactive users and other roles and searches names and offices', () => {
  const users = [recipient, { user_id: 2, first_name: 'Original' }, { user_id: 4, status_id: 17 }, { user_id: 5, user_type_id: 2 }];
  for (const term of ['', 'maria', 'Clara, Maria', ' accounting office ']) {
    assert.deepEqual(transferRecipients(users, '2', term), [recipient]);
  }
  assert.deepEqual(transferRecipients(users, 2, 'no match'), []);
});

test('review rejects empty details, the current holder and reuse of the old reference', () => {
  assert.deepEqual(Object.keys(transferErrors(asset, null, ' ', ' ')).sort(), ['reason', 'recipient', 'reference']);
  assert.ok(transferErrors(asset, { user_id: '2' }, 'ICS-NEW', 'Reassignment').recipient);
  assert.ok(transferErrors(asset, recipient, ' ICS-OLD ', 'Reassignment').reference);
  assert.ok(transferErrors({ ...asset, reference_type: null }, recipient, 'ICS-NEW', 'Reassignment').reference);
});

test('completion requires handover and sends the reviewed issuance and its original document type', () => {
  assert.throws(() => transferPayload(asset, recipient, 'ICS-NEW', 'Reassignment', false), /confirm physical handover/);
  assert.throws(() => transferPayload(asset, null, 'ICS-NEW', 'Reassignment', true));
  assert.deepEqual(transferPayload(asset, recipient, ' ICS-NEW ', ' Reassignment ', true), {
    action: 'transfer', asset_id: 7, current_issuance_id: 12, new_user_id: 3, reference_type: 'ICS',
    accountability_reference_number_transfer: 'ICS-NEW', remarks: 'Reassignment', handover_confirmed: true,
  });
});
