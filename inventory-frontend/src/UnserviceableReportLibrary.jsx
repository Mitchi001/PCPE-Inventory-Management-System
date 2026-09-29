import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import SharedUnserviceableReports from './SharedUnserviceableReports';
import { LARAVEL_API_BASE_URL } from './api';
import { buildUnserviceableReport, printUnserviceableReport } from './unserviceableReport';
import './UnserviceableReports.css';

const statuses = { draft: 'Draft', submitted: 'Pending Custodian Review', inspection: 'Inspection Assigned', inspected: 'Ready for review', returned: 'Needs correction', finalized: 'Finalized', completed: 'Completed', closed: 'Closed - No disposal needed' };
const endpoint = source => `${LARAVEL_API_BASE_URL}/${source === 'workflow' ? 'shared-unserviceable-reports' : 'unserviceable-reports'}`;

export default function UnserviceableReportLibrary({ role, initialTarget, onBack }) {
  if (role === 'Clerk Inventory') return <SharedUnserviceableReports role={role} unified />;
  return <SavedReportLibrary role={role} initialTarget={initialTarget} onBack={onBack} />;
}

function SavedReportLibrary({ role, initialTarget, onBack }) {
  const clerk = role === 'Clerk Inventory';
  const [formType, setFormType] = useState(initialTarget?.formType || 'ppe');
  const [reports, setReports] = useState([]);
  const [inventory, setInventory] = useState('');
  const [selectedKey, setSelectedKey] = useState(initialTarget ? `${initialTarget.source}:${initialTarget.id}` : '');
  const [version, setVersion] = useState(initialTarget?.source === 'workflow' && initialTarget.version ? String(initialTarget.version) : '');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [listError, setListError] = useState('');
  const [formError, setFormError] = useState('');
  const [preview, setPreview] = useState(null);
  const [revision, setRevision] = useState(0);
  const load = useCallback(async () => {
    setLoading(true); setListError('');
    const sources = clerk ? ['workflow'] : ['workflow', 'saved'];
    const results = await Promise.allSettled(sources.map(source => axios.get(endpoint(source), { withCredentials: true })));
    const failures = [];
    setReports(results.flatMap((result, index) => {
      if (result.status === 'rejected') { failures.push(result.reason.response?.data?.message || 'Unable to load reports.'); return []; }
      return result.value.data.reports.map(r => ({ ...r, source: sources[index], key: `${sources[index]}:${r.id}` }));
    }));
    setListError(failures.join(' ')); setBusy(false); setLoading(false); setRevision(r => r + 1);
  }, [clerk]);
  // Synchronize the report list with the API when the signed-in role changes.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  const typed = reports.filter(r => r.form_type === formType);
  const inventories = [...new Map(typed.flatMap(r => r.inventory_sessions || []).map(s => [String(s.id), s.name || `Inventory #${s.id}`])).entries()];
  const available = typed.filter(r => !inventory || (r.inventory_sessions || []).some(s => String(s.id) === inventory));
  const selected = selectedKey ? available.find(r => r.key === selectedKey) : available[0];
  const missingSelection = !loading && selectedKey && !selected;
  const source = selected?.source;
  const id = selected?.id;
  const reportStatus = selected?.status;
  const activeKey = selected?.key || '';
  useEffect(() => {
    let cancelled = false;
    if (!id || loading) return undefined;
    // Reset request feedback when fetching a different saved snapshot.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBusy(true); setFormError('');
    axios.get(endpoint(source), { withCredentials: true, params: { id, ...(version ? { version } : {}) } }).then(({ data }) => {
      if (!cancelled) setPreview({ ...data, status: data.status || reportStatus, key: activeKey, selectedVersion: version, revision });
    }).catch(err => { if (!cancelled) { setPreview(null); setFormError(err.response?.data?.message || 'Unable to load the report form.'); } }).finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [id, source, version, revision, reportStatus, activeKey, loading]);
  const current = !loading && preview?.key === activeKey && preview?.selectedVersion === version && preview?.revision === revision ? preview : null;
  const waiting = loading || (Boolean(selected) && !current && !formError) || busy;
  const changeScope = () => { setSelectedKey(''); setVersion(''); setPreview(null); setFormError(''); setBusy(false); };
  const print = () => { if (!current || waiting) return; try { printUnserviceableReport(current); } catch (err) { setFormError(err.message); } };
  const field = (label, value) => <label>{label}<input readOnly value={value || ''} /></label>;
  return <section className="unserviceable-direct-report" aria-label="Unserviceable property reports">
    {onBack && <div className="panel"><button type="button" className="btn btn-outline" onClick={onBack}>Back to Disposal Summary</button></div>}
    <div className="panel unserviceable-report-controls">
      <nav className="unserviceable-tabs" aria-label="Report forms">{[['ppe', 'Appendix 74 - PPE'], ['semi', 'Annex A.10 - Semi-expendable']].map(([key, label]) => <button type="button" key={key} className={formType === key ? 'active' : ''} aria-current={formType === key ? 'page' : undefined} onClick={() => { setFormType(key); setInventory(''); changeScope(); }}>{label}</button>)}</nav>
      <div className="unserviceable-actions"><button className="btn btn-blue" disabled={!current || waiting} onClick={print}>Print / Save PDF</button></div>
    </div>
    <div className="panel shared-report-toolbar unserviceable-report-filters">
      <label>Inventory session<select value={inventory} disabled={loading} onChange={e => { setInventory(e.target.value); changeScope(); }}><option value="">All inventories</option>{inventories.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      <label className="shared-report-search">Report<select value={activeKey} disabled={loading || !available.length} onChange={e => { setSelectedKey(e.target.value); setVersion(''); setPreview(null); setFormError(''); }}>
        {!selected && <option value="">{loading ? 'Loading reports...' : missingSelection ? 'Linked report unavailable' : 'No Record'}</option>}{available.map(r => <option key={r.key} value={r.key}>{r.report_number} - {r.accountable_officer || 'Officer not recorded'} - {r.as_at}</option>)}
      </select></label>
      <label>Version<select value={version} disabled={!current || busy || source !== 'workflow'} onChange={e => setVersion(e.target.value)}><option value="">Current version</option>{(preview?.key === activeKey ? preview.history || [] : []).map(v => <option key={v.version} value={v.version}>Version {v.version} - {v.action}</option>)}</select></label>
      <button className="btn btn-gray" disabled={loading} onClick={load}>Refresh</button>
    </div>
    {(listError || formError) && <p className="disposal-error" role="alert">{listError || formError} <button type="button" onClick={load}>Retry</button></p>}
    {missingSelection && <p className="disposal-error" role="alert">The selected report ({initialTarget?.reportNumber || selectedKey}) is unavailable. Refresh to try again, or choose another report.</p>}
    {current && <>
      <p className="unserviceable-report-status" role="status">{statuses[current.status] || current.status} - {current.report_number}{current.version ? ` - Version ${current.version}` : ''}. Showing saved report details.</p>
      {current.prepared_by?.name && <p>Prepared by: {current.prepared_by.name}</p>}
      <div className="panel unserviceable-fields unserviceable-report-metadata">{field('Agency / Entity', current.fields.entity)}{field('Fund cluster', current.fields.fund_cluster)}{field('Accountable officer', current.fields.accountable_officer)}{field('Designation', current.fields.designation)}{field('Station', current.fields.station)}</div>
      <div className="panel unserviceable-fields unserviceable-report-metadata">{field('Requested by', current.fields.accountable_officer)}{field('Approved by', current.fields.approved_by)}{field('Inspection officer', current.fields.inspector)}{field('Witness', current.fields.witness)}</div>
      <div className="panel unserviceable-inline-report" role="region" aria-label={formType === 'ppe' ? 'Appendix 74 form' : 'Annex A.10 form'} tabIndex={0} dangerouslySetInnerHTML={{ __html: buildUnserviceableReport(current) }} />
    </>}
    {!current && <div className="panel shared-report-empty" role="status"><strong>{waiting ? 'Loading report...' : listError || formError || missingSelection ? 'Report unavailable' : 'No Record'}</strong></div>}
    {clerk && <details className="panel"><summary>Prepare / Continue Inventory Report</summary><SharedUnserviceableReports role={role} /></details>}
  </section>;
}
