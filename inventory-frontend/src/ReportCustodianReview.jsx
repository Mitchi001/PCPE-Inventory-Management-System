import { useId } from 'react';
import { reportDate, reportMoney } from './sharedReportPresentation';
import SharedReportAssets from './SharedReportAssets';
import './ReportCustodianReview.css';

export default function ReportCustodianReview({ report, officers, busy, issues, onFieldChange, onAmountChange, onSave, compact = false, savedReport }) {
  const officerList = useId();
  const review = report.custodian_review;
  const amount = (row, key, label) => <input aria-label={`${label} for ${row.property_number || `Asset #${row.asset_id}`}`} type="number" min="0" max={row.asset_value} step="0.01" value={row[key] ?? ''} placeholder="Not recorded" onChange={event => onAmountChange(row.asset_id, key, event.target.value === '' ? null : Number(event.target.value))} />;
  if (compact) return <fieldset className="report-custodian-review report-review-minimal" disabled={busy}>
    <legend>Review assets</legend>
    <div className="unserviceable-fields">
      <label>Accountable officer<input required list={officerList} maxLength={255} value={report.fields.accountable_officer || ''} onChange={event => onFieldChange('accountable_officer', event.target.value)} /><datalist id={officerList}>{officers.map(officer => <option key={officer.user_id} value={officer.name}>{officer.office_name || 'Office not recorded'}</option>)}</datalist></label>
      {report.status === 'inspected' && <label>Accountable officer designation<input required maxLength={255} value={report.fields.designation || ''} onChange={event => onFieldChange('designation', event.target.value)} /><small>Required to lock this report.</small></label>}
    </div>
    <p className="report-review-help">Enter only Accounting-verified amounts. Leave unknown amounts blank.</p>
    <SharedReportAssets report={report} savedReport={savedReport} showDisposal amountEditor={amount} />
    {issues.length > 0 && <div className="report-action-blockers" role="status"><ul>{issues.map(message => <li key={message}>{message}</li>)}</ul></div>}
    {review && <small className="report-review-saved">Review saved {reportDate(review.reviewed_at)} by {report.people?.[review.reviewed_by] || 'Property Custodian'}.</small>}
  </fieldset>;
  return <fieldset className="report-custodian-review" disabled={busy}>
    <legend>Custodian report review</legend>
    <p>Confirm the accountable officer and enter only depreciation and impairment amounts verified by Accounting. Leave an amount blank when it has not been provided. No amount is estimated automatically.</p>
    {review && <p className="report-review-saved" role="status">Last saved by {report.people?.[review.reviewed_by] || 'Property Custodian'} on {reportDate(review.reviewed_at)}.{review.accountable_officer_confirmed && ' Accountable officer confirmed.'}</p>}
    <div className="unserviceable-fields">
      <label>Accountable officer (required)<input required list={officerList} maxLength={255} value={report.fields.accountable_officer || ''} onChange={event => onFieldChange('accountable_officer', event.target.value)} /><datalist id={officerList}>{officers.map(officer => <option key={officer.user_id} value={officer.name}>{officer.office_name || 'Office not recorded'}</option>)}</datalist><small>Confirm the officer responsible for these assets, or correct the suggested name.</small></label>
      <label>Entity<input maxLength={255} value={report.fields.entity || ''} onChange={event => onFieldChange('entity', event.target.value)} /></label>
      <label>Accountable officer designation<input maxLength={255} value={report.fields.designation || ''} onChange={event => onFieldChange('designation', event.target.value)} /><small>Required before locking the reviewed report.</small></label>
      <label>Station<input readOnly value={report.fields.station || 'Not recorded'} /></label>
    </div>
    <div className="report-review-table" role="region" aria-label="Accounting amounts for included assets" tabIndex={0}>
      <table className="custom-table"><thead><tr><th scope="col">Property / Article</th><th scope="col">Acquisition cost</th><th scope="col">Depreciation</th><th scope="col">Impairment</th></tr></thead><tbody>{report.rows.map(row => <tr key={row.asset_id}>
        <td><strong>{row.property_number || `Asset #${row.asset_id}`}</strong><br />{row.article_name}</td><td>{reportMoney(row.asset_value)}</td><td>{report.form_type === 'ppe' ? amount(row, 'depreciation', 'Depreciation') : <span>Not applicable for this form</span>}</td><td>{amount(row, 'impairment', 'Impairment')}</td>
      </tr>)}</tbody></table>
    </div>
    {issues.length > 0 && <div className="report-action-blockers" role="status"><strong>Before saving this review:</strong><ul>{issues.map(message => <li key={message}>{message}</li>)}</ul></div>}
    {onSave && <div className="unserviceable-actions"><button type="button" className="btn btn-outline" disabled={busy || issues.length > 0} onClick={onSave}>Save review</button><small>Saving the review preserves the current report stage. Inspection assignment and locking the report save these review details too.</small></div>}
  </fieldset>;
}
