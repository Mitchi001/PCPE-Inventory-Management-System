import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import TablePagination from './TablePagination.jsx';
import IssuanceFormPreview from './IssuanceFormPreview';
import './IssuanceHistory.css';

export default function IssuanceHistory({ onClose }) {
  const dialog = useRef(null);
  const [page, setPage] = useState(1), [size, setSize] = useState(10), [search, setSearch] = useState('');
  const [result, setResult] = useState({ data: [], total: 0, last_page: 1 });
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  const [documents, setDocuments] = useState(null);
  useEffect(() => {
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  const handleKeyDown = event => {
    if (documents) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = [...dialog.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)')];
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true); setError('');
      axios.get(LARAVEL_API_URLS.issuance, { withCredentials: true, signal: controller.signal, params: { mode: 'history', page, per_page: size, search } })
        .then(response => setResult(response.data))
        .catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || 'Unable to load issuance history.'); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 150);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [page, size, search, retry]);
  return createPortal(<>
    <div className="issuance-history-overlay" onClick={event => { if (event.target === event.currentTarget && !documents) onClose(); }}>
      <section className="issuance-history-dialog" role="dialog" aria-modal="true" aria-labelledby="issuance-history-title" ref={dialog} tabIndex={-1} onKeyDown={handleKeyDown} inert={documents ? true : undefined}>
        <header className="issuance-history-header">
          <h2 id="issuance-history-title">Issuance History</h2>
          <button type="button" className="btn-reset-light" onClick={onClose} aria-label="Close issuance history">Close</button>
        </header>
        <div className="issuance-history-body">
    <p>Saved accountability documents remain available after returns and transfers.</p>
    <input className="form-control" aria-label="Search issuance history" placeholder="Reference number or recipient" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
    {error ? <p role="alert">{error} <button onClick={() => setRetry(retry + 1)}>Retry</button></p> : <div className="table-wrapper"><table className="custom-table"><thead><tr><th>Reference</th><th>Recipient</th><th>Issued</th><th>Action</th></tr></thead><tbody>
      {loading ? <tr><td colSpan="4">Loading...</td></tr> : result.data.length ? result.data.map(row => <tr key={row.accountability_document_id}><td>{row.accountability_reference_number}</td><td>{row.first_name} {row.last_name}</td><td>{String(row.date_issued || '').slice(0, 10)}</td><td><button className="btn-reset-light" onClick={() => setDocuments([row.accountability_document_id])}>View / Print {row.reference_type}</button></td></tr>) : <tr><td colSpan="4">No issuance documents found.</td></tr>}
    </tbody></table></div>}
    <TablePagination total={result.total} page={page} pages={result.last_page} start={(page - 1) * size} end={Math.min(page * size, result.total)} pageSize={size} loading={loading} onPageChange={setPage} onPageSizeChange={value => { setSize(value); setPage(1); }} />
        </div>
      </section>
    </div>
    {documents && <IssuanceFormPreview documentIds={documents} onClose={() => setDocuments(null)} />}
  </>, document.body);
}
