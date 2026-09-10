import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInventoryReviewRows } from './inventoryReviewRows.js';
const record = { inventory_count_id: 1, asset_id: 10, is_duplicate: 0, is_location_match: 1, is_condition_match: 0, condition_verification_status: 'pending', discrepancy_status: 'pending' };

test('disposed assets leave the active queue across older scan findings', () => {
  assert.equal(buildInventoryReviewRows([{ ...record, asset_status_id: 7, is_location_match: 0 }]).length, 0);
  assert.equal(buildInventoryReviewRows([{ ...record, disposal_verification_status: 'disposed' }]).length, 0);
  assert.equal(buildInventoryReviewRows([{ ...record, asset_status_id: 5 }]).length, 1);
});

test('disposal preserves completed decisions without inventing a review', () => {
  const rows = buildInventoryReviewRows([{ ...record, asset_status_id: 7, is_location_match: 0, discrepancy_status: 'confirmed' }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].review.status, 'confirmed');
});

test('condition mismatches produce one finding and matching conditions produce none', () => {
  const rows = buildInventoryReviewRows([record]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].issue_type, 'condition');
  assert.equal(buildInventoryReviewRows([{ ...record, is_condition_match: 1 }]).length, 0);
});

test('legacy verified discrepancies appear in completed without a duplicate condition review', () => {
  const rows = buildInventoryReviewRows([{ ...record, discrepancy_status: 'confirmed', discrepancy_remarks: 'Already reviewed' }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].review.needsReview, false);
  assert.equal(rows[0].review_remarks, 'Already reviewed');
});

test('mixed location and condition findings have independent decisions and stable keys', () => {
  const rows = buildInventoryReviewRows([{ ...record, is_location_match: 0, discrepancy_status: 'confirmed' }]);
  assert.equal(rows.length, 2);
  assert.notEqual(rows[0].key, rows[1].key);
  assert.equal(rows.find(row => row.issue_type === 'condition').review.needsReview, true);
  assert.equal(rows.find(row => row.issue_type === 'discrepancy').review.needsReview, false);
});

test('condition decision takes precedence over the old discrepancy status', () => {
  const [row] = buildInventoryReviewRows([{ ...record, condition_verification_status: 'reinspection', discrepancy_status: 'confirmed' }]);
  assert.equal(row.review.needsReview, true);
});

test('unregistered scans do not generate a meaningless condition mismatch', () => {
  const rows = buildInventoryReviewRows([{ ...record, asset_id: null, is_location_match: 0 }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].type, 'Missing / Unregistered');
});
