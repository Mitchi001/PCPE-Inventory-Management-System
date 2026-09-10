import test from 'node:test';
import assert from 'node:assert/strict';
import { selectInventoryReviewRecords } from './inventoryReviewScope.js';
const sessions = [
  { inventory_count_session_id: 2, progress_inventory_session_id: 7, review_scope_office_ids: [3] },
  { inventory_count_session_id: 7, progress_inventory_session_id: 7, review_scope_office_ids: null }
];
test('older helper scans remain in history instead of current inventory', () => {
  const records = [{ inventory_count_session_id: 2, asset_office_id: 3 }];
  assert.equal(selectInventoryReviewRecords(records, sessions).length, 0);
  assert.deepEqual(selectInventoryReviewRecords(records, sessions, 2, true), records);
});
test('helper selection uses main inventory with its office scope', () => {
  const records = [{ inventory_count_session_id: 7, asset_office_id: 3 }, { inventory_count_session_id: 7, asset_office_id: 4 }];
  assert.deepEqual(selectInventoryReviewRecords(records, sessions, 2), [records[0]]);
  assert.equal(selectInventoryReviewRecords(records, sessions).length, 2);
});
