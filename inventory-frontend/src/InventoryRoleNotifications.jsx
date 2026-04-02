import {
  InventoryNotificationList,
  InventoryPageHeader
} from './inventoryPanels/InventoryPanelShared';
import { buildInventoryNotifications, useInventoryCountRecords, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const InventoryRoleNotifications = ({ role, userInfo, isActive = true }) => {
  const { sessions, currentSession, joinedSession, joinedSessionId } = useInventorySessionsData(userInfo, { enabled: isActive });
  const activeSessionId = joinedSessionId || Number(currentSession?.inventory_count_session_id || 0);
  const isReviewRole = role === 'review';
  const { records: scanRecords } = useInventoryCountRecords({
    sessionId: activeSessionId,
    view: isReviewRole ? 'condition' : 'scans',
    enabled: Boolean(activeSessionId) && isActive,
    refreshMs: 15000
  });
  const { records: discrepancyRecords, loading } = useInventoryCountRecords({
    sessionId: activeSessionId,
    view: 'discrepancies',
    enabled: Boolean(activeSessionId) && isActive,
    refreshMs: 15000
  });

  const title = isReviewRole ? 'Inventory Review Notifications' : 'Clerk Inventory Notifications';
  const subtitle = isReviewRole
    ? 'Updates from discrepancy validation, condition verification, and pending reviews.'
    : 'Updates from joined sessions, recent scans, and findings awaiting property custodian review.';
  const items = buildInventoryNotifications({
    role,
    joinedSession: joinedSession || currentSession,
    records: scanRecords,
    discrepancies: discrepancyRecords,
    sessions
  });

  return (
    <div className="app-container inventory-role-page">
      <InventoryPageHeader
        icon="fas fa-bell"
        title={title}
        subtitle={subtitle}
      />

      <div className="panel inventory-panel-table">
        {loading ? (
          <div className="inventory-table-state">Loading notifications...</div>
        ) : (
          <InventoryNotificationList
            items={items}
            emptyText="No notifications available for this role yet."
          />
        )}
      </div>
    </div>
  );
};

export default InventoryRoleNotifications;
