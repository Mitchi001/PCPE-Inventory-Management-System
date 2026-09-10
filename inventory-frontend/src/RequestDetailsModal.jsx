import { useEffect, useRef } from 'react';
import './RequestDetailsModal.css';
import { getDeclineDetails, visibleRequestRemarks } from './requestDecline';

export default function RequestDetailsModal({ request, statusMessage, saving, message, messageType, onClose, onFollowUp, onRevise }) {
  const decline = getDeclineDetails(request.remarks);
  const remarks = visibleRequestRemarks(request.remarks);
  const dialogRef = useRef(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="enduser-request-details-modal" aria-labelledby="request-details-title"
      onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}
      onClick={event => {
        if (event.target !== event.currentTarget || saving) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }}>
      <div className="modal-header">
        <div>
          <h3 id="request-details-title">{request.request_label} Request</h3>
          <p>{request.asset_label} · {request.property_number}</p>
        </div>
        <button type="button" className="close-btn" aria-label="Close request details" disabled={saving} onClick={onClose} autoFocus>&times;</button>
      </div>
      <div className="modal-body">
        {message && <div role="status" className={`alert-message ${messageType}`}>{message}</div>}
        {request.status === 'declined' && <section className="enduser-request-decline" aria-label="Decline details">
          <h4>Why this request was declined</h4>
          <p>{decline?.reason || 'No decline reason was recorded. Contact the Property Custodian or Head Technician for clarification before resubmitting.'}</p>
          {decline?.by && <p>Declined by {decline.by}</p>}
          {decline?.at && <p>Declined on {new Date(decline.at).toLocaleString()}</p>}
          <p>Review the reason and correct your request. Resubmitting creates a new request for review.</p>
          {onRevise && <button type="button" className="btn btn-navy" disabled={saving} onClick={() => onRevise(request)}>Revise &amp; Resubmit</button>}
        </section>}
        <div className="enduser-request-details-meta">
          <div><span className="label">Status</span><span className={`enduser-request-status ${request.status_tone}`}>{request.status_label}</span></div>
          <div><span className="label">Date Submitted</span><p>{request.created_at || request.maintenance_date ? new Date(request.created_at || request.maintenance_date).toLocaleDateString() : '-'}</p></div>
        </div>
        <div className="enduser-request-detail-box">
          <span className="label">Your Reason / Description</span>
          <p>{request.fault_type || '-'}</p>
          <div className="enduser-request-inline-status"><i className="far fa-clock" aria-hidden="true"></i><span>{statusMessage}</span></div>
          {request.transfer_target && <p>Transfer To: {request.transfer_target}</p>}
        </div>
        {remarks && <div className="enduser-request-detail-box"><span className="label">Remarks / Request History</span><p>{remarks}</p></div>}
        {request.request_type === 'repair' && request.status === 'beyond_repair' && (
          <div className="enduser-request-followup-actions">
            <button type="button" className="btn btn-navy" disabled={saving} onClick={() => onFollowUp(request, 'disposal_evaluation')}>Request Disposal Evaluation</button>
            <button type="button" className="btn btn-gray" disabled={saving} onClick={() => onFollowUp(request, 'return')}>Request Return</button>
          </div>
        )}
      </div>
      <div className="modal-footer"><button type="button" className="btn btn-gray" disabled={saving} onClick={onClose}>Close</button></div>
    </dialog>
  );
}
