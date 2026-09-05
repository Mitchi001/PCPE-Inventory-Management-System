import { useState } from 'react';
import './ReturnRequestsPanel.css';

const stages = [
  { key: 'pending', label: 'Pending Review', statuses: ['requested'] },
  { key: 'receipt', label: 'Awaiting Receipt', statuses: ['awaiting_receipt'] },
  { key: 'inspection', label: 'Inspection', statuses: ['awaiting_assignment', 'accepted', 'for_inspection', 'inspection_in_progress', 'needs_clarification', 'scheduled', 'ongoing'] },
  { key: 'completed', label: 'Completed', statuses: ['inspected', 'disposal_review', 'for_disposal', 'disposed'] },
  { key: 'declined', label: 'Declined', statuses: ['declined'] },
];
const labels = {
  requested: 'Pending Review', awaiting_receipt: 'Awaiting Receipt', awaiting_assignment: 'Awaiting Inspector',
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
  const [tab, setTab] = useState('pending');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('oldest');
  const current = stages.find((stage) => stage.key === tab);
  const rows = records.filter((row) => current.statuses.includes(row._returnStage) &&
    [row.asset_name, row.property_number, row.requested_by_name, row.maintenance_log_id, row.fault_type].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => {
      const difference = (Date.parse(a.created_at || '') || 0) - (Date.parse(b.created_at || '') || 0);
      return (sort === 'oldest' ? difference : -difference) || Number(a.maintenance_log_id) - Number(b.maintenance_log_id);
    });
  return <section className="return-workflow">
    <div className="return-stage-tabs" aria-label="Return workflow stages">
      {stages.map((stage) => <button key={stage.key} aria-pressed={tab === stage.key} className={tab === stage.key ? 'active' : ''} onClick={() => { setTab(stage.key); setSort(['completed', 'declined'].includes(stage.key) ? 'newest' : 'oldest'); }}>
        <span>{stage.label}</span><strong>{records.filter((row) => stage.statuses.includes(row._returnStage)).length}</strong>
      </button>)}
    </div>
    <div className="return-workflow-toolbar">
      <label>Search requests<input type="search" placeholder="Asset, property number, requester, or request ID" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <label>Sort by<select value={sort} onChange={(event) => setSort(event.target.value)}><option value="oldest">Oldest request first</option><option value="newest">Newest request first</option></select></label>
      <button className="btn-reset-light" disabled={loading} onClick={onRefresh}>{loading ? 'Refreshing…' : 'Refresh'}</button>
    </div>
    <p className="return-workflow-caption">{tab === 'completed' ? 'Completed return inspections and their subsequent disposal outcomes. Disposal approval may still be pending.' : tab === 'receipt' ? 'Approved requests awaiting physical handover. Accountability stays active until receipt.' : tab === 'inspection' ? 'Received returns awaiting assignment, verification, or clarification.' : tab === 'declined' ? 'Closed requests retained for reference.' : 'Review each request before approving physical return.'}</p>
    <div aria-busy={loading}>
      {loading ? <p className="return-workflow-empty">Loading return requests…</p> : rows.length ? rows.map((row) => {
        const stage = row._returnStage;
        const action = row.return_workflow_status === 'approved' ? 'Receive Asset' : row.return_workflow_status === 'awaiting_assignment' ? 'Assign Inspector' : stage === 'requested' ? 'Review Request' : 'View Return Record';
        return <article key={row.maintenance_log_id} className="return-workflow-card">
          <div className="return-workflow-card-head"><div><p>Request #{row.maintenance_log_id} · {String(row.maintenance_type).toLowerCase().includes('disposal') ? 'Disposal evaluation' : 'Asset return'}</p><h3>{row.asset_name || 'Unnamed asset'} <span>{row.property_number || `Asset #${row.asset_id}`}</span></h3></div><span className={`return-stage-badge stage-${stage}`}>{labels[stage] || stage}</span></div>
          <dl><div><dt>Requested by</dt><dd>{row.requested_by_name || 'Not recorded'}</dd></div><div><dt>Receiving location</dt><dd>{row.received_location || 'Recorded at physical receipt'}</dd></div><div className="return-workflow-reason"><dt>Return reason</dt><dd>{row.fault_type || 'Not provided'}</dd></div></dl>
          <div className="return-workflow-dates"><span>Requested <strong>{formatDate(row.created_at)}</strong></span>{row.return_approved_at && <span>Approved <strong>{formatDate(row.return_approved_at)}</strong></span>}{row.return_received_at && <span>Received <strong>{formatDate(row.return_received_at)}</strong></span>}{row.return_inspection_completed_at && <span>Inspected <strong>{formatDate(row.return_inspection_completed_at)}</strong></span>}</div>
          <footer><span>{stage === 'disposed' ? 'Return completed · Asset archived' : stage === 'awaiting_receipt' ? 'Next: confirm physical handover' : stage === 'awaiting_assignment' ? 'Next: assign an inspector' : stage === 'requested' ? 'Next: custodian review' : stage === 'needs_clarification' ? 'Next: resolve inspection clarification' : ''}</span><div>
            {Number(row.return_inspection_assignment_id) > 0 && <button className="btn-reset-light" onClick={() => onInspection(row)}>View Inspection</button>}
            {Number(row.return_disposal_case_id) > 0 && <button className="btn-reset-light" onClick={() => onDisposal(row)}>View Disposal Record</button>}
            {['approved', 'awaiting_assignment'].includes(row.return_workflow_status) && <button className="btn-reset-light" onClick={() => onView(row)}>View Record</button>}
            <button className="btn btn-navy" disabled={saving} onClick={() => ['approved', 'awaiting_assignment'].includes(row.return_workflow_status) ? onAdvance(row) : onView(row)}>{action}</button>
          </div></footer>
        </article>;
      }) : <div className="return-workflow-empty"><i className="fas fa-clipboard-check" aria-hidden="true" /><strong>No {current.label.toLowerCase()} requests</strong><p>{search ? 'Try another search or clear the search field.' : 'Use the stage tabs to view other requests and completed history.'}</p>{search && <button className="btn-reset-light" onClick={() => setSearch('')}>Clear search</button>}</div>}
    </div>
    <p className="return-workflow-caption" aria-live="polite">{rows.length} shown · {records.length} requests loaded</p>
  </section>;
}
