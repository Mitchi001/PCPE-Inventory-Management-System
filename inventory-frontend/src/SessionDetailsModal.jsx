import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './SessionDetailsModal.css';

export default function SessionDetailsModal({ children, onClose, label = 'Session details', className = '', initialFocusRef }) {
  const dialogRef = useRef(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    dialog.showModal();
    initialFocusRef?.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      previousFocus?.focus();
    };
  }, [initialFocusRef]);
  return createPortal(
    <dialog ref={dialogRef} className={`session-details-modal panel inventory-session-preview-panel ${className}`}
      aria-label={label} onCancel={onClose}
      onClose={event => { if (!event.currentTarget.open) onClose(); }}>
      {children}
    </dialog>, document.body
  );
}
