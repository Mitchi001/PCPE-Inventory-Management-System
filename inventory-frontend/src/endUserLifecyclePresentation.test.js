import test from 'node:test';
import assert from 'node:assert/strict';
import { serviceLifeEstimate, lifecycleAssessment } from './endUserLifecyclePresentation.js';

const today = new Date(2026, 8, 30);
const asset = { date_acquired: '2026-02-24', useful_life_years: 5, current_condition_id: 1, risk_level: 'normal', triggered_rules_json: '[]' };

test('service life measures calendar age without applying risk deductions', () => {
  const estimate = serviceLifeEstimate(asset, today);
  assert.equal(estimate.elapsedPercent, 12);
  assert.equal(estimate.summary, 'About 4.4 years remaining');
  assert.deepEqual(serviceLifeEstimate({ ...asset, risk_level: 'replacement_due' }, today), estimate);
});

test('missing, malformed, impossible and future dates never imply a full remaining lifespan', () => {
  for (const date_acquired of [null, '', 'invalid', '0000-00-00', '2026-02-30', '2026-10-01']) {
    const estimate = serviceLifeEstimate({ ...asset, date_acquired }, today);
    assert.equal(estimate.available, false, String(date_acquired));
    assert.equal(estimate.progressPercent, undefined);
  }
  assert.equal(serviceLifeEstimate({ ...asset, age_known: false }, today).available, false);
  for (const useful_life_years of [null, 0, -5, 'invalid', Infinity]) {
    assert.equal(serviceLifeEstimate({ ...asset, useful_life_years }, today).available, false);
  }
});

test('elapsed life can exceed 100% while the accessible progress bar stays bounded', () => {
  const estimate = serviceLifeEstimate({ ...asset, date_acquired: '2016-09-30' }, today);
  assert.equal(estimate.elapsedPercent, 200);
  assert.equal(estimate.progressPercent, 100);
  assert.equal(estimate.summary, 'Expected service life reached');
  assert.equal(lifecycleAssessment(asset, estimate).label, 'Normal');
});

test('assessment uses recorded reasons and next steps without inferring them from age', () => {
  const assessed = { ...asset, risk_level: 'critical_condition', triggered_rules_json: '["Poor condition","Frequent repairs (3+ in 12 months)"]', recommendation: 'Prioritize technical inspection.' };
  const result = lifecycleAssessment(assessed, serviceLifeEstimate(assessed, today));
  assert.equal(result.label, 'Critical');
  assert.deepEqual(result.reasons, ['Poor condition', 'Frequent repairs (3+ in 12 months)']);
  assert.equal(result.nextStep, assessed.recommendation);
});

test('missing assessments and incomplete records are never presented as normal health', () => {
  const estimate = serviceLifeEstimate(asset, today);
  assert.equal(lifecycleAssessment({ ...asset, risk_level: '' }, estimate).label, 'Not available');
  assert.equal(lifecycleAssessment({ ...asset, current_condition_id: null }, estimate).label, 'Needs validation');
  assert.equal(lifecycleAssessment(asset, { available: false }).label, 'Needs validation');
  for (const triggered_rules_json of [null, 'invalid', '{}']) {
    assert.equal(lifecycleAssessment({ ...asset, triggered_rules_json }, estimate).reasonFallback, 'Assessment reasons are not available.');
  }
  assert.match(lifecycleAssessment(asset, estimate).reasonFallback, /No lifecycle or record-review flags/);
  assert.equal(lifecycleAssessment({ ...asset, triggered_rules_json: '["Recorded condition requires validation"]' }, estimate).label, 'Needs validation');
});
