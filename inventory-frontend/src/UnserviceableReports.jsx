import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_BASE_URL } from './api';
import { buildUnserviceableReport, printUnserviceableReport, reportFormLabel, UNSERVICEABLE_REPORT_CSS } from './unserviceableReport';
import './UnserviceableReports.css';

const url = `${LARAVEL_API_BASE_URL}/unserviceable-reports`;
const localDate = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const fieldLabels = { entity: 'Entity name', fund_cluster: 'Fund cluster', accountable_officer: 'Accountable officer', designation: 'Designation', station: 'Station', approved_by: 'Authorized official', approver_designation: 'Official designation', inspector: 'Inspection officer', witness: 'Witness' };
const moneyFields = { depreciation: 'Accumulated depreciation', impairment: 'Accumulated impairment', appraised_value: 'Appraised value', sale_amount: 'Sale amount' };

export default function UnserviceableReports({ stage }) {
  const [rows, setRows] = useState([]);
  const [history, setHistory] = useState([]);
  const [formType, setFormType] = useState('ppe');
  const [selectedIds, setSelectedIds] = useState([]);
  const [values, setValues] = useState({});
  const [fields, setFields] = useState({ entity: 'Bohol Island State University', fund_cluster: '', accountable_officer: '', designation: '', station: '' });
  const [asAt, setAsAt] = useState(localDate);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [fund, setFund] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        axios.get(url, { withCredentials: true, params: { mode: 'eligible', stage } }),
        axios.get(url, { withCredentials: true }),
      ]);
      if (results[0].status === 'fulfilled') setRows(results[0].value.data.rows);
      else { setRows([]); throw results[0].reason; }
      if (results[1].status === 'fulfilled') setHistory(results[1].value.data.reports);
      else { setHistory([]); throw results[1].reason; }
    } catch (err) { setError(err.response?.data?.message || 'Unable to load reports. Retry.'); }
    finally { setLoading(false); }
  }, [stage]);
  useEffect(() => { void load(); }, [load]);
  const visible = rows.filter(row => row.form_type === formType && (!fund || row.fund_source === fund) && `${row.property_number} ${row.article_name} ${row.description}`.toLowerCase().includes(search.toLowerCase()));
  const chosen = visible.filter(row => selectedIds.includes(row.asset_id));
  const clearSelection = () => { setSelectedIds([]); setPreview(null); };
  const itemValues = row => ({ ...row, ...values[row.asset_id], carrying_amount: values[row.asset_id]?.depreciation != null && values[row.asset_id]?.impairment != null ? Number(row.asset_value) - Number(values[row.asset_id].depreciation) - Number(values[row.asset_id].impairment) : null });
  const draft = () => ({ form_type: formType, stage, as_at: asAt, fields, rows: chosen.map(itemValues) });
  const save = async event => {
    event.preventDefault();
    if (!chosen.length || busy) return;
    setBusy(true); setError('');
    try {
      const { data } = await axios.post(url, { form_type: formType, stage, as_at: asAt, fields, items: chosen.map(row => ({ asset_id: row.asset_id, ...values[row.asset_id] })) }, { withCredentials: true });
      clearSelection();
      setPreview(data);
      await load();
    } catch (err) { setError(err.response?.data?.message || 'Unable to save report.'); }
    finally { setBusy(false); }
  };
  const openReport = async id => {
    setBusy(true); setError('');
    try { setPreview((await axios.get(url, { withCredentials: true, params: { id } })).data); }
    catch (err) { setError(err.response?.data?.message || 'Unable to open report.'); }
    finally { setBusy(false); }
  };
  return <section className="unserviceable-reports" aria-label="Unserviceable property reports">
    <h3>Generate Report</h3>
    <p>Select {stage === 'disposed' ? 'disposed' : 'approved'} assets from physical counts and return inspections across all sessions. Saved reports preserve the details at the time of creation.</p>
    <p>Property type follows the system’s ICS/PAR cost classification. Review the accountable officer, fund cluster, and financial values before saving. Blank financial values stay blank.</p>
    {error && <p role="alert" className="disposal-error">{error} <button type="button" disabled={busy || loading} onClick={load}>Retry</button></p>}
    <div className="disposal-toolbar">
      <label>Report<select value={formType} onChange={e => { setFormType(e.target.value); clearSelection(); }}><option value="ppe">Appendix 74 — PPE</option><option value="semi">Annex A.10 — Semi-expendable</option></select></label>
      <label>Search<input value={search} onChange={e => { setSearch(e.target.value); clearSelection(); }} /></label>
      <label>Fund source<select value={fund} onChange={e => { setFund(e.target.value); clearSelection(); }}><option value="">All funds</option>{[...new Set(rows.map(r => r.fund_source).filter(Boolean))].map(v => <option key={v}>{v}</option>)}</select></label>
      <button type="button" className="btn btn-gray" disabled={busy || loading} onClick={() => { clearSelection(); void load(); }}>Refresh report items</button>
    </div>
    {rows.some(r => r.form_type === 'unknown') && <p role="status">Some assets have no recorded cost. Complete their asset records before including them in a report.</p>}
    <div className="unserviceable-items"><table className="custom-table"><thead><tr><th><input type="checkbox" aria-label="Select all filtered report items" disabled={loading || !visible.length || visible.length > 200} checked={visible.length > 0 && chosen.length === visible.length} onChange={e => setSelectedIds(e.target.checked ? visible.map(r => r.asset_id) : [])} /></th><th>Property number</th><th>Article / Description</th><th>Acquired</th><th>Cost</th><th>Findings</th></tr></thead><tbody>
      {visible.map(row => <tr key={row.asset_id}><td><input type="checkbox" aria-label={`Include ${row.property_number || row.article_name}`} disabled={loading} checked={selectedIds.includes(row.asset_id)} onChange={e => { setPreview(null); setSelectedIds(ids => e.target.checked ? [...ids, row.asset_id] : ids.filter(id => id !== row.asset_id)); }} /></td><td>{row.property_number}</td><td>{row.article_name}<br />{row.description}</td><td>{row.date_acquired}</td><td>{Number(row.asset_value).toLocaleString()}</td><td>{row.inspection_findings || row.remarks}</td></tr>)}
      {!visible.length && <tr><td colSpan="6">{loading ? 'Loading…' : 'No eligible items for this report.'}</td></tr>}
    </tbody></table></div>
    <form onSubmit={save}>
      <fieldset disabled={busy || loading}><legend>{reportFormLabel(formType)} · {chosen.length} selected (maximum 200)</legend>
        <div className="unserviceable-fields"><label>As at<input required type="date" max={localDate()} value={asAt} onChange={e => setAsAt(e.target.value)} /></label>
          {Object.entries(fieldLabels).map(([key, label]) => <label key={key}>{label}{['entity', 'fund_cluster', 'accountable_officer', 'designation', 'station'].includes(key) ? ' *' : ''}<input required={['entity', 'fund_cluster', 'accountable_officer', 'designation', 'station'].includes(key)} maxLength={key === 'fund_cluster' ? 100 : 255} value={fields[key] || ''} onChange={e => setFields(f => ({ ...f, [key]: e.target.value }))} /></label>)}
        </div>
        {chosen.map(row => <details key={row.asset_id}><summary>Financial details: {row.property_number || row.article_name}</summary><div className="unserviceable-fields">
          {Object.entries(moneyFields).filter(([key]) => stage === 'disposed' || key !== 'sale_amount').map(([key, label]) => <label key={key}>{label}<input type="number" min="0" step="0.01" value={values[row.asset_id]?.[key] ?? ''} onChange={e => setValues(v => ({ ...v, [row.asset_id]: { ...v[row.asset_id], [key]: e.target.value === '' ? null : Number(e.target.value) } }))} /></label>)}
          {stage === 'disposed' && <label>OR number<input maxLength={100} value={values[row.asset_id]?.or_number || ''} onChange={e => setValues(v => ({ ...v, [row.asset_id]: { ...v[row.asset_id], or_number: e.target.value } }))} /></label>}
        </div></details>)}
        <div className="unserviceable-actions"><button type="button" className="btn btn-gray" disabled={!chosen.length || chosen.length > 200} onClick={() => setPreview(draft())}>Preview Draft</button><button className="btn btn-green" disabled={!chosen.length || chosen.length > 200}>{busy ? 'Saving…' : 'Save Report'}</button></div>
      </fieldset>
    </form>
    <p>Saving or printing a report does not authorize or complete disposal. Use Review &amp; Finalize in the asset list after actual disposal. Create a completed report from the Disposed tab when the completion details are recorded.</p>
    {preview && <section aria-label="Report preview"><div className="unserviceable-actions"><strong>{preview.report_number || 'Draft preview'}</strong><button type="button" className="btn btn-gray" onClick={() => { try { printUnserviceableReport(preview); } catch (err) { setError(err.message); } }}>Print / Save PDF</button><button type="button" className="btn btn-gray" onClick={() => setPreview(null)}>Close Preview</button></div><iframe title="Unserviceable property report preview" srcDoc={`<!doctype html><html><head><style>${UNSERVICEABLE_REPORT_CSS}</style></head><body>${buildUnserviceableReport(preview)}</body></html>`} /></section>}
    <details><summary>Saved Report History ({history.length})</summary><ul>{history.map(report => <li key={report.id}><button type="button" disabled={busy} onClick={() => openReport(report.id)}>{report.report_number} · {reportFormLabel(report.form_type)} · {report.as_at}</button></li>)}</ul>{!history.length && <p>No saved reports yet.</p>}</details>
  </section>;
}
