import test from 'node:test';
import assert from 'node:assert/strict';
import { maintenanceDate, maintenanceOverdueDays, maintenanceCompletedThisMonth, maintenanceToday, filterMaintenanceQueue, validateMaintenanceCompletion, technicianDashboardData, selectTechnicianQueue } from './maintenancePresentation.js';

const today = '2026-09-27';
const log = { maintenance_log_id: 1, maintenance_status: 'ongoing', maintenance_date: '2026-09-10', created_at: '2026-09-01 08:30:00' };
const conditions = [{ condition_rate_id: 2, condition_label: 'Good' }, { condition_rate_id: 5, condition_label: 'Unserviceable' }];
const valid = { maintenance_status: 'resolved', resulting_condition_rate_id: '2', work_done: 'Replaced power supply.', date_resolved: today, repair_cost: '25.50', follow_up_maintenance_date: '', remarks: '' };

test('dashboard active counts exclude completed, declined and unknown statuses', () => {
  const data = technicianDashboardData([
    log, { ...log, maintenance_log_id: 2, maintenance_status: 'resolved', resolved_at: today },
    { ...log, maintenance_log_id: 3, maintenance_status: 'beyond_repair', resolved_at: today },
    { ...log, maintenance_log_id: 4, maintenance_status: 'declined' },
    { ...log, maintenance_log_id: 5, maintenance_status: 'unknown' },
  ], today);
  assert.equal(data.active.length, 1);
  assert.equal(data.overdue.length, 1);
  assert.equal(data.completedMonth.length, 2);
  assert.equal(data.completed.length, 2);
});

test('dashboard prioritizes overdue, then ongoing, then scheduled jobs without mutating records', () => {
  const records = [
    { ...log, maintenance_log_id: 1, maintenance_status: 'scheduled', maintenance_date: '2026-10-01' },
    { ...log, maintenance_log_id: 2, maintenance_status: 'ongoing', maintenance_date: today },
    { ...log, maintenance_log_id: 3, maintenance_status: 'scheduled', maintenance_date: '2026-09-20' },
    { ...log, maintenance_log_id: 4, maintenance_status: 'reported', maintenance_date: null },
  ];
  const data = technicianDashboardData(records, today);
  assert.deepEqual(data.priority.map(item => item.maintenance_log_id), [3, 2, 1, 4]);
  assert.equal(data.scheduledToday.length, 1);
  assert.equal(records[3].maintenance_status, 'reported');
  assert.deepEqual(data.priority.slice(1).filter(item => item.maintenance_log_id === data.priority[0].maintenance_log_id), []);
});

test('dashboard counts and destination queue filters use identical scopes', () => {
  const records = [log, { ...log, maintenance_status: 'scheduled', maintenance_date: today }, { ...log, maintenance_status: 'resolved', resolved_at: today }];
  const data = technicianDashboardData(records, today);
  const normalized = records.map(item => ({ ...item, _status: item.maintenance_status }));
  for (const [stage, count] of [['active', data.active.length], ['due_today', data.scheduledToday.length], ['overdue', data.overdue.length], ['resolved', data.completedMonth.length]]) {
    assert.equal(selectTechnicianQueue(normalized, stage, today).length, count);
  }
});

test('overdue uses scheduled date for open scheduled or ongoing jobs only', () => {
  assert.equal(maintenanceOverdueDays(log, today), 17);
  for (const maintenance_status of ['requested', 'resolved', 'beyond_repair', 'declined']) assert.equal(maintenanceOverdueDays({ ...log, maintenance_status }, today), 0);
  assert.equal(maintenanceOverdueDays({ ...log, maintenance_date: today }, today), 0);
  assert.equal(maintenanceOverdueDays({ ...log, maintenance_date: '2026-10-01' }, today), 0);
  assert.equal(maintenanceOverdueDays({ ...log, maintenance_date: 'invalid' }, today), 0);
});

test('completed this month uses completion evidence, never schedule date', () => {
  const completed = { ...log, maintenance_status: 'resolved', resolved_at: '2026-09-20 10:00:00' };
  assert.equal(maintenanceCompletedThisMonth(completed, today), true);
  assert.equal(maintenanceCompletedThisMonth({ ...completed, maintenance_status: 'beyond_repair' }, today), true);
  assert.equal(maintenanceCompletedThisMonth({ ...completed, resolved_at: '2026-08-30' }, today), false);
  assert.equal(maintenanceCompletedThisMonth({ ...completed, resolved_at: null }, today), false);
  assert.equal(maintenanceCompletedThisMonth({ ...completed, resolved_at: '2026-09-28' }, today), false);
  assert.equal(maintenanceCompletedThisMonth(log, today), false);
});

