import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRspiHtml, buildRspiPdf } from './rspiReport.js';

const report = {
  rows: [{ ics_number: 'ICS-01', property_number: 'SE-001', description: '<script>alert(1)</script>', unit_of_measure: 'unit', quantity: 1, unit_cost: 49999.99, amount: 49999.99 }],
  fields: { entity: 'Test Entity', serialNumber: 'RSPI-2026-01', reportDate: '2026-09-30', custodian: 'Test Custodian', accountingStaff: 'Test Accountant', postedDate: '2026-10-01', codes: { 'ICS-01': 'RC-123' } },
  fundCluster: 'GF',
};
test('Annex A.7 preserves the template fields and escapes entered text', () => {
  const html = buildRspiHtml(report);
  for (const value of ['Annex A.7', 'ICS-01', 'RC-123', 'RSPI-2026-01', '49,999.99', 'Test Custodian', 'Test Accountant', '2026-10-01', 'Quantity Issued', 'Accounting Division/Unit']) assert.ok(html.includes(value), value);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(buildRspiHtml({ ...report, rows: [] }).includes('No semi-expendable property issued'));
});
test('PDF includes report identifiers, codes, values and signatures across pages', () => {
  const pdf = buildRspiPdf({ ...report, rows: Array.from({ length: 80 }, (_, index) => ({ ...report.rows[0], property_number: `SE-${index}` })) });
  const output = pdf.output();
  assert.ok(pdf.getNumberOfPages() > 1);
  for (const value of ['Annex A.7', 'RC-123', '49,999.99', 'SE-79', 'Test Custodian', 'Test Accountant']) assert.ok(output.includes(`(${value})`), value);
});
