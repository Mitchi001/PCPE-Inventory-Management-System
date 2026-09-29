import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import './ReturnDetailsDialog.css';

export default function ReturnDetailsDialog({ title, subtitle, children, actions, onClose, busy = false }) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (previous?.isConnected && !document.activeElement?.closest('dialog[open]')) previous.focus();
    };
  }, []);

  return createPortal(<dialog ref={dialog} className="return-details-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const buttons = [...event.currentTarget.querySelectorAll('button:not(:disabled)')];
      const first = buttons[0];
      const last = buttons.at(-1);
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }}
    onClick={event => {
      if (event.target !== event.currentTarget || busy) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    }}>
    <header className="return-details-header">
      <div><h2 id={titleId}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
      <button type="button" className="return-details-close" aria-label="Close dialog" disabled={busy} onClick={onClose}>&times;</button>
    </header>
    <div className="return-details-body">{children}</div>
    <footer className="return-details-footer">
      <button type="button" className="return-details-button" disabled={busy} onClick={onClose}>Close</button>
      {actions && <div className="return-details-actions">{actions}</div>}
    </footer>
  </dialog>, document.body);
}
