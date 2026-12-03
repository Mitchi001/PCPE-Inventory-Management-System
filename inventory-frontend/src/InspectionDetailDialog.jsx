import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { formatInspectorDate, formatInspectorDateTime } from './inspectorUi';
import { inspectionHandoff, inspectionType, latestInspectionResult, returnProgress } from './inspectorPresentation';
import './InspectionDetailDialog.css';

const valueOrUnknown = value => value === null || value === undefined || value === '' ? 'Not recorded' : value;
const money = value => value === null || value === undefined || value === '' || !Number.isFinite(Number(value))
  ? 'Not recorded' : Number(value).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' });
const conditionTone = label => /unserviceable|beyond repair/i.test(label || '') ? 'danger' : /poor|repair/i.test(label || '') ? 'warning' : /new|good|fair|serviceable/i.test(label || '') ? 'success' : 'neutral';
const date = value => value ? formatInspectorDate(value) : 'Not recorded';
const dateTime = value => value ? formatInspectorDateTime(value) : 'Not recorded';
const Fields = ({ rows }) => <dl className="inspection-report-fields">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{valueOrUnknown(value)}</dd></div>)}</dl>;

function Result({ record }) {
  return <article className="inspection-report-result">
    <Fields rows={[
      ['Observed condition', <span key="condition" className={`inspection-report-badge ${conditionTone(record.observed_condition_label)}`}>{valueOrUnknown(record.observed_condition_label)}</span>],
      ['Inspected on', date(record.inspection_date)],
      ['Inspected by', record.inspector_name],
      ['Observed location', record.observed_location],
    ]} />
    {(record.unserviceable_reason || /unserviceable/i.test(record.observed_condition_label || '')) && <div className="inspection-report-prose"><h4>Reason for unserviceable condition</h4><p>{valueOrUnknown(record.unserviceable_reason)}</p></div>}
    <div className="inspection-report-notes">
      <div className="inspection-report-prose"><h4>Findings</h4><p>{valueOrUnknown(record.findings)}</p></div>
      <div className="inspection-report-prose"><h4>Remarks</h4><p>{valueOrUnknown(record.remarks)}</p></div>
    </div>
    <ul className="inspection-report-checks" aria-label="Verification results">{[['Identity', record.identity_verified], ['Location', record.location_verified], ['Condition', record.condition_verified]].map(([label, verified]) => <li key={label} className={Number(verified) === 1 ? 'verified' : ''}>{label}: {Number(verified) === 1 ? 'Verified' : 'Not verified'}</li>)}</ul>
    <details className="inspection-report-baseline"><summary>Recorded values at inspection</summary><Fields rows={[
      ['Recorded condition', record.recorded_condition_label], ['Recorded location', record.recorded_location],
    ]} />{!record.recorded_condition_label && !record.recorded_location && <p className="inspection-report-muted">The condition and location before inspection were not saved with this result. Current asset values are shown separately below.</p>}</details>
  </article>;
}

