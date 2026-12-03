import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

export default function AdminDialog({ title, children, footer, onClose, busy = false, className = '' }) {
  const dialog = useRef(null);
  const heading = useRef(null);
  const id = useId();
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    heading.current?.focus();
    return () => { element.close(); document.body.style.overflow = overflow; if (trigger?.isConnected) trigger.focus(); };
  }, []);
  useEffect(() => { if (busy) heading.current?.focus(); }, [busy]);
  return createPortal(<dialog ref={dialog} className={`admin-details-dialog ${className}`} aria-labelledby={id}
    onKeyDownCapture={event => { if (busy && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); } }}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); if (!busy) onClose(); }}>
    <div className="modal-header"><h3 id={id} ref={heading} tabIndex={-1}>{title}</h3><button type="button" className="close-btn" aria-label={`Close ${title.toLowerCase()}`} disabled={busy} onClick={onClose}>×</button></div>
    <div className="modal-body">{children}</div>
    <div className="modal-footer">{footer || <button type="button" className="btn btn-gray" disabled={busy} onClick={onClose}>Close</button>}</div>
  </dialog>, document.body);
}
