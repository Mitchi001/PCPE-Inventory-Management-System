import { maintenanceOverdueDays } from './maintenancePresentation';
import { headActive, headCompleted, headDateLabel, headStatus } from './headMaintenancePresentation';

const labels = { requested: 'Requested', scheduled: 'Scheduled', ongoing: 'Ongoing', resolved: 'Resolved', beyond_repair: 'Beyond repair', declined: 'Declined' };
export default function HeadMaintenanceTable({ logs, assets = {}, today, onAssign, onView, saving = false, empty = 'No jobs match these filters.' }) {
  if (!logs.length) return <p className="head-maintenance-empty" role="status">{empty}</p>;
  return <div className="head-maintenance-table-scroll" tabIndex={0} role="region" aria-label="Maintenance jobs"><table className="head-maintenance-table"><thead><tr><th>Asset / location</th><th>Technician</th><th>Status</th><th>Schedule / completion</th><th>Reported problem</th><th>Actions</th></tr></thead><tbody>{logs.map(log => {
    const asset = assets[Number(log.asset_id)] || {};
    const status = headStatus(log);
    const overdue = maintenanceOverdueDays(log, today);
    const name = log.asset_name || asset.asset_name || 'Unnamed asset';
    const completed = headCompleted(log);
    return <tr key={log.maintenance_log_id} data-maintenance-job={log.maintenance_log_id}>
      <td><strong>{name}</strong><small>{log.property_number || asset.property_number || 'No property number'}</small><small>{log.location_name || asset.location_name || asset.office_name || 'Location not recorded'}</small></td>
      <td>{Number(log.technician_user_id) > 0 ? log.technician_name || `Technician #${log.technician_user_id}` : 'Unassigned'}</td>
      <td><span className={`head-maintenance-status ${status}`}>{labels[status] || 'Unknown status'}</span>{headActive(log) && status === 'requested' && <small>{Number(log.technician_user_id) > 0 ? 'Awaiting schedule' : 'Awaiting assignment'}</small>}</td>
      <td>{status === 'requested' ? 'Not scheduled' : headDateLabel(completed ? log.resolved_at || log.completed_at : log.maintenance_date)}{completed && <small>Completed</small>}{overdue > 0 && <small className="head-maintenance-overdue">{overdue} {overdue === 1 ? 'day' : 'days'} overdue</small>}</td>
      <td><p title={log.fault_type || ''}>{log.fault_type || 'No problem recorded.'}</p></td>
      <td><div className="head-maintenance-row-actions">{headActive(log) && onAssign && <button type="button" disabled={saving} onClick={() => onAssign(log)} aria-label={`${Number(log.technician_user_id) > 0 ? 'Reassign' : 'Assign'} ${log.property_number || name}`}>{Number(log.technician_user_id) > 0 ? 'Reassign' : 'Assign'}</button>}<button type="button" className="head-maintenance-details" title="View job details" aria-label={`View job details for ${log.property_number || name}`} onClick={() => onView(log)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></div></td>
    </tr>;
  })}</tbody></table></div>;
}

export function HeadWorkloadTable({ rows, monthLabel, onViewJobs }) {
  if (!rows.length) return <p className="head-maintenance-empty">No active technicians are available for this team.</p>;
  return <div className="head-maintenance-table-scroll" tabIndex={0} role="region" aria-label="Technician workload"><table className="head-maintenance-table head-workload-table"><thead><tr><th>Technician</th><th>Active</th><th>Scheduled</th><th>Ongoing</th><th>Overdue</th><th>Completed · {monthLabel}</th><th>Action</th></tr></thead><tbody>{rows.map(row => <tr key={row.user_id}><td><strong>{row.name}</strong></td><td>{row.active}</td><td>{row.scheduled}</td><td>{row.ongoing}</td><td className={row.overdue ? 'head-maintenance-overdue' : ''}>{row.overdue}</td><td>{row.completedMonth}</td><td><button type="button" onClick={() => onViewJobs(row.user_id)} aria-label={`View jobs for ${row.name}`}>View Jobs</button></td></tr>)}</tbody></table></div>;
}
