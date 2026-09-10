import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeSessionReviews, sessionReviewStatus, emptyReviewProgress } from './sessionReviewProgress.js';
const base = { inventory_count_id: 1, inventory_count_session_id: 10, asset_id: 1, is_condition_match: 0, is_location_match: 1, is_duplicate: 0, condition_verification_status: 'pending', discrepancy_status: 'pending' };

test('two previously verified condition discrepancies show all reviewed', () => {
  const summary = summarizeSessionReviews([base, { ...base, inventory_count_id: 2 }].map(row => ({ ...row, discrepancy_status: 'confirmed' }))).get(10);
  assert.equal(summary.total, 2);
  assert.equal(summary.reviewed, 2);
  assert.equal(summary.confirmed, 2);
  assert.equal(summary.outstanding, 0);
  assert.equal(sessionReviewStatus(summary).label, 'All Reviewed');
});

test('mixed findings count independent decisions and keep rechecks outstanding', () => {
  const summary = summarizeSessionReviews([{ ...base, is_location_match: 0, discrepancy_status: 'rejected', condition_verification_status: 'reinspection' }]).get(10);
  assert.equal(summary.total, 2);
  assert.equal(summary.reviewed, 1);
  assert.equal(summary.rejected, 1);
  assert.equal(summary.outstanding, 1);
  assert.equal(sessionReviewStatus(summary).label, 'Recheck Required');
});

test('sessions are isolated and matching records are not findings', () => {
  const summaries = summarizeSessionReviews([base, { ...base, inventory_count_id: 2, inventory_count_session_id: 20, is_condition_match: 1 }]);
  assert.equal(summaries.get(10).pending, 1);
  assert.equal(summaries.has(20), false);
  assert.equal(sessionReviewStatus(emptyReviewProgress()).label, 'No findings');
});

test('unrecognized decisions never falsely report all reviewed', () => {
  const summary = summarizeSessionReviews([{ ...base, condition_verification_status: 'unexpected' }]).get(10);
  assert.equal(summary.unknown, 1);
  assert.equal(summary.reviewed, 0);
  assert.equal(sessionReviewStatus(summary).label, 'Status needs checking');
});
