import test from 'node:test';
import assert from 'node:assert/strict';
import { lifecycleQueue, reviewNextAction } from './lifecycleReviewPresentation.js';

const today = '2026-09-27';
const asset = { urgency: 'overdue' };
const review = { outcome: 'continue_monitoring', risk_level: 'replacement_due', next_review_date: '2026-10-30' };

test('accountability findings remain actionable for normal assets and cannot be cleared by monitoring', () => {
  const flagged = { urgency: 'normal', accountability_review_required: true };
  assert.equal(lifecycleQueue(flagged, null, today), 'needs');
  assert.equal(lifecycleQueue(flagged, review, today), 'needs');
  assert.equal(reviewNextAction(flagged, review, today), 'Resolve accountability / verification findings');
  assert.equal(lifecycleQueue({ ...flagged, accountability_review_required: false }, null, today), null);
});

test('incomplete records require validation even when computed risk is normal or monitoring is scheduled', () => {
  const incomplete = { urgency: 'normal', assessment_status: 'needs_validation' };
  assert.equal(lifecycleQueue(incomplete, null, today), 'needs');
  assert.equal(lifecycleQueue(incomplete, review, today), 'needs');
  assert.equal(reviewNextAction(incomplete, review, today), 'Validate incomplete asset records');
});

test('monitoring removes a reviewed overdue asset from the decision queue without changing risk', () => {
  assert.equal(lifecycleQueue(asset, null, today), 'needs');
  assert.equal(lifecycleQueue(asset, review, today), 'monitoring');
  assert.equal(asset.urgency, 'overdue');
  assert.equal(lifecycleQueue({ urgency: 'normal' }, null, today), null);
});
test('active referrals wait; completed, cancelled and unavailable assignments require a decision', () => {
  for (const inspection_status of ['Assigned', 'In Progress', 'Returned for Clarification']) {
    assert.equal(lifecycleQueue(asset, { ...review, outcome: 'refer_inspection', inspection_status }, today), 'awaiting');
  }
  for (const inspection_status of ['Completed', 'Cancelled', null]) {
    assert.equal(lifecycleQueue(asset, { ...review, outcome: 'refer_inspection', inspection_status }, today), 'needs');
  }
  assert.match(reviewNextAction(asset, { ...review, outcome: 'refer_inspection', inspection_status: 'Completed' }, today), /record decision/);
});
test('due dates and risk escalation return monitoring to needs review', () => {
  assert.equal(lifecycleQueue(asset, review, '2026-10-30'), 'needs');
  assert.equal(lifecycleQueue(asset, { ...review, risk_level: 'near_eol' }, today), 'needs');
  assert.equal(lifecycleQueue(asset, { ...review, outcome: 'refer_inspection', inspection_status: 'Assigned' }, '2026-10-31'), 'needs');
  assert.equal(lifecycleQueue(asset, { ...review, outcome: 'recommend_replacement' }, today), 'needs');
});
