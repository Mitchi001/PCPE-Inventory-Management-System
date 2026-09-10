import './EndUserNotifications.css';
import { sortNotifications } from './notificationOrder';

const EndUserNotifications = ({ items = [], loading, seenIds = [], onMarkRead, onOpen, onRefresh }) => {
  const unread = items.filter(item => !seenIds.includes(item.id));
  return (
    <div className="enduser-assets-page enduser-notifications-page">
      <div className="enduser-overview-heading">
        <h2>Notifications</h2>
        <p>Updates about your requests and assigned assets</p>
      </div>
      <div className="enduser-requests-shell">
        <div className="enduser-notifications-toolbar">
          <h3>All Notifications</h3>
          <div className="enduser-notifications-actions">
          <button type="button" className="btn btn-gray" disabled={loading} onClick={onRefresh}>Refresh</button>
          <button type="button" className="btn btn-primary" disabled={loading || !unread.length} onClick={() => onMarkRead(unread.map(item => item.id))}>Mark all as read</button>
          </div>
        </div>
        {loading ? <div className="enduser-assets-empty">Loading notifications...</div> : items.length ? (
          <div className="enduser-notifications-list">
            {sortNotifications(items, seenIds).map(item => (
              <button type="button" key={item.id} className={`enduser-notifications-row${!seenIds.includes(item.id) ? ' unread' : ''}`} onClick={() => onOpen(item)}>
                  <span className="enduser-notifications-copy">
                    <span className="enduser-notifications-title">
                    <strong>{item.title}</strong>
                    {!seenIds.includes(item.id) && <span className="enduser-notification-tag">Unread</span>}
                    </span>
                    <span className="enduser-notifications-body">{item.body}</span>
                    <small>{item.date ? new Date(item.date).toLocaleDateString() : ''}</small>
                  </span>
                  <span className="btn btn-primary">
                    {item.target?.type === 'endUserRequests' ? 'View Request' : 'View Assets'}
                  </span>
              </button>
            ))}
          </div>
        ) : <div className="enduser-assets-empty">No notifications yet.</div>}
      </div>
    </div>
  );
};

export default EndUserNotifications;
