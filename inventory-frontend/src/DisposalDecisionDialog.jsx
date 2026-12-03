import { useId } from 'react';
import AssetPhoto from './AssetPhoto';
import UnserviceableDialog from './UnserviceableDialog';
import { transferPhotoUrl } from './assetTransfer';
import { LARAVEL_API_URLS } from './api';
import { formatInspectorDateTime as formatDateTime } from './inspectorUi';
import { disposalCompletionReadiness } from './disposalWorkflow';

const labels = { pending: 'Awaiting Inspection', inspector_reviewed: 'For Custodian Decision', candidate: 'Approved for Disposal', not_candidate: 'Disposal Rejected', disposed: 'Disposed' };

export function DisposalDecisionConfirmation({ open, title, message, confirmLabel, confirmDisabled, noteLabel, noteValue, onNoteChange, notePlaceholder, noteRequired, children, onConfirm, onClose, busy, returnFocus }) {
  const id = useId();
  if (!open) return null;
  return <UnserviceableDialog title={title} className="disposal-decision-confirmation" busy={busy} returnFocus={returnFocus} onClose={onClose} footer={<>
    <button type="button" className="ua-secondary" disabled={busy} onClick={onClose}>Cancel</button>
    <button type="submit" className="ua-primary" form={id} disabled={confirmDisabled}>{confirmLabel}</button>
  </>}>
    <form id={id} className="ua-form" onSubmit={event => { event.preventDefault(); if (!confirmDisabled && !busy) void onConfirm(); }}>
      <p>{message}</p>{children}
      <label htmlFor={id + '-remarks'}>{noteLabel}<textarea id={id + '-remarks'} required={noteRequired} rows={3} value={noteValue} onChange={event => onNoteChange(event.target.value)} placeholder={notePlaceholder} disabled={busy} /></label>
    </form>
  </UnserviceableDialog>;
}

