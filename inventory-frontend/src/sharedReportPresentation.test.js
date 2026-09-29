import test from 'node:test';
import assert from 'node:assert/strict';
import { reportMoney, summarizeSharedReport, reportDate } from './sharedReportPresentation.js';

test('missing financial values stay distinct from a recorded zero', () => {
  for (const value of [null, undefined, '', ' ', 'invalid']) assert.equal(reportMoney(value), 'Not recorded');
  assert.equal(reportMoney(0), '₱0.00');
  assert.equal(reportMoney('55000'), '₱55,000.00');
});
test('summary accounts for quantity and labels only recorded disposals and proceeds', () => {
  assert.deepEqual(summarizeSharedReport([
    { asset_value: 55000, quantity: 2, sale_amount: '20000', mode_of_disposal: 'Sale', date_disposed: '2026-09-29' },
    { asset_value: 100, sale_amount: 0, mode_of_disposal: 'Destruction' },
    { asset_value: 200, sale_amount: null },
  ]), { assets: 3, acquisition: 110300, sales: 20000, salesRecorded: 2, disposed: 1 });
});
test('incomplete acquisition costs are not presented as a complete total', () => {
  assert.equal(summarizeSharedReport([{ asset_value: 100 }, { asset_value: null }]).acquisition, null);
  assert.equal(summarizeSharedReport([]).sales, null);
  assert.equal(reportDate('2026-09-29'), new Date(2026, 8, 29).toLocaleDateString('en-PH', { day: 'numeric', month: 'short', year: 'numeric' }));
});
