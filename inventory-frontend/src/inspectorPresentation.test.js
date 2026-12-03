import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectionAction, inspectionHandoff, inspectionType, latestInspectionResult, returnProgress } from './inspectorPresentation.js';

test('return and maintenance referrals retain their purpose even with delivery metadata', () => {
  assert.equal(inspectionType({ inspection_scope: 'Return', group_asset_count: 3 }), 'Return');
  assert.equal(inspectionType({ reason_for_inspection: 'Inspect returned asset', inspection_scope: 'Asset' }), 'Return');
  assert.equal(inspectionType({ inspection_scope: 'Maintenance', group_asset_count: 2 }), 'Maintenance');
  assert.equal(inspectionType({ inventory_count_id: 12, inspection_scope: 'Asset' }), 'Inventory report');
});

test('linked committee report inspections have an inventory report type without a scan', () => {
  const assignment = { shared_report_id: 7, inventory_count_id: null, inspection_scope: 'Asset', status: 'Assigned' };
  assert.equal(inspectionType(assignment), 'Inventory report');
  assert.equal(inspectionType({ ...assignment, reason_for_inspection: 'Inspect returned asset noted in committee report' }), 'Inventory report');
  assert.match(inspectionHandoff(assignment), /fill the linked unserviceable report/);
  assert.match(inspectionHandoff({ ...assignment, status: 'Completed' }), /custodian reviews/);
});

test('explicit return and maintenance scopes retain their purpose with report metadata', () => {
  assert.equal(inspectionType({ shared_report_id: 7, inspection_scope: 'Return' }), 'Return');
  assert.equal(inspectionType({ shared_report_id: 7, inspection_scope: 'Maintenance' }), 'Maintenance');
});

test('unserviceable flags describe an asset assessment and the separate custodian decision', () => {
  assert.equal(inspectionType({ inspection_scope: 'Unserviceable' }), 'Unserviceable asset');
  assert.match(inspectionHandoff({ inspection_scope: 'Unserviceable', status: 'Assigned' }), /condition/);
  assert.match(inspectionHandoff({ inspection_scope: 'Unserviceable', status: 'Completed' }), /custodian/);
});

test('generic assignments do not infer a report link from instructions or missing IDs', () => {
  assert.equal(inspectionType({ reason_for_inspection: 'Committee report inspection PPE-26', inventory_count_id: null }), 'Asset');
  for (const shared_report_id of [null, undefined, '', 0, -1, 'unknown']) {
    assert.equal(inspectionType({ shared_report_id, inventory_count_id: null }), 'Asset');
  }
});

test('return progress uses linked status and receipt evidence, never custodian notes', () => {
  const assignment = { status: 'Completed' };
  assert.equal(returnProgress(null, assignment).label, 'Return progress unavailable');
  assert.equal(returnProgress({ status: 'inspection', custodian_notes: 'Approved and received' }, assignment).label, 'Awaiting custodian decision');
  assert.equal(returnProgress({ status: 'for_approval' }, assignment).label, 'Awaiting custodian decision');
  assert.equal(returnProgress({ status: 'approved' }, assignment).label, 'Awaiting physical receipt');
  assert.equal(returnProgress({ status: 'completed' }, assignment).label, 'Return progress needs confirmation');
  assert.equal(returnProgress({ status: 'completed', received_at: '2026-09-26 09:00:00' }, assignment).label, 'Physically received');
});

test('cancelled or declined return does not appear approved because an old approval date remains', () => {
  for (const status of ['cancelled', 'declined']) {
    assert.equal(returnProgress({ status, approved_at: '2026-09-20' }, { status: 'Completed' }).label, `Return ${status}`);
  }
});

test('the latest saved result takes precedence over backdated inspection dates', () => {
  const old = { inspection_id: 10, inspection_date: '2026-09-25', is_latest_result: 0 };
  const latest = { inspection_id: 12, inspection_date: '2026-09-24', is_latest_result: 1 };
  assert.equal(latestInspectionResult([old, latest]), latest);
  assert.equal(latestInspectionResult([{ ...old, is_latest_result: undefined }, { ...latest, is_latest_result: undefined }]).inspection_id, 12);
  assert.equal(latestInspectionResult([]), null);
});

test('closed and tag-verification assignments do not offer a new inspection', () => {
  assert.equal(inspectionAction({ status: 'Cancelled' }), 'View details');
  assert.equal(inspectionAction({ status: 'Completed' }), 'View report');
  assert.equal(inspectionAction({ status: 'Awaiting Tag Scan' }), 'Continue');
});

test('completed return and report inspections still describe the separate custodian decision', () => {
  assert.match(inspectionHandoff({ status: 'Completed', inspection_scope: 'Return' }), /does not close accountability/);
  assert.match(inspectionHandoff({ status: 'Completed', inventory_count_id: 12 }), /custodian reviews/);
});
