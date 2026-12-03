import { maintenanceDate, maintenanceOverdueDays, filterMaintenanceQueue } from './maintenancePresentation.js';

export const headToday = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

export const headSpecialization = role => String(role || '').toLowerCase().includes('non-it') ? 'non_it' : 'it';
export const headTeamName = role => headSpecialization(role) === 'non_it' ? 'Non-IT' : 'IT';
export const headStatus = log => String(log._status || log.maintenance_status || '').trim().toLowerCase().replace(/^reported$/, 'requested');
export const headRecords = logs => logs.filter(log => !/return|transfer|disposal/i.test(log.maintenance_type || log._type || '')).map(log => ({ ...log, _status: headStatus(log) }));
export const headTeamRecords = (logs, role) => headRecords(logs).filter(log => !log.required_technician_specialization || log.required_technician_specialization === headSpecialization(role));
export const headActive = log => ['requested', 'scheduled', 'ongoing'].includes(headStatus(log));
export const headCompleted = log => ['resolved', 'beyond_repair'].includes(headStatus(log));
export const headScheduled = log => ['scheduled', 'ongoing'].includes(headStatus(log));
export const headDateLabel = value => {
  const date = maintenanceDate(value);
  return date ? new Date(`${date}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not recorded';
};
export const headMonthLabel = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '') ? new Date(`${value}-01T00:00:00`).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) : 'Selected month';
export const headAgendaDate = log => headCompleted(log) ? maintenanceDate(log.resolved_at || log.completed_at) : headScheduled(log) ? maintenanceDate(log.maintenance_date) : '';

export function headQueue(logs, stage = 'active', today) {
  const active = headRecords(logs).filter(headActive);
  if (stage === 'unassigned') return active.filter(log => !(Number(log.technician_user_id) > 0));
  if (stage === 'due_today' || stage === 'today') return active.filter(log => headScheduled(log) && maintenanceDate(log.maintenance_date) === today);
  if (stage === 'overdue') return active.filter(log => maintenanceOverdueDays(log, today) > 0);
  if (['requested', 'scheduled', 'ongoing'].includes(stage)) return active.filter(log => log._status === stage);
  return active;
}

export const headQueueCounts = (logs, today) => Object.fromEntries(['unassigned', 'due_today', 'overdue', 'active'].map(stage => [stage, headQueue(logs, stage, today).length]));

export function headWorkloads(logs, technicians, month, today) {
  const source = headRecords(logs);
  return technicians.map(technician => {
    const assigned = source.filter(log => Number(log.technician_user_id) === Number(technician.user_id));
    return {
      ...technician, name: technician.full_name || [technician.first_name, technician.last_name].filter(Boolean).join(' ') || `Technician #${technician.user_id}`,
      active: assigned.filter(headActive).length,
      scheduled: assigned.filter(log => log._status === 'scheduled').length,
      ongoing: assigned.filter(log => log._status === 'ongoing').length,
      overdue: assigned.filter(log => maintenanceOverdueDays(log, today) > 0).length,
      completedMonth: assigned.filter(log => headCompleted(log) && headAgendaDate(log) && headAgendaDate(log).slice(0, 7) === month && headAgendaDate(log) <= today).length,
    };
  }).sort((a, b) => b.overdue - a.overdue || b.active - a.active || a.name.localeCompare(b.name));
}

export const headPriority = (logs, today) => filterMaintenanceQueue(headRecords(logs).filter(headActive), '', 'priority', today);
export function assignmentTechnicians(technicians, role, log) {
  const specialization = headSpecialization(role);
  if (log?.required_technician_specialization && log.required_technician_specialization !== specialization) return [];
  return technicians.filter(technician => technician.technician_specialization === specialization);
}
export function assignmentErrors(form, log, technicians) {
  const errors = {};
  if (!technicians.some(technician => Number(technician.user_id) === Number(form.technician_user_id))) errors.technician_user_id = 'Select an active technician from your team.';
  const date = maintenanceDate(form.scheduled_date);
  const requested = maintenanceDate(log.created_at);
  if (!date || (requested && date < requested)) errors.scheduled_date = 'Choose a valid date on or after the request date.';
  if (String(form.remarks || '').trim().length > 1000) errors.remarks = 'Keep notes within 1,000 characters.';
  return errors;
}
export function headCalendarDays(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '')) return [];
  const start = new Date(`${month}-01T00:00:00`);
  const offset = (start.getDay() + 6) % 7;
  const count = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  return [...Array(offset).fill(null), ...Array.from({ length: count }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`)];
}
