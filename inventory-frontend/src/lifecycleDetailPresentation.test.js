import test from 'node:test';
import assert from 'node:assert/strict';
import { benchmarkLabel, verificationLabel, verificationBasis, reviewAction } from './lifecycleDetailPresentation.js';

test('age benchmark, condition and absence stay independent', () => {
  const asset = { life_percent: 135, recorded_condition: 'New', physical_count_overdue: true, verification_baseline_source: 'acquisition_date' };
  assert.equal(benchmarkLabel(asset), 'Benchmark exceeded');
  assert.equal(verificationLabel(asset), 'Verification overdue');
  assert.match(verificationBasis(asset), /no completed physical count/);
  assert.equal(verificationLabel({ ...asset, confirmed_missing: true }), 'Committee recorded Not Found');
  assert.equal(benchmarkLabel({ ...asset, age_known: false }), 'Age needs validation');
});

test('monitoring does not clear outstanding findings and due dates include today', () => {
  const review = { outcome: 'continue_monitoring', next_review_date: '2026-10-30' };
  assert.match(reviewAction(review, '2026-09-28').detail, /does not clear/);
  assert.equal(reviewAction(review, '2026-10-30').title, 'Complete the lifecycle follow-up');
  assert.equal(reviewAction({ ...review, outcome: 'refer_inspection', inspection_status: 'Completed' }, '2026-09-28').title, 'Record the decision after inspection');
});
