import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUnserviceableReport } from './unserviceableReport.js';

const report = { form_type: 'ppe', stage: 'candidate', as_at: '2026-09-10', fields: { entity: '<script>alert(1)</script>', accountable_officer: 'Officer' }, rows: [{ property_number: 'P-1', article_name: 'Computer', quantity: 1, asset_value: 50000, depreciation: null, impairment: null, carrying_amount: null, mode_of_disposal: 'Sale', sale_amount: 1234, or_number: 'OR-TEST' }] };
test('printed report includes the saved reason and escapes entered text', () => {
  const html = buildUnserviceableReport({ ...report, rows: [{ ...report.rows[0], unserviceable_reason: 'Broken <feed> mechanism' }] });
  assert.ok(html.includes('Reason for unserviceable condition: Broken &lt;feed&gt; mechanism'));
  assert.ok(!html.includes('<feed>'));
});
test('forms match the supplied template columns and escape entered text', () => {
  const html = buildUnserviceableReport(report);
  for (const text of ['Appendix 74', 'Accumulated Depreciation', 'Accumulated Impairment Losses', 'Appraised Value', 'RECORD OF SALES', 'Authorized Official', 'Inspection Officer', 'Witness']) assert.ok(html.includes(text), text);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('OR-TEST'));
  assert.ok(!html.includes('1,234.00'));
  assert.ok(html.includes('<td></td><td></td><td></td>'));
});
test('completed semi-expendable report includes recorded sales and the correct form title', () => {
  const html = buildUnserviceableReport({ ...report, form_type: 'semi', stage: 'disposed' });
  assert.ok(html.includes('Annex A.10'));
  assert.ok(!html.includes('Accumulated Depreciation'));
  assert.ok(html.includes('colspan="9">INVENTORY'));
  assert.ok(!html.includes('<th>(7)</th>'));
  assert.ok(html.includes('UNSERVICEABLE SEMI-EXPENDABLE PROPERTY'));
  assert.ok(html.includes('OR-TEST'));
  assert.ok(html.includes('1,234.00'));
});
