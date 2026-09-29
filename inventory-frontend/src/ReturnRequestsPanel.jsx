import { returnStages as stages, filterReturnRequests, getReturnWaitLabel } from './returnRequestRows.js';
import { useState } from 'react';
import './ReturnRequestsPanel.css';
import TablePagination from './TablePagination.jsx';
import ReturnRowActions from './ReturnRowActions.jsx';

const labels = {
  for_approval: 'For Return Approval', requested: 'Pending Review', awaiting_receipt: 'Awaiting Receipt', awaiting_assignment: 'Awaiting Inspector',
  accepted: 'Awaiting Inspection', for_inspection: 'Awaiting Inspection', inspection_in_progress: 'Inspection Ongoing',
  needs_clarification: 'Needs Clarification', inspected: 'Inspection Completed', disposal_review: 'For Disposal Review',
  for_disposal: 'Approved for Disposal', disposed: 'Disposed · Archived', declined: 'Declined', scheduled: 'Awaiting Inspection', ongoing: 'Inspection Ongoing',
};
const formatDate = (value) => {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export default function ReturnRequestsPanel({ records, loading, saving, onView, onAdvance, onDisposal, onInspection, onRefresh }) {
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('action');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const current = stages.find((stage) => stage.key === tab);
  const rows = filterReturnRequests(records, tab, search, sort);
  const selectStatus = status => { setTab(status); setPage(1); };
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * pageSize;
  const visibleRows = rows.slice(start, start + pageSize);
  const clearSearch = () => { setSearch(''); setPage(1); };
  const counts = Object.fromEntries(stages.map(stage => [stage.key, records.filter(row => stage.statuses.includes(row._returnStage)).length]));
  const actionable = row => ['requested', 'for_approval', 'awaiting_receipt', 'awaiting_assignment'].includes(row._returnStage);
  const attentionCount = records.filter(actionable).length;
  return <section className="return-workflow">
    <div className="return-workflow-overview">
      <div><h2>Request overview</h2><p>{loading ? 'Updating requests…' : attentionCount ? `${attentionCount} ${attentionCount === 1 ? 'request needs' : 'requests need'} your action` : 'No requests need your action'}</p></div>
      <button type="button" className={`return-all-filter ${tab === 'all' ? 'active' : ''}`} aria-pressed={tab === 'all'} onClick={() => selectStatus('all')}>All requests <strong>{loading ? '—' : records.length}</strong></button>
    </div>
    <div className="return-stage-tabs" aria-label="Return workflow stages">
      {stages.map(stage => {
        const needsAction = records.some(row => stage.statuses.includes(row._returnStage) && actionable(row));
        return <button type="button" key={stage.key} aria-pressed={tab === stage.key}
          className={[tab === stage.key ? 'active' : '', !counts[stage.key] ? 'is-empty' : '', needsAction ? 'needs-action' : ''].join(' ')}
          onClick={() => selectStatus(tab === stage.key ? 'all' : stage.key)}>
          <span className="return-stage-title">{stage.label}</span><strong>{loading ? '—' : counts[stage.key]}</strong>
          <span className="return-stage-hint">{loading ? 'Updating…' : needsAction ? 'Action needed' : ['completed', 'declined'].includes(stage.key) ? 'History' : counts[stage.key] ? 'In progress' : 'No requests'}</span>
        </button>;
      })}
    </div>
    <div className="return-workflow-toolbar">
      <label>Search requests<input type="search" placeholder="Search asset, property no., requester, or request #" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
      <label>Status<select value={tab} onChange={event => selectStatus(event.target.value)}><option value="all">All statuses</option>{stages.map(stage => <option key={stage.key} value={stage.key}>{stage.label}</option>)}</select></label>
      <label>Sort by<select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}><option value="action">Active requests first</option><option value="oldest">Oldest request first</option><option value="newest">Newest request first</option></select></label>
      <button type="button" className="btn-reset-light return-refresh" disabled={loading} onClick={onRefresh}><i className="fas fa-sync-alt" aria-hidden="true" />{loading ? 'Refreshing…' : 'Refresh'}</button>
    </div>
    {(tab !== 'all' || search) && <div className="return-filter-context">
      <p className="return-workflow-caption">{tab === 'completed' ? 'Completed return inspections and their disposal outcomes. Disposal approval may still be pending.' : tab === 'receipt' ? 'Awaiting physical handover. Accountability stays active until receipt.' : tab === 'inspection' ? 'Requests with the school inspector for verification.' : tab === 'approval' ? 'Review inspection findings before approving or declining the return.' : tab === 'declined' ? 'Closed requests retained for reference.' : tab === 'pending' ? 'Review requests and send them for inspection.' : 'Showing search results across all statuses.'}</p>
      <button type="button" className="return-clear-filters" onClick={() => { clearSearch(); selectStatus('all'); }}>Clear filters</button>
    </div>}
    <div aria-busy={loading}>
      {loading ? <p className="return-workflow-empty" role="status">Loading return requests...</p> : rows.length ? <div className="return-table-wrap">
        <table className="return-requests-table" aria-label="Return requests">
          <thead><tr><th scope="col">Request #</th><th scope="col">Asset / Property No.</th><th scope="col">Requested By</th><th scope="col">Requested Date</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
          <tbody>{visibleRows.map(row => {
            const stage = row._returnStage;
            const advance = ['approved', 'awaiting_assignment'].includes(row.return_workflow_status);
            const action = row.return_workflow_status === 'approved' ? 'Receive Asset' : row.return_workflow_status === 'awaiting_assignment' ? 'Retry Inspection' : stage === 'for_approval' ? 'Review Findings' : stage === 'requested' ? 'Review Request' : 'View Return Record';
            const inspection = Number(row.return_inspection_assignment_id) > 0;
            const disposal = Number(row.return_disposal_case_id) > 0;
            const group = stages.find(item => item.statuses.includes(stage));
            const statusLabel = group?.label || labels[stage] || stage;
            const detailLabel = labels[stage] !== statusLabel ? labels[stage] : '';
            const waitLabel = getReturnWaitLabel(row);
            const secondaryActions = [
              ...(advance ? [{ label: 'View Return Record', icon: 'fa-file-alt', run: () => onView(row) }] : []),
              ...(inspection ? [{ label: 'View Inspection', icon: 'fa-clipboard-check', run: () => onInspection(row) }] : []),
              ...(disposal ? [{ label: 'View Disposal Record', icon: 'fa-archive', run: () => onDisposal(row) }] : []),
            ];
            return <tr key={row.maintenance_log_id}>
              <td data-label="Request #"><strong>#{row.maintenance_log_id}</strong><small>{String(row.maintenance_type).toLowerCase().includes('disposal') ? 'Disposal evaluation' : 'Asset return'}</small></td>
              <td data-label="Asset / Property No."><strong>{row.asset_name || 'Unnamed asset'}</strong><small>{row.property_number || `Asset #${row.asset_id}`}</small></td>
              <td data-label="Requested By">{row.requested_by_name || 'Not recorded'}</td>
              <td data-label="Requested Date">{formatDate(row.created_at)}</td>
              <td data-label="Status"><span className={`return-stage-badge stage-${group?.key || stage}`}>{statusLabel}</span>{detailLabel && <small>{detailLabel}</small>}{waitLabel && <small className="return-wait-label"><i className="far fa-clock" aria-hidden="true" />{waitLabel}</small>}</td>
              <td data-label="Actions"><div className="return-row-actions">
                <button type="button" className={`btn ${actionable(row) ? 'btn-navy' : 'return-view-record'}`} disabled={saving} onClick={() => advance ? onAdvance(row) : onView(row)}>{action}</button>
                {secondaryActions.length > 0 && <ReturnRowActions requestId={row.maintenance_log_id} actions={secondaryActions} disabled={saving} />}
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <div className="return-workflow-empty"><i className="fas fa-clipboard-check" aria-hidden="true" /><strong>{tab === 'all' ? 'No matching return requests' : `No ${current.label.toLowerCase()} requests`}</strong><p>{search ? 'Try another search or clear the search field.' : tab === 'all' ? 'Return requests will appear here when submitted.' : 'Choose All statuses to view other requests and completed history.'}</p>{search && <button className="btn-reset-light" onClick={clearSearch}>Clear search</button>}{tab !== 'all' && <button className="btn-reset-light" onClick={() => selectStatus('all')}>Show all requests</button>}</div>}
    </div>
    <TablePagination total={rows.length} page={currentPage} pages={pageCount} start={start} end={Math.min(start + pageSize, rows.length)}
      pageSize={pageSize} loading={loading} label="requests" onPageChange={setPage}
      onPageSizeChange={size => { setPageSize(size); setPage(1); }} />
  </section>;
}
