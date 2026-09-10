import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRpcspHtml, rpcspAccountability } from './rpcspReport.js';
import { buildReportPdf } from './reportPdf.js';

const fields = { accountablePerson: 'Test Officer', designation: 'Campus Director', entity: 'Test Campus', assumedOn: '2026-01-01', certifiedBy: 'Test Chair', approvedBy: 'Test Head', verifiedBy: 'Test Witness' };
const rows = [{ article_name: '<script>alert(1)</script>', property_number: 'ICS-001', unit_value: 1234.56, quantity_property_card: 1, quantity_physical_count: 0, shortage_quantity: 1, shortage_value: 1234.56 }];
test('Annex A.8 preview preserves template fields, amounts and safely escapes entered text', () => {
  const html = buildRpcspHtml({ rows, fields, year: 2026 });
  for (const text of ['Annex A.8', 'Semi-Expendable Property No.', 'Balance per Card', 'On Hand Per Count', 'Witnessed by:', 'Test Chair', 'Test Head', 'Test Witness', '1,234.56', '2026-01-01']) assert.ok(html.includes(text));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.equal((html.match(/Certified Correct by:/g) || []).length, 2);
});
test('RPCSP PDF includes Annex A.8, accountability and all signatories', () => {
  const pdf = buildReportPdf({ semiExpendable: true, rows, ...fields, year: 2026, asAt: 'December 31, 2026', accountabilityDetails: rpcspAccountability(fields) });
  const output = pdf.output();
  for (const text of ['Annex A.8', 'ICS-001', '1,234.56', 'Test Chair', 'Test Head', 'Test Witness', 'Witnessed by:']) assert.ok(output.includes(`(${text})`), text);
  assert.ok(!output.includes('(SUB-TOTAL)'));
});
