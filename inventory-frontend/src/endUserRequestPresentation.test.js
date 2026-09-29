import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEndUserRequests, maintenanceRequestView, requestCategory, openRequestsByAsset, requestNotification, requestNextAction, dashboardAction } from './endUserRequestPresentation.js';

const returnedAsset = { maintenance_log_id: 14, asset_id: 2, requested_by_user_id: 7, maintenance_type: 'Return Request', maintenance_status: 'scheduled', return_workflow_status: 'approved', return_approved_at: '2026-09-10', property_number: 'PR-2' };

test('approved handover remains open across counters, asset actions and notifications', () => {
  const request = maintenanceRequestView(returnedAsset);
  assert.equal(request.status, 'awaiting_receipt');
  assert.equal(requestCategory(request), 'open');
  assert.equal(openRequestsByAsset([request])[2], request);
  assert.match(requestNotification(returnedAsset).title, /Ready for handover/);
  assert.match(requestNextAction(request), /Accountability remains active/);
});

test('physical receipt completes the end user return independently of disposal stages', () => {
  for (const stage of ['inspector_reviewed', 'candidate', 'disposed', 'not_candidate']) {
    const request = maintenanceRequestView({ ...returnedAsset, return_received_at: '2026-09-11', return_workflow_status: 'completed', return_disposal_status: stage });
    assert.equal(request.status, 'returned');
    assert.equal(requestCategory(request), 'completed');
    assert.deepEqual(openRequestsByAsset([request]), {});
  }
});

test('inspection completion alone cannot claim receipt or end accountability', () => {
  const request = maintenanceRequestView({ ...returnedAsset, return_workflow_status: 'completed', return_received_at: null });
  assert.equal(requestCategory(request), 'open');
  assert.equal(request.status, 'for_approval');
});

test('a matched returned issuance closes legacy requests without claiming a physical receipt timestamp', () => {
  const log = { ...returnedAsset, return_workflow_status: null, maintenance_status: 'resolved', return_issuance_closed_at: '2026-09-05' };
  const request = maintenanceRequestView(log);
  assert.equal(requestCategory(request), 'completed');
  assert.match(requestNextAction(request), /issuance record/);
  assert.equal(requestNotification(log).date, '2026-09-05');
  assert.deepEqual(openRequestsByAsset([request]), {});
});

test('handover and approved transfers need user action; staff decisions do not', () => {
  assert.equal(dashboardAction(maintenanceRequestView(returnedAsset)).group, 'user');
  assert.equal(dashboardAction({ transfer_request_id: 3, status: 'approved' }).group, 'user');
  for (const status of ['requested', 'inspection', 'for_approval', 'ongoing']) assert.equal(dashboardAction({ status }).group, 'staff');
});

test('requests belong to one category and only the requesting user', () => {
  const logs = [returnedAsset, { ...returnedAsset, maintenance_log_id: 15, maintenance_type: 'Repair', maintenance_status: 'resolved' }, { ...returnedAsset, maintenance_log_id: 16, return_workflow_status: 'declined' }, { ...returnedAsset, requested_by_user_id: 99 }];
  const transfers = [{ transfer_request_id: 3, requested_by: 7, status: 'approved', asset_id: 3 }, { transfer_request_id: 4, requested_by: 7, status: 'completed', asset_id: 4 }, { transfer_request_id: 5, requested_by: 7, status: 'cancelled', asset_id: 5 }];
  const requests = buildEndUserRequests(logs, transfers, 7);
  assert.equal(requests.length, 6);
  assert.deepEqual(['open', 'completed', 'closed'].map(category => requests.filter(r => requestCategory(r) === category).length), [2, 2, 2]);
});

test('a later closed request does not hide an existing open asset request', () => {
  const open = maintenanceRequestView(returnedAsset);
  const closed = maintenanceRequestView({ ...returnedAsset, maintenance_log_id: 15, return_workflow_status: 'declined' });
  assert.equal(openRequestsByAsset([closed, open])[2].request_key, '14');
});

test('a status update has a new unread identity and precise repair wording', () => {
  const log = { ...returnedAsset, maintenance_type: 'Repair', maintenance_status: 'requested' };
  const done = requestNotification({ ...log, maintenance_status: 'resolved', completed_at: '2026-09-12' });
  assert.notEqual(requestNotification(log).id, done.id);
  assert.equal(done.title, 'Repair: Repair completed');
  assert.equal(done.date, '2026-09-12');
});
