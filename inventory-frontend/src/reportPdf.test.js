import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReportPdf } from './reportPdf.js';

const options = { year: 2026, asAt: 'December 31, 2026', fundCluster: 'GF', accountablePerson: 'Juan Dela Cruz' };
test('PPE PDF contains selected records, exact subtotal and landscape legal pages', () => {
  const pdf = buildReportPdf({ ...options, rows: [{ article_name: 'Laptop', property_number: 'PPE-001', unit_value: 1234.5 }] });
  const output = pdf.output();
  assert.ok(output.startsWith('%PDF-'));
  assert.ok(output.includes('(PPE-001)'));
  assert.ok(output.includes('(1,234.50)'));
  assert.ok(output.includes('(SUB-TOTAL)'));
  assert.ok(pdf.internal.pageSize.getWidth() > pdf.internal.pageSize.getHeight());
});
test('Summary PDF contains totals and chosen signatories in portrait', () => {
  const pdf = buildReportPdf({ ...options, summary: true, preparedBy: 'Test Preparer', approvedBy: 'Test Approver', rows: [
    { old_account_code: '202', new_account_code: '1001', account_title: 'Equipment', total_amount: 100.25 },
    { account_title: 'Buildings', total_amount: 200.5 },
  ] });
  const output = pdf.output();
  for (const value of ['300.75', 'Test Preparer', 'Test Approver', 'Grand Total']) assert.ok(output.includes(`(${value})`));
  assert.ok(pdf.internal.pageSize.getWidth() < pdf.internal.pageSize.getHeight());
});
test('Long PPE report keeps all rows and repeats table headers across pages', () => {
  const rows = Array.from({ length: 150 }, (_, index) => ({ property_number: `ITEM-${index}`, unit_value: 1, description: 'Long asset description '.repeat(12) }));
  const pdf = buildReportPdf({ ...options, rows });
  const output = pdf.output();
  assert.ok(pdf.getNumberOfPages() > 1);
  for (let index = 0; index < 150; index++) assert.ok(output.includes(`(ITEM-${index})`));
  assert.ok(output.split('(ARTICLE)').length > 2);
  assert.ok(output.includes('(150.00)'));
  assert.ok(output.includes(`(Page ${pdf.getNumberOfPages()} of ${pdf.getNumberOfPages()})`));
});
test('Empty summary is a valid PDF with zero total', () => {
  const pdf = buildReportPdf({ ...options, summary: true, rows: [] });
  assert.ok(pdf.output().includes('(No property records found.)'));
  assert.ok(pdf.output().includes('(0.00)'));
});

test('PPE PDF includes all three named signatories', () => {
  const pdf = buildReportPdf({ ...options, rows: [], certifiedBy: 'Test Supply Officer', approvedBy: 'Test Director', verifiedBy: 'Test Verifier' });
  for (const name of ['Test Supply Officer', 'Test Director', 'Test Verifier']) assert.ok(pdf.output().includes(`(${name})`));
});
