import test from 'node:test';
import assert from 'node:assert/strict';
import { automaticOfficerSuggestion, custodianReviewIssues, preserveReviewedAmounts, reportReviewPayload } from './reportReview.js';
import { preparationIssues } from './preparationValidation.js';

const report = (rows = [{ asset_id: 1, asset_value: 65000 }]) => ({ form_type: 'ppe', fields: { accountable_officer: 'Asset holder', entity: 'Campus', designation: '' }, rows });

test('only an explicit unique named custody identity can suggest an accountable officer', () => {
  assert.equal(automaticOfficerSuggestion({ accountable_officer_suggestion: { state: 'single', user_id: 3, name: ' Asset holder ' } }), 'Asset holder');
  for (const suggestion of [null, { state: 'missing' }, { state: 'conflict', user_id: 3, name: 'Two holders' },
    { state: 'single', user_id: null, name: 'Report preparer' }, { state: 'single', user_id: 3, name: ' ' }]) {
    assert.equal(automaticOfficerSuggestion({ recorded_holder: 'Preparer', accountable_officer_suggestion: suggestion }), '');
  }
});

test('unknown financial values remain blank while recorded zero is accepted', () => {
  assert.deepEqual(custodianReviewIssues(report()), {});
  assert.deepEqual(custodianReviewIssues(report([{ asset_id: 1, asset_value: 0, depreciation: 0, impairment: '0' }])), {});
  assert.deepEqual(reportReviewPayload(report()).review_items, [{ asset_id: 1, depreciation: null, impairment: null }]);
  assert.deepEqual(reportReviewPayload(report([{ asset_id: 1, depreciation: 0, impairment: '0' }])).review_items, [{ asset_id: 1, depreciation: 0, impairment: 0 }]);
});

test('the review rejects invalid deductions and their combined amount above cost', () => {
  for (const amounts of [{ depreciation: -1 }, { impairment: 'invalid' }, { depreciation: Infinity }, { depreciation: 65000, impairment: 0.01 }]) {
    assert.ok(custodianReviewIssues(report([{ asset_id: 1, asset_value: 65000, ...amounts }])).amounts);
  }
  assert.deepEqual(custodianReviewIssues(report([{ asset_id: 1, asset_value: 65000, depreciation: 60000, impairment: 5000 }])), {});
});

test('semi-expendable review omits depreciation and validates only impairment', () => {
  const semi = { ...report([{ asset_id: 1, asset_value: 5000, depreciation: 99999, impairment: 0 }]), form_type: 'semi' };
  assert.deepEqual(custodianReviewIssues(semi), {});
  assert.equal(reportReviewPayload(semi).review_items[0].depreciation, null);
  semi.rows[0].impairment = 5001;
  assert.ok(custodianReviewIssues(semi).amounts);
});

test('currency validation accepts deductions exactly equal to cost despite floating point rounding', () => {
  const returned = report([{ asset_id: 1, asset_value: 50000.02, depreciation: 50000.01, impairment: 0.01 }]);
  assert.deepEqual(custodianReviewIssues(returned), {});
  assert.ok(!preparationIssues(returned, [], true, '2026-10-09').amounts);
  assert.ok(custodianReviewIssues(report([{ asset_id: 1, asset_value: 50000.02, depreciation: 50000.01, impairment: 0.02 }])).amounts);
});

test('review payload contains reviewed fields and exact retained IDs while preserving source evidence outside the request', () => {
  const current = report([{ asset_id: 1, depreciation: 1000, impairment: 0, source_type: 'inventory_physical_verification', source_id: 22,
    inspection_assignment_id: 10, appraised_value: 1200, findings: 'Historical inspection' }]);
  current.excluded_rows = [{ asset_id: 2, depreciation: 5 }];
  assert.deepEqual(reportReviewPayload(current), { review_header: { accountable_officer: 'Asset holder', entity: 'Campus' },
    review_items: [{ asset_id: 1, depreciation: 1000, impairment: 0 }] });
  assert.equal(current.rows[0].source_id, 22);
  assert.equal(current.rows[0].appraised_value, 1200);
  assert.equal(current.excluded_rows[0].depreciation, 5);
});

test('the accountable officer must be confirmed without inventing a designation before inspection acceptance', () => {
  const current = report();
  current.fields.accountable_officer = ' ';
  assert.ok(custodianReviewIssues(current).officer);
  current.fields.accountable_officer = 'Confirmed holder';
  assert.deepEqual(custodianReviewIssues(current), {});
  assert.ok(!Object.hasOwn(reportReviewPayload(current).review_header, 'designation'));
});

test('refresh preserves reviewed zero and clears financial values when the acquisition basis changes', () => {
  const previous = { asset_id: 1, asset_value: 65000, date_acquired: '2026-08-19', depreciation: 1000, impairment: 0 };
  const latest = { asset_id: 1, asset_value: '65000', date_acquired: '2026-08-19', source_id: 23 };
  assert.deepEqual(preserveReviewedAmounts(previous, latest), { ...latest, depreciation: 1000, impairment: 0 });
  assert.deepEqual(preserveReviewedAmounts(previous, { ...latest, asset_value: 800 }), { ...latest, asset_value: 800, depreciation: null, impairment: null });
  assert.equal(preserveReviewedAmounts(previous, { ...latest, date_acquired: '2026-09-01' }).depreciation, null);
});
