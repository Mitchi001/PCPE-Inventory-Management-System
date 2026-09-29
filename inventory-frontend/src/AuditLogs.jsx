import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import TablePagination from './TablePagination';
import './AdminWorkspace.css';

const emptyFilters = { search: '', action: '', from: '', to: '' };
const readable = value => typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value ?? 'Not recorded');
const fieldLabel = key => ({ user_type_id: 'Role ID', status_id: 'Account status', technician_specialization: 'Technician specialization' }[key] || key.replaceAll('_', ' '));
const accessValue = (field, value) => field === 'status_id' ? ({ 16: 'Active', 17: 'Inactive' }[value] || readable(value)) : readable(value);
function AuditDetails({ record, onClose }) {
  const ref = useRef(null);
  useEffect(() => { const dialog = ref.current; const trigger = document.activeElement; dialog.showModal(); return () => { dialog.close(); trigger?.focus(); }; }, []);
  let details;
  try { details = JSON.parse(record.details); } catch { details = { Details: record.details }; }
  if (!details || typeof details !== 'object') details = { Details: details };
  return <dialog ref={ref} className="admin-details-dialog" onCancel={event => { event.preventDefault(); onClose(); }} aria-labelledby="audit-details-title">
    <div className="modal-header"><h3 id="audit-details-title">Audit details</h3><button type="button" className="close-btn" aria-label="Close audit details" onClick={onClose}>&times;</button></div>
    <div className="modal-body"><p><strong>{record.action}</strong></p><p>{record.username || `User #${record.user_id}`} · {new Date(record.timestamp).toLocaleString()}</p>
      <dl className="audit-detail-fields">{Object.entries(details).map(([key, value]) => <div key={key}><dt>{fieldLabel(key)}</dt><dd>{key === 'access_changes' && value && typeof value === 'object' && Object.keys(value).length > 0 ? <table className="custom-table"><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>{Object.entries(value).map(([field, change]) => <tr key={field}><td>{fieldLabel(field)}</td><td>{accessValue(field, change?.before)}</td><td>{accessValue(field, change?.after)}</td></tr>)}</tbody></table> : <pre>{Array.isArray(value) ? value.map(item => typeof item === 'string' ? fieldLabel(item) : readable(item)).join(', ') || 'None' : readable(value)}</pre>}</dd></div>)}</dl>
    </div><div className="modal-footer"><button type="button" onClick={onClose}>Close</button></div>
  </dialog>;
}

export default function AuditLogs() {
  const [result, setResult] = useState({ data: [], total: 0, last_page: 1 });
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(25);
  const [draft, setDraft] = useState(emptyFilters), [filters, setFilters] = useState(emptyFilters);
  const [refresh, setRefresh] = useState(0), [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const fetchLogs = () => {
      setLoading(true); setError('');
      axios.get(LARAVEL_API_URLS.users, { withCredentials: true, signal: controller.signal, params: { mode: 'audit', page, per_page: pageSize, ...filters } })
      .then(res => setResult(res.data)).catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || 'Unable to load audit trail.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    };
    fetchLogs();
    return () => controller.abort();
  }, [page, pageSize, filters, refresh]);
  return <div className="app-container admin-audit-page"><div className="page-header-row"><h2 className="page-title">Audit Trail</h2><button type="button" className="btn btn-gray" disabled={loading} onClick={() => setRefresh(value => value + 1)}>Refresh</button></div>
    <form className="admin-filter-toolbar" onSubmit={event => { event.preventDefault(); setPage(1); setFilters({ ...draft }); }}>
      <label>Search<input value={draft.search} placeholder="User or action" onChange={e => setDraft({ ...draft, search: e.target.value })} /></label>
      <label>Action contains<input value={draft.action} placeholder="e.g. return, password" onChange={e => setDraft({ ...draft, action: e.target.value })} /></label>
      <label>From<input type="date" value={draft.from} max={draft.to || undefined} onChange={e => setDraft({ ...draft, from: e.target.value })} /></label>
      <label>To<input type="date" value={draft.to} min={draft.from || undefined} onChange={e => setDraft({ ...draft, to: e.target.value })} /></label>
      <button type="submit">Apply filters</button><button type="button" className="btn btn-gray" onClick={() => { setDraft(emptyFilters); setFilters(emptyFilters); setPage(1); }}>Clear filters</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <div className="table-wrapper"><div className="admin-audit-scroll" tabIndex={0} role="region" aria-label="Audit records"><table className="custom-table"><thead><tr><th>User</th><th>Action</th><th>Date &amp; time</th><th>Details</th></tr></thead><tbody>
      {loading ? <tr><td colSpan={4}>Loading audit trail...</td></tr> : error ? <tr><td colSpan={4}>Audit trail could not be loaded. Try Refresh.</td></tr> : result.data.length ? result.data.map(item => <tr key={item.audit_trail_id}><td>{item.username || `User #${item.user_id}`}</td><td>{item.action}</td><td>{item.timestamp ? new Date(item.timestamp).toLocaleString() : 'Not recorded'}</td><td>{item.details ? <button type="button" className="btn btn-primary" onClick={() => setSelected(item)}>View details</button> : <span className="admin-muted">No additional details</span>}</td></tr>) : <tr><td colSpan={4}>No audit records match these filters.</td></tr>}
    </tbody></table></div><TablePagination total={result.total} page={page} pages={result.last_page} start={(page - 1) * pageSize} end={Math.min(page * pageSize, result.total)} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={value => { setPageSize(value); setPage(1); }} loading={loading} /></div>
    {selected && <AuditDetails record={selected} onClose={() => setSelected(null)} />}
  </div>;
}
