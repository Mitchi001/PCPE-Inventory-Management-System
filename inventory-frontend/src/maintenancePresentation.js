export function maintenanceDate(value) {
  const key = String(value || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return '';
  const date = new Date(`${key}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key ? key : '';
}

export function maintenanceOverdueDays(log, today) {
  if (!['scheduled', 'ongoing'].includes(log._status || log.maintenance_status)) return 0;
  const scheduled = maintenanceDate(log.maintenance_date);
  const now = maintenanceDate(today);
  return scheduled && now ? Math.max(0, Math.round((Date.parse(`${now}T00:00:00Z`) - Date.parse(`${scheduled}T00:00:00Z`)) / 86400000)) : 0;
}

export function maintenanceCompletedThisMonth(log, today) {
  if (!['resolved', 'beyond_repair'].includes(log._status || log.maintenance_status)) return false;
  const completed = maintenanceDate(log.resolved_at || log.completed_at);
  return Boolean(completed && maintenanceDate(today) && completed.slice(0, 7) === today.slice(0, 7) && completed <= today);
}

export function maintenanceToday(log, today) {
  const status = log._status || log.maintenance_status;
  return ['requested', 'scheduled', 'ongoing'].includes(status) &&
    (status === 'ongoing' || maintenanceDate(log.maintenance_date) === today || (status === 'requested' && !log.maintenance_date));
}

export function technicianDashboardData(logs, today) {
  const normalized = logs.map(log => {
    const status = String(log.maintenance_status || '').trim().toLowerCase();
    return { ...log, _status: status === 'reported' ? 'requested' : status };
  });
  const active = normalized.filter(log => ['requested', 'scheduled', 'ongoing'].includes(log._status));
  const overdue = active.filter(log => maintenanceOverdueDays(log, today) > 0);
  const scheduledToday = active.filter(log => ['scheduled', 'ongoing'].includes(log._status) && maintenanceDate(log.maintenance_date) === today);
  const completedMonth = normalized.filter(log => maintenanceCompletedThisMonth(log, today));
  const priority = [...active].sort((a, b) => {
    const rank = log => maintenanceOverdueDays(log, today) > 0 ? 0 : log._status === 'ongoing' ? 1 : log._status === 'scheduled' ? 2 : 3;
    return rank(a) - rank(b) || (maintenanceDate(a.maintenance_date) || '9999').localeCompare(maintenanceDate(b.maintenance_date) || '9999') || Number(a.maintenance_log_id) - Number(b.maintenance_log_id);
  });
  const completed = filterMaintenanceQueue(normalized.filter(log => ['resolved', 'beyond_repair'].includes(log._status)), '', 'completed');
  return { active, overdue, scheduledToday, completedMonth, priority, completed };
}

export function selectTechnicianQueue(logs, stage, today) {
  switch (stage) {
    case 'active': return logs.filter(log => ['requested', 'scheduled', 'ongoing'].includes(log._status));
    case 'today': return logs.filter(log => maintenanceToday(log, today));
    case 'due_today': return logs.filter(log => ['scheduled', 'ongoing'].includes(log._status) && maintenanceDate(log.maintenance_date) === today);
    case 'overdue': return logs.filter(log => maintenanceOverdueDays(log, today) > 0);
    case 'resolved': return logs.filter(log => maintenanceCompletedThisMonth(log, today));
    default: return logs.filter(log => log._status === stage);
  }
}

export function filterMaintenanceQueue(logs, query, sort = 'schedule', today = '') {
  const term = String(query || '').trim().toLowerCase();
  return logs.filter(log => `${log.asset_name || ''} ${log.property_number || ''}`.toLowerCase().includes(term)).sort((a, b) => {
    if (sort === 'priority') {
      const rank = log => maintenanceOverdueDays(log, today) > 0 ? 0 : (log._status || log.maintenance_status) === 'ongoing' ? 1 : (log._status || log.maintenance_status) === 'scheduled' ? 2 : 3;
      const difference = rank(a) - rank(b);
      if (difference) return difference;
    }
    if (sort === 'asset') return String(a.asset_name || '').localeCompare(String(b.asset_name || ''));
    if (sort === 'completed') return String(b.resolved_at || b.completed_at || '').localeCompare(String(a.resolved_at || a.completed_at || ''));
    const left = maintenanceDate(a.maintenance_date);
    const right = maintenanceDate(b.maintenance_date);
    return (left || '9999').localeCompare(right || '9999') || Number(a.maintenance_log_id) - Number(b.maintenance_log_id);
  });
}

export function validateMaintenanceCompletion(form, log, conditions, today) {
  const errors = {};
  if (!['resolved', 'beyond_repair'].includes(form.maintenance_status)) errors.maintenance_status = 'Select a maintenance outcome.';
  const condition = Number(form.resulting_condition_rate_id);
  if (!conditions.some(item => Number(item.condition_rate_id) === condition)) errors.resulting_condition_rate_id = 'Select a resulting condition.';
  if (form.maintenance_status === 'beyond_repair' && condition !== 5) errors.resulting_condition_rate_id = 'Beyond Repair requires an Unserviceable condition.';
  const work = String(form.work_done || '').trim();
  if (!work || work.length > 1000) errors.work_done = 'Describe the work performed in 1–1000 characters.';
  const remarks = String(form.remarks || '').trim();
  if ((condition === 5 || form.maintenance_status === 'beyond_repair') && !remarks) errors.remarks = 'Explain why the asset is unserviceable.';
  if (remarks.length > 1000) errors.remarks = 'Keep remarks within 1000 characters.';
  const completed = maintenanceDate(form.date_resolved);
  const earliest = [maintenanceDate(log.created_at), maintenanceDate(log.maintenance_date)].filter(Boolean).sort().at(-1);
  if (!completed || completed > today || (earliest && completed < earliest)) errors.date_resolved = 'Choose a completion date on or after the request and scheduled dates, and no later than today.';
  const amount = String(form.repair_cost ?? '').trim();
  if (amount && (!Number.isFinite(Number(amount)) || Number(amount) < 0)) errors.repair_cost = 'Enter a valid non-negative cost.';
  if (form.follow_up_maintenance_date && (!maintenanceDate(form.follow_up_maintenance_date) || form.follow_up_maintenance_date < completed)) errors.follow_up_maintenance_date = 'Choose a valid follow-up date on or after completion.';
  return errors;
}
