import test from 'node:test';
import assert from 'node:assert/strict';
import { groupInspectionAssignments } from './inspectionGroups.js';

const delivery = { inspection_scope: 'Delivery', delivery_id: 12, po_number: 'PO-10', supplier_id: 3, group_asset_count: 1 };

test('same PO and delivery share one group while retaining inspection records', () => {
  const rows = [{ ...delivery, inspection_assignment_id: 1, status: 'Assigned' }, { ...delivery, inspection_assignment_id: 2, status: 'In Progress', group_asset_count: 2 }];
  const groups = groupInspectionAssignments(rows);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].assetCount, 3);
  assert.deepEqual(groups[0].assignments, rows);
});

test('separate deliveries, POs, and suppliers remain separate', () => {
  const rows = [delivery, { ...delivery, delivery_id: 13 }, { ...delivery, po_number: 'PO-11' }, { ...delivery, supplier_id: 4 }];
  assert.equal(groupInspectionAssignments(rows).length, 4);
});

test('return inspections and records without delivery identity are not merged', () => {
  const rows = [
    { ...delivery, inspection_assignment_id: 1, inspection_scope: 'Return' },
    { ...delivery, inspection_assignment_id: 2, reason_for_inspection: 'Returned asset review' },
    { ...delivery, inspection_assignment_id: 3, delivery_id: null },
    { ...delivery, inspection_assignment_id: 4, delivery_id: null },
  ];
  assert.equal(groupInspectionAssignments(rows).length, 4);
});

test('delivery code provides a fallback identity and empty lists are supported', () => {
  const rows = [1, 2].map(id => ({ ...delivery, delivery_id: null, delivery_code: 'DEL-12', inspection_assignment_id: id }));
  assert.equal(groupInspectionAssignments(rows).length, 1);
  assert.deepEqual(groupInspectionAssignments([]), []);
});
