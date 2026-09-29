import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import useSavedReportField from './useSavedReportField';
import { buildRpcspHtml, rpcspAccountability, RPCSP_ENTITY, RPCSP_STYLES, RPCSP_TITLE } from './rpcspReport.js';

export default function RpcspReport({ userInfo, exportTarget }) {
  const [filters, setFilters] = useState({ search: '', classification_id: '', fund_source: '', session_id: '', year: String(new Date().getFullYear()) });
  const [refresh, setRefresh] = useState(0);
  const [fields, setFields] = useSavedReportField(`rpcsp:${userInfo?.user_id || 'custodian'}`, {
    accountablePerson: '', designation: 'Campus Director', assumedOn: '', certifiedBy: '', approvedBy: '', verifiedBy: '',
  });
  const [result, setResult] = useState({ rows: [], classifications: [], fund_sources: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      axios.get(LARAVEL_API_URLS.reports, { withCredentials: true, signal: controller.signal, params: { mode: 'physical_count_rpcsp', ...filters } })
        .then(response => { if (!controller.signal.aborted) { setResult(response.data); setError(''); } })
        .catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || 'Unable to load RPCSP report.'); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 200);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [filters, refresh]);
  const updateFilter = (key, value) => { setLoading(true); setFilters(current => ({ ...current, ...(key === 'year' ? { session_id: '' } : {}), [key]: value })); };
  const year = result.meta?.year || filters.year;
  const title = result.classifications?.find(row => String(row.classification_id) === filters.classification_id)?.classification_name || 'SEMI-EXPENDABLE PROPERTY';
  const html = buildRpcspHtml({ rows: result.rows || [], fields, year, title, fundCluster: filters.fund_source, draft: true });
  const disabled = loading || Boolean(error) || exporting || !result.meta?.can_finalize;
  const finalReport = async () => (await axios.post(LARAVEL_API_URLS.reports, { mode: 'physical_count_rpcsp', ...filters, presentation: { ...fields, title } }, { withCredentials: true })).data;
  const print = async () => {
    setExportError('');
    const popup = window.open('', '_blank', 'width=1200,height=800');
    if (!popup) { setExportError('Allow pop-ups to print RPCSP.'); return; }
    setExporting(true);
    try {
    const report = await finalReport();
    const finalHtml = buildRpcspHtml({ rows: report.rows, fields, year, title: `${title} ? ${report.meta.version_label}`, fundCluster: filters.fund_source });
    popup.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8" /><title>RPCSP - Annex A.8</title><style>${RPCSP_STYLES}</style></head><body>${finalHtml}</body></html>`);
    popup.document.close();
    popup.focus();
    window.setTimeout(() => popup.print(), 250);
    } catch (err) { popup.close(); setExportError(err.response?.data?.message || 'Unable to verify this report for printing.'); }
    finally { setExporting(false); }
  };
  const downloadPdf = async () => {
    setExporting(true); setExportError('');
    try {
      const report = await finalReport();
      const { buildReportPdf } = await import('./reportPdf');
      const pdf = buildReportPdf({ semiExpendable: true, versionLabel: report.meta.version_label, rows: report.rows, title, year, asAt: `December 31, ${year}`, fundCluster: filters.fund_source, ...fields, accountabilityDetails: rpcspAccountability(fields) });
      pdf.save(`rpcsp-annex-a8-${year}.pdf`);
    } catch (err) { setExportError(err.response?.data?.message || 'Unable to create the PDF. Please try again.'); }
    finally { setExporting(false); }
  };
  return <>
    {exportTarget && createPortal(<>
      <button className="btn btn-blue" disabled={disabled} onClick={downloadPdf}><i className="fas fa-file-pdf"></i> {exporting ? 'Creating PDF...' : 'Download PDF'}</button>
      <button className="btn btn-outline" disabled={disabled} onClick={print}><i className="fas fa-print"></i> Print</button>
    </>, exportTarget)}
    <div className="panel report-doc-filter-panel">
      <div className="search-input-icon report-doc-search">
        <i className="fas fa-search"></i>
        <input aria-label="Search RPCSP" type="text" placeholder="Search article, description, or property no..." value={filters.search} onChange={e => updateFilter('search', e.target.value)} />
      </div>
      <select className="filter-select" aria-label="RPCSP classification" value={filters.classification_id} onChange={e => updateFilter('classification_id', e.target.value)}><option value="">All Classifications</option>{result.classifications?.map(row => <option key={row.classification_id} value={row.classification_id}>{row.classification_name}</option>)}</select>
      <select className="filter-select" aria-label="RPCSP fund cluster" value={filters.fund_source} onChange={e => updateFilter('fund_source', e.target.value)}><option value="">All Fund Clusters</option>{result.fund_sources?.map(fund => <option key={fund}>{fund}</option>)}</select>
      <input className="filter-select report-year-input" aria-label="RPCSP year" type="number" min="2000" max="2100" value={filters.year} onChange={e => updateFilter('year', e.target.value)} />
      <select className="filter-select" aria-label="RPCSP inventory session" value={filters.session_id || ''} onChange={e => updateFilter('session_id', e.target.value)}><option value="">Annual inventory (automatic)</option>{result.meta?.sessions?.map(session => <option key={session.inventory_count_session_id} value={session.inventory_count_session_id}>{session.session_name}</option>)}</select>
      <button className="btn btn-outline" onClick={() => { setLoading(true); setRefresh(value => value + 1); }}>Refresh verification</button>
      <button className="btn-reset-light" onClick={() => { setLoading(true); setFilters({ search: '', classification_id: '', fund_source: '', year: String(new Date().getFullYear()) }); }}><i className="fas fa-sync-alt"></i> Reset</button>
    </div>
    <div className="panel report-doc-filter-panel report-accountability-panel" aria-label="RPCSP accountability">
      <div style={{ display: 'grid', gap: 6, flex: '1 1 100%' }}><strong>Agency / Entity</strong><span>{RPCSP_ENTITY}</span></div>
      {Object.entries({ accountablePerson: 'Accountable person', designation: 'Designation', assumedOn: 'Accountability assumed on' }).map(([key, label]) => <label key={key} style={{ display: 'grid', gap: 6, flex: '1 1 240px' }}><strong>{label}</strong><input className="filter-select" type={key === 'assumedOn' ? 'date' : 'text'} maxLength={250} value={fields[key]} onChange={e => setFields(current => ({ ...current, [key]: e.target.value }))} /></label>)}
    </div>
    <div className="panel report-doc-filter-panel" aria-label="RPCSP signatories">
      {[
        ['certifiedBy', 'Certified Correct by', 'Inventory Chair and Members'],
        ['approvedBy', 'Certified Correct by', 'Head of Agency / Authorized Representative'],
        ['verifiedBy', 'Witnessed by', 'COA Representative'],
      ].map(([key, label, role]) => <label key={key} style={{ display: 'grid', gap: 6, flex: '1 1 240px' }}><strong>{label}</strong><input className="filter-select" type="text" maxLength={250} placeholder={role} value={fields[key]} onChange={e => setFields(current => ({ ...current, [key]: e.target.value }))} /></label>)}
    </div>
    <p role="status">Draft preview — {result.meta?.session_name || 'no inventory session selected'}. {result.meta?.can_finalize ? 'Physical verification is complete; final export is available.' : `${result.meta?.unresolved_count ?? 'Unverified'} assets in the selected inventory scope await verification. Final exports are unavailable until all are resolved.`}</p>
    {exportError && <div className="report-error-inline" role="alert">{exportError}</div>}
    {error ? <div className="report-error-inline" role="alert">{error}</div> : loading ? <p role="status">Loading RPCSP report...</p> : <div className="panel table-wrapper" aria-label={RPCSP_TITLE}><style>{RPCSP_STYLES}</style><div style={{ minWidth: 1000 }} dangerouslySetInnerHTML={{ __html: html }} /></div>}
  </>;
}
