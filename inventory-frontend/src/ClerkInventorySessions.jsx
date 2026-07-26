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
    joinSession
  } = useInventorySessionsData(userInfo, { enabled: isActive });
  const { toast, showToast } = usePanelToast();

  const handleJoin = async (sessionId) => {
    const result = await joinSession(sessionId);
    showToast(result.message, result.success ? 'success' : 'error');

    if (result.success) {
      try {
        window.sessionStorage.setItem('inventoryClerkLaunchScanner', '1');
      } catch {
        // Ignore sessionStorage issues and continue with navigation.
      }

      onNavigate?.('physicalCount');
    }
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

      <div className="panel inventory-clerk-mobile-banner">
        <div className="inventory-clerk-mobile-copy">
          <span className="inventory-eyebrow">Phone Workflow</span>
          <h3>{joinedSession ? 'Session joined and ready for scanning' : 'Join once, then switch to Scan Assets'}</h3>
          <p>
            {joinedSession
              ? `${joinedSession.session_name} is now linked to this clerk account. Open Scan Assets on your phone to launch the QR camera and save physical count observations.`
              : 'This page is the first step for mobile use. Pick the active session assigned to you, tap Join Session, then open Scan Assets to use the rear camera.'}
          </p>
        </div>
        <div className="inventory-mobile-step-list" aria-label="Mobile clerk inventory steps">
          <div className="inventory-mobile-step">
            <span className="inventory-mobile-step-number">1</span>
            <div>
              <strong>Choose session</strong>
              <p>Review the active count card assigned to your scope.</p>
            </div>
          </div>
          <div className="inventory-mobile-step">
            <span className="inventory-mobile-step-number">2</span>
            <div>
              <strong>Join on this device</strong>
              <p>The joined session stays active while you continue scanning.</p>
            </div>
          </div>
          <div className="inventory-mobile-step">
            <span className="inventory-mobile-step-number">3</span>
            <div>
              <strong>Open Scan Assets</strong>
              <p>Use the phone camera or manual entry if the browser blocks camera access.</p>
            </div>
          </div>
        </div>
      </div>

      {currentSession ? (
        <div className="panel inventory-session-highlight" style={{ marginBottom: '16px' }}>
          <div className="panel-header-row">
            <h3>Current Active Session</h3>
            <InventoryStatusBadge label={currentSession.status_label || 'Ongoing'} tone="blue" />
          </div>
          <div className="inventory-detail-list" style={{ marginTop: '12px' }}>
            <div><dt>Session</dt><dd>{currentSession.session_name}</dd></div>
            <div><dt>Scope</dt><dd>{formatSessionScopePreview(currentSession)}</dd></div>
            <div><dt>Clerks</dt><dd>{formatSessionClerkPreview(currentSession)}</dd></div>
            <div><dt>Progress</dt><dd>{Number(currentSession.unique_scanned_assets || 0)}/{Number(currentSession.target_assets || 0)} counted</dd></div>
            <div><dt>Started</dt><dd>{formatDate(currentSession.started_at)}</dd></div>
            <div><dt>Discrepancies</dt><dd>{Number(currentSession.discrepancy_count || 0)}</dd></div>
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
                      <p className="inventory-session-helper">
                        {isJoined
                          ? 'This session is already attached to your phone workflow.'
                          : canJoin
                            ? 'Ready to join and continue in the Scan Assets screen.'
                            : 'Waiting for the session to become available for clerk scanning.'}
                      </p>
                    </div>
                    <InventoryStatusBadge
                      label={isJoined ? 'Joined' : (session.status_label || 'Planned')}
                      tone={isJoined ? 'blue' : undefined}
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