test('today excludes closed jobs even when scheduled today', () => {
  assert.equal(maintenanceToday(log, today), true);
  assert.equal(maintenanceToday({ ...log, maintenance_status: 'scheduled' }, today), false);
  assert.equal(maintenanceToday({ ...log, maintenance_status: 'scheduled', maintenance_date: today }, today), true);
  for (const maintenance_status of ['resolved', 'beyond_repair', 'declined']) assert.equal(maintenanceToday({ ...log, maintenance_status, maintenance_date: today }, today), false);
});

test('queue search and sort preserve the original list', () => {
  const records = [{ asset_name: 'Printer', property_number: 'PR-2', maintenance_date: '2026-09-20' }, { asset_name: 'Laptop', property_number: 'PR-1', maintenance_date: '2026-09-02' }];
  assert.equal(filterMaintenanceQueue(records, ' pr-1 ')[0].asset_name, 'Laptop');
  assert.equal(filterMaintenanceQueue(records, 'PRINTER')[0].property_number, 'PR-2');
  assert.equal(filterMaintenanceQueue(records, '', 'schedule')[0].asset_name, 'Laptop');
  assert.equal(records[0].asset_name, 'Printer');
});

test('priority sort puts overdue work first, followed by ongoing, scheduled and requested work', () => {
  const records = [
    { maintenance_log_id: 1, _status: 'requested', maintenance_date: '2026-01-01' },
    { maintenance_log_id: 2, _status: 'scheduled', maintenance_date: '2026-10-01' },
    { maintenance_log_id: 3, _status: 'ongoing', maintenance_date: today },
    { maintenance_log_id: 4, _status: 'ongoing', maintenance_date: '2026-09-20' },
    { maintenance_log_id: 5, _status: 'scheduled', maintenance_date: '2026-09-01' },
  ];
  assert.deepEqual(filterMaintenanceQueue(records, '', 'priority', today).map(item => item.maintenance_log_id), [5, 4, 3, 2, 1]);
  assert.deepEqual(records.map(item => item.maintenance_log_id), [1, 2, 3, 4, 5]);
  const ongoing = selectTechnicianQueue(records, 'ongoing', today);
  assert.deepEqual(selectTechnicianQueue(ongoing, 'overdue', today).map(item => item.maintenance_log_id), [4]);
  assert.deepEqual(selectTechnicianQueue(ongoing, 'due_today', today).map(item => item.maintenance_log_id), [3]);
});

test('completion validates work, supported condition and finite non-negative cost', () => {
  assert.deepEqual(validateMaintenanceCompletion(valid, log, conditions, today), {});
  for (const repair_cost of ['-1', 'NaN', 'Infinity', 'abc']) assert.ok(validateMaintenanceCompletion({ ...valid, repair_cost }, log, conditions, today).repair_cost);
  assert.ok(validateMaintenanceCompletion({ ...valid, work_done: ' ' }, log, conditions, today).work_done);
  assert.ok(validateMaintenanceCompletion({ ...valid, resulting_condition_rate_id: 99 }, log, conditions, today).resulting_condition_rate_id);
});

test('Beyond Repair requires unserviceable condition and an explanation', () => {
  const form = { ...valid, maintenance_status: 'beyond_repair' };
  const errors = validateMaintenanceCompletion(form, log, conditions, today);
  assert.ok(errors.resulting_condition_rate_id);
  assert.ok(errors.remarks);
  assert.deepEqual(validateMaintenanceCompletion({ ...form, resulting_condition_rate_id: '5', remarks: 'Burnt board; parts unavailable.' }, log, conditions, today), {});
});

test('completion rejects invalid, future and premature dates and early follow-up', () => {
  for (const date_resolved of ['', '2026-02-30', '2026-09-28', '2026-09-09']) assert.ok(validateMaintenanceCompletion({ ...valid, date_resolved }, log, conditions, today).date_resolved);
  assert.ok(validateMaintenanceCompletion({ ...valid, follow_up_maintenance_date: '2026-09-26' }, log, conditions, today).follow_up_maintenance_date);
  assert.ok(validateMaintenanceCompletion({ ...valid, follow_up_maintenance_date: '2026-13-01' }, log, conditions, today).follow_up_maintenance_date);
  assert.equal(maintenanceDate('2026-02-29'), '');
  assert.equal(maintenanceDate('2024-02-29'), '2024-02-29');
});
