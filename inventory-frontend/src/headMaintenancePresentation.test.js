import test from 'node:test';
import assert from 'node:assert/strict';
import { assignmentErrors, assignmentTechnicians, headAgendaDate, headCalendarDays, headPriority, headQueue, headQueueCounts, headTeamRecords, headToday, headWorkloads } from './headMaintenancePresentation.js';

const today = '2026-12-01';
const technicians = [{ user_id: 11, full_name: 'IT One', technician_specialization: 'it' }, { user_id: 12, full_name: 'IT Two', technician_specialization: 'it' }, { user_id: 21, full_name: 'Non IT', technician_specialization: 'non_it' }];
const job = (id, status, extra = {}) => ({ maintenance_log_id: id, maintenance_status: status, maintenance_type: 'repair', required_technician_specialization: 'it', created_at: '2026-11-01 08:00:00', maintenance_date: '2026-11-15', ...extra });
const logs = [job(1, 'reported'), job(2, 'scheduled', { technician_user_id: 11, maintenance_date: today }), job(3, 'ongoing', { technician_user_id: 12 }), job(4, 'resolved', { technician_user_id: 11, resolved_at: today }), job(5, 'beyond_repair', { technician_user_id: 11, completed_at: '2026-11-30' }), job(6, 'resolved', { technician_user_id: 11 }), job(7, 'declined'), job(8, 'scheduled', { technician_user_id: 21, required_technician_specialization: 'non_it' }), job(9, 'requested', { maintenance_type: 'return' })];

test('head queues use the campus date across the UTC day boundary', () => {
  assert.equal(headToday(new Date('2026-11-30T15:59:59Z')), '2026-11-30');
  assert.equal(headToday(new Date('2026-11-30T16:00:00Z')), today);
});

test('head counters match their queues and unscheduled old requests are not overdue', () => {
  const team = headTeamRecords(logs, 'Head Technician - IT');
  assert.deepEqual(headQueueCounts(team, today), { unassigned: 1, due_today: 1, overdue: 1, active: 3 });
  assert.deepEqual(headQueue(team, 'overdue', today).map(row => row.maintenance_log_id), [3]);
  assert.deepEqual(headQueue(team, 'unassigned', today).map(row => row.maintenance_log_id), [1]);
  assert.deepEqual(headPriority(team, today).map(row => row.maintenance_log_id), [3, 2, 1]);
});
test('team scope excludes other specialization and return or disposal jobs', () => {
  assert.deepEqual(headTeamRecords(logs, 'Head Technician - Non-IT').map(row => row.maintenance_log_id), [8]);
  assert.equal(headTeamRecords([job(10, 'ongoing', { maintenance_type: 'disposal' })], 'Head Technician - IT').length, 0);
  assert.equal(headTeamRecords([job(10, 'ongoing', { required_technician_specialization: null })], 'Head Technician - IT').length, 1, 'Legacy rows remain subject to the backend role scope');
});
test('workload counts actual completions in the selected month and excludes future or undated completions', () => {
  const source = headTeamRecords([...logs, job(10, 'resolved', { technician_user_id: 11, resolved_at: '2026-12-02' })], 'Head Technician - IT');
  const december = headWorkloads(source, technicians.slice(0, 2), '2026-12', today);
  assert.equal(december[0].user_id, 12, 'Overdue assignments are listed first');
  assert.equal(december.find(row => row.user_id === 11).completedMonth, 1);
  assert.equal(december.find(row => row.user_id === 11).scheduled, 1);
  assert.equal(december.find(row => row.user_id === 12).ongoing, 1);
  assert.equal(headWorkloads(source, technicians.slice(0, 2), '2026-11', today).find(row => row.user_id === 11).completedMonth, 1);
});
test('calendar dates use schedules or actual completion dates and leave unscheduled requests undated', () => {
  assert.equal(headAgendaDate(logs[0]), '');
  assert.equal(headAgendaDate(logs[1]), today);
  assert.equal(headAgendaDate(logs[3]), today);
  assert.equal(headAgendaDate(logs[5]), '');
  assert.equal(headAgendaDate(job(20, 'ongoing', { maintenance_date: '2026-02-30' })), '');
  const february = headCalendarDays('2028-02');
  assert.equal(february.at(-1), '2028-02-29');
  assert.equal(february.filter(Boolean).length, 29);
  assert.deepEqual(headCalendarDays('2026-13'), []);
});
test('assignment options never fall back to another team and validate request dates', () => {
  assert.deepEqual(assignmentTechnicians(technicians, 'Head Technician - Non-IT', logs[7]).map(row => row.user_id), [21]);
  assert.deepEqual(assignmentTechnicians(technicians, 'Head Technician - Non-IT', logs[0]), []);
  assert.deepEqual(assignmentTechnicians(technicians.slice(2), 'Head Technician - IT', logs[0]), []);
  const options = assignmentTechnicians(technicians, 'Head Technician - IT', logs[0]);
  assert.deepEqual(assignmentErrors({ technician_user_id: '11', scheduled_date: today, remarks: 'Check power supply' }, logs[0], options), {});
  const errors = assignmentErrors({ technician_user_id: '21', scheduled_date: '2026-10-30', remarks: 'x'.repeat(1001) }, logs[0], options);
  assert.deepEqual(Object.keys(errors), ['technician_user_id', 'scheduled_date', 'remarks']);
});
