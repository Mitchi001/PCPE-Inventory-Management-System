import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import useSavedReportField from './useSavedReportField';
import { buildRspiHtml, buildRspiPdf, RSPI_STYLES, RSPI_TITLE } from './rspiReport';

const today = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };

export default function RspiReport({ userInfo, exportTarget }) {
  const [filters, setFilters] = useState(() => ({ date_from: `${today().slice(0, 7)}-01`, date_to: today(), fund_source: '' }));
  const [fields, setFields] = useSavedReportField(`rspi:${userInfo?.user_id || 'custodian'}`, { entity: 'Bohol Island State University', serialNumber: '', reportDate: today(), custodian: '', accountingStaff: '', postedDate: '', codes: {} });
  const [result, setResult] = useState({ rows: [], fund_sources: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exportError, setExportError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    axios.get(LARAVEL_API_URLS.reports, { withCredentials: true, signal: controller.signal, params: { mode: 'semi_expendable_issued', ...filters } })
      .then(response => { if (!controller.signal.aborted) { setResult(response.data); setError(''); } })
      .catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || 'Unable to load Annex A.7.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, refresh]);
  const updateFilter = (key, value) => { setLoading(true); setFilters(current => ({ ...current, [key]: value })); };
  const report = { rows: result.rows, fields, fundCluster: filters.fund_source };
  const html = buildRspiHtml(report);
  const print = () => {
    setExportError('');
    const popup = window.open('', '_blank', 'width=1200,height=800');
    if (!popup) { setExportError('Allow pop-ups to print Annex A.7.'); return; }
    popup.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>RSPI - Annex A.7</title><style>${RSPI_STYLES}</style></head><body>${html}</body></html>`);
    popup.document.close(); popup.focus(); window.setTimeout(() => popup.print(), 250);
  };
  const download = () => {
    setExportError('');
    try { buildRspiPdf(report).save(`rspi-annex-a7-${filters.date_from}-${filters.date_to}.pdf`); }
    catch { setExportError('Unable to create the PDF. Please try again.'); }
  };
  return <>
    {exportTarget && createPortal(<><button className="btn btn-blue" disabled={loading || Boolean(error)} onClick={download}>Download PDF</button><button className="btn btn-outline" disabled={loading || Boolean(error)} onClick={print}>Print</button></>, exportTarget)}
    <div className="panel report-doc-filter-panel">
      <label>Issued from <input className="filter-select" type="date" value={filters.date_from} onChange={e => updateFilter('date_from', e.target.value)} /></label>
      <label>Issued through <input className="filter-select" type="date" value={filters.date_to} onChange={e => updateFilter('date_to', e.target.value)} /></label>
      <label>Fund Cluster <select className="filter-select" value={filters.fund_source} onChange={e => updateFilter('fund_source', e.target.value)}><option value="">All Fund Clusters</option>{result.fund_sources.map(fund => <option key={fund} value={fund}>{fund}</option>)}</select></label>
      <button className="btn btn-outline" onClick={() => { setLoading(true); setRefresh(value => value + 1); }}>Refresh</button>
    </div>
    <div className="panel report-doc-filter-panel">
      {Object.entries({ entity: 'Entity Name', serialNumber: 'Serial No.', reportDate: 'Report Date', custodian: 'Supply / Property Custodian', accountingStaff: 'Posted by (Accounting Staff)', postedDate: 'Date Posted' }).map(([key, label]) => <label key={key} style={{ display: 'grid', gap: 6, flex: '1 1 240px' }}>{label}<input className="filter-select" maxLength={key === 'entity' ? 100 : 60} type={key.endsWith('Date') ? 'date' : 'text'} value={fields[key] || ''} onChange={e => setFields(current => ({ ...current, [key]: e.target.value }))} /></label>)}
    </div>
    {!loading && !error && result.rows.length > 0 && <details className="panel" style={{ padding: 16, marginBottom: 16 }}><summary>Responsibility Center Codes</summary><div className="report-doc-filter-panel">{[...new Set(result.rows.map(row => row.ics_number))].map(ics => <label key={ics}>{ics}<input className="filter-select" aria-label={`Responsibility Center Code for ${ics}`} maxLength={60} value={fields.codes?.[ics] || ''} onChange={e => setFields(current => ({ ...current, codes: { ...current.codes, [ics]: e.target.value } }))} /></label>)}</div></details>}
    <p>ICS issuances below ₱50,000 per item for the selected period, including items subsequently returned.</p>
    {exportError && <p role="alert">{exportError}</p>}
    {error ? <p role="alert">{error}</p> : loading ? <p role="status">Loading Annex A.7...</p> : <div className="panel table-wrapper" aria-label={RSPI_TITLE}><style>{RSPI_STYLES}</style><div style={{ minWidth: 1000 }} dangerouslySetInnerHTML={{ __html: html }} /></div>}
  </>;
}
