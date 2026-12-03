import AdminDialog from './AdminDialog';
import { headDateLabel } from './headMaintenancePresentation';
import './AdminWorkspace.css';

const errorText = value => Array.isArray(value) ? value.join(' ') : value;
export default function MaintenanceAssignmentDialog({ log, asset, technicians, workloads, form, onChange, onTechnician, onSubmit, onClose, saving, errors, message, loaded }) {
  const selected = workloads.find(row => Number(row.user_id) === Number(form.technician_user_id));
  const reassign = Number(log.technician_user_id) > 0;
  return <AdminDialog title={reassign ? 'Reassign maintenance' : 'Assign maintenance'} className="head-assignment-dialog" busy={saving} onClose={onClose} footer={<><button type="button" className="btn btn-gray" disabled={saving} onClick={onClose}>Cancel</button><button type="submit" form="head-maintenance-assignment" className="btn btn-blue" disabled={saving || !loaded || !technicians.length}>{saving ? 'Saving...' : reassign ? 'Reassign' : 'Assign'}</button></>}>
    <div className="head-assignment-identity"><h4>{log.asset_name || asset?.asset_name || 'Unnamed asset'}</h4><p>{log.property_number || asset?.property_number || 'No property number'}</p></div>
    <dl className="head-assignment-context"><div><dt>Reported problem</dt><dd>{log.fault_type || 'Not recorded'}</dd></div><div><dt>Current technician</dt><dd>{log.technician_name || 'Unassigned'}</dd></div><div><dt>Requested</dt><dd>{headDateLabel(log.created_at)}</dd></div></dl>
    {message && <p className="head-maintenance-error" role="alert">{message}</p>}
    {!loaded ? <p role="status">Refresh maintenance to load technician options.</p> : !technicians.length && <p className="head-maintenance-error" role="status">No active matching technicians are available for this request.</p>}
    <form id="head-maintenance-assignment" onSubmit={event => { event.preventDefault(); onSubmit(); }}>
      <label>Technician<select required aria-label="Assignment technician" value={form.technician_user_id} disabled={saving} onChange={event => onTechnician(event.target.value)}><option value="">Select technician</option>{technicians.map(technician => <option key={technician.user_id} value={technician.user_id}>{technician.full_name || `Technician #${technician.user_id}`} · {workloads.find(row => Number(row.user_id) === Number(technician.user_id))?.active ?? 0} active jobs</option>)}</select>{errors.technician_user_id && <small role="alert">{errorText(errors.technician_user_id)}</small>}</label>
      {selected && <p className="head-assignment-workload">Current workload: <strong>{selected.active} active</strong> · {selected.overdue} overdue{selected.contact_number && <span> · {selected.contact_number}</span>}</p>}
      <label>Scheduled date<input required aria-label="Assignment scheduled date" type="date" value={form.scheduled_date} disabled={saving} onChange={event => onChange({ ...form, scheduled_date: event.target.value })}/>{errors.scheduled_date && <small role="alert">{errorText(errors.scheduled_date)}</small>}</label>
      <label>Notes<textarea aria-label="Assignment notes" rows="3" maxLength={1000} value={form.remarks} disabled={saving} onChange={event => onChange({ ...form, remarks: event.target.value })}/>{errors.remarks && <small role="alert">{errorText(errors.remarks)}</small>}</label>
    </form>
  </AdminDialog>;
}
