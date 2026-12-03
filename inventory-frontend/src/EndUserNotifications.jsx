import PageTitleCard from './PageTitleCard';
import './EndUserNotifications.css';
import { sortNotifications } from './notificationOrder';
import { useState } from 'react';
import { notificationTime } from './notificationPresentation';

const EndUserNotifications = ({ items = [], loading, error, readError, markingRead, seenIds = [], onMarkRead, onOpen, onRefresh }) => {
  const unread = items.filter(item => !seenIds.includes(item.id));
  const [filter, setFilter] = useState('all');
  const visible = filter === 'unread' ? unread : items;
  return (
    <div className="enduser-assets-page enduser-notifications-page">
      <PageTitleCard className="enduser-overview-heading"><div>
        <h2>Notifications</h2>
        <p>Updates about your requests and assigned assets</p>
      </div></PageTitleCard>
      <div className="enduser-requests-shell">
        <div className="enduser-notifications-toolbar">
          <h3>All Notifications</h3>
          <div className="enduser-notifications-actions">
          <button type="button" className="btn btn-gray" disabled={loading} onClick={onRefresh}>Refresh</button>
          <button type="button" className="btn btn-primary" disabled={markingRead || !unread.length} onClick={() => onMarkRead(unread.map(item => item.id))}>{markingRead ? 'Marking…' : 'Mark all as read'}</button>
          </div>
        </div>
        <div className="enduser-request-quick-filters" role="group" aria-label="Notification filters">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All ({items.length})</button>
          <button type="button" aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>Unread ({unread.length})</button>
        </div>
        {(error || readError) && <div className="inventory-notification-error" role="status"><p>{error || readError}</p><button type="button" className="btn btn-gray" disabled={loading} onClick={onRefresh}>Retry</button></div>}
        {loading && !items.length ? <div className="enduser-assets-empty">Loading notifications...</div> : visible.length ? (
          <div className="enduser-notifications-list">
            {sortNotifications(visible, seenIds).map(item => (
              <button type="button" key={item.id} className={`enduser-notifications-row${!seenIds.includes(item.id) ? ' unread' : ''}`} onClick={() => onOpen(item)}>
                  <span className="enduser-notifications-copy">
                    <span className="enduser-notifications-title">
                    <strong>{item.title}</strong>
                    {!seenIds.includes(item.id) && <span className="enduser-notification-dot" aria-label="Unread" />}
                    </span>
                    <span className="enduser-notifications-body">{item.body}</span>
                    <time dateTime={notificationTime(item.date).dateTime} title={notificationTime(item.date).full}>{notificationTime(item.date).label}</time>
                  </span>
                  <span className="enduser-notification-link">
                    {item.target?.type === 'endUserRequests' ? 'View Request' : 'View Assets'}
                  </span>
              </button>
            ))}
          </div>
        ) : !error && <div className="enduser-assets-empty">{filter === 'unread' ? 'You have no unread notifications.' : 'No notifications yet.'}</div>}
      </div>
    </div>
  );
};

export default EndUserNotifications;
