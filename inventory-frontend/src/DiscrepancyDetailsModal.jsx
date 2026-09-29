import { useRef, useState } from 'react';
import SessionDetailsModal from './SessionDetailsModal';
import { InventoryStatusBadge } from './inventoryPanels/InventoryPanelShared';
import { getDiscrepancyType } from './inventoryPanels/inventoryRoleData';
import { discrepancyLocation, discrepancyReview, discrepancyValue, formatDiscrepancyTime } from './discrepancyPresentation';
import './DiscrepancyDetailsModal.css';

function Facts({ rows }) {
  return <dl className="finding-facts">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function Comparison({ title, recordedLabel, observedLabel, recorded, observed, description }) {
  return <section className="finding-comparison" aria-label={title}>
    <h3>{title}</h3>
    <div className="finding-comparison-values">
      <div><span>{recordedLabel}</span><strong>{recorded}</strong></div>
      <span className="finding-comparison-arrow" aria-hidden="true">→</span>
      <div><span>{observedLabel}</span><strong>{observed}</strong></div>
    </div>
    {description && <p>{description}</p>}
  </section>;
}

export default function DiscrepancyDetailsModal({ record, severity, onClose }) {
  const [copyStatus, setCopyStatus] = useState('');
  const numberRef = useRef(null);
  const closeRef = useRef(null);
  const review = discrepancyReview(record);
  const location = discrepancyLocation(record);
  const type = getDiscrepancyType(record);
  const propertyNumber = discrepancyValue(record.property_number || record.qr_code_string, '');
  const locationMismatch = record.is_location_match != null && Number(record.is_location_match) === 0;
  const conditionMismatch = record.is_condition_match != null && Number(record.is_condition_match) === 0;
  const showCondition = conditionMismatch || record.recorded_condition_label || record.observed_condition_label;
  const copyNumber = async () => {
    try {
      await navigator.clipboard.writeText(propertyNumber);
      setCopyStatus('Property number copied.');
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(numberRef.current);
      selection?.removeAllRanges();
      selection?.addRange(range);
      setCopyStatus('Copy unavailable. Select and copy the property number.');
    }
  };

  return <SessionDetailsModal label={`Discrepancy details: ${record.asset_name || 'Unregistered asset'}`} className="finding-dialog" initialFocusRef={closeRef} onClose={onClose}>
    <header className="finding-header">
      <div>
        <p className="finding-eyebrow">Discrepancy details</p>
        <h2>{discrepancyValue(record.asset_name, 'Unregistered asset')}</h2>
        <div className="finding-property">
          <span>{record.property_number ? 'Property number' : 'QR code'}</span>
          <code ref={numberRef}>{propertyNumber || 'Not recorded'}</code>
          {propertyNumber && <button type="button" className="finding-copy" onClick={copyNumber} aria-label="Copy property number"><i className="far fa-copy" aria-hidden="true" /> Copy</button>}
        </div>
        <p className="finding-copy-status" role="status">{copyStatus}</p>
      </div>
      <button ref={closeRef} type="button" className="finding-close" onClick={onClose} aria-label="Close discrepancy details">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </header>

    <div className="finding-body">
      <div className="finding-status-row">
        <InventoryStatusBadge label={type} tone={type === 'Location Mismatch' ? 'blue' : type === 'Duplicate Scan' ? 'yellow' : 'red'} />
        <InventoryStatusBadge label={review.label} tone={review.tone} />
        <span className="finding-severity">Severity: {severity}</span>
      </div>
      {type === 'Duplicate Scan' && <p className="finding-notice">This asset was scanned more than once in this inventory. The inspector will review the repeated scan.</p>}
      {type === 'Missing / Unregistered' && <p className="finding-notice">This scan did not match a registered asset. The QR code needs verification.</p>}

      {showCondition && <Comparison title="Condition comparison" recordedLabel="Recorded condition" observedLabel="Observed condition"
        recorded={discrepancyValue(record.recorded_condition_label)} observed={discrepancyValue(record.observed_condition_label)}
        description={conditionMismatch ? 'The observed condition differs from the asset record.' : null} />}
      {locationMismatch && <Comparison title="Location comparison" recordedLabel="Recorded location" observedLabel={location.reportedLabel}
        recorded={location.recorded} observed={location.reported} description="This scan was flagged for a location discrepancy." />}

      <div className="finding-detail-grid">
        <section className="finding-section">
          <h3>Scan details</h3>
          <Facts rows={[
            ['Scanned by', discrepancyValue(record.scanned_by_name)],
            ['Scanned at', formatDiscrepancyTime(record.scanned_at)],
            ['Recorded office', location.office],
            ...(!locationMismatch ? [['Recorded location', location.recorded], [location.reportedLabel, location.reported]] : []),
          ]} />
        </section>
        <section className="finding-section">
          <h3>Review details</h3>
          {review.pending ? <div className="finding-pending"><i className="far fa-clock" aria-hidden="true" /><div><strong>Not reviewed yet</strong><p>Awaiting inspector review.</p></div></div>
            : <><Facts rows={[[ 'Review result', review.label ], ['Reviewed by', review.reviewer]]} /><div className="finding-notes"><h4>Review remarks</h4><p>{review.remarks}</p></div></>}
          <p className="finding-review-hint">Review decisions are handled by the authorized inspector.</p>
        </section>
      </div>
      <section className="finding-notes"><h3>Scanner remarks</h3><p>{discrepancyValue(record.remarks, 'No remarks recorded.')}</p></section>
    </div>
    <footer className="finding-footer">
      <span>Last updated: {formatDiscrepancyTime(record.updated_at)}</span>
      <button type="button" className="finding-done" onClick={onClose}>Close</button>
    </footer>
  </SessionDetailsModal>;
}
