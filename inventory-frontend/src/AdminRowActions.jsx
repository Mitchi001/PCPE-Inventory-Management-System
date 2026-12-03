import { useEffect, useId, useRef, useState } from 'react';

export default function AdminRowActions({ user, expanded, canConfigure, onStatus, onReset, onPermissions }) {
  const id = useId();
  const trigger = useRef(null);
  const popover = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const anchor = trigger.current.getBoundingClientRect();
    const close = event => {
      if (popover.current?.contains(event.target)) return;
      const current = trigger.current.getBoundingClientRect();
      if (event.type === 'resize' || Math.abs(current.left - anchor.left) > .5 || Math.abs(current.top - anchor.top) > .5) popover.current?.hidePopover();
    };
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => { window.removeEventListener('resize', close); window.removeEventListener('scroll', close, true); };
  }, [open]);
  const toggle = () => {
    const menu = popover.current;
    if (menu.matches(':popover-open')) { menu.hidePopover(); return; }
    menu.showPopover();
    const anchor = trigger.current.getBoundingClientRect();
    const box = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(anchor.right - box.width, window.innerWidth - box.width - 8))}px`;
    menu.style.top = `${anchor.bottom + box.height + 6 <= window.innerHeight - 8 ? anchor.bottom + 6 : Math.max(8, anchor.top - box.height - 6)}px`;
  };
  const choose = action => { popover.current.hidePopover(); trigger.current.focus(); action(); };
  return <>
    <button ref={trigger} type="button" className="admin-more-actions" aria-expanded={open} aria-controls={id} aria-label={`More actions for ${user.username}`} onClick={toggle}>More actions <span aria-hidden="true">▾</span></button>
    <div ref={popover} id={id} popover="auto" className="admin-action-popover" aria-label={`Actions for ${user.username}`} onToggle={event => setOpen(event.newState === 'open')}>
      <button type="button" onClick={() => choose(onStatus)}>{Number(user.status_id) === 16 ? 'Deactivate' : 'Reactivate'}</button>
      <button type="button" onClick={() => choose(onReset)}>Reset and show temporary password</button>
      <button type="button" disabled={!canConfigure} onClick={() => choose(onPermissions)}>{expanded ? 'Hide permissions' : 'Permissions'}</button>
    </div>
  </>;
}
