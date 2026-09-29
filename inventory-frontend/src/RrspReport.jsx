import { useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import RrspReceiptDialog from './RrspReceiptDialog.jsx';
import './RrspReport.css';

export default function RrspReport() {
  const [filters, setFilters] = useState({ search: '', date_from: '', date_to: '' });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [receiptId, setReceiptId] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true); setError('');
      axios.get(LARAVEL_API_URLS.returnReceipts, { params: { ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)), page }, withCredentials: true, signal: controller.signal })
        .then(({ data }) => setResult(data))
        .catch(err => { if (!controller.signal.aborted) { setError(err.response?.data?.message || 'Unable to load returned-property receipts.'); setResult(null); } })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filters, page, refresh]);
  const change = (field, value) => { setFilters(previous => ({ ...previous, [field]: value })); setPage(1); };
  return <section className="panel rrsp-library">
    <h3>Receipts of returned semi-expendable property</h3>
    <p>Annex A.6 receipts are saved when the custodian confirms physical receipt of property issued through an ICS. Open a saved receipt to download or print it.</p>
    <div className="rrsp-filters">
      <label>Search receipts<input value={filters.search} maxLength={255} placeholder="RRSP, ICS, end-user, or property number" onChange={event => change('search', event.target.value)} /></label>
      <label>Received from<input type="date" value={filters.date_from} onChange={event => change('date_from', event.target.value)} /></label>
      <label>Received through<input type="date" value={filters.date_to} min={filters.date_from} onChange={event => change('date_to', event.target.value)} /></label>
      <button type="button" className="btn-reset-light" onClick={() => setRefresh(value => value + 1)}>Refresh</button>
      <button type="button" className="btn-reset-light" onClick={() => { setFilters({ search: '', date_from: '', date_to: '' }); setPage(1); }}>Reset</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {loading ? <p role="status">Loading receipts...</p> : result?.data?.length ? <>
      <div className="rrsp-table-wrap"><table><thead><tr><th>RRSP No.</th><th>Received</th><th>ICS No.</th><th>End-user</th><th>Property No.</th><th>Actions</th></tr></thead>
        <tbody>{result.data.map(row => <tr key={row.id}><td><strong>{row.receipt_number}</strong><small>Return request #{row.maintenance_log_id}</small></td><td>{row.receipt_date}</td><td>{row.ics_number}</td><td>{row.end_user}</td><td>{row.property_number || '—'}</td><td><button type="button" className="btn-reset-light" onClick={() => setReceiptId(row.id)}>View RRSP</button></td></tr>)}</tbody></table></div>
      <div className="rrsp-pagination"><span>{result.total} receipt{result.total === 1 ? '' : 's'}</span><button type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><span>Page {result.current_page} of {result.last_page}</span><button type="button" disabled={page >= result.last_page} onClick={() => setPage(value => value + 1)}>Next</button></div>
    </> : !error && <p>No saved RRSP receipts match these filters. Earlier returns are not automatically converted into new receipts.</p>}
    {receiptId && <RrspReceiptDialog key={receiptId} receiptId={receiptId} onClose={() => setReceiptId(null)} />}
  </section>;
}
