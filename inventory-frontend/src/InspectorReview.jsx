import PaginatedTable from './PaginatedTable';
import { useMemo, useState } from 'react';
import {
  formatDate,
  InventoryPageHeader,
  InventoryStatusBadge
} from './inventoryPanels/InventoryPanelShared';
import { useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const REVIEW_SESSION_STORAGE_KEY = 'inventoryReviewSessionId';

const InspectorReview = ({ userInfo, isActive = true }) => {
  const { sessions, loading, error, joinedSessionId, refresh } = useInventorySessionsData(userInfo, { enabled: isActive });
  const [selectedSessionId, setSelectedSessionId] = useState(() => {
    if (typeof window === 'undefined') {
      return 0;
    }

    const storedValue = window.sessionStorage.getItem(REVIEW_SESSION_STORAGE_KEY);
    return Number(storedValue || 0);
  });

  const effectiveSelectedSessionId = useMemo(() => {
    if (joinedSessionId > 0) {
      return joinedSessionId;
    }

    const hasSelectedSession = sessions.some(
      (item) => Number(item.inventory_count_session_id) === Number(selectedSessionId)
    );

    if (hasSelectedSession) {
      return selectedSessionId;
    }

    return Number(sessions[0]?.inventory_count_session_id || 0);
  }, [joinedSessionId, selectedSessionId, sessions]);

  const selectedSession = useMemo(
    () => sessions.find((item) => Number(item.inventory_count_session_id) === Number(effectiveSelectedSessionId)) || null,
    [effectiveSelectedSessionId, sessions]
  );

  return (
    <div className="app-container inventory-role-page">
      <InventoryPageHeader
        icon="fas fa-clipboard-check"
        title="Physical Count Review"
        subtitle="Review inventory count sessions and open discrepancy queues that need inspector verification."
        actions={(
          <button type="button" className="btn btn-gray" onClick={refresh} disabled={loading}>
            <i className="fas fa-rotate-right"></i> Refresh
          </button>
        )}
      />

      <div className="inventory-role-grid inventory-role-grid-wide">
        <div className="panel inventory-panel-table">
          <div className="table-wrapper">
            <PaginatedTable className="custom-table">
              <thead>
                <tr>
                  <th>Session Year</th>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th>Status</th>
                  <th>Total Scanned</th>
                  <th>Discrepancy Count</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" className="inventory-table-state">Loading session reviews...</td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan="7" className="inventory-table-state">{error}</td>
                  </tr>
                ) : sessions.length > 0 ? (
                  sessions.map((session) => (
                    <tr key={session.inventory_count_session_id}>
                      <td>{String(session.session_name || '').match(/\d{4}/)?.[0] || '-'}</td>
                      <td>{formatDate(session.started_at)}</td>
                      <td>{formatDate(session.ended_at)}</td>
                      <td>
                        <InventoryStatusBadge label={session.status_label || 'Planned'} />
                      </td>
                      <td>{Number(session.total_scanned || 0)}</td>
                      <td>{Number(session.discrepancy_count || 0)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn-mini"
                          onClick={() => {
                            const nextSessionId = Number(session.inventory_count_session_id);
                            setSelectedSessionId(nextSessionId);
                            try {
                              window.sessionStorage.setItem(REVIEW_SESSION_STORAGE_KEY, String(nextSessionId));
                            } catch {
                              // Ignore storage issues and continue with review.
                            }
                          }}
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="inventory-table-state">No sessions are available for review.</td>
                  </tr>
                )}
              </tbody>
            </PaginatedTable>
          </div>
        </div>

        <div className="panel inventory-review-summary-panel">
          <div className="panel-header-row">
            <h3>Selected Session</h3>
          </div>

          {selectedSession ? (
            <>
              <h2 className="inventory-review-title">{selectedSession.session_name}</h2>
              <p className="inventory-review-subtitle">{selectedSession.scope_label || 'Campus-wide review scope'}</p>

              <div className="inventory-review-metrics">
                <span>Clerk: <strong>{selectedSession.assigned_clerk_name || '-'}</strong></span>
                <span>Review Role: <strong>Inspector</strong></span>
              </div>

              <div className="inventory-detail-list" style={{ marginTop: '18px' }}>
                <div><dt>Status</dt><dd>{selectedSession.status_label || '-'}</dd></div>
                <div><dt>Start Date</dt><dd>{formatDate(selectedSession.started_at)}</dd></div>
                <div><dt>End Date</dt><dd>{formatDate(selectedSession.ended_at)}</dd></div>
                <div><dt>Total Scanned</dt><dd>{Number(selectedSession.total_scanned || 0)}</dd></div>
                <div><dt>Discrepancy Count</dt><dd>{Number(selectedSession.discrepancy_count || 0)}</dd></div>
              </div>

              <div className="inventory-session-remarks">
                <strong>Remarks</strong>
                <p>{selectedSession.remarks || 'No session remarks available.'}</p>
              </div>
            </>
          ) : (
            <div className="inventory-table-state">Select a live session to view its review summary here.</div>
          )}
        </div>
      </div>
    </div>
  );
};

export default InspectorReview;
