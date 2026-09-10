import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInventoryCountPdf } from './inventoryCountPdf.js';

test('inventory PDF exports every row and both signatories over multiple pages', () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({ asset_name: `Asset ${i}`, property_number: `PROP-${i}`, scan_count: i % 2, asset_value: 1234.5 }));
  const doc = buildInventoryCountPdf({ rows, sessionName: 'Annual Inventory', scope: 'All Offices', preparedBy: 'Carla Inventory', reviewedBy: 'Review Chair' });
  const output = doc.output();
  assert.ok(doc.getNumberOfPages() > 1);
  for (const text of ['Annual Inventory', 'All Offices', 'Carla Inventory', 'Review Chair', 'PROP-0', 'PROP-99', 'Scanned', 'Missing', '1,234.50']) assert.ok(output.includes(text), text);
});

test('empty inventory PDF has a clear empty state and permits blank signature names', () => {
  const doc = buildInventoryCountPdf({ rows: [] });
  assert.ok(doc.output().includes('No scoped assets found'));
  assert.ok(doc.output().includes('Prepared by:'));
  assert.ok(doc.output().includes('Reviewed by:'));
});
