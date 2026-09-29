import { maintenanceDate, maintenanceOverdueDays } from './maintenancePresentation.js';

const dateLabel = value => {
  const date = maintenanceDate(value);
  return date ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not recorded';
};

function JobAction({ label, assetName, icon, primary = false, disabled = false, onClick }) {
  const paths = {
    view: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
    complete: <><path d="M9 4H5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-4" /><rect x="9" y="2" width="6" height="4" rx="1" /><path d="m8 13 3 3 5-6" /></>,
    schedule: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 11h18m-9 3v4m-2-2h4" /></>,
    start: <path d="m8 4 12 8-12 8Z" />,
    history: <><path d="M3 11a9 9 0 1 1 2.6 7.4M3 4v7h7m2-4v5l3 2" /></>,
  };
  return <button type="button" className={`maint-job-icon${primary ? ' maint-job-primary' : ''}`} disabled={disabled} onClick={onClick} aria-label={`${label}: ${assetName}`}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[icon]}</svg>
    <span className="maint-job-tooltip" aria-hidden="true">{label}</span>
  </button>;
}

export default function MaintenanceJobList({ logs, assets, history, today, saving, typeLabels, statusLabels, onView, onHistory, onSchedule, onStart, onUpdate }) {
  return (
    <div className={`maint-job-list ${history ? 'is-history' : ''}`}>
      <div className="maint-job-columns" aria-hidden="true">
        <span>Asset / location</span><span>{history ? 'Outcome / type' : 'Status / type'}</span>
        <span>{history ? 'Completed / technician' : 'Scheduled / urgency'}</span>
        <span>{history ? 'Work performed' : 'Latest notes / issue'}</span><span>Actions</span>
      </div>
      <div className="maint-job-rows">
        {logs.map(log => {
          const asset = assets[Number(log.asset_id)] || {};
          const overdue = maintenanceOverdueDays(log, today);
          const name = log.asset_name || asset.asset_name || 'Unnamed asset';
          const isReturn = ['return', 'transfer'].includes(log._type);
          const action = history || isReturn ? 'View record' : log._status === 'requested' ? 'Schedule' : log._status === 'scheduled' ? 'Start work' : 'Complete work';
          const actionIcon = history || isReturn ? 'view' : log._status === 'requested' ? 'schedule' : log._status === 'scheduled' ? 'start' : 'complete';
          const handleAction = history || isReturn ? onView : log._status === 'requested' ? onSchedule : log._status === 'scheduled' ? onStart : onUpdate;
          const notes = history ? log.work_done || 'Work performed not recorded.' : log.work_done || log.remarks || log.fault_type || 'No notes recorded.';
          return (
            <article className={`maint-job-row ${overdue ? 'is-overdue' : ''}`} key={log.maintenance_log_id} aria-label={`${name}, ${statusLabels[log._status] || log._status}`}>
              <div className="maint-job-asset">
                <h5>{name}</h5>
                <span className="maint-job-property">{log.property_number || asset.property_number || `Asset #${log.asset_id}`}</span>
                <span className="maint-job-location">{log.location_name || asset.location_name || asset.office_name || 'Unassigned location'}</span>
              </div>
              <div className="maint-job-state">
                <span className={`maint-chip status ${log._status}`}>{statusLabels[log._status] || log._status}</span>
                <span className="maint-job-type">{typeLabels[log._type] || 'Maintenance'}</span>
              </div>
              <div className="maint-job-date">
                <span className="maint-job-mobile-label">{history ? 'Completed' : 'Scheduled'}</span>
                <span>{history ? dateLabel(log.resolved_at || log.completed_at) : log._status === 'requested' ? 'Not scheduled yet' : dateLabel(log.maintenance_date)}</span>
                {history ? <span className="maint-job-technician">{log.technician_name || 'Technician not recorded'}</span> : overdue > 0 ? <strong className="maint-job-overdue">{overdue} {overdue === 1 ? 'day' : 'days'} overdue</strong> : ['scheduled', 'ongoing'].includes(log._status) && maintenanceDate(log.maintenance_date) === today ? <strong className="maint-job-due">Due today</strong> : null}
              </div>
              <div className="maint-job-notes">
                <span className="maint-job-mobile-label">{history ? 'Work performed' : 'Latest notes / issue'}</span>
                <p title={notes}>{notes}</p>
                {history && log.resulting_condition_label && <span className="maint-job-condition">Condition: {log.resulting_condition_label}</span>}
              </div>
              <div className="maint-job-actions" role="group" aria-label={`Actions for ${name}`}>
                <JobAction label={action} assetName={name} icon={actionIcon} primary disabled={saving} onClick={() => handleAction(log)} />
                {!history && !isReturn && <JobAction label="Details" assetName={name} icon="view" onClick={() => onView(log)} />}
                <JobAction label="Asset history" assetName={name} icon="history" onClick={() => onHistory(log)} />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
