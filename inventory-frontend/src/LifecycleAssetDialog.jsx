import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './LifecycleAssetDialog.css';

export default function LifecycleAssetDialog({ children, onClose, returnFocusId }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.getElementById(returnFocusId) || document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [returnFocusId]);

  return createPortal(
    <dialog ref={dialog} id="lifecycle-asset-detail" className="lifecycle-asset-dialog"
      aria-labelledby="lifecycle-asset-title" aria-describedby="lifecycle-asset-subtitle"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="lifecycle-asset-dialog-layout">{children}</div>
    </dialog>, document.body
  );
}
