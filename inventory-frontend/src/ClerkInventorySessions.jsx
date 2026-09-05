import { useState } from 'react';
import {
  formatDate,
  InventoryConfirmModal,
  InventoryEmptyState,
  InventoryPageHeader,
  InventoryStatusBadge,
  InventoryToast,
  usePanelToast
} from './inventoryPanels/InventoryPanelShared';
import { formatSessionClerkPreview, formatSessionScopePreview, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const openSessionStatusIds = new Set([12, 13, 16]);

const sessionProgress = (session = {}) => {
  const scanned = Number(session.unique_scanned_assets || 0);
  const target = Number(session.target_assets || 0);
  const percent = target > 0 ? Math.min(100, Math.round((scanned / target) * 100)) : 0;

  return { scanned, target, percent };
};

const ClerkInventorySessions = ({ onNavigate, userInfo, isActive = true }) => {
  const [confirmAction, setConfirmAction] = useState(null);
  const {
    sessions,
    currentSession,
    joinedSessionId,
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
  const hasOngoingSession = sessions.some((session) => Number(session.status_id || 0) === 13);
  const availableSessions = sessions.filter((session) =>
    Number(session.inventory_count_session_id || 0) !== currentSessionId
    && openSessionStatusIds.has(Number(session.status_id || 0))
  );
  const currentProgress = sessionProgress(currentSession || {});

  const handleStatusAction = async (action) => {
    if (!currentSessionId) return;

    const result = await updateSessionStatus(currentSessionId, action);
    showToast(result.message, result.success ? 'success' : 'error');
  };

  const handleSessionAction = async (session, action) => {
    const sessionId = Number(session?.inventory_count_session_id || 0);
    if (!sessionId) return;

    const result = action === 'join'
      ? await joinSession(sessionId)
      : await updateSessionStatus(sessionId, action);

    showToast(result.message, result.success ? 'success' : 'error');

    if (result.success && ['start', 'continue', 'join'].includes(action)) {
      onNavigate?.('scannedAssets');
    }
  };

  const handleCardAction = (session, action) => {
    const sessionId = Number(session?.inventory_count_session_id || 0);

    if (action === 'open') {
      onNavigate?.('scannedAssets');
      return;
    }

    if (action === 'start') {
      setConfirmAction({ action, session });
      return;
    }

    if (action === 'continue' && currentSessionId > 0 && sessionId !== currentSessionId) {
      setConfirmAction({ action, session });
      return;
    }

    handleSessionAction(session, action);
  };

  const handleConfirmAction = async () => {
    const nextAction = confirmAction;
    if (!nextAction?.session || !nextAction?.action) return;

    setConfirmAction(null);
    await handleSessionAction(nextAction.session, nextAction.action);
  };

  const confirmTitle = confirmAction?.action === 'start'
    ? 'Start This Inventory?'
    : 'Continue This Inventory?';
  const confirmMessage = confirmAction?.action === 'start'
    ? `You are about to start ${confirmAction?.session?.session_name || 'this inventory session'}. Make sure this is the correct session before scanning.`
    : `You are about to continue ${confirmAction?.session?.session_name || 'this inventory session'} instead of ${currentSession?.session_name || 'the last paused inventory'}. Make sure this is the session you want to resume before scanning.`;
  const confirmLabel = confirmAction?.action === 'start' ? 'Start Inventory' : 'Continue Inventory';
  const confirmTone = confirmAction?.action === 'start' ? 'btn-blue' : 'btn-green';

  return (
    <div className="app-container inventory-role-page">
      <InventoryToast toast={toast} />

      <InventoryPageHeader
        icon="fas fa-play-circle"
        title="Start Inventory"
        subtitle="Select the inventory session to use, then monitor scanned and missing assets."
        actions={(
          <button type="button" className="btn btn-gray" onClick={refresh} disabled={loading || joining}>
            <i className="fas fa-rotate-right"></i> Refresh
          </button>
        )}
      />

      {currentSession ? (
        <div className="panel inventory-session-highlight inventory-active-count-panel">
          <div className="panel-header-row">
            <h3>{currentIsPaused ? 'Current Paused Inventory' : 'Current Active Inventory'}</h3>
            <InventoryStatusBadge label={currentSession.status_label || 'Ongoing'} tone={currentIsPaused ? 'yellow' : 'blue'} />
          </div>
          <div className="inventory-active-count-progress">
            <strong>{currentProgress.scanned}/{currentProgress.target} counted</strong>
            <span>{currentProgress.percent}% complete</span>
            <div className="inventory-progress-track"><span style={{ width: `${currentProgress.percent}%` }}></span></div>
          </div>
          <div className="inventory-detail-list" style={{ marginTop: '12px' }}>
            <div><dt>Session</dt><dd>{currentSession.session_name}</dd></div>
            <div><dt>Scope</dt><dd>{formatSessionScopePreview(currentSession)}</dd></div>
            <div><dt>Clerks</dt><dd>{formatSessionClerkPreview(currentSession)}</dd></div>
            <div><dt>Started</dt><dd>{formatDate(currentSession.started_at)}</dd></div>
            <div><dt>Discrepancies</dt><dd>{Number(currentSession.discrepancy_count || 0)}</dd></div>
          </div>
          <div className="inventory-session-actions inventory-active-count-actions">
            {currentIsPaused ? (
              <button type="button" className="btn btn-green" onClick={() => handleStatusAction('continue')} disabled={joining}>
                <i className="fas fa-play"></i> Continue Inventory
              </button>
            ) : (
              <button type="button" className="btn btn-gray" onClick={() => handleStatusAction('pause')} disabled={joining}>
                <i className="fas fa-pause"></i> Pause Inventory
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
        <div className="inventory-start-count-section">
          <div className="inventory-start-count-heading">
            <h3>{currentSession ? 'Other Available Inventories' : 'Available Inventories'}</h3>
            <span>{availableSessions.length} open session{availableSessions.length === 1 ? '' : 's'}</span>
          </div>
        <div className="inventory-session-grid inventory-start-count-grid">
          {loading ? (
            <div className="panel inventory-table-state">Loading available sessions...</div>
          ) : availableSessions.length > 0 ? (
            availableSessions.map((session) => {
              const isJoined = Number(joinedSessionId) === Number(session.inventory_count_session_id);
              const statusId = Number(session.status_id);
              const isStarted = statusId === 13;
              const isPaused = statusId === 16;
              const canUse = [12, 13, 16].includes(statusId);
              const progress = sessionProgress(session);
              const action = isJoined && isStarted
                ? 'open'
                : isPaused
                  ? 'continue'
                  : isStarted
                    ? 'join'
                    : 'start';
              const actionBlockedByOngoing = ['start', 'continue'].includes(action) && hasOngoingSession;
              const actionDisabled = !canUse || joining || actionBlockedByOngoing;
              const actionLabel = action === 'open'
                ? 'Open Scanned Assets'
                : action === 'continue'
                  ? 'Continue Inventory'
                  : action === 'join'
                    ? 'Join Active Inventory'
                    : 'Start Inventory';
              const statusLabel = isStarted
                ? 'Ongoing'
                : isPaused
                  ? 'Paused'
                  : (session.status_label || 'Planned');
              const statusTone = isStarted ? 'blue' : (isPaused ? 'yellow' : undefined);
              const actionButtonClass = action === 'open'
                ? 'btn-gray'
                : action === 'continue'
                  ? 'btn-green'
                  : 'btn-blue';
              const actionIcon = action === 'open'
                ? 'fa-check'
                : action === 'continue'
                  ? 'fa-play'
                  : 'fa-play-circle';

              return (
                <article className={`inventory-session-card inventory-start-count-card ${isJoined && isStarted ? 'active' : ''}`} key={session.inventory_count_session_id}>
                  <div className="inventory-session-head">
                    <div>
                      <span className="inventory-eyebrow">Inventory Session</span>
                      <h3>{session.session_name}</h3>
                    </div>
                    <InventoryStatusBadge
                      label={statusLabel}
                      tone={statusTone}
                    />
                  </div>

                  <div className="inventory-start-count-progress">
                    <div>
                      <strong>{progress.scanned}/{progress.target}</strong>
                      <span>{progress.percent}% counted</span>
                    </div>
                    <div className="inventory-progress-track"><span style={{ width: `${progress.percent}%` }}></span></div>
                  </div>

                  <dl className="inventory-detail-list inventory-start-count-details">
                    <div><dt>Scope</dt><dd>{formatSessionScopePreview(session)}</dd></div>
                    <div><dt>Clerks</dt><dd>{formatSessionClerkPreview(session)}</dd></div>
                    <div><dt>Start Date</dt><dd>{formatDate(session.started_at)}</dd></div>
                    <div><dt>Discrepancies</dt><dd>{Number(session.discrepancy_count || 0)}</dd></div>
                  </dl>

                  <div className="inventory-session-actions">
                    <button
                      type="button"
                      className={`btn ${actionButtonClass} ${actionDisabled ? 'inventory-session-action-disabled' : ''}`}
                      disabled={actionDisabled}
                      title={actionBlockedByOngoing ? 'Pause the active inventory before starting or continuing another session.' : undefined}
                      onClick={() => handleCardAction(session, action)}
                    >
                      <i className={`fas ${actionIcon}`}></i> {actionLabel}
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
                description="There are no assigned or ongoing inventory sessions yet."
              />
            </div>
          )}
        </div>
        </div>
      )}

      <InventoryConfirmModal
        open={Boolean(confirmAction)}
        title={confirmTitle}
        message={confirmMessage}
        confirmLabel={confirmLabel}
        confirmTone={confirmTone}
        confirmDisabled={joining}
        onConfirm={handleConfirmAction}
        onClose={() => setConfirmAction(null)}
      />
    </div>
  );
};

export default ClerkInventorySessions;