export default function DisposalDecisionDialog({ record, assetRecord, approval, canDecide, busy, returnFocus, onClose, onApprove, onReject, onComplete, onReport, onRefresh, completionRequirements }) {
  const asset = { ...record, ...assetRecord };
  const status = record.disposal_verification_status;
  const decision = ['inspector_reviewed', 'candidate'].includes(status) && canDecide;
  const ready = !approval.loading && !approval.error && approval.reports.length > 0;
  const reportLinked = Boolean(assetRecord?.report_id || approval.reports.length);
  const title = status === 'inspector_reviewed' ? 'Review Disposal Decision' : status === 'candidate' ? 'Record Disposal' : 'Disposal Record';
  return <UnserviceableDialog className="ua-details-dialog disposal-decision-dialog" title={title} busy={busy} returnFocus={returnFocus} onClose={onClose} footer={<>
    <button type="button" className="ua-secondary" disabled={busy} onClick={onClose}>Close</button>
    {decision && <button type="button" className="ua-secondary" disabled={busy} onClick={onReject}>Reject Disposal</button>}
    {decision && <button type="button" className="ua-primary" disabled={busy || !ready} aria-describedby="disposal-approval-status" onClick={onApprove}>{status === 'candidate' ? 'Update Approved Method' : 'Record Disposal Approval'}</button>}
    {canDecide && status === 'candidate' && <button type="button" className="ua-primary" disabled={busy || !disposalCompletionReadiness(record).can_complete} onClick={onComplete}>Record Completed Disposal</button>}
  </>}>
    <div className="ua-detail-layout">
      <aside className="ua-detail-sidebar" aria-label="Asset information">
        <div className="ua-identity ua-asset-header">
          <div className="ua-asset-photo"><AssetPhoto src={transferPhotoUrl(asset, LARAVEL_API_URLS.unserviceableAssets)} name={(asset.asset_name || 'Asset') + ' ' + (asset.property_number || '')} placeholder="No asset photo available" /></div>
          <div className="ua-asset-summary"><strong>{asset.asset_name || 'Asset'}</strong><span className="ua-asset-property">{asset.property_number || 'Property number not recorded'}</span><span className={'disposal-badge disposal-badge-' + status}>{labels[status] || status}</span></div>
          <dl className="ua-asset-facts">
            <div><dt>Serial number</dt><dd>{asset.serial_number || 'Not recorded'}</dd></div>
            <div><dt>Description</dt><dd>{asset.description || asset.asset_description || 'Not recorded'}</dd></div>
            <div><dt>Fund source</dt><dd>{asset.fund_name ? asset.fund_name + (asset.fund_source ? ' (' + asset.fund_source + ')' : '') : asset.fund_source || 'Not recorded'}</dd></div>
            <div><dt>Assigned office</dt><dd>{asset.office_name || 'Not recorded'}</dd></div>
          </dl>
        </div>
      </aside>
      <div className="ua-detail-main">
        <section className="ua-detail-section disposal-decision-evidence"><h3>Inspection findings and recommendation</h3><dl className="ua-fields">
          <div><dt>Inspected condition</dt><dd>{record.observed_condition_label || record.recorded_condition_label || 'Not recorded'}</dd></div>
          <div><dt>Inspector</dt><dd>{(record.source_type === 'disposal_case' ? record.scanned_by_name : record.condition_verified_by_name) || asset.inspector_name || 'Not recorded'}</dd></div>
          <div><dt>Inspection completed</dt><dd>{record.inspection_date ? formatDateTime(record.inspection_date) : 'Not recorded'}</dd></div>
          <div><dt>Observed location</dt><dd>{record.observed_location || assetRecord?.observed_location || 'Not recorded'}</dd></div>
          <div className="ua-field-wide"><dt>Inspector findings</dt><dd className="ua-prose">{record.condition_verification_remarks || record.inspector_findings || 'No findings recorded'}</dd></div>
          <div className="ua-field-wide"><dt>Reason for disposal</dt><dd className="ua-prose">{record.disposal_reason || 'Not recorded'}</dd></div>
          {record.unserviceable_reason && record.unserviceable_reason !== record.disposal_reason && <div className="ua-field-wide"><dt>Reason for unserviceable condition</dt><dd className="ua-prose">{record.unserviceable_reason}</dd></div>}
          {record.inspection_date && <div className="ua-field-wide"><dt>Inspection checks</dt><dd className="disposal-verification-results">{[['identity_verified', 'Identity'], ['location_verified', 'Location'], ['condition_verified', 'Condition']].map(([key, label]) => <span key={key}>{label}: {record[key] == null ? 'Not recorded' : Number(record[key]) === 1 ? 'Verified' : 'Not verified'}</span>)}</dd></div>}
        </dl></section>
        {decision && <section id="disposal-approval-status" className={'disposal-decision-status ' + (ready ? 'is-ready' : 'is-blocked')} aria-label="Approval requirements" aria-live="polite">
          <strong>{approval.loading ? 'Checking approval requirements...' : approval.error ? 'Approval unavailable: report check failed' : ready ? 'Ready to record disposal approval' : reportLinked ? 'Approval blocked: supporting report not finalized' : 'Approval blocked: finalized supporting report required'}</strong>
          <p>{approval.error || (approval.loading ? 'Checking the supporting report for this asset and inspection.' : ready ? 'A finalized report contains this asset and its inspection. Approval records the method; actual disposal is recorded separately.' : 'Complete the supporting report and finalize its inspection review before recording disposal approval. You can still review the findings or reject disposal.')}</p>
          {ready && <p className="disposal-decision-report">{approval.reports.map(report => report.report_number + ' (v' + report.version + ')').join(', ')}</p>}
          <div className="disposal-decision-links">{onReport && <button type="button" className="ua-secondary" disabled={busy || approval.loading} onClick={onReport}>{reportLinked ? 'View Linked Report' : 'Prepare Supporting Report'}</button>}<button type="button" className="ua-secondary" disabled={busy || approval.loading} onClick={onRefresh}>{approval.error ? 'Retry Report Check' : 'Refresh Requirements'}</button></div>
        </section>}
        {record.disposal_plan && <section className="ua-detail-section"><h3>Approved disposal method</h3><dl className="ua-fields"><div><dt>Method</dt><dd>{record.disposal_plan.method}</dd></div><div><dt>Supporting report</dt><dd>{record.disposal_plan.report_reference || 'Not recorded'}</dd></div>{record.disposal_plan.details && <div className="ua-field-wide"><dt>Method details</dt><dd>{record.disposal_plan.details}</dd></div>}</dl></section>}
        {status === 'candidate' && completionRequirements}
        <details className="ua-history disposal-decision-history"><summary>Custody and record history</summary><dl className="ua-fields">
          <div className="ua-field-wide"><dt>Source</dt><dd>{record.source_label || 'Asset inspection'} · #{record.disposal_case_id || record.inventory_count_id}</dd></div>
          <div><dt>Physically received</dt><dd>{record.received_at ? formatDateTime(record.received_at) : 'No receipt recorded'}</dd></div><div><dt>Storage location</dt><dd>{record.received_location || 'Not recorded'}</dd></div>
          {record.receipt_notes && <div className="ua-field-wide"><dt>Handover notes</dt><dd>{record.receipt_notes}</dd></div>}
          <div><dt>Decision recorded by</dt><dd>{record.disposal_verified_by_name || 'Awaiting decision'}</dd></div><div><dt>Last updated</dt><dd>{formatDateTime(record.updated_at || record.scanned_at)}</dd></div>
          <div className="ua-field-wide"><dt>Decision remarks</dt><dd>{record.validation_remarks || record.disposal_verification_remarks || 'No decision recorded'}</dd></div>
          {status === 'disposed' && <><div><dt>Disposal date</dt><dd>{record.date_disposed || 'Not recorded'}</dd></div><div><dt>Method</dt><dd>{record.mode_of_disposal || 'Not recorded'}</dd></div><div><dt>Reference number</dt><dd>{record.reference_number || 'Not recorded'}</dd></div><div><dt>Finalized by</dt><dd>{record.finalized_by_name || 'Not recorded'}</dd></div><div className="ua-field-wide"><dt>Final remarks</dt><dd>{record.final_remarks || 'Not recorded'}</dd></div></>}
        </dl></details>
        {status === 'not_candidate' && <p className="ua-notice">Disposal was rejected. Follow up the repair assessment before the asset can be issued again.</p>}
        {status === 'disposed' && <p className="ua-notice">Disposal is complete. This record preserves the asset's inspection and disposal history.</p>}
      </div>
    </div>
  </UnserviceableDialog>;
}
