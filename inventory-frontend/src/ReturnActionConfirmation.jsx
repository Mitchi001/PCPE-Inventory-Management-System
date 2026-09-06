import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './ReturnActionConfirmation.css';

export default function ReturnActionConfirmation({ log, asset, saving, error, onCancel, onConfirm }) {
  const dialog = useRef(null);
  const submitting = useRef(false);
  const inspection = log.return_workflow_status !== 'for_approval';
  const action = inspection ? 'Send for Inspection' : 'Approve Return';
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element.showModal();
    return () => { element.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  const confirm = async () => {
    if (submitting.current || saving) return;
    submitting.current = true;
    try { await onConfirm(); } finally { submitting.current = false; }
  };
  return createPortal(<dialog ref={dialog} className="return-confirmation" aria-labelledby="return-confirmation-title" aria-describedby="return-confirmation-description" onCancel={event => { event.preventDefault(); if (!saving) onCancel(); }}>
    <header><div className="return-confirmation-icon" aria-hidden="true"><i className={inspection ? 'fas fa-clipboard-check' : 'fas fa-check'} /></div><div><p>Return request #{log.maintenance_log_id}</p><h2 id="return-confirmation-title">{inspection ? 'Send for inspection?' : 'Approve this return?'}</h2></div><button type="button" className="return-confirmation-close" aria-label="Close confirmation" disabled={saving} onClick={onCancel}>&times;</button></header>
    <div className="return-confirmation-body">
      <p id="return-confirmation-description">{inspection ? 'The school inspector will examine this asset and record findings before you decide on the return.' : 'Approve the return based on the inspection findings. Confirm physical receipt when the asset is handed over.'}</p>
      <dl><div><dt>Asset</dt><dd>{log.asset_name || asset.asset_name || 'Unnamed asset'}</dd></div><div><dt>Property number</dt><dd>{log.property_number || asset.property_number || 'Not recorded'}</dd></div><div><dt>End user</dt><dd>{asset.current_holder_name || log.requested_by_name || 'Not recorded'}</dd></div><div><dt>Next stage</dt><dd>{inspection ? 'For Inspection' : 'Awaiting Receipt'}</dd></div></dl>
      <p className="return-confirmation-note"><i className="fas fa-info-circle" aria-hidden="true" /> The asset remains accountable to the end user until physical receipt is confirmed.</p>
      {error && <p className="return-confirmation-error" role="alert">{error}</p>}
    </div>
    <footer><button type="button" className="return-confirmation-cancel" disabled={saving} onClick={onCancel} autoFocus>Go Back</button><button type="button" className="return-confirmation-submit" disabled={saving} onClick={confirm}>{saving ? 'Saving...' : action}</button></footer>
  </dialog>, document.body);
}