export default function InspectionDetailDialog({ detail, busy, submitDisabled = false, onClose, canManage, onClarify, returnFocus, children }) {
  const dialog = useRef(null);
  const returnDetails = useRef(null);
  const titleId = useId();
  const assignment = detail.assignment || {};
  const asset = detail.asset || {};
  const closed = ['Completed', 'Cancelled'].includes(assignment.status);
  const records = detail.current_inspections || [];
  const latest = latestInspectionResult(records);
  const previous = records.filter(row => row !== latest);
  const linkedReturn = detail.linked_return;
  const isReturn = inspectionType(assignment) === 'Return';
  const progress = returnProgress(linkedReturn, assignment);
  useEffect(() => {
    const element = dialog.current;
    const previousFocus = returnFocus || document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [returnFocus]);
  const openReturn = () => {
    returnDetails.current.open = true;
    returnDetails.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    returnDetails.current.querySelector('summary').focus({ preventScroll: true });
  };

  return createPortal(<dialog ref={dialog} className="inspection-report-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    onClick={event => {
      if (event.target !== event.currentTarget || busy) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    }}>
    <header className="inspection-report-header">
      <div><p className="inspection-report-eyebrow">{closed ? 'Inspection report' : 'Asset inspection'} · {inspectionType(assignment)}</p><h2 id={titleId}>{asset.asset_name || asset.article_name || 'Unnamed asset'}</h2><p>{asset.property_number || 'Property number not recorded'} · Assignment #{assignment.inspection_assignment_id}</p></div>
      <button type="button" className="inspection-report-close" aria-label="Close inspection" disabled={busy} onClick={onClose} autoFocus><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
    </header>
    <div className="inspection-report-body" aria-busy={busy}>
      {detail.unserviceable_flag && <section className="inspection-report-section"><h3>Reported unserviceable asset</h3><Fields rows={[
        ['Flag number', `#${detail.unserviceable_flag.flag_id}`], ['Observed location', detail.unserviceable_flag.observed_location],
      ]} />{(detail.unserviceable_observations || [detail.unserviceable_flag]).map(flag => <div className="inspection-report-prose" key={flag.flag_id}><h4>Observation · {dateTime(flag.created_at)}</h4><p>{flag.reason}</p></div>)}</section>}
      <section className="inspection-report-section">
        <div className="inspection-report-section-heading"><h3>Inspection result</h3><span className={`inspection-report-badge ${assignment.status === 'Completed' ? 'success' : 'neutral'}`}>Inspection: {assignment.status || 'Not recorded'}</span></div>
        {latest ? <Result record={latest} /> : <><p className="inspection-report-muted">{closed ? 'No saved inspection result is available for this assignment.' : 'No inspection result has been submitted yet.'}</p><Fields rows={[['Assigned inspector', assignment.inspector_name], ['Assigned on', date(assignment.assigned_date)]]} /></>}
        {canManage && assignment.status === 'Completed' && <button type="button" className="btn btn-gray" disabled={busy} onClick={onClarify}>Return for clarification</button>}
        {previous.length > 0 && <details className="inspection-report-older"><summary>Earlier submissions ({previous.length})</summary>{previous.map(row => <div key={row.inspection_id}><h4>Inspection #{row.inspection_id}</h4><Result record={row} /></div>)}</details>}
      </section>

      {isReturn ? <section className="inspection-report-section">
        <div className="inspection-report-section-heading"><h3>Return progress</h3><span className={`inspection-report-badge ${progress.tone}`}>{progress.label}</span></div>
        <p className={`inspection-report-notice ${progress.tone}`}>{progress.message}</p>
        {linkedReturn && <>
          <ol className="inspection-report-milestones" aria-label="Recorded return milestones">
            <li><span>Requested</span><strong>{dateTime(linkedReturn.requested_at)}</strong></li>
            <li><span>Approval recorded</span><strong>{dateTime(linkedReturn.approved_at)}</strong></li>
            <li><span>Physical receipt recorded</span><strong>{dateTime(linkedReturn.received_at)}</strong></li>
          </ol>
          <details ref={returnDetails} className="inspection-report-linked-return"><summary>Linked return request #{linkedReturn.maintenance_log_id}</summary>
            <Fields rows={[
              ['Return reason', linkedReturn.request_reason], ['Custodian notes', linkedReturn.custodian_notes],
              ['Receiving location', linkedReturn.received_location], ['Receipt / accessories', linkedReturn.receipt_notes],
            ]} />
          </details>
        </>}
      </section> : <p className="inspection-report-notice neutral">{closed && assignment.status === 'Completed' && !['Inventory report', 'Maintenance'].includes(inspectionType(assignment)) ? 'Inspection completed. Saved findings are shown above; current asset details are available below.' : inspectionHandoff(assignment)}</p>}

      {assignment.reason_for_inspection && !closed && <div className="inspection-report-prose"><h3>Inspection instructions</h3><p>{assignment.reason_for_inspection}</p></div>}
      {assignment.clarification_reason && <div className="inspection-report-notice warning"><strong>Clarification requested</strong><p>{assignment.clarification_reason}</p></div>}
      {asset.registration_correction_note && <div className="inspection-report-notice warning"><strong>Custodian correction note</strong><p>{asset.registration_correction_note}</p></div>}

      <details className="inspection-report-asset" open={!closed}>
        <summary>Asset details <span>Current asset record</span></summary>
        <p className="inspection-report-muted">These values reflect the current asset record and may differ from the saved inspection findings.</p>
        <Fields rows={[
          ['Property number', asset.property_number], ['Serial number', asset.serial_number],
          ['Classification', asset.classification_name], ['Supplier', assignment.supplier_name || asset.supplier_name],
          ['PO number', assignment.po_number || asset.po_number], ['Amount', money(asset.asset_value)],
          ['Office / department', asset.office_name || asset.department_name], ['Current accountable person', asset.accountable_person],
          ['Current recorded condition', asset.condition_label], ['Current recorded location', asset.current_location],
        ]} />
        <div className="inspection-report-prose"><h4>Description</h4><p>{valueOrUnknown(asset.description)}</p></div>
        {(detail.group_assets || []).length > 1 && <><h4>Delivery assets ({detail.group_assets.length})</h4>{detail.group_assets.map(item => <div className="inspection-report-delivery-item" key={item.asset_id}><strong>{item.asset_name || item.article_name || 'Unnamed asset'}</strong><Fields rows={[['Property number', item.property_number], ['Serial number', item.serial_number], ['Current location', item.current_location]]} /></div>)}</>}
      </details>
      {children}
    </div>
    <footer className="inspection-report-footer">
      {isReturn && linkedReturn && <button type="button" className="btn btn-gray" disabled={busy} onClick={openReturn}>View linked return</button>}
      <div><button type="button" className="btn btn-gray" disabled={busy} onClick={onClose}>Close</button>{!canManage && !closed && <button type="submit" form="inspector-inspection-form" className="btn btn-green" disabled={busy || submitDisabled}>{busy ? 'Submitting...' : 'Submit inspection'}</button>}</div>
    </footer>
  </dialog>, document.body);
}
