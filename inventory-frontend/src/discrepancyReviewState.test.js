import test from 'node:test';
import assert from 'node:assert/strict';
import { discrepancyReviewState, matchesDiscrepancyReviewFilter } from './discrepancyReviewState.js';

test('saved verification removes a discrepancy from active work but retains verified history', () => {
  const record = { discrepancy_status: 'confirmed', discrepancy_remarks: 'Checked on site' };
  assert.equal(matchesDiscrepancyReviewFilter(record, 'active'), false);
  assert.equal(matchesDiscrepancyReviewFilter(record, 'confirmed'), true);
  assert.equal(matchesDiscrepancyReviewFilter(record, 'all'), true);
  assert.equal(discrepancyReviewState(record).needsReview, false);
  assert.equal(discrepancyReviewState(record).label, 'Verified');
});

test('pending and recheck remain actionable while rejected decisions are closed', () => {
  for (const status of [null, 'pending', 'recheck']) {
    assert.equal(matchesDiscrepancyReviewFilter({ discrepancy_status: status }, 'active'), true);
  }
  assert.equal(discrepancyReviewState({ discrepancy_status: 'rejected' }).needsReview, false);
});

test('legacy status aliases cannot offer a second verification', () => {
  for (const status of ['verified', ' CONFIRMED ', 'invalid', 'valid']) {
    assert.equal(discrepancyReviewState({ discrepancy_status: status }).needsReview, false);
  }
  assert.equal(matchesDiscrepancyReviewFilter({ discrepancy_status: 'reinspection' }, 'recheck'), true);
});

test('unrecognized statuses remain visible in all records without offering decisions', () => {
  const record = { discrepancy_status: 'future-state' };
  assert.equal(discrepancyReviewState(record).needsReview, false);
  assert.equal(matchesDiscrepancyReviewFilter(record, 'all'), true);
});
