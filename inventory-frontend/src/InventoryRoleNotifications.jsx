import { useState } from 'react';
import { sortNotifications } from './notificationOrder';
import './InventoryRoleNotifications.css';
import {
  formatDateTime,
  InventoryPageHeader
} from './inventoryPanels/InventoryPanelShared';
import { buildInventoryNotifications, useInventoryCountRecords, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const InventoryRoleNotifications = ({ role, userInfo, isActive = true, seenIds = [], onMarkRead, onOpen }) => {
  const [filter, setFilter] = useState('all');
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
    : 'Updates from sessions, recent scans, and findings awaiting Inspector review.';
  const items = buildInventoryNotifications({
    preview: false,
    role,
    joinedSession: joinedSession || currentSession,
    records: scanRecords,
    discrepancies: discrepancyRecords,
    sessions
  });
  const unread = items.filter(item => !seenIds.includes(item.id));
  const visible = sortNotifications(filter === 'unread' ? unread : items, seenIds);

  return (
    <div className="app-container inventory-role-page">
      <InventoryPageHeader
        icon="fas fa-bell"
        title={title}
        subtitle={subtitle}
      />

      <div className="panel inventory-panel-table">
        <div className="panel-header-row">
          <div className="inventory-review-tabs" role="group" aria-label="Notification filter">
            <button type="button" className={filter === 'all' ? 'active' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All ({items.length})</button>
            <button type="button" className={filter === 'unread' ? 'active' : ''} aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>Unread ({unread.length})</button>
          </div>
          <button type="button" className="btn btn-gray" disabled={loading || !unread.length} onClick={() => onMarkRead?.(unread.map(item => item.id))}>Mark All as Read</button>
        </div>
        {loading ? (
          <div className="inventory-table-state">Loading notifications...</div>
        ) : (
          visible.length ? <div className="inventory-notification-list">{visible.map(item => <button type="button" key={item.id}
            className={`inventory-notification-row ${seenIds.includes(item.id) ? '' : 'unread'}`}
            onClick={() => onOpen?.({ ...item, target: item.id?.startsWith('discrepancy-')
              ? { page: 'discrepancyPreview', options: { issue: 'all' } }
              : item.id?.startsWith('record-') ? { page: 'scannedAssets', options: { view: 'scanLog' } }
                : { page: 'clerkInventorySessions' } })}>
            <span className="inventory-notification-icon" aria-hidden="true"><i className="fas fa-bell" /></span>
            <span className="inventory-notification-copy">
              <strong>{item.title}{!seenIds.includes(item.id) && <span className="inventory-notification-unread" aria-label="Unread" />}</strong>
              <span>{item.body}</span>
              <small>{formatDateTime(item.date)}</small>
            </span>
          </button>)}</div> : <p className="inventory-table-state">{filter === 'unread' ? 'No unread notifications.' : 'No notifications available yet.'}</p>
        )}
      </div>
    </div>
  );
};

export default InventoryRoleNotifications;
