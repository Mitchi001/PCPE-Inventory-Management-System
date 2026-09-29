import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRpcspHtml, rpcspAccountability } from './rpcspReport.js';
import { buildReportPdf } from './reportPdf.js';

const fields = { accountablePerson: 'Test Officer', designation: 'Campus Director', entity: 'Test Campus', assumedOn: '2026-01-01', certifiedBy: 'Test Chair', approvedBy: 'Test Head', verifiedBy: 'Test Witness' };
const rows = [{ article_name: '<script>alert(1)</script>', property_number: 'ICS-001', unit_value: 1234.56, quantity_property_card: 1, quantity_physical_count: 0, shortage_quantity: 1, shortage_value: 1234.56 }];
test('draft displays unresolved quantities as pending instead of shortages', () => {
  const pending = [{ property_number: 'PENDING-ASSET', quantity_physical_count: null, shortage_quantity: null, shortage_value: null, remarks: 'Pending physical verification' }];
  const html = buildRpcspHtml({ rows: pending, fields, year: 2026, draft: true });
  assert.ok(html.includes('DRAFT PREVIEW'));
  assert.ok(html.includes('>Pending</td>'));
  assert.ok(!buildRpcspHtml({ rows: pending, fields, year: 2026 }).includes('DRAFT PREVIEW'));
  const pdf = buildReportPdf({ rows: pending, year: 2026 }).output();
  assert.ok(pdf.includes('(Pending)'));
});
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

test('every PDF page identifies the preserved count revision and report version', () => {
  const data = Array.from({ length: 100 }, (_, i) => ({ ...rows[0], article_name: 'Asset', property_number: `TEST-${i}` }));
  const pdf = buildReportPdf({ rows: data, year: 2026, versionLabel: 'Count revision 2 / Report #17' });
  assert.ok(pdf.getNumberOfPages() > 1);
  for (let page = 1; page <= pdf.getNumberOfPages(); page++) {
    assert.ok(pdf.internal.pages[page].join(' ').includes('Count revision 2 / Report #17'));
  }
});
