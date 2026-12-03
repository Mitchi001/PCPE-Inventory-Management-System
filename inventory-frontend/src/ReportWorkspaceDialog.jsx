import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

export default function ReportWorkspaceDialog({ enabled, title, busy, onClose, children, footer, contentKey, headerActions, status, className = '' }) {
  const dialog = useRef(null);
  const focusedContent = useRef(null);
  const titleId = useId();
  useEffect(() => {
    if (!enabled) return undefined;
    const element = dialog.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [enabled]);
  useEffect(() => {
    if (!enabled || !contentKey) { focusedContent.current = null; return; }
    if (busy || focusedContent.current === contentKey) return;
    const body = dialog.current?.querySelector('.report-workspace-dialog-body');
    if (!body) return;
    focusedContent.current = contentKey;
    body.scrollTop = 0;
    body.querySelector('input:not([disabled]):not([readonly]), select:not([disabled])')?.focus({ preventScroll: true });
  }, [enabled, contentKey, busy]);
  if (!enabled) return <>{children}{footer}</>;
  return createPortal(<dialog ref={dialog} className={'report-workspace-dialog ' + className} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <header><div className="report-dialog-title"><h3 id={titleId}>{title}</h3>{status}</div><div className="report-dialog-header-actions">{headerActions}<button type="button" className="btn btn-gray" disabled={busy} onClick={onClose}>Close</button></div></header>
    <div className="report-workspace-dialog-body unserviceable-reports shared-report-workspace" aria-busy={busy}>{children}</div>
    {footer && <footer className="report-workspace-footer">{footer}</footer>}
  </dialog>, document.body);
}
