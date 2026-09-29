import ReturnDetailsDialog from './ReturnDetailsDialog.jsx';
import { returnStages } from './returnRequestRows.js';
import { disposalStatusLabel, formatReturnDate, inspectionStatusLabel } from './returnDetailPresentation.js';
import useReturnInspection from './useReturnInspection.js';

export default function ReturnRequestDetails({ request, asset, location, stage, saving, error, actionLabel, onClose, onHistory, onInspection, onAdvance, onDecline, onReceipt }) {
  const { data, error: inspectionError, loading, retry } = useReturnInspection(request.return_inspection_assignment_id);
  const group = returnStages.find(item => item.statuses.includes(stage));
  const inspectionStatus = inspectionStatusLabel(request, data?.assignment);
  const records = data?.current_inspections || [];
  const latest = [...records].sort((a, b) => String(b.inspection_date || '').localeCompare(String(a.inspection_date || '')) || Number(b.inspection_id) - Number(a.inspection_id))[0];
  const requester = request.requested_by_name || 'Not recorded';
  const holder = asset.current_holder_name;
  const samePerson = holder && holder.trim().toLowerCase() === requester.trim().toLowerCase();
  const received = Boolean(request.return_received_at);
  const receiptPending = stage === 'awaiting_receipt';

  return <ReturnDetailsDialog title={`Return Request #${request.maintenance_log_id}`} subtitle="Request details and inspection outcome" onClose={onClose} busy={saving}
    actions={<>
      <button type="button" className="return-details-button" onClick={onHistory} disabled={saving}>Request History</button>
      {onDecline && <button type="button" className="return-details-button danger" onClick={onDecline} disabled={saving}>Decline Request</button>}
      {onAdvance && <button type="button" className="return-details-button primary" onClick={onAdvance} disabled={saving}>{saving ? 'Saving…' : actionLabel}</button>}
    </>}>
    <div className="return-details-asset">
      <div><h3>{request.asset_name || asset.asset_name || 'Unnamed asset'}</h3><p>{request.property_number || asset.property_number || `Asset #${request.asset_id}`}</p></div>
      <div className="return-details-status"><span>Return status</span><strong className={`return-detail-badge ${group?.key || ''}`}>{group?.label || stage}</strong></div>
    </div>
    <div className="return-details-columns">
      <section className="return-details-section">
        <h3>Asset &amp; requester</h3>
        <dl className="return-details-fields">
          <div><dt>Requested date</dt><dd>{formatReturnDate(request.created_at)}</dd></div>
          <div><dt>{samePerson ? 'Requested by / Current holder' : 'Requested by'}</dt><dd>{requester}</dd></div>
          {holder && !samePerson && <div><dt>Current holder</dt><dd>{holder}</dd></div>}
          <div><dt>Serial number</dt><dd>{request.serial_number || asset.serial_number || asset.serial_no || 'Not recorded'}</dd></div>
          <div><dt>Location</dt><dd>{location || 'Not recorded'}</dd></div>
          <div className="full"><dt>Return reason</dt><dd className="return-details-prose">{request.fault_type || 'Not recorded'}</dd></div>
        </dl>
      </section>
      <section className="return-details-section">
        <div className="return-details-section-heading"><h3>Inspection</h3>{Number(request.return_inspection_assignment_id) > 0 && <span>#{request.return_inspection_assignment_id}</span>}</div>
        <dl className="return-details-fields">
          <div><dt>Inspection status</dt><dd><span className={`return-detail-badge ${inspectionStatus.toLowerCase() === 'completed' ? 'completed' : 'inspection'}`}>{inspectionStatus}</span></dd></div>
          {(request.return_inspection_completed_at || data?.assignment?.completed_at) && <div><dt>Completed date</dt><dd>{formatReturnDate(data?.assignment?.completed_at || request.return_inspection_completed_at)}</dd></div>}
          {(data?.assignment?.inspector_name || latest?.inspector_name) && <div><dt>Inspector</dt><dd>{latest?.inspector_name || data.assignment.inspector_name}</dd></div>}
          {latest && <div><dt>Observed condition</dt><dd><span className="return-detail-condition">{latest.observed_condition_label || 'Not recorded'}</span></dd></div>}
        </dl>
        {loading && <p className="return-details-muted" role="status">Loading inspection findings…</p>}
        {inspectionError && <div className="return-details-error" role="alert"><p>{inspectionError}</p><button type="button" className="return-details-link" onClick={retry}>Try again</button></div>}
        {latest?.findings && <div className="return-details-findings-summary"><h4>Findings</h4><p>{latest.findings}</p></div>}
        {data && !records.length && <p className="return-details-muted">No inspection report has been submitted yet.</p>}
        {Number(request.return_inspection_assignment_id) > 0 && <button type="button" className="return-details-link" onClick={onInspection} disabled={saving}>View Inspection Findings <span aria-hidden="true">→</span></button>}
      </section>
    </div>
    <section className="return-details-section return-details-receipt">
      {onReceipt && <button type="button" className="return-details-button" onClick={onReceipt}>View RRSP · {request.return_rrsp_number}</button>}
      <div className="return-details-section-heading"><h3>Physical receipt</h3>{request.return_approved_at && <span>Approved {formatReturnDate(request.return_approved_at)}</span>}</div>
      {received ? <dl className="return-details-fields">
        <div><dt>Physically received</dt><dd>{formatReturnDate(request.return_received_at)}</dd></div>
        <div><dt>Receiving location</dt><dd>{request.received_location || 'Not recorded'}</dd></div>
        <div className="full"><dt>Receipt notes</dt><dd className="return-details-prose">{request.receipt_notes || 'None recorded'}</dd></div>
      </dl> : <p className={`return-details-notice ${receiptPending ? 'pending' : ''}`}>
        {receiptPending ? 'Physical receipt pending. Accountability remains with the current holder.' : stage === 'declined' ? 'This request was declined. No physical receipt was recorded.' : ['requested', 'for_approval', 'for_inspection', 'inspection_in_progress', 'needs_clarification', 'scheduled', 'ongoing', 'accepted'].includes(stage) ? 'No physical receipt recorded. Complete inspection and return approval before handover.' : 'No physical receipt recorded for this request.'}
      </p>}
    </section>
    {(request.return_disposal_status || request.work_done || request.remarks) && <section className="return-details-section">
      <h3>Decision &amp; notes</h3><dl className="return-details-fields">
        {request.return_disposal_status && <div className="full"><dt>Disposal status</dt><dd>{disposalStatusLabel(request.return_disposal_status)}</dd></div>}
        {request.work_done && <div className="full"><dt>Custodian action</dt><dd className="return-details-prose">{request.work_done}</dd></div>}
        {request.remarks && <div className="full"><dt>Remarks</dt><dd className="return-details-prose">{request.remarks}</dd></div>}
      </dl>
    </section>}
    {error && <p className="return-details-error" role="alert">{error}</p>}
  </ReturnDetailsDialog>;
}
