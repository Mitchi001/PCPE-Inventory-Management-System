import { useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_BASE_URL } from './api';
import PaginatedTable from './PaginatedTable';
import { reportDate, reportMoney } from './sharedReportPresentation';
import './UnserviceableReports.css';
import './SharedReportDocument.css';

export default function DisposalSummary({ onNavigate }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [filters, setFilters] = useState({ search: '', fund: '', officer: '', form: '', from: '', to: '' });
  useEffect(() => {
    let active = true;
    axios.get(`${LARAVEL_API_BASE_URL}/unserviceable-reports`, { withCredentials: true, params: { mode: 'disposal-summary' } })
      .then(({ data }) => { if (active) setRows(data.rows || []); })
      .catch(err => { if (active) setError(err.response?.data?.message || 'Unable to load disposal summary.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  const update = (key, value) => setFilters(current => ({ ...current, [key]: value }));
  const officers = [...new Set(rows.flatMap(row => row.reports.map(item => item.accountable_officer)).filter(Boolean))].sort();
  const visible = rows.filter(row => {
    const date = String(row.date_disposed || '').slice(0, 10);
    return (!filters.fund || row.fund_source === filters.fund) && (!filters.form || row.form_type === filters.form)
      && (!filters.officer || row.reports.some(item => item.accountable_officer === filters.officer))
      && (!filters.from || date >= filters.from) && (!filters.to || date <= filters.to)
      && [row.property_number, row.article_name, row.description, row.reference_number, ...row.reports.map(item => `${item.report_number} ${item.batch_name}`)].join(' ').toLowerCase().includes(filters.search.trim().toLowerCase());
  });
  const amounts = visible.filter(row => row.sale_amount != null && row.sale_amount !== '').map(row => Number(row.sale_amount));
  const open = link => onNavigate('reports', {
    report: { source: link.kind === 'shared' ? 'workflow' : 'saved', id: link.id, formType: link.form_type, version: link.kind === 'shared' ? link.version : '', reportNumber: link.report_number },
    returnTo: 'disposal-summary',
  });
  return <section className="unserviceable-reports shared-report-workspace" aria-label="Consolidated disposal summary">
    <h3>Consolidated disposal summary</h3><p>All recorded disposals across batches, officers, funds, and dates. Each disposal is counted once, even when it appears in several reports.</p>
    <div className="shared-report-toolbar">
      <label className="shared-report-search">Search<input type="search" value={filters.search} onChange={e => update('search', e.target.value)} placeholder="Property, article, report, or batch" /></label>
      <label>Fund<select value={filters.fund} onChange={e => update('fund', e.target.value)}><option value="">All funds</option>{[...new Set(rows.map(row => row.fund_source).filter(Boolean))].sort().map(fund => <option key={fund}>{fund}</option>)}</select></label>
      <label>Accountable officer<select value={filters.officer} onChange={e => update('officer', e.target.value)}><option value="">All officers</option>{officers.map(officer => <option key={officer}>{officer}</option>)}</select></label>
      <label>Property type<select value={filters.form} onChange={e => update('form', e.target.value)}><option value="">All types</option><option value="ppe">PPE</option><option value="semi">Semi-expendable</option><option value="unknown">Cost not recorded</option></select></label>
      <label>Disposed from<input type="date" value={filters.from} max={filters.to || undefined} onChange={e => update('from', e.target.value)} /></label>
      <label>Disposed to<input type="date" value={filters.to} min={filters.from || undefined} onChange={e => update('to', e.target.value)} /></label>
      <button className="btn btn-gray" disabled={loading} onClick={() => { setLoading(true); setError(''); setRevision(value => value + 1); }}>Refresh</button>
      {Object.values(filters).some(Boolean) && <button className="btn btn-outline" onClick={() => setFilters({ search: '', fund: '', officer: '', form: '', from: '', to: '' })}>Clear filters</button>}
    </div>
    {error && <p role="alert" className="disposal-error">{error}</p>}
    <dl className="report-summary"><div><dt>Matching disposals</dt><dd>{loading ? '…' : visible.length}</dd></div><div><dt>Recorded sale proceeds</dt><dd>{loading ? '…' : reportMoney(amounts.length ? amounts.reduce((sum, value) => sum + value, 0) : null)}</dd><span>Amounts from disposal records, counted once</span></div><div><dt>Without a linked report</dt><dd>{loading ? '…' : visible.filter(row => !row.reports.length).length}</dd></div></dl>
    <div className="shared-report-table"><PaginatedTable className="custom-table" loading={loading} hidePaginationWhenEmpty><thead><tr><th>Property / Article</th><th>Fund / Type</th><th>Disposal</th><th>Sale proceeds</th><th>Batch reports / Accountable officer</th></tr></thead><tbody>
      {visible.map(row => <tr key={row.disposal_id}><td><strong>{row.property_number || 'Not recorded'}</strong><br />{row.article_name || row.description || 'Not recorded'}</td><td>{row.fund_source || 'Not recorded'}<br />{row.form_type === 'ppe' ? 'PPE' : row.form_type === 'semi' ? 'Semi-expendable' : 'Cost not recorded'}</td><td>{row.mode_of_disposal || 'Not recorded'}<br />{reportDate(row.date_disposed)}<br />Reference: {row.reference_number || 'Not recorded'}</td><td>{reportMoney(row.sale_amount)}<br />OR: {row.or_number || 'Not recorded'}</td><td>{row.reports.length ? row.reports.map(link => <div key={`${link.kind}:${link.id}`} className="disposal-summary-link"><button type="button" className="btn btn-outline" title="Open this report in Reports" onClick={() => open(link)}>{link.report_number}</button><small>{link.batch_name || 'Earlier report'} · {link.status === 'completed' ? 'Completed report' : 'Finalized report; completion not yet captured'}</small><small>{link.accountable_officer || 'Officer not recorded'} · {link.station || 'Station not recorded'}</small></div>) : 'No linked report recorded'}</td></tr>)}
      {!visible.length && <tr><td colSpan={5}>{loading ? 'Loading disposals…' : 'No recorded disposals match these filters.'}</td></tr>}
    </tbody></PaginatedTable></div>
    <p className="report-document-note">This summary supports review across batches. The linked Appendix 74 and Annex A.10 reports retain their own headers, signatories, and preserved contents.</p>
  </section>;
}
