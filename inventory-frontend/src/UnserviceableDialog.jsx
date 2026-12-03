import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import './UnserviceableAssetList.css';

export default function UnserviceableDialog({ title, children, footer, onClose, busy = false, className = '', returnFocus }) {
  const dialog = useRef(null);
  const heading = useRef(null);
  const id = useId();
  useEffect(() => {
    const element = dialog.current;
    const trigger = returnFocus || document.activeElement;
    const overflow = document.body.style.overflow;
    element.showModal(); document.body.style.overflow = 'hidden'; heading.current?.focus();
    return () => { element.close(); document.body.style.overflow = overflow; if (trigger?.isConnected) trigger.focus(); };
  }, [returnFocus]);
  return createPortal(<dialog ref={dialog} className={'unserviceable-asset-dialog ' + className} aria-labelledby={id} onCancel={event => { event.preventDefault(); event.stopPropagation(); if (event.target === event.currentTarget && !busy) onClose(); }}>
    <header><h2 id={id} ref={heading} tabIndex={-1}>{title}</h2><button type="button" aria-label="Close dialog" disabled={busy} onClick={onClose}>&times;</button></header>
    <div className="unserviceable-dialog-body">{children}</div>
    <footer>{footer || <button type="button" className="ua-secondary" disabled={busy} onClick={onClose}>Close</button>}</footer>
  </dialog>, document.body);
}
