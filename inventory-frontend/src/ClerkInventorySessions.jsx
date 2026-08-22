import {
  formatDate,
  InventoryEmptyState,
  InventoryPageHeader,
  InventoryStatusBadge,
  InventoryToast,
  usePanelToast
} from './inventoryPanels/InventoryPanelShared';
import { formatSessionClerkPreview, formatSessionScopePreview, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const ClerkInventorySessions = ({ onNavigate, userInfo, isActive = true }) => {
  const {
    sessions,
    currentSession,
    joinedSessionId,
    joinedSession,
    loading,
    joining,
    error,
    refresh,
    joinSession,
    updateSessionStatus
  } = useInventorySessionsData(userInfo, { enabled: isActive });
  const { toast, showToast } = usePanelToast();
  const currentSessionId = Number(currentSession?.inventory_count_session_id || 0);
  const currentStatusId = Number(currentSession?.status_id || 0);
  const currentIsPaused = currentStatusId === 16;
  const availableSessions = sessions.filter((session) =>
    Number(session.inventory_count_session_id || 0) !== currentSessionId
  );

  const handleJoin = async (sessionId) => {
    const result = await joinSession(sessionId);
    showToast(result.message, result.success ? 'success' : 'error');

    if (result.success) {
      onNavigate?.('scannedAssets');
    }
  };

  const handleStatusAction = async (action) => {
    if (!currentSessionId) return;

    const result = await updateSessionStatus(currentSessionId, action);
    showToast(result.message, result.success ? 'success' : 'error');
  };

  return (
    <div className="app-container inventory-role-page">
      <InventoryToast toast={toast} />

      <InventoryPageHeader
        icon="fas fa-play-circle"
        title="Start Count"
        subtitle="Select the active physical count, share its helper QR, and monitor scanner app submissions."
        actions={(
          <button type="button" className="btn btn-gray" onClick={refresh} disabled={loading || joining}>
            <i className="fas fa-rotate-right"></i> Refresh
          </button>
        )}
      />

      <div className="panel inventory-clerk-mobile-banner">
        <div className="inventory-clerk-mobile-copy">
          <span className="inventory-eyebrow">Phone Workflow</span>
          <h3>{currentSession ? (currentIsPaused ? 'Count paused' : 'Count started and ready for helper scanning') : 'Start the count, then share the helper QR'}</h3>
          <p>
            {currentSession
              ? currentIsPaused
                ? `${currentSession.session_name} is paused. Helper scanning is temporarily locked until you continue the count.`
                : `${currentSession.session_name} is active. Helpers can scan the session QR in the scanner app and save physical count observations under their names.`
              : 'This page is the first step for the count. Pick the active session assigned to you, tap Start Count, then let helpers scan the session QR in the scanner app.'}
          </p>
        </div>
        <div className="inventory-mobile-step-list" aria-label="Mobile clerk inventory steps">
          <div className="inventory-mobile-step">
            <span className="inventory-mobile-step-number">1</span>
            <div>
              <strong>Choose count</strong>
              <p>Review the active count card assigned to your scope.</p>
            </div>
          </div>
          <div className="inventory-mobile-step">
            <span className="inventory-mobile-step-number">2</span>
            <div>
              <strong>Start on this device</strong>
              <p>The selected count stays active while helpers scan assets.</p>
            </div>
          </div>
          <div className="inventory-mobile-step">
            <span className="inventory-mobile-step-number">3</span>
            <div>
              <strong>Monitor asset scans</strong>
              <p>Watch saved scans appear in Scanned Assets while helpers use the app.</p>
            </div>
          </div>
        </div>
      </div>

      {currentSession ? (
        <div className="panel inventory-session-highlight" style={{ marginBottom: '16px' }}>
          <div className="panel-header-row">
            <h3>{currentIsPaused ? 'Current Paused Count' : 'Current Active Count'}</h3>
            <InventoryStatusBadge label={currentSession.status_label || 'Ongoing'} tone={currentIsPaused ? 'yellow' : 'blue'} />
          </div>
          <div className="inventory-detail-list" style={{ marginTop: '12px' }}>
            <div><dt>Session</dt><dd>{currentSession.session_name}</dd></div>
            <div><dt>Scope</dt><dd>{formatSessionScopePreview(currentSession)}</dd></div>
            <div><dt>Clerks</dt><dd>{formatSessionClerkPreview(currentSession)}</dd></div>
            <div><dt>Progress</dt><dd>{Number(currentSession.unique_scanned_assets || 0)}/{Number(currentSession.target_assets || 0)} counted</dd></div>
            <div><dt>Started</dt><dd>{formatDate(currentSession.started_at)}</dd></div>
            <div><dt>Discrepancies</dt><dd>{Number(currentSession.discrepancy_count || 0)}</dd></div>
          </div>
          <div className="inventory-session-actions inventory-active-count-actions">
            {currentIsPaused ? (
              <button type="button" className="btn btn-green" onClick={() => handleStatusAction('continue')} disabled={joining}>
                <i className="fas fa-play"></i> Continue Count
              </button>
            ) : (
              <button type="button" className="btn btn-gray" onClick={() => handleStatusAction('pause')} disabled={joining}>
                <i className="fas fa-pause"></i> Pause Count
              </button>
            )}
            <button type="button" className="btn btn-blue" onClick={() => onNavigate?.('scannedAssets')}>
              <i className="fas fa-list-check"></i> View Scanned Assets
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="panel inventory-table-state">{error}</div>
      ) : (
        <div className="inventory-session-grid">
          {loading ? (
            <div className="panel inventory-table-state">Loading available sessions...</div>
          ) : availableSessions.length > 0 ? (
            availableSessions.map((session) => {
              const isJoined = Number(joinedSessionId) === Number(session.inventory_count_session_id);
              const isStarted = Number(session.status_id) === 13;
              const canJoin = [12, 13].includes(Number(session.status_id));

              return (
                <article className={`inventory-session-card ${isJoined ? 'active' : ''}`} key={session.inventory_count_session_id}>
                  <div className="inventory-session-head">
                    <div>
                      <span className="inventory-eyebrow">Physical Count Session</span>
                      <h3>{session.session_name}</h3>
                      <p className="inventory-session-helper">
                        {isJoined
                          ? (isStarted ? 'This count is active for helper scanning.' : 'This count is selected but not ongoing yet.')
                          : canJoin
                            ? 'Ready to start and share the helper QR with scanning assistants.'
                            : 'Waiting for the count to become available for clerk monitoring.'}
                      </p>
                    </div>
                    <InventoryStatusBadge
                      label={isStarted ? 'Ongoing' : (isJoined ? 'Selected' : (session.status_label || 'Planned'))}
                      tone={isStarted || isJoined ? 'blue' : undefined}
                    />
                  </div>

                  <dl className="inventory-detail-list">
                    <div><dt>Year</dt><dd>{String(session.session_name || '').match(/\d{4}/)?.[0] || '-'}</dd></div>
                    <div><dt>Scope</dt><dd>{formatSessionScopePreview(session)}</dd></div>
                    <div><dt>Clerks</dt><dd>{formatSessionClerkPreview(session)}</dd></div>
                    <div><dt>Start Date</dt><dd>{formatDate(session.started_at)}</dd></div>
                    <div><dt>Status</dt><dd>{session.status_label || '-'}</dd></div>
                    <div><dt>Progress</dt><dd>{Number(session.unique_scanned_assets || 0)}/{Number(session.target_assets || 0)} counted</dd></div>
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
                      <i className={`fas ${isJoined ? 'fa-check' : 'fa-play-circle'}`}></i> {isJoined ? (isStarted ? 'Count Started' : 'Selected Count') : 'Start Count'}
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
