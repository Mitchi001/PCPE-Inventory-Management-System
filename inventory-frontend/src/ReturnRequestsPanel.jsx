import { returnStages as stages, filterReturnRequests, getReturnWaitLabel, returnRequestKind, returnRowPresentation } from './returnRequestRows.js';
import { useState } from 'react';
import './ReturnRequestsPanel.css';
import TablePagination from './TablePagination.jsx';
import ReturnRowActions from './ReturnRowActions.jsx';
import { formatReturnDate } from './returnDetailPresentation.js';

const captions = {
  pending: 'Review the request before sending the asset for inspection.',
  inspection: 'Track inspector assignment, findings, and clarification.',
  approval: 'Review inspection findings before deciding on the return.',
  receipt: 'Return approved. Confirm physical receipt to update accountability.',
  completed: 'Inspection results and disposal progress. Inspection completion alone does not confirm physical receipt or completed disposal.',
  declined: 'Declined requests retained for reference.',
  action: 'Requests requiring return review, physical receipt, inspection assignment, or disposal follow-up.'
};

export default function ReturnRequestsPanel({ records, loading, saving, loaded = true, error = '', onView, onAdvance, onDisposal, onInspection, onRefresh }) {
  const [tab, setTab] = useState('all');
  const [kind, setKind] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('action');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const current = stages.find((stage) => stage.key === tab);
  const rows = filterReturnRequests(records, tab, search, sort, kind);
  const selectStatus = status => { setTab(status); setPage(1); };
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * pageSize;
  const visibleRows = rows.slice(start, start + pageSize);
  const clearFilters = () => { setSearch(''); setKind('all'); setTab('all'); setSort('action'); setPage(1); };
  const counts = Object.fromEntries(stages.map(stage => [stage.key, records.filter(row => stage.statuses.includes(row._returnStage)).length]));
  const filtered = tab !== 'all' || search.trim() || kind !== 'all';
  return <section className="return-workflow" aria-label="Return requests">
    <div className="return-stage-tabs" aria-label="Return workflow stages">
      {stages.map(stage => {
        const needsAction = records.some(row => stage.statuses.includes(row._returnStage) && returnRowPresentation(row).needsAction);
        return <button type="button" key={stage.key} aria-pressed={tab === stage.key}
          disabled={saving} className={[`return-stage-${stage.key}`, tab === stage.key ? 'active' : '', !counts[stage.key] ? 'is-empty' : '', needsAction ? 'needs-action' : ''].join(' ')}
          onClick={() => selectStatus(tab === stage.key ? 'all' : stage.key)}>
          <span className="return-stage-title">{stage.label}</span><strong>{loaded ? counts[stage.key] : '—'}</strong>
          <span className="return-stage-hint">{!loaded ? 'Loading...' : needsAction ? stage.key === 'completed' ? 'Follow-up needed' : 'Action needed' : stage.key === 'completed' ? 'Findings and disposal' : stage.key === 'declined' ? 'Request history' : counts[stage.key] ? 'In progress' : 'No requests'}</span>
        </button>;
      })}
    </div>
    <p className="return-accountability-note"><i className="fas fa-info-circle" aria-hidden="true" /> Inspection and return approval come before handover. Accountability changes only after physical receipt is confirmed.</p>
    <div className="return-workflow-toolbar">
      <label>Search requests<input type="search" placeholder="Search asset, property no., requester, or request #" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
      <label>Request type<select value={kind} onChange={event => { setKind(event.target.value); setPage(1); }}><option value="all">All request types</option><option value="return">Asset returns</option><option value="unserviceable">Unserviceable reports</option></select></label>
      <label>Status<select value={tab} onChange={event => selectStatus(event.target.value)}><option value="all">All statuses</option><option value="action">Needs your action</option>{stages.map(stage => <option key={stage.key} value={stage.key}>{stage.label}</option>)}</select></label>
      <label>Sort by<select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}><option value="action">Action needed first</option><option value="oldest">Oldest request first</option><option value="newest">Newest request first</option></select></label>
      <button type="button" className="btn-reset-light return-refresh" disabled={loading || saving} onClick={onRefresh}><i className="fas fa-sync-alt" aria-hidden="true" />{loading ? 'Refreshing...' : 'Refresh'}</button>
      <button type="button" className={`return-all-filter ${tab === 'all' ? 'active' : ''}`} aria-pressed={tab === 'all'} disabled={saving} onClick={clearFilters}>All requests <strong>{loaded ? records.length : '—'}</strong></button>
    </div>
    {filtered && <div className="return-filter-context">
      <p className="return-workflow-caption">{captions[tab] || 'Showing matching requests across all statuses.'}</p>
      <button type="button" className="return-clear-filters" onClick={clearFilters}>Clear filters</button>
    </div>}
    {error && <div className="return-load-error" role="alert"><p>{error}</p><button type="button" disabled={loading || saving} onClick={onRefresh}>Try again</button></div>}
    <div aria-busy={loading}>
      {loading && !loaded ? <p className="return-workflow-empty" role="status">Loading return requests...</p> : !loaded && error ? null : rows.length ? <div className="return-table-wrap" role="region" aria-label="Return request records" tabIndex={0}>
        <table className="return-requests-table" aria-label="Return requests">
          <thead><tr><th scope="col">Request #</th><th scope="col">Asset / Property No.</th><th scope="col">Requested By</th><th scope="col">Requested Date</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
          <tbody>{visibleRows.map(row => {
            const presentation = returnRowPresentation(row);
            const action = presentation.action;
            const inspection = Number(row.return_inspection_assignment_id) > 0;
            const disposal = Number(row.return_disposal_case_id) > 0;
            const waitLabel = getReturnWaitLabel(row);
            const secondaryActions = [
              ...(action.target !== 'view' ? [{ label: 'View Return Record', icon: 'fa-file-alt', run: () => onView(row) }] : []),
              ...(inspection ? [{ label: 'View Inspection', icon: 'fa-clipboard-check', run: () => onInspection(row) }] : []),
              ...(disposal && action.target !== 'disposal' ? [{ label: 'View Disposal Record', icon: 'fa-archive', run: () => onDisposal(row) }] : []),
            ];
            return <tr key={row.maintenance_log_id}>
              <td data-label="Request #"><strong>#{row.maintenance_log_id}</strong><small>{returnRequestKind(row) === 'unserviceable' ? 'Unserviceable report' : 'Asset return'}</small></td>
              <td data-label="Asset / Property No."><strong>{row.asset_name || 'Unnamed asset'}</strong><small>{row.property_number || `Asset #${row.asset_id}`}</small></td>
              <td data-label="Requested By">{row.requested_by_name || 'Not recorded'}</td>
              <td data-label="Requested Date">{formatReturnDate(row.created_at)}</td>
              <td data-label="Status"><span className={`return-stage-badge stage-${presentation.tone}`}>{presentation.label}</span>{presentation.hint && <small>{presentation.hint}</small>}{waitLabel && <small className="return-wait-label"><i className="far fa-clock" aria-hidden="true" />{waitLabel}</small>}</td>
              <td data-label="Actions"><div className="return-row-actions">
                <button type="button" className={`btn ${presentation.needsAction ? 'btn-navy' : 'return-view-record'}`} disabled={saving || loading} onClick={() => action.target === 'advance' ? onAdvance(row) : action.target === 'disposal' ? onDisposal(row) : onView(row)}>{action.label}</button>
                {secondaryActions.length > 0 && <ReturnRowActions requestId={row.maintenance_log_id} actions={secondaryActions} disabled={saving || loading} />}
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <div className="return-workflow-empty"><span className="return-empty-icon"><i className="fas fa-clipboard-check" aria-hidden="true" /></span><h3>{!records.length ? 'No return requests yet' : search.trim() || kind !== 'all' ? 'No matching return requests' : tab === 'action' ? 'No requests need your action' : tab === 'all' ? 'No return requests' : `No ${current?.label.toLowerCase() || 'matching'} requests`}</h3><p>{!records.length ? 'Asset returns and unserviceable reports will appear here when submitted by end users.' : 'Try another asset, requester, request type, or status. Other requests remain available in All requests.'}</p>{filtered && <button type="button" className="btn-reset-light" onClick={clearFilters}>Clear filters</button>}</div>}
    </div>
    {rows.length > 0 && <TablePagination total={rows.length} page={currentPage} pages={pageCount} start={start} end={Math.min(start + pageSize, rows.length)}
      pageSize={pageSize} loading={loading} label="requests" onPageChange={setPage}
      onPageSizeChange={size => { setPageSize(size); setPage(1); }} />}
  </section>;
}
