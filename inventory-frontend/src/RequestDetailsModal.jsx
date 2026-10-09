import { useEffect, useRef } from 'react';
import './RequestDetailsModal.css';
import { getDeclineDetails, visibleRequestRemarks } from './requestDecline';
import { formatRequestDate } from './endUserRequestPresentation';

export default function RequestDetailsModal({ request, statusMessage, saving, message, messageType, onClose, onFollowUp, onRevise, onCancelTransfer }) {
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
          <h3 id="request-details-title">{request.request_title || `${request.request_label} Request`}</h3>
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
          <div><span className="label">Date Submitted</span><p>{formatRequestDate(request.created_at || request.maintenance_date)}</p></div>
        </div>
        <div className="enduser-next-step" role="status"><strong>{['returned', 'resolved', 'completed', 'cancelled', 'declined', 'rejected'].includes(request.status) ? 'Request update' : 'Next action'}</strong><p>{statusMessage}</p></div>
        {['return', 'disposal_evaluation'].includes(request.request_type) && <section className="enduser-return-progress" aria-label="Return progress">
          <h4>Return progress</h4>
          <ol>
            <li><strong>Submitted</strong><span>{formatRequestDate(request.created_at || request.maintenance_date)}</span></li>
            <li><strong>Inspection</strong><span>{request.return_inspected_at ? formatRequestDate(request.return_inspected_at) : request.status === 'inspection' ? 'In progress' : 'Not recorded'}</span></li>
            <li><strong>Return decision</strong><span>{request.return_approved_at ? `Approved · ${formatRequestDate(request.return_approved_at)}` : ['declined', 'cancelled'].includes(request.status) ? request.status_label : 'Awaiting decision'}</span></li>
            <li><strong>{request.return_issuance_closed_at && !request.return_received_at ? 'Return recorded' : 'Physical receipt'}</strong><span>{formatRequestDate(request.return_received_at || request.return_issuance_closed_at)}</span></li>
          </ol>
          <p>{request.return_received_at ? 'Receipt recorded. Accountability for this issuance has ended.' : request.return_issuance_closed_at ? 'The returned issuance confirms accountability has ended. Separate receipt details were not recorded.' : 'Accountability remains active until the Property Custodian records physical receipt.'}</p>
          {request.return_received_at && <p>Received at: {request.received_location || 'Not recorded'}{request.return_rrsp_number ? ` · Receipt ${request.return_rrsp_number}` : ''}</p>}
        </section>}
        {request.return_inspection_id && <section className="enduser-inspection-summary" aria-label="Inspection result">
          <h4>Inspection result</h4>
          <div className="enduser-inspection-fields">
            <div><span className="label">Observed condition at inspection</span><strong>{request.return_observed_condition || 'Not recorded'}</strong></div>
            <div><span className="label">Inspected by</span><strong>{request.return_inspector_name || 'Not recorded'}</strong></div>
            <div><span className="label">Inspection date</span><strong>{formatRequestDate(request.return_inspected_at)}</strong></div>
          </div>
          {(request.return_unserviceable_reason || /unserviceable/i.test(request.return_observed_condition || '')) && <div><span className="label">Reason for unserviceable condition</span><p>{request.return_unserviceable_reason || 'Not recorded'}</p></div>}
          <div><span className="label">Findings</span><p>{request.return_inspection_findings || 'Not recorded'}</p></div>
          {request.return_inspection_remarks && <div><span className="label">Inspector remarks</span><p>{request.return_inspection_remarks}</p></div>}
          <small>This is the inspection result recorded for this request. My Assets shows the current recorded asset condition.</small>
        </section>}
        <div className="enduser-request-detail-box">
          <span className="label">Your Reason / Description</span>
          <p>{request.fault_type || '-'}</p>
          {request.transfer_target && <p>Transfer To: {request.transfer_target}</p>}
        </div>
        {remarks && <div className="enduser-request-detail-box"><span className="label">Remarks / Request History</span><p>{remarks}</p></div>}
        {request.request_type === 'repair' && (request.work_done || request.resulting_condition_label) && <section className="enduser-inspection-summary"><h4>Repair result</h4><p>{request.work_done || 'No work notes recorded.'}</p>{request.resulting_condition_label && <p>Resulting condition: <strong>{request.resulting_condition_label}</strong></p>}</section>}
        {request.request_type === 'repair' && request.status === 'beyond_repair' && (
          <div className="enduser-request-followup-actions">
            <button type="button" className="btn btn-navy" disabled={saving} onClick={() => onFollowUp(request, 'disposal_evaluation')}>Report Unserviceable</button>
            <button type="button" className="btn btn-gray" disabled={saving} onClick={() => onFollowUp(request, 'return')}>Request Return</button>
          </div>
        )}
      </div>
      <div className="modal-footer">{request.transfer_request_id && request.status === 'pending' && onCancelTransfer && <button type="button" className="btn btn-gray" disabled={saving} onClick={() => onCancelTransfer(request)}>Cancel Transfer Request</button>}<button type="button" className="btn btn-gray" disabled={saving} onClick={onClose}>Close</button></div>
    </dialog>
  );
}
