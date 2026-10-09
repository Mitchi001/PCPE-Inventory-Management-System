import { useContext, useEffect, useRef, useState } from 'react';
import { PageAccountContext } from './pageAccountContext';
import { sortNotifications } from './notificationOrder';
import './PageAccountControls.css';

export default function PageAccountControls() {
  const account = useContext(PageAccountContext);
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const bell = useRef(null);
  useEffect(() => {
    if (!open || !account) return;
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
  }, [open, account]);
  if (!account) return null;
  const { userInfo, items = [], seenIds = [], loading, notificationsEnabled = true, profileEnabled = true, onProfile, onNotifications, onOpenNotification, onViewAllNotifications } = account;
  const fullName = `${userInfo.first_name || ''} ${userInfo.last_name || ''}`.trim() || userInfo.username || 'User';
  const unread = items.filter(item => !seenIds.includes(item.id)).length;
  return <div className="page-account-controls">
    {notificationsEnabled && <div className="page-account-notifications" ref={wrap}>
      <button type="button" className="page-account-bell" ref={bell} title="Notifications" aria-label={`Open notifications (${unread} unread)`} aria-expanded={onNotifications ? undefined : open} aria-haspopup={onNotifications ? undefined : 'dialog'} onClick={() => onNotifications ? onNotifications() : setOpen(value => !value)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
        {unread > 0 && <span className="page-account-unread" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && !onNotifications && <div className="page-account-popover" role="dialog" aria-label="Notifications">
        <h3>Notifications</h3>
        {loading ? <p>Loading notifications...</p> : items.length ? sortNotifications(items, seenIds).slice(0, 5).map(item => <button type="button" className={`page-account-notification ${seenIds.includes(item.id) ? '' : 'unread'}`} key={item.id} onClick={() => { setOpen(false); onOpenNotification(item); }}>
          <strong>{item.title}</strong><span>{item.body}</span><small>{item.date ? new Date(item.date).toLocaleDateString() : ''}</small>
        </button>) : <p>No notifications yet.</p>}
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
