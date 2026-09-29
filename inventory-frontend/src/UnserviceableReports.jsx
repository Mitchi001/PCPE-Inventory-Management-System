import UnserviceableFormSheet from './UnserviceableFormSheet';
import DisposalBatchFields from './DisposalBatchFields';
import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_BASE_URL } from './api';
import { buildUnserviceableReport, printUnserviceableReport, reportFormLabel, UNSERVICEABLE_REPORT_CSS } from './unserviceableReport';
import './UnserviceableReports.css';

const url = `${LARAVEL_API_BASE_URL}/unserviceable-reports`;
const localDate = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function UnserviceableReports({ stage, fixedFormType }) {
  const [rows, setRows] = useState([]);
  const [history, setHistory] = useState([]);
  const [formType, setFormType] = useState(fixedFormType || 'ppe');
  const [selectedIds, setSelectedIds] = useState([]);
  const [values, setValues] = useState({});
  const [fields, setFields] = useState({ entity: '', fund_cluster: '', accountable_officer: '', designation: '', station: '' });
  const [asAt, setAsAt] = useState(localDate);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [fund, setFund] = useState('');
  const [funds, setFunds] = useState([]);
  const [preparedBy, setPreparedBy] = useState(null);
  const [batchName, setBatchName] = useState('');
  const [batchConfirmed, setBatchConfirmed] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        axios.get(url, { withCredentials: true, params: { mode: 'eligible', stage } }),
        axios.get(url, { withCredentials: true }),
      ]);
      if (results[0].status === 'fulfilled') { setRows(results[0].value.data.rows); setFunds(results[0].value.data.funds || []); setPreparedBy(results[0].value.data.prepared_by || null); const defaults = results[0].value.data.defaults || {}; setFields(f => ({ ...f, entity: f.entity || defaults.entity || '', station: f.station || defaults.station || '' })); }
      else { setRows([]); throw results[0].reason; }
      if (results[1].status === 'fulfilled') setHistory(results[1].value.data.reports);
      else { setHistory([]); throw results[1].reason; }
    } catch (err) { setError(err.response?.data?.message || 'Unable to load reports. Retry.'); }
    finally { setLoading(false); }
  }, [stage]);
  useEffect(() => { void load(); }, [load]);
  const visible = rows.filter(row => row.form_type === formType && fund && row.fund_source === fund && `${row.property_number} ${row.article_name} ${row.description}`.toLowerCase().includes(search.toLowerCase()));
  const chosen = rows.filter(row => selectedIds.includes(row.asset_id));
  const clearSelection = () => { setSelectedIds([]); setPreview(null); setBatchConfirmed(false); };
  const itemValues = row => ({ ...row, ...values[row.asset_id], carrying_amount: (formType === 'semi' || values[row.asset_id]?.depreciation != null) && values[row.asset_id]?.impairment != null ? Number(row.asset_value) - (formType === 'semi' ? 0 : Number(values[row.asset_id].depreciation)) - Number(values[row.asset_id].impairment) : null });
  const draft = () => ({ form_type: formType, stage, as_at: asAt, fields, batch: { name: batchName }, rows: chosen.map(itemValues) });
  const save = async event => {
    event.preventDefault();
    if (!chosen.length || busy || !batchConfirmed || !batchName.trim()) return;
    setBusy(true); setError('');
    try {
      const { data } = await axios.post(url, { form_type: formType, stage, as_at: asAt, fields, batch: { name: batchName, confirmed: batchConfirmed }, items: chosen.map(row => ({ asset_id: row.asset_id, ...values[row.asset_id] })) }, { withCredentials: true });
      clearSelection();
      setPreview(data);
      setBatchName('');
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
    <h3>Prepare Report Form</h3>
    <p>Prepared by: {preparedBy?.name || 'Not recorded'}</p>
    <p>Select {stage === 'disposed' ? 'disposed' : 'inspector-reviewed or approved'} assets from physical counts and return inspections across all sessions. Saved reports preserve the details at the time of creation.</p>
    <p>Property type follows the system’s ICS/PAR cost classification. Review the accountable officer, fund cluster, and financial values before saving. Blank financial values stay blank.</p>
    {error && <p role="alert" className="disposal-error">{error} <button type="button" disabled={busy || loading} onClick={load}>Retry</button></p>}
    <DisposalBatchFields name={batchName} onNameChange={name => { setBatchName(name); setBatchConfirmed(false); }} confirmed={batchConfirmed} onConfirm={setBatchConfirmed} disabled={busy || loading} />
    <details className="paper-item-picker"><summary>Select report type and assets ({chosen.length} selected)</summary>
    <div className="disposal-toolbar">
      <label>Report<select disabled={Boolean(fixedFormType)} value={formType} onChange={e => { setFormType(e.target.value); clearSelection(); }}><option value="ppe">Appendix 74 — PPE</option><option value="semi">Annex A.10 — Semi-expendable</option></select></label>
      <label>Search<input value={search} onChange={e => { setSearch(e.target.value); clearSelection(); }} /></label>
      <label>Fund source<select value={fund} onChange={e => { setFund(e.target.value); setFields(current => ({ ...current, fund_cluster: e.target.value })); clearSelection(); }}><option value="">Select one fund</option>{funds.map(item => <option key={item.fund_code} value={item.fund_code}>{item.fund_code}{item.fund_name ? ` ? ${item.fund_name}` : ''}</option>)}</select></label>
      <button type="button" className="btn btn-gray" disabled={busy || loading} onClick={() => { clearSelection(); void load(); }}>Refresh report items</button>
    </div>
    {rows.some(r => r.form_type === 'unknown') && <p role="status">Some assets have no recorded cost. Complete their asset records before including them in a report.</p>}
    <div className="unserviceable-items"><table className="custom-table"><thead><tr><th><input type="checkbox" aria-label="Select all filtered report items" disabled={loading || !visible.length || visible.length > 200} checked={visible.length > 0 && chosen.length === visible.length} onChange={e => { setBatchConfirmed(false); setSelectedIds(e.target.checked ? visible.map(r => r.asset_id) : []); }} /></th><th>Property number</th><th>Article / Description</th><th>Acquired</th><th>Cost</th><th>Findings</th></tr></thead><tbody>
      {visible.map(row => <tr key={row.asset_id}><td><input type="checkbox" aria-label={`Include ${row.property_number || row.article_name}`} disabled={loading || (chosen.length >= 200 && !selectedIds.includes(row.asset_id))} checked={selectedIds.includes(row.asset_id)} onChange={e => { setPreview(null); setBatchConfirmed(false); setSelectedIds(ids => e.target.checked ? [...ids, row.asset_id] : ids.filter(id => id !== row.asset_id)); }} /></td><td>{row.property_number}</td><td>{row.article_name}<br />{row.description}</td><td>{row.date_acquired}</td><td>{Number(row.asset_value).toLocaleString()}</td><td>{row.inspection_findings || row.remarks}</td></tr>)}
      {!visible.length && <tr><td colSpan="6">{loading ? 'Loading…' : !fund ? 'Select one fund to choose assets for this batch.' : 'No eligible items for this report.'}</td></tr>}
    </tbody></table></div>
    </details>
    <p className="paper-editor-help">Fill in the underlined header and signature fields, then enter financial values directly in the table. Use the asset selector above to add items. Disposal columns are populated from completed disposal records.</p>
    <form onSubmit={save}>
      <fieldset className="paper-editor-fieldset" disabled={busy || loading}>
        <legend className="paper-editor-legend">{reportFormLabel(formType)} - {chosen.length} selected (maximum 200)</legend>
        <UnserviceableFormSheet formType={formType} stage={stage} fields={fields} setFields={next => { setBatchConfirmed(false); setFields(next); }} asAt={asAt} setAsAt={value => { setBatchConfirmed(false); setAsAt(value); }} maxDate={localDate()} rows={chosen.map(itemValues)} setItemValue={(id, key, value) => { setPreview(null); setBatchConfirmed(false); setValues(v => ({ ...v, [id]: { ...v[id], [key]: value } })); }} />
        <div className="unserviceable-actions"><button type="button" className="btn btn-gray" disabled={!chosen.length || chosen.length > 200} onClick={() => setPreview(draft())}>Preview Draft</button><button className="btn btn-green" disabled={!chosen.length || chosen.length > 200 || !batchConfirmed || !batchName.trim()}>{busy ? 'Saving…' : 'Save Batch Report'}</button></div>
      </fieldset>
    </form>
    <p>Saving or printing a report does not authorize or complete disposal. Use Review &amp; Finalize in the asset list after actual disposal. Choose Completed Disposal above after recording completion. OR numbers and sale amounts come from the disposal record.</p>
    {preview && <section aria-label="Report preview"><div className="unserviceable-actions"><strong>{preview.report_number || 'Draft preview'}</strong><button type="button" className="btn btn-gray" onClick={() => { try { printUnserviceableReport(preview); } catch (err) { setError(err.message); } }}>Print / Save PDF</button><button type="button" className="btn btn-gray" onClick={() => setPreview(null)}>Close Preview</button></div><iframe title="Unserviceable property report preview" srcDoc={`<!doctype html><html><head><style>${UNSERVICEABLE_REPORT_CSS}</style></head><body>${buildUnserviceableReport(preview)}</body></html>`} /></section>}
    <details><summary>Saved Report History ({history.length})</summary><ul>{history.map(report => <li key={report.id}><button type="button" disabled={busy} onClick={() => openReport(report.id)}>{report.report_number} · {reportFormLabel(report.form_type)} · {report.as_at}</button></li>)}</ul>{!history.length && <p>No saved reports yet.</p>}</details>
  </section>;
}
