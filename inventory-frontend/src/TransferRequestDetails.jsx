import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatTransferDate, transferPersonName, transferStatusMeta } from './transferRequests';

export default function TransferRequestDetails({ record, busy, error, onAction, onClose, fallbackFocusRef }) {
  const dialog = useRef(null);
  const title = useRef(null);
  const remarksInput = useRef(null);
  const referenceInput = useRef(null);
  const errorMessage = useRef(null);
  const [remarks, setRemarks] = useState('');
  const [reference, setReference] = useState('');
  const [handover, setHandover] = useState(false);
  const [validation, setValidation] = useState('');
  const active = ['pending', 'approved'].includes(record.status);
  const approved = record.status === 'approved';

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    title.current?.focus();
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus(); else fallbackFocusRef.current?.focus();
    };
  }, [fallbackFocusRef]);

  useEffect(() => { if (error) errorMessage.current?.focus(); }, [error]);

  const submit = async action => {
    if (busy) return;
    setValidation('');
    if (action === 'reject' && !remarks.trim()) {
      setValidation(approved ? 'Enter a reason for withdrawing approval.' : 'Enter a reason for rejecting this request.');
      remarksInput.current?.focus();
      return;
    }
    if (action === 'complete' && !reference.trim()) { setValidation('Enter the new PAR / ICS reference.'); referenceInput.current?.focus(); return; }
    if (action === 'complete' && !handover) { setValidation('Confirm physical handover before completing the transfer.'); return; }
    const saved = await onAction(action, { remarks, reference, handover });
    if (!saved && action === 'complete') setHandover(false);
  };

  return createPortal(<dialog ref={dialog} className="transfer-request-dialog" aria-labelledby="transfer-request-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <header className="transfer-request-dialog-header"><div><p>Transfer request</p><h2 id="transfer-request-title" ref={title} tabIndex={-1}>TR-{record.transfer_request_id}: {record.property_number || `Asset #${record.asset_id}`}</h2></div><button type="button" className="transfer-dialog-close" aria-label="Close transfer request" disabled={busy} onClick={onClose}>&times;</button></header>
    <div className="transfer-request-dialog-body">
      <div className="transfer-detail-status"><span className={`transfer-status status-${record.status}`}>{transferStatusMeta[record.status]?.label || record.status}</span><span>Requested {formatTransferDate(record.created_at)}</span></div>
      <section className="transfer-detail-asset" aria-label="Transfer asset"><h3>{record.asset_name || 'Unnamed asset'}</h3><p>{record.property_number || `Asset #${record.asset_id}`}</p><div className="transfer-detail-people"><div><span>{record.status === 'completed' ? 'Previous holder' : active ? 'Current holder' : 'Requested by'}</span><strong>{transferPersonName(record)}</strong></div><div><span>{record.status === 'completed' ? 'Transferred to' : 'Proposed recipient'}</span><strong>{transferPersonName(record, true)}</strong></div></div></section>
      <section className="transfer-detail-reason"><h3>Reason for transfer</h3><p>{record.reason || 'Not recorded'}</p></section>
      {record.review_remarks && <section className="transfer-detail-reason"><h3>Recorded review remarks</h3><p>{record.review_remarks}</p></section>}
      {(record.reviewed_at || record.completed_at) && <dl className="transfer-detail-dates">{record.reviewed_at && <div><dt>Reviewed</dt><dd>{formatTransferDate(record.reviewed_at)}</dd></div>}{record.completed_at && <div><dt>Completed</dt><dd>{formatTransferDate(record.completed_at)}</dd></div>}</dl>}
      {active && <>
        <p className="transfer-detail-next"><strong>{approved ? 'Next: confirm handover' : 'Next: review this request'}</strong>{approved ? 'Record the new accountability reference and confirm that the asset and required documents have been handed over.' : 'Check the asset, current holder, recipient, and reason. Approval moves this request to Awaiting Handover.'}</p>
        <label className="transfer-detail-field" htmlFor="transfer-review-remarks">{approved ? 'Handover / review remarks' : 'Review remarks'}<textarea id="transfer-review-remarks" ref={remarksInput} rows={3} maxLength={4000} value={remarks} disabled={busy} aria-describedby="transfer-remarks-hint" onChange={event => { setRemarks(event.target.value); setValidation(''); }} /><small id="transfer-remarks-hint">{approved ? 'A reason is required to withdraw approval.' : 'Optional when approving; a reason is required when rejecting.'}</small></label>
        {approved && <>
          <label className="transfer-detail-field" htmlFor="transfer-request-reference">New PAR / ICS reference<input id="transfer-request-reference" ref={referenceInput} value={reference} maxLength={100} disabled={busy} onChange={event => { setReference(event.target.value); setValidation(''); }} /></label>
          <label className="transfer-detail-handover"><input type="checkbox" checked={handover} disabled={busy} onChange={event => setHandover(event.target.checked)} /><span>The asset has been handed over and the required accountability documentation is complete.</span></label>
        </>}
        <p className="transfer-detail-accountability">{approved ? 'Completing this transfer changes accountability to the recipient.' : 'The current holder remains accountable until handover and transfer completion.'}</p>
      </>}
      {(error || validation) && <p className="transfer-detail-error" role="alert" tabIndex={-1} ref={errorMessage}>{validation || error}</p>}
    </div>
    <footer className="transfer-request-dialog-footer">
      <button type="button" className="transfer-secondary" disabled={busy} onClick={onClose}>Close</button>
      {active && <div><button type="button" className="transfer-danger" disabled={busy} onClick={() => submit('reject')}>{approved ? 'Withdraw Approval' : 'Reject Request'}</button><button type="button" className="transfer-primary" disabled={busy || (approved && (!reference.trim() || !handover))} onClick={() => submit(approved ? 'complete' : 'approve')}>{busy ? 'Saving...' : approved ? 'Complete Transfer & View Form' : 'Approve Transfer'}</button></div>}
    </footer>
  </dialog>, document.body);
}
