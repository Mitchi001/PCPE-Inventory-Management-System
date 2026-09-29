import { useId, useState } from 'react';
import { reportMoney } from './sharedReportPresentation';
import './ReportPreparation.css';

const condition = id => Number(id) >= 5 ? 'Unserviceable' : 'Poor / Needs repair';

export default function ReportPreparation({ report, setReport, eligible, funds, officers, busy, preparedBy, confirmed, setConfirmed, issues, today, onRefresh }) {
  const [search, setSearch] = useState('');
  const automatic = Boolean(report.automatic_group);
  const officerList = useId();
  const change = update => { setConfirmed(false); setReport(current => update(current)); };
  const field = (key, value) => change(current => ({ ...current, fields: { ...current.fields, [key]: value } }));
  const fund = report.fields.fund_cluster;
  const candidates = automatic ? report.rows : eligible.filter(row => row.form_type === report.form_type && row.fund_source === fund);
  const visible = candidates.filter(row => [row.property_number, row.article_name, row.description, row.inventory_session_name].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const additions = visible.filter(row => !report.rows.some(selected => selected.asset_id === row.asset_id));
  const toggle = row => change(current => ({ ...current, rows: current.rows.some(item => item.asset_id === row.asset_id) ? current.rows.filter(item => item.asset_id !== row.asset_id) : current.rows.length < 200 ? [...current.rows, row] : current.rows }));
  const hint = (key, id) => issues[key] && <small id={id} className="preparation-hint">{issues[key]}</small>;
  const amount = (row, key) => <input aria-label={`${key} ${row.property_number}`} type="number" min="0" max={row.asset_value} step="0.01" value={row[key] ?? ''} onChange={e => { const value = e.target.value === '' ? null : Number(e.target.value); change(current => ({ ...current, rows: current.rows.map(item => item.asset_id === row.asset_id ? { ...item, [key]: value } : item) })); }} />;
  return <div className="report-preparation">
    <fieldset disabled={busy}><legend>1. Report details</legend>
      <dl className="preparation-meta"><div><dt>Prepared by</dt><dd>{report.prepared_by?.name || preparedBy?.name || 'Not recorded'}</dd></div><div><dt>Station</dt><dd>{report.fields.station || 'Not recorded'}</dd></div></dl>
      <div className="unserviceable-fields">
        <label className="preparation-wide">Disposal batch name<input aria-label="Disposal batch name" aria-describedby="batch-hint" maxLength={160} value={report.batch?.name || ''} placeholder="e.g. September 2026 equipment disposal" onChange={e => { const name = e.target.value; change(current => ({ ...current, batch: { ...current.batch, name } })); }} />{hint('batch', 'batch-hint')}</label>
        <label>Form<select value={report.form_type} disabled={automatic || report.rows.length > 0} onChange={e => { const form = e.target.value; change(current => ({ ...current, form_type: form })); }}><option value="ppe">Appendix 74 — PPE</option><option value="semi">Annex A.10 — Semi-expendable</option></select></label>
        <label>As at<input type="date" max={today} value={report.as_at} aria-describedby="date-hint" onChange={e => { const date = e.target.value; change(current => ({ ...current, as_at: date })); }} />{hint('date', 'date-hint')}</label>
        <label>Accountable officer<input list={officerList} aria-describedby="officer-hint officer-help" maxLength={255} value={report.fields.accountable_officer || ''} placeholder="Search a name or enter manually" onChange={e => field('accountable_officer', e.target.value)} /><datalist id={officerList}>{officers.map(officer => <option key={officer.user_id} value={officer.name}>{officer.office_name || 'Office not recorded'}</option>)}</datalist><small id="officer-help">Choose a registered person, or type the full name of an officer without an account.</small>{hint('officer', 'officer-hint')}</label>
        <label>Batch fund<select value={fund} disabled={automatic || report.rows.length > 0} aria-describedby="fund-hint" onChange={e => field('fund_cluster', e.target.value)}><option value="">Select one fund</option>{fund && !funds.some(item => item.fund_code === fund) && <option value={fund} disabled>{fund} (not registered)</option>}{funds.map(item => <option key={item.fund_code} value={item.fund_code}>{item.fund_code} — {item.fund_name}</option>)}</select>{hint('fund', 'fund-hint')}</label>
      </div>
      {automatic ? <p>Inventory activity: {report.automatic_group.inventory_session_name}. Recorded holder: {report.automatic_group.recorded_holder || 'Not recorded'}. All matching assets are included; confirm the accountable officer responsible for this list.</p> : report.rows.length > 0 && <small>Remove selected assets before changing the form or fund.</small>}
      <details><summary>Report guidelines</summary><p>Use one report for the same activity, accountable officer, station, and fund. Each automatic list includes up to 200 assets. Different disposal methods may appear on separate rows.</p><p>Eligibility uses the latest physical verification for each inventory session, or its scan observation when no verification is recorded. PPE and semi-expendable assets use separate forms based on their acquisition cost.</p></details>
    </fieldset>
    <fieldset disabled={busy}><legend>{automatic ? '2. Unserviceable asset list' : '2. Select assets'}</legend>
      <div className="preparation-picker-tools"><label>Search eligible assets<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Property number, article, or inventory session" /></label>{automatic ? <button type="button" className="btn btn-outline" onClick={onRefresh}>Refresh automatic list</button> : <button type="button" className="btn btn-outline" disabled={!additions.length || report.rows.length + additions.length > 200} onClick={() => change(current => ({ ...current, rows: [...current.rows, ...additions] }))}>Add all matching assets ({additions.length})</button>}</div>
      <div className="preparation-picker" tabIndex={0} role="region" aria-label="Eligible assets"><table className="custom-table"><thead><tr>{!automatic && <th>Select</th>}<th>Property / Article</th><th>Inventory session</th><th>Condition</th></tr></thead><tbody>{visible.map(row => {
        const selected = report.rows.some(item => item.asset_id === row.asset_id);
        return <tr key={row.asset_id}>{!automatic && <td><input type="checkbox" aria-label={`Select ${row.property_number}`} checked={selected} disabled={!selected && report.rows.length >= 200} onChange={() => toggle(row)} /></td>}<td><strong>{row.property_number}</strong><br />{row.article_name}<br /><small>{row.description}</small></td><td>{row.inventory_session_name || 'Not recorded'}</td><td>{automatic ? 'Reported ' : ''}{condition(row.clerk_condition_id)}</td></tr>;
      })}{!visible.length && <tr><td colSpan={4}>{!fund ? 'Select a batch fund to see eligible assets.' : 'No eligible assets match this form, fund, and search.'}</td></tr>}</tbody></table></div>
      {automatic && <p>Search only filters the displayed list. Every included asset remains in the report. Correct mistaken observations in the inventory records, then refresh this list.</p>}
      {hint('assets', 'assets-hint')}
    </fieldset>
    <fieldset disabled={busy}><legend>3. Review and submit</legend>
      <p className="preparation-summary" role="status"><strong>{report.rows.length} assets {automatic ? 'included automatically' : 'selected'}</strong> · {fund || 'No fund selected'} · Total acquisition cost <strong>{reportMoney(report.rows.reduce((total, row) => total + Number(row.asset_value || 0) * Number(row.quantity || 1), 0))}</strong></p>
      {!!report.rows.length && <div className="unserviceable-items"><table className="custom-table"><thead><tr><th>Property / Article</th><th>Acquired / Cost</th><th>Observation</th>{report.form_type === 'ppe' && <th>Depreciation</th>}<th>Impairment</th>{!automatic && <th>Action</th>}</tr></thead><tbody>{report.rows.map(row => <tr key={row.asset_id}><td>{row.property_number}<br />{row.article_name}</td><td>{row.date_acquired}<br />{reportMoney(row.asset_value)}</td><td>{condition(row.clerk_condition_id)}<br />{row.remarks}</td>{report.form_type === 'ppe' && <td>{amount(row, 'depreciation')}</td>}<td>{amount(row, 'impairment')}</td>{!automatic && <td><button type="button" className="btn btn-outline" onClick={() => toggle(row)}>Remove</button></td>}</tr>)}</tbody></table></div>}
      {hint('amounts', 'amounts-hint')}
      <label className="disposal-batch-confirm"><input type="checkbox" checked={confirmed} disabled={!report.rows.length} onChange={e => setConfirmed(e.target.checked)} />I confirm that these assets belong to the same batch and are covered by the accountable officer, station, inspection activity, and signatories on this report.</label>
      {hint('confirmation', 'confirmation-hint')}
    </fieldset>
  </div>;
}
