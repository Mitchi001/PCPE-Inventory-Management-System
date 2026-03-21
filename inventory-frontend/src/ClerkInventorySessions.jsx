import {
  formatDate,
  InventoryEmptyState,
  InventoryPageHeader,
  InventoryStatusBadge,
  InventoryToast,
  usePanelToast
} from './inventoryPanels/InventoryPanelShared';
import { useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const ClerkInventorySessions = ({ userInfo, isActive = true }) => {
  const {
    sessions,
    currentSession,
    joinedSessionId,
    loading,
    joining,
    error,
    refresh,
    joinSession
  } = useInventorySessionsData(userInfo, { enabled: isActive });
  const { toast, showToast } = usePanelToast();

  const handleJoin = async (sessionId) => {
    const result = await joinSession(sessionId);
    showToast(result.message, result.success ? 'success' : 'error');
  };

  return (
    <div className="app-container inventory-role-page">
      <InventoryToast toast={toast} />

      <InventoryPageHeader
        icon="fas fa-link"
        title="Join Session"
        subtitle="Choose an available physical count session before recording QR scans and observations."
        actions={(
          <button type="button" className="btn btn-gray" onClick={refresh} disabled={loading || joining}>
            <i className="fas fa-rotate-right"></i> Refresh
          </button>
        )}
      />

      {currentSession ? (
        <div className="panel" style={{ marginBottom: '16px' }}>
          <div className="panel-header-row">
            <h3>Current Active Session</h3>
            <InventoryStatusBadge label={currentSession.status_label || 'Ongoing'} tone="blue" />
          </div>
          <div className="inventory-detail-list" style={{ marginTop: '12px' }}>
            <div><dt>Session</dt><dd>{currentSession.session_name}</dd></div>
            <div><dt>Scope</dt><dd>{currentSession.scope_label || '-'}</dd></div>
            <div><dt>Started</dt><dd>{formatDate(currentSession.started_at)}</dd></div>
            <div><dt>Inspector</dt><dd>{currentSession.assigned_inspector_name || '-'}</dd></div>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="panel inventory-table-state">{error}</div>
      ) : (
        <div className="inventory-session-grid">
          {loading ? (
            <div className="panel inventory-table-state">Loading available sessions...</div>
          ) : sessions.length > 0 ? (
            sessions.map((session) => {
              const isJoined = Number(joinedSessionId) === Number(session.inventory_count_session_id);
              const canJoin = [12, 13].includes(Number(session.status_id));

              return (
                <article className={`inventory-session-card ${isJoined ? 'active' : ''}`} key={session.inventory_count_session_id}>
                  <div className="inventory-session-head">
                    <div>
                      <span className="inventory-eyebrow">Physical Count Session</span>
                      <h3>{session.session_name}</h3>
                    </div>
                    <InventoryStatusBadge
                      label={isJoined ? 'Joined' : (session.status_label || 'Planned')}
                      tone={isJoined ? 'blue' : undefined}
                    />
                  </div>

                  <dl className="inventory-detail-list">
                    <div><dt>Year</dt><dd>{String(session.session_name || '').match(/\d{4}/)?.[0] || '-'}</dd></div>
                    <div><dt>Scope</dt><dd>{session.scope_label || '-'}</dd></div>
                    <div><dt>Start Date</dt><dd>{formatDate(session.started_at)}</dd></div>
                    <div><dt>Status</dt><dd>{session.status_label || '-'}</dd></div>
                    <div><dt>Total Scanned</dt><dd>{Number(session.total_scanned || 0)}</dd></div>
                    <div><dt>Discrepancies</dt><dd>{Number(session.discrepancy_count || 0)}</dd></div>
                  </dl>

                  <div className="inventory-session-remarks">
                    <strong>Remarks</strong>
                    <p>{session.remarks || 'No session remarks available.'}</p>
                  </div>

                  <div className="inventory-session-actions">
                    <button
                      type="button"
                      className={`btn ${isJoined ? 'btn-gray' : 'btn-blue'}`}
                      disabled={!canJoin || joining}
                      onClick={() => handleJoin(session.inventory_count_session_id)}
                    >
                      <i className={`fas ${isJoined ? 'fa-check' : 'fa-link'}`}></i> {isJoined ? 'Joined Session' : 'Join Session'}
                    </button>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="panel">
              <InventoryEmptyState
                icon="fas fa-clipboard-list"
                title="No available sessions"
                description="There are no assigned or ongoing inventory count sessions yet."
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ClerkInventorySessions;
