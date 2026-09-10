import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './HelperInvitations.css';

export default function ScopeQrDialog({ qr, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element.showModal();
    return () => { element.close(); previous?.focus(); };
  }, []);
  return createPortal(<dialog ref={dialog} className="scope-qr-dialog" aria-labelledby="scope-qr-heading" onCancel={onClose}
    onClose={event => {
      // StrictMode cleanup queues a close event before the next setup reopens the dialog.
      if (!event.currentTarget.open) onClose();
    }}>
    <div className="scope-qr-heading"><h3 id="scope-qr-heading">{qr.sessionScope ? 'Session Join QR' : 'Office Join QR'}</h3><button type="button" className="scope-qr-close" aria-label="Close QR dialog" title="Close" onClick={onClose}><span aria-hidden="true">&times;</span></button></div>
    <strong>{qr.officeName}</strong><p>{qr.sessionName}</p>
    <img src={qr.image} alt={`Join QR for ${qr.officeName}`} width="280" height="280" />
    <p>Helpers enter their names in <strong>Join as Helper</strong>, scan this QR, and confirm the scope.</p>
    <p>Access expires {qr.expiresAt || `in ${qr.hours} hours`}. {qr.sessionScope ? 'You can show this QR again from the session card until it expires or is revoked.' : 'Save this QR before closing; it cannot be retrieved later.'}</p>
    <a className="btn btn-blue" href={qr.image} download={`office-scope-${qr.invitation_id}.png`}>Download QR</a>
  </dialog>, document.body);
}
