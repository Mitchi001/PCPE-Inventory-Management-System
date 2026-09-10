import {
  formatDateTime,
  InventoryPageHeader,
  InventoryStatusBadge,
  InventorySummaryCards
} from './inventoryPanels/InventoryPanelShared';
import { buildInventoryNotifications, canUseInventoryWorkflow, useInventoryCountRecords, useInventoryMonitor, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const InspectorDashboard = ({ onNavigate, userInfo, isActive = true }) => {
  const inventoryEnabled = isActive && canUseInventoryWorkflow(userInfo);
  const { monitor, loading } = useInventoryMonitor({ userInfo, enabled: inventoryEnabled, refreshMs: 20000 });
  const { sessions, currentSession, joinedSessionId } = useInventorySessionsData(userInfo, { enabled: inventoryEnabled });
  const activeSessionId = joinedSessionId || Number(currentSession?.inventory_count_session_id || 0);
  const { records: conditionQueue } = useInventoryCountRecords({
    sessionId: activeSessionId,
    view: 'condition',
    enabled: Boolean(activeSessionId) && inventoryEnabled,
    refreshMs: 20000
  });

  const pendingSessions = sessions.filter((session) => Number(session.discrepancy_count || 0) > 0 || Number(session.status_id || 0) === 13);
  const recentValidationActivity = buildInventoryNotifications({
    role: 'review',
    joinedSession: currentSession,
    records: conditionQueue,
    discrepancies: monitor.discrepancies,
    sessions
  });

  const cards = [
    {
      key: 'pending-review',
      title: 'Sessions Pending Review',
      value: pendingSessions.length,
      caption: 'Sessions with active findings or ongoing count activity',
      icon: 'fas fa-clipboard-check',
      tone: 'blue',
      percent: pendingSessions.length > 0 ? 68 : 20
    },
    {
      key: 'discrepancies',
      title: 'Total Discrepancies',
      value: Number(monitor.stats?.discrepancies || 0),
      caption: 'Current discrepancy validation queue',
      icon: 'fas fa-search-minus',
      tone: 'orange',
      percent: Number(monitor.stats?.discrepancies || 0) > 0 ? 58 : 20
    },
    {
      key: 'condition-pending',
      title: 'Condition Reports Pending Validation',
      value: conditionQueue.length,
      caption: 'Condition mismatches awaiting property custodian action',
      icon: 'fas fa-stethoscope',
      tone: 'navy',
      percent: conditionQueue.length > 0 ? 62 : 20
    },
    {
      key: 'verified-findings',
      title: 'Verified Findings',
      value: Number(monitor.stats?.verified || 0),
      caption: 'Resolved discrepancy decisions for the active session',
      icon: 'fas fa-check-double',
      tone: 'green',
      percent: Number(monitor.stats?.verified || 0) > 0 ? 64 : 20
    }
  ];

  return (
    <div className="dashboard-container custodian-dashboard inventory-role-dashboard">
      <InventoryPageHeader
        icon="fas fa-user-check"
        title="Inventory Review Dashboard"
        subtitle="Validate discrepancies, confirm condition changes, and monitor sessions that still need review."
        actions={(
          <button type="button" className="btn btn-blue" onClick={() => onNavigate?.('physicalCountReview')}>
            <i className="fas fa-eye"></i> Review Sessions
          </button>
        )}
      />

      <InventorySummaryCards cards={cards} />

      <div className="inventory-role-grid inventory-role-grid-wide">
        <div className="panel inventory-panel-table">
          <div className="panel-header-row">
            <h3>Recent Validation Activity</h3>
            <button type="button" className="btn-mini" onClick={() => onNavigate?.('discrepancyValidation')}>
              Open Queue
            </button>
          </div>

          {loading ? (
            <div className="inventory-table-state">Loading validation activity...</div>
          ) : recentValidationActivity.length > 0 ? (
            <div className="inventory-activity-list">
              {recentValidationActivity.map((item) => (
                <div className="inventory-activity-item" key={item.id}>
                  <span className={`inventory-activity-icon ${item.tone}`}>
                    <i className={item.tone === 'red' ? 'fas fa-exclamation-triangle' : item.tone === 'yellow' ? 'fas fa-clipboard-check' : 'fas fa-check-circle'}></i>
                  </span>
                  <div className="inventory-activity-copy">
                    <strong>{item.title}</strong>
                    <p>{item.body}</p>
                    <small>{formatDateTime(item.date)}</small>
                  </div>
                  <InventoryStatusBadge label={item.tone === 'red' ? 'Discrepancy' : item.tone === 'yellow' ? 'Pending' : 'Completed'} tone={item.tone} />
                </div>
              ))}
            </div>
          ) : (
            <div className="inventory-table-state">No validation activity available.</div>
          )}
        </div>

        <div className="panel inventory-panel-table">
          <div className="panel-header-row">
            <h3>Pending Reviews</h3>
            <button type="button" className="btn-mini" onClick={() => onNavigate?.('discrepancyValidation')}>
              Condition Queue
            </button>
          </div>

          {pendingSessions.length > 0 ? (
            <div className="inventory-review-list">
              {pendingSessions.slice(0, 5).map((session) => (
                <div className="inventory-review-card" key={session.inventory_count_session_id}>
                  <div className="inventory-review-head">
                    <div>
                      <strong>{session.session_name}</strong>
                      <span>{session.scope_label || '-'}</span>
                    </div>
                    <InventoryStatusBadge label={session.status_label || 'Planned'} />
                  </div>
                  <div className="inventory-review-metrics">
                    <span>Total Scanned: <strong>{Number(session.total_scanned || 0)}</strong></span>
                    <span>Discrepancies: <strong>{Number(session.discrepancy_count || 0)}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="inventory-table-state">
              {loading ? 'Loading session reviews...' : 'No pending review sessions available yet.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default InspectorDashboard;
