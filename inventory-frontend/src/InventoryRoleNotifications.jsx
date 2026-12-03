import { useState } from 'react';
import { sortNotifications } from './notificationOrder';
import { notificationTime } from './notificationPresentation';
import { InventoryPageHeader } from './inventoryPanels/InventoryPanelShared';
import './InventoryRoleNotifications.css';

export default function InventoryRoleNotifications({ items = [], loading, error = '', readError = '', markingRead, seenIds = [], onMarkRead, onOpen, onRetry }) {
  const [filter, setFilter] = useState('all');
  const unread = items.filter(item => !seenIds.includes(item.id));
  const visible = sortNotifications(filter === 'unread' ? unread : items, seenIds);
  return <div className="app-container inventory-role-page inventory-notifications-page">
    <InventoryPageHeader icon="fas fa-bell" title="Notifications" subtitle="Inventory updates, review results, and findings that need follow-up." />
    <section className="panel inventory-panel-table" aria-label="Notification list" aria-busy={loading}>
      <div className="panel-header-row">
        <div className="inventory-review-tabs" role="group" aria-label="Notification filter">
          <button type="button" className={filter === 'all' ? 'active' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All ({items.length})</button>
          <button type="button" className={filter === 'unread' ? 'active' : ''} aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>Unread ({unread.length})</button>
        </div>
        <button type="button" className="btn btn-gray" disabled={markingRead || !unread.length} onClick={() => onMarkRead?.(unread.map(item => item.id))}>{markingRead ? 'Marking…' : 'Mark all as read'}</button>
      </div>
      {(error || readError) && <div className="inventory-notification-error" role="status"><p>{error || readError}{error && items.length > 0 ? ' Your last loaded list is still shown.' : ''}</p><button type="button" className="btn-mini" disabled={loading} onClick={onRetry}>Retry</button></div>}
      {loading && !items.length ? <p className="inventory-table-state">Loading notifications...</p> : visible.length ? <div className="inventory-notification-list">{visible.map(item => {
        const time = notificationTime(item.date);
        return <button type="button" key={item.id} className={`inventory-notification-row ${seenIds.includes(item.id) ? '' : 'unread'}`} onClick={() => onOpen?.(item)}>
          <span className={`inventory-notification-icon ${item.priority >= 2 ? 'attention' : ''}`} aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg></span>
          <span className="inventory-notification-copy"><strong>{item.title}{!seenIds.includes(item.id) && <span className="inventory-notification-unread" aria-label="Unread" />}</strong><span>{item.body}</span><time dateTime={time.dateTime} title={time.full}>{time.label}</time></span>
          <span className="inventory-notification-action">{item.actionLabel || 'View details'} <span aria-hidden="true">→</span></span>
        </button>;
      })}</div> : !error && <p className="inventory-table-state">{filter === 'unread' ? 'No unread notifications.' : 'No notifications yet. Inventory updates will appear here.'}</p>}
    </section>
  </div>;
}
