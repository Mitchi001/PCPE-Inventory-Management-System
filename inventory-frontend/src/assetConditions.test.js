import test from 'node:test';
import assert from 'node:assert/strict';
import { assetConditionLabel, conditionOptions, matchesAssetCondition } from './assetConditions.js';

test('unserviceable condition uses condition ID independently of disposal status', () => {
  assert.ok(conditionOptions.some(([key, label]) => key === 'unserviceable' && label === 'Unserviceable'));
  assert.equal(matchesAssetCondition({ condition_rate_id: 5, status_id: 1 }, 'unserviceable'), true);
  assert.equal(matchesAssetCondition({ condition_rate_id: 4, status_id: 5 }, 'unserviceable'), false);
  assert.equal(assetConditionLabel({ condition_rate_id: 5, condition_label: 'Needs Replacement' }), 'Unserviceable');
});
