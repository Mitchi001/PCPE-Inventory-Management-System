import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRrspHtml, buildRrspPdf } from './rrspReport.js';
const receipt = {
  receipt_number: 'RRSP-2026-000001', receipt_date: '2026-09-26', entity_name: 'BISU',
  ics_number: 'ICS-001', returned_by: { name: 'Maria Clara' }, received_by: { name: 'Juan Cruz' },
  returned_date: '2026-09-26', received_date: '2026-09-26',
  items: [{ description: 'Printer', property_number: 'PROP-1', quantity: 1, remarks: 'Cable received.' }],
};
test('Annex A.6 preserves receipt fields and escapes user content', () => {
  const html = buildRrspHtml({ ...receipt, returned_by: { name: '<script>alert(1)</script>' } });
  for (const field of ['Annex A.6', 'RRSP-2026-000001', 'ICS-001', 'PROP-1', 'Received by:', 'Returned by:']) assert.ok(html.includes(field));
  assert.ok(!html.includes('<script>')); assert.ok(html.includes('&lt;script&gt;'));
});
test('PDF contains both signatories and original receipt reference', () => {
  const doc = buildRrspPdf(receipt); const pdf = doc.output();
  assert.equal(doc.getNumberOfPages(), 1);
  for (const field of ['Maria Clara', 'Juan Cruz', 'ICS-001', 'RRSP-2026-000001']) assert.ok(pdf.includes(field));
});
test('long receipt remarks paginate without losing the end or signatures', () => {
  const doc = buildRrspPdf({ ...receipt, items: [{ ...receipt.items[0], remarks: 'Long condition findings. '.repeat(500) + 'END-OF-NOTES' }] });
  assert.ok(doc.getNumberOfPages() > 1);
  assert.ok(doc.output().includes('END-OF-NOTES')); assert.ok(doc.output().includes('Juan Cruz'));
});
