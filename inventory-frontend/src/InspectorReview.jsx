import PaginatedTable from './PaginatedTable';
import { useMemo, useState } from 'react';
import { formatInspectorDate as formatDate, selectReviewSession, useInspectorSession } from './inspectorUi';
import { InventoryPageHeader, InventoryStatusBadge } from './inventoryPanels/InventoryPanelShared';
import { useInventoryCountRecords } from './inventoryPanels/inventoryRoleData';
import { emptyReviewProgress, summarizeSessionReviews, sessionReviewStatus } from './sessionReviewProgress';
import { periodReviewRecords } from './inventoryReviewPeriods';

export const SessionReviewPanel = ({ sessionData, reviewData, onOpenFindings }) => {
  const { sessions, loading: sessionsLoading, error: sessionError, refresh: refreshSessions } = sessionData;
  const { records, loading: reviewsLoading, error: reviewError, refresh: refreshReviews } = reviewData;
  const [selectedId, setSelectedId] = useState(sessionData.activeSessionId);
  const activeSessionId = sessions.some(session => Number(session.inventory_count_session_id) === Number(selectedId)) ? selectedId : Number(sessions[0]?.inventory_count_session_id || 0);
  const loading = sessionsLoading || reviewsLoading;
  const progress = useMemo(() => new Map(sessions.map(session => {
    const id = Number(session.inventory_count_session_id);
    const scoped = periodReviewRecords(records, sessions, id).map(record => ({ ...record, inventory_count_session_id: id }));
    return [id, summarizeSessionReviews(scoped).get(id) || emptyReviewProgress()];
  })), [records, sessions]);
  const selectedSession = sessions.find(session => Number(session.inventory_count_session_id) === Number(activeSessionId));
  const selectedCounts = progress.get(Number(activeSessionId)) || emptyReviewProgress();
  const refresh = () => { refreshSessions(); refreshReviews(); };
  const openFindings = onOpenFindings;
  const renderStatus = counts => {
    if (reviewError) return <InventoryStatusBadge label="Review data unavailable" tone="yellow" />;
    if (reviewsLoading) return <span role="status">Loading review progress...</span>;
    return <InventoryStatusBadge {...sessionReviewStatus(counts)} />;
  };
  const renderAction = (id, counts) => <button className="btn-mini" disabled={loading || Boolean(reviewError) || !counts.total}
    onClick={() => openFindings(id, counts.outstanding ? 'active' : 'completed')}>
    {counts.outstanding ? 'Review Findings' : 'View Decisions'}
  </button>;

  return <div className="inspector-sessions-tab">
    <div className="panel-header-row"><h3>Session overview</h3><button className="btn btn-gray" onClick={refresh} disabled={loading}>Refresh sessions</button></div>
    {reviewError && <div className="inventory-table-state" role="alert">{reviewError} <button className="btn-mini" onClick={refresh}>Retry review progress</button></div>}
    <div className="inventory-role-grid inventory-role-grid-wide">
      <section className="panel inventory-panel-table">
        <div className="table-wrapper"><PaginatedTable className="custom-table" loading={sessionsLoading}>
          <thead><tr><th>Session / Office</th><th>Count Status</th><th>Scanned</th><th>Review Progress</th><th>Action</th></tr></thead>
          <tbody>{sessionsLoading ? <tr><td colSpan="5" className="inventory-table-state">Loading sessions...</td></tr> : sessionError ?
            <tr><td colSpan="5" className="inventory-table-state">{sessionError} <button className="btn-mini" onClick={refresh}>Retry</button></td></tr> : sessions.length ? sessions.map(session => {
              const id = Number(session.inventory_count_session_id);
              const counts = progress.get(id) || emptyReviewProgress();
              return <tr key={id} className={id === Number(activeSessionId) ? 'inspector-selected' : ''}>
                <td className="inspector-session-name"><button type="button" className="inspector-session-select" aria-pressed={id === Number(activeSessionId)} onClick={() => setSelectedId(id)}>{session.session_name || 'Unnamed session'}</button><small>{session.scope_label || 'Campus-wide'}</small></td>
                <td><InventoryStatusBadge label={session.status_label || 'Planned'} /></td><td>{Number(session.total_scanned || 0)}</td>
                <td className="inspector-session-progress">{renderStatus(counts)}
                  {!reviewsLoading && !reviewError && <div className="inspector-progress-counts"><span>{counts.total} findings</span>
                    <button disabled={!counts.reviewed} onClick={() => openFindings(id, 'completed')}>{counts.reviewed} reviewed</button>
                    <button disabled={!counts.pending} onClick={() => openFindings(id, 'pending')}>{counts.pending} pending</button>
                    {counts.recheck > 0 && <button onClick={() => openFindings(id, 'recheck')}>{counts.recheck} recheck</button>}
                  </div>}
                </td><td>{renderAction(id, counts)}</td>
              </tr>;
            }) : <tr><td colSpan="5" className="inventory-table-state">No sessions available for review.</td></tr>}</tbody>
        </PaginatedTable></div>
      </section>
      <section className="panel inventory-review-summary-panel">
        <div className="panel-header-row"><h3>Selected Session</h3></div>
        {selectedSession ? <>
          <h2 className="inventory-review-title">{selectedSession.session_name}</h2>
          <p className="inventory-review-subtitle">{selectedSession.scope_label || 'Campus-wide'}</p>
          <div className="inventory-review-metrics"><span>Clerk: <strong>{selectedSession.assigned_clerk_name || '-'}</strong></span></div>
          <dl className="inventory-detail-list">
            <div><dt>Count Status</dt><dd><InventoryStatusBadge label={selectedSession.status_label || 'Planned'} /></dd></div>
            <div><dt>Start Date</dt><dd>{formatDate(selectedSession.started_at)}</dd></div>
            <div><dt>End Date</dt><dd>{formatDate(selectedSession.ended_at)}</dd></div>
            <div><dt>Total Scanned</dt><dd>{Number(selectedSession.total_scanned || 0)}</dd></div>
            <div><dt>Review Status</dt><dd>{renderStatus(selectedCounts)}</dd></div>
          </dl>
          {!reviewsLoading && !reviewError && <>
            <p className="inspector-review-complete">{selectedCounts.total} total findings &middot; {selectedCounts.reviewed} reviewed &middot; {selectedCounts.outstanding} outstanding</p>
            <div className="inspector-review-breakdown">
              {[['pending', 'Pending'], ['recheck', 'Recheck'], ['confirmed', 'Verified'], ['rejected', 'Rejected']].map(([filter, label]) =>
                <button key={filter} disabled={!selectedCounts[filter]} onClick={() => openFindings(activeSessionId, filter)}><strong>{selectedCounts[filter]}</strong><span>{label}</span></button>)}
            </div>
            {renderAction(activeSessionId, selectedCounts)}
          </>}
          <div className="inventory-session-remarks"><strong>Remarks</strong><p>{selectedSession.remarks || 'No session remarks available.'}</p></div>
        </> : <div className="inventory-table-state">Select a session name to see its review summary.</div>}
      </section>
    </div>
  </div>;
};
const InspectorReview = ({ userInfo, isActive = true, onNavigate }) => {
  const sessionData = useInspectorSession(userInfo, isActive);
  const reviewData = useInventoryCountRecords({ sessionId: 0, view: 'review', enabled: isActive, refreshMs: 12000 });
  return <div className="app-container inventory-role-page">
    <InventoryPageHeader icon="fas fa-clipboard-check" title="Inventory Review" subtitle="Track sessions and review inventory findings." />
    <SessionReviewPanel sessionData={sessionData} reviewData={reviewData} onOpenFindings={(id, filter) => { selectReviewSession(id, filter); onNavigate?.('discrepancyValidation'); }} />
  </div>;
};
export default InspectorReview;
