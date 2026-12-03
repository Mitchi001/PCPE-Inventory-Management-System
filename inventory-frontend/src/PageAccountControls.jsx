import { useContext, useEffect, useId, useRef, useState } from 'react';
import { PageAccountContext } from './pageAccountContext';
import { sortNotifications } from './notificationOrder';
import { notificationTime } from './notificationPresentation';
import './PageAccountControls.css';

export default function PageAccountControls() {
  const account = useContext(PageAccountContext);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const popoverId = useId();
  const popoverHeading = useRef(null);
  const hasAccount = Boolean(account);
  const wrap = useRef(null);
  const bell = useRef(null);
  useEffect(() => {
    if (!open || !hasAccount) return;
    popoverHeading.current?.focus();
    const close = event => {
      if (event.type === 'keydown') {
        if (event.key !== 'Escape') return;
        bell.current?.focus();
      } else if (wrap.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open, hasAccount]);
  if (!account) return null;
  const { userInfo, items = [], seenIds = [], loading, notificationError, readError, markingRead, notificationsEnabled = true, profileEnabled = true, onProfile, onNotifications, onOpenNotification, onViewAllNotifications, onMarkNotificationsRead, onRetryNotifications } = account;
  const fullName = `${userInfo.first_name || ''} ${userInfo.last_name || ''}`.trim() || userInfo.username || 'User';
  const unread = items.filter(item => !seenIds.includes(item.id)).length;
  const visible = sortNotifications(filter === 'unread' ? items.filter(item => !seenIds.includes(item.id)) : items, seenIds).slice(0, 5);
  return <div className="page-account-controls">
    {notificationsEnabled && <div className="page-account-notifications" ref={wrap}>
      <button type="button" className="page-account-bell" ref={bell} title="Notifications" aria-label={`Open notifications (${unread} unread)`} aria-controls={open ? popoverId : undefined} aria-expanded={onNotifications ? undefined : open} aria-haspopup={onNotifications ? undefined : 'dialog'} onClick={() => onNotifications ? onNotifications() : setOpen(value => !value)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
        {unread > 0 && <span className="page-account-unread" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && !onNotifications && <div className="page-account-popover" id={popoverId} role="dialog" aria-label="Notifications" aria-busy={loading}>
        <div className="page-account-notification-header"><h3 ref={popoverHeading} tabIndex={-1}>Notifications</h3><button type="button" aria-label="Close notifications" onClick={() => { setOpen(false); bell.current?.focus(); }}>×</button></div>
        <div className="page-account-notification-tools">
          <div role="group" aria-label="Notification filter"><button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button><button type="button" aria-pressed={filter === 'unread'} onClick={() => setFilter('unread')}>Unread ({unread})</button></div>
          {onMarkNotificationsRead && <button type="button" disabled={markingRead || !unread} onClick={() => onMarkNotificationsRead(items.filter(item => !seenIds.includes(item.id)).map(item => item.id))}>{markingRead ? 'Marking…' : 'Mark all as read'}</button>}
        </div>
        {(notificationError || readError) && <div className="page-account-notification-error" role="status"><span>{notificationError || readError}</span>{onRetryNotifications && <button type="button" disabled={loading} onClick={onRetryNotifications}>Retry</button>}</div>}
        <div className="page-account-notification-items">{loading && !items.length ? <p>Loading notifications...</p> : visible.length ? visible.map(item => {
          const time = notificationTime(item.date);
          return <button type="button" className={`page-account-notification ${seenIds.includes(item.id) ? '' : 'unread'}`} key={item.id} onClick={() => { setOpen(false); onOpenNotification?.(item); }}>
            <strong>{item.title}{!seenIds.includes(item.id) && <span className="page-account-unread-dot" aria-label="Unread" />}</strong><span>{item.body}</span><time dateTime={time.dateTime} title={time.full}>{time.label}</time>
          </button>;
        }) : !notificationError && <p>{filter === 'unread' ? 'No unread notifications.' : 'No notifications yet.'}</p>}</div>
        <button type="button" className="page-account-view-all" onClick={() => { setOpen(false); onViewAllNotifications(); }}>View all notifications</button>
      </div>}
    </div>}
    <button type="button" className="page-account-profile" aria-label={`Open profile for ${fullName}`} disabled={!profileEnabled} onClick={onProfile}>
      <span className="page-account-profile-copy"><strong>{fullName}</strong><small>{userInfo.user_type || 'User'}</small></span>
      <span className="page-account-avatar" aria-hidden="true"><span>{`${userInfo.first_name?.[0] || ''}${userInfo.last_name?.[0] || ''}` || 'U'}</span>
        {userInfo.profile_picture && <img key={userInfo.profile_picture} src={userInfo.profile_picture} alt="" onError={event => { event.currentTarget.style.display = 'none'; }} />}
      </span>
    </button>
  </div>;
}
