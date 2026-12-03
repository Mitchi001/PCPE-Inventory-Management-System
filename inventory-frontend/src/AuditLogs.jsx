import PageTitleCard from './PageTitleCard';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import TablePagination from './TablePagination';
import AdminDialog from './AdminDialog';
import { adminFieldLabel, auditDetails, auditSummary, auditValue, formatAuditTime } from './adminPresentation';
import './AdminWorkspace.css';

const emptyFilters = { search: '', action: '', from: '', to: '' };
const actions = [['', 'All actions'], ['User account', 'Account changes'], ['permissions', 'Permission changes'], ['password', 'Password changes'], ['System settings', 'System settings'], ['Profile', 'Profile changes'], ['inspection', 'Inspections'], ['return', 'Returns'], ['transfer', 'Transfers'], ['disposal', 'Disposal']];
function AuditDetails({ record, roles, onClose }) {
  const details = auditDetails(record);
  return <AdminDialog title="Audit details" onClose={onClose}>
    <p><strong>{record.action}</strong></p><p>{record.username || `User #${record.user_id}`} · {formatAuditTime(record.timestamp)}</p>
    <dl className="audit-detail-fields">{Object.entries(details).map(([key, value]) => <div key={key}><dt>{adminFieldLabel(key)}</dt><dd>{key === 'access_changes' && value && typeof value === 'object' && Object.keys(value).length > 0
      ? <table className="custom-table"><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>{Object.entries(value).map(([field, change]) => <tr key={field}><td>{adminFieldLabel(field)}</td><td>{auditValue(field, change?.before, roles)}</td><td>{auditValue(field, change?.after, roles)}</td></tr>)}</tbody></table>
      : <pre>{auditValue(key, value, roles)}</pre>}</dd></div>)}</dl>
  </AdminDialog>;
}

export default function AuditLogs() {
  const [result, setResult] = useState({ data: [], total: 0, last_page: 1, role_labels: {} });
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(25);
  const [draft, setDraft] = useState(emptyFilters), [filters, setFilters] = useState(emptyFilters);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false), [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const fetchLogs = () => {
      setLoading(true); setError('');
      axios.get(LARAVEL_API_URLS.users, { withCredentials: true, signal: controller.signal, params: { mode: 'audit', page, per_page: pageSize, ...filters } })
        .then(response => { if (!controller.signal.aborted) setResult(response.data); })
        .catch(failure => { if (!controller.signal.aborted) setError(failure.response?.data?.message || 'Unable to load audit trail.'); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    };
    fetchLogs();
    return () => controller.abort();
  }, [page, pageSize, filters, retry]);
  return <div className="app-container admin-audit-page"><PageTitleCard className="page-header-row"><div><h2 className="page-title">Audit Trail</h2><p className="admin-page-subtitle">Review who changed an account or setting and when.</p></div></PageTitleCard>
    <form className="admin-filter-toolbar" onSubmit={event => { event.preventDefault(); setPage(1); setFilters({ ...draft }); }}>
      <label>Search<input aria-label="Search audit records" value={draft.search} placeholder="User or action" onChange={event => setDraft({ ...draft, search: event.target.value })} /></label>
      <label>Action<select aria-label="Audit action" value={draft.action} onChange={event => setDraft({ ...draft, action: event.target.value })}>{actions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>From<input aria-label="Audit date from" type="date" value={draft.from} max={draft.to || undefined} onChange={event => setDraft({ ...draft, from: event.target.value })} /></label>
      <label>To<input aria-label="Audit date to" type="date" value={draft.to} min={draft.from || undefined} onChange={event => setDraft({ ...draft, to: event.target.value })} /></label>
      <button type="submit">Apply filters</button><button type="button" className="btn btn-gray" onClick={() => { setDraft(emptyFilters); setFilters(emptyFilters); setPage(1); }}>Clear filters</button>
    </form>
    <p className="audit-date-hint">Dates and times use Philippine time (PHT). Date filters include the full selected days.</p>
    {error && <div className="admin-inline-error" role="alert"><p>{error}</p><button type="button" className="btn btn-gray" onClick={() => setRetry(value => value + 1)}>Retry audit</button></div>}
    <div className="table-wrapper"><div className="admin-audit-scroll" tabIndex={0} role="region" aria-label="Audit records"><table className="custom-table"><thead><tr><th>User</th><th>Action</th><th>Date &amp; time</th><th>Details</th></tr></thead><tbody>
      {loading ? <tr><td colSpan={4}>Loading audit trail...</td></tr> : error ? <tr><td colSpan={4}>Audit trail could not be loaded.</td></tr> : result.data.length ? result.data.map(item => <tr key={item.audit_trail_id}><td>{item.username || `User #${item.user_id}`}</td><td>{item.action}{auditSummary(item, result.role_labels) && <small className="admin-audit-summary">{auditSummary(item, result.role_labels)}</small>}</td><td>{formatAuditTime(item.timestamp)}</td><td>{item.details ? <button type="button" className="btn btn-primary" onClick={() => setSelected(item)}>View details</button> : <span className="admin-muted">No additional details</span>}</td></tr>) : <tr><td colSpan={4}>No audit records match these filters.</td></tr>}
    </tbody></table></div><TablePagination total={result.total} page={page} pages={result.last_page} start={(page - 1) * pageSize} end={Math.min(page * pageSize, result.total)} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={value => { setPageSize(value); setPage(1); }} loading={loading} /></div>
    {selected && <AuditDetails record={selected} roles={result.role_labels} onClose={() => setSelected(null)} />}
  </div>;
}
