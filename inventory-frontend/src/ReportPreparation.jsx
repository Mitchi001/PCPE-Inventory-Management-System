import { useId, useState } from 'react';
import { reportDate, reportGroupLabel, reportMoney, summarizeSharedReport } from './sharedReportPresentation';
import { automaticOfficerSuggestion } from './reportReview';
import { reportObservationEvidence } from './reportWorkflowPresentation';
import './ReportPreparation.css';

const condition = id => Number(id) >= 5 ? 'Unserviceable' : Number(id) === 4 ? 'Poor / Needs repair' : 'Not recorded';

export default function ReportPreparation({ report, setReport, eligible, funds, officers, busy, preparedBy, confirmed, setConfirmed, issues, today, onRefresh, completedDisposal = false }) {
  const [search, setSearch] = useState('');
  const formId = useId();
  const automatic = Boolean(report.automatic_group);
  const separated = Boolean(report.outcome_separation);
  const fixedMembership = automatic || separated;
  const suggestedOfficer = automaticOfficerSuggestion(report.automatic_group);
  const officerConfirmed = Boolean(report.custodian_review?.accountable_officer_confirmed);
  const change = update => { setConfirmed(false); setReport(current => update(current)); };
  const field = (key, value) => change(current => ({ ...current, fields: { ...current.fields, [key]: value } }));
  const fund = report.fields.fund_cluster;
  const selectedIds = new Set(report.rows.map(row => Number(row.asset_id)));
  const candidates = fixedMembership ? report.rows : [...report.rows, ...eligible.filter(row => row.form_type === report.form_type && row.fund_source === fund && !selectedIds.has(Number(row.asset_id)))];
  const visible = candidates.filter(row => [row.property_number, row.article_name, row.description, row.remarks, row.inventory_session_name].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const additions = visible.filter(row => !selectedIds.has(Number(row.asset_id)));
  const summary = summarizeSharedReport(report.rows);
  const toggle = row => {
    if (fixedMembership) return;
    change(current => ({ ...current, rows: current.rows.some(item => Number(item.asset_id) === Number(row.asset_id)) ? current.rows.filter(item => Number(item.asset_id) !== Number(row.asset_id)) : current.rows.length < 200 ? [...current.rows, row] : current.rows }));
  };
  const hintId = key => `${formId}-${key}-hint`;
  const hint = key => issues[key] && <small id={hintId(key)} className="preparation-hint">{issues[key]}</small>;
  const officerHelpId = `${formId}-officer-help`;
  const officerListId = `${formId}-officers`;
  const assetsHelpId = `${formId}-assets-help`;
  return <div className="report-preparation compact-report-preparation">
    <fieldset disabled={busy}><legend>Report details</legend>
      <dl className="preparation-meta"><div><dt>Prepared by</dt><dd>{report.prepared_by?.name || preparedBy?.name || 'Not recorded'}</dd></div><div><dt>Station</dt><dd>{report.fields.station || 'Not recorded'}</dd></div>{automatic && <div><dt>Source activity</dt><dd>{reportGroupLabel(report.automatic_group)}</dd></div>}</dl>
      <div className="unserviceable-fields">
        <label className="preparation-wide">Disposal batch name<input required aria-describedby={issues.batch ? hintId('batch') : undefined} maxLength={160} value={report.batch?.name || ''} placeholder="e.g. October 2026 equipment disposal" onChange={event => { const name = event.target.value; change(current => ({ ...current, batch: { ...current.batch, name } })); }} />{hint('batch')}</label>
        <label>Form<select value={report.form_type} disabled={fixedMembership || report.rows.length > 0} onChange={event => { const form = event.target.value; change(current => ({ ...current, form_type: form })); }}><option value="ppe">Appendix 74 — PPE</option><option value="semi">Annex A.10 — Semi-expendable</option></select></label>
        <label>As at<input required type="date" max={today} value={report.as_at} aria-describedby={issues.date ? hintId('date') : undefined} onChange={event => { const date = event.target.value; change(current => ({ ...current, as_at: date })); }} />{hint('date')}</label>
        <label>Batch fund<select required value={fund} disabled={fixedMembership || report.rows.length > 0} aria-describedby={issues.fund ? hintId('fund') : undefined} onChange={event => field('fund_cluster', event.target.value)}><option value="">Select one fund</option>{fund && !funds.some(item => item.fund_code === fund) && <option value={fund} disabled>{fund} (not registered)</option>}{funds.map(item => <option key={item.fund_code} value={item.fund_code}>{item.fund_code} — {item.fund_name}</option>)}</select>{hint('fund')}</label>
        <label>Accountable officer<input required readOnly={officerConfirmed} list={officerListId} aria-describedby={`${officerHelpId}${issues.officer ? ` ${hintId('officer')}` : ''}`} maxLength={255} value={report.fields.accountable_officer || ''} placeholder="Search a name or enter manually" onChange={event => field('accountable_officer', event.target.value)} /><datalist id={officerListId}>{officers.map(officer => <option key={officer.user_id} value={officer.name}>{officer.office_name || 'Office not recorded'}</option>)}</datalist>{hint('officer')}</label>
      </div>
      <p id={officerHelpId} className="preparation-help">{officerConfirmed ? 'The Property Custodian confirmed the accountable officer. Ask the custodian to correct the name if needed.' : suggestedOfficer ? `Suggested from active issuance: ${suggestedOfficer}. Confirm or correct the officer responsible for this report.` : 'Choose the responsible officer, or enter the full name manually. No single officer can be suggested from active issuance records.'}</p>
      {!fixedMembership && report.rows.length > 0 && <small>Clear the selected assets before changing the form or fund.</small>}
    </fieldset>
    <fieldset disabled={busy}><legend>{separated ? 'Retained disposal assets' : fixedMembership ? 'Reported Poor / Unserviceable assets' : 'Select report assets'}</legend>
      <div className="preparation-picker-tools"><label>Search assets<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Property number, asset, description, or findings" aria-describedby={assetsHelpId} /></label>{fixedMembership && onRefresh ? <button type="button" className="btn btn-outline" onClick={onRefresh}>{separated ? 'Refresh retained observations' : 'Refresh automatic list'}</button> : !fixedMembership && <button type="button" className="btn btn-outline" disabled={!additions.length || report.rows.length + additions.length > 200} onClick={() => change(current => ({ ...current, rows: [...current.rows, ...additions] }))}>Select all matching assets ({additions.length})</button>}</div>
      <p id={assetsHelpId} className="preparation-help">{separated ? 'Search filters the display only. This retained subset stays fixed; refresh updates its observations without adding excluded or newly eligible assets.' : fixedMembership ? 'Every included asset stays in this report. Search filters the display only. Correct mistaken source findings, then refresh the list.' : 'Select assets using the checkboxes. Search filters the display and keeps your selected assets. Maximum 200 assets per report.'}</p>
      <div className="preparation-picker preparation-asset-table" tabIndex={0} role="region" aria-label={fixedMembership ? 'Assets included in this report' : 'Select assets for this report'}>
        <table className="custom-table"><thead><tr>{!fixedMembership && <th scope="col">Select</th>}<th scope="col">Property number</th><th scope="col">Asset / Description</th><th scope="col">Acquired / Cost</th><th scope="col">Reported condition</th><th scope="col">Findings</th>{completedDisposal && <th scope="col">Recorded disposal</th>}</tr></thead><tbody>{visible.map(row => {
          const selected = selectedIds.has(Number(row.asset_id));
          const observation = reportObservationEvidence(row);
          return <tr key={row.asset_id}>{!fixedMembership && <td><input type="checkbox" aria-label={`Include ${row.property_number || `Asset #${row.asset_id}`} in report`} checked={selected} disabled={!selected && report.rows.length >= 200} onChange={() => toggle(row)} /></td>}<td><strong>{row.property_number || 'Not recorded'}</strong></td><td>{row.article_name || 'Not recorded'}{row.description && <small>{row.description}</small>}</td><td>{reportDate(row.date_acquired)}<small>{reportMoney(row.asset_value)}</small></td><td>{condition(row.clerk_condition_id)}<small>{observation.evidence}</small></td><td>{row.remarks || 'No findings recorded'}</td>{completedDisposal && <td><strong>{row.mode_of_disposal || 'Method not recorded'}</strong><small>{reportDate(row.date_disposed)}</small><small>Reference: {row.reference_number || 'Not recorded'}</small><small>OR: {row.or_number || 'Not recorded'}</small><small>Sale amount: {reportMoney(row.sale_amount)}</small></td>}</tr>;
        })}{!visible.length && <tr><td colSpan={(fixedMembership ? 5 : 6) + (completedDisposal ? 1 : 0)} className="preparation-table-empty">{search.trim() && candidates.length ? 'No assets match this search. Your report selection is unchanged.' : !fund && !fixedMembership ? 'Select a batch fund to see eligible assets.' : fixedMembership ? 'No assets are included in this report.' : 'No eligible assets are available for this form and fund.'}</td></tr>}</tbody></table>
      </div>
      {hint('assets')}
      <div className="preparation-review-summary"><p className="preparation-summary" role="status"><strong>{summary.assets} assets {separated ? 'retained for disposal review' : fixedMembership ? 'included automatically' : 'selected'}</strong><span>{fund || 'No fund selected'} · Total acquisition cost <strong>{reportMoney(summary.acquisition)}</strong></span>{search.trim() && <span>Showing {visible.length} of {candidates.length} listed assets.</span>}</p>
        <label className="disposal-batch-confirm"><input type="checkbox" checked={confirmed} disabled={!report.rows.length} aria-describedby={issues.confirmation ? hintId('confirmation') : undefined} onChange={event => setConfirmed(event.target.checked)} />I confirm that these assets belong to this batch and are covered by the accountable officer, station, and source activity on this report.</label>{hint('confirmation')}
      </div>
      <p className="preparation-help">{completedDisposal ? 'This report preserves the recorded inspection and completed disposal. Enter only financial amounts verified by Accounting; missing amounts stay blank.' : 'The inspector confirms the reported condition. The Property Custodian enters Accounting amounts and handles disposal approval and completion.'}</p>
      {hint('amounts')}
    </fieldset>
  </div>;
}
