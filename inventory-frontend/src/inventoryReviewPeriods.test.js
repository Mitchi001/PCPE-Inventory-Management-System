import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryReviewPeriods, periodReviewRecords } from './inventoryReviewPeriods.js';
const sessions = [
  { inventory_count_session_id: 1, inventory_year: 2025 },
  { inventory_count_session_id: 2, inventory_year: 2026, progress_inventory_session_id: 7, review_scope_office_ids: [3] },
  { inventory_count_session_id: 7, inventory_year: 2026 }
];
test('only current period is offered when history is empty', () => {
  assert.deepEqual(inventoryReviewPeriods(sessions, [], 2026), [2026]);
});
test('previous periods require records, current helper records stay in current period', () => {
  const records = [{ inventory_count_session_id: 1 }, { inventory_count_session_id: 2, asset_office_id: 3 }];
  assert.deepEqual(inventoryReviewPeriods(sessions, records, 2026), [2026, 2025]);
  assert.deepEqual(periodReviewRecords(records, sessions.filter(session => session.inventory_year === 2026)), [records[1]]);
});
test('session filtering includes scoped main records without duplication', () => {
  const records = [{ inventory_count_session_id: 7, asset_office_id: 3 }, { inventory_count_session_id: 7, asset_office_id: 4 }];
  assert.deepEqual(periodReviewRecords(records, sessions, 2), [records[0]]);
  assert.equal(periodReviewRecords(records, sessions).length, 2);
});
