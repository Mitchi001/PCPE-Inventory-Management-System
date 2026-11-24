import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, invalidateApiCache } from './api';
import { filterTransferRequests, formatTransferDate, transferPersonName, transferStatusMeta } from './transferRequests';
import TransferRequestDetails from './TransferRequestDetails';
import TablePagination from './TablePagination';
import './TransferRequestsPanel.css';

const stages = [
  { key: 'pending', label: 'Pending Review', hint: 'Review and decide', statuses: ['pending'] },
  { key: 'approved', label: 'Awaiting Handover', hint: 'Confirm and complete', statuses: ['approved'] },
  { key: 'completed', label: 'Completed', hint: 'Transferred assets', statuses: ['completed'] },
  { key: 'closed', label: 'Closed', hint: 'Rejected or cancelled', statuses: ['rejected', 'cancelled'] }
];
const statusLabel = status => stages.find(stage => stage.key === status)?.label || transferStatusMeta[status]?.label || status;

export default function TransferRequestsPanel({ onCompleted, initialRequestId = null }) {
  const [records, setRecords] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState(null);
  const [filter, setFilter] = useState('open');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('action');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const overviewTitle = useRef(null);
  const requestSequence = useRef(0);
  const submitting = useRef(false);

  const load = useCallback(async targetId => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setLoadError('');
    try {
      const response = await axios.get(LARAVEL_API_URLS.transferRequests, { withCredentials: true });
      if (sequence !== requestSequence.current) return;
      const requests = Array.isArray(response.data.transfer_requests) ? response.data.transfer_requests : [];
      setRecords(requests);
      setLoaded(true);
      if (targetId) {
        const target = requests.find(record => Number(record.transfer_request_id) === Number(targetId));
        if (target) {
          setSelected(target);
          if (!['pending', 'approved'].includes(target.status)) setFilter('all');
        } else setNotice({ tone: 'error', text: 'This transfer request is no longer available. Check Issuance for the asset’s current accountability.' });
      }
    } catch (error) {
      if (sequence === requestSequence.current) setLoadError(error.response?.data?.message || 'Unable to load transfer requests. Please try again.');
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(initialRequestId);
    return () => { requestSequence.current += 1; };
  }, [load, initialRequestId]);

  const act = async (action, { remarks, reference, handover }) => {
    if (!selected || submitting.current) return false;
    if (action === 'reject' && !remarks.trim()) return false;
    if (action === 'complete' && (!reference.trim() || !handover)) return false;
    submitting.current = true;
    setBusy(true);
    setActionError('');
    setNotice(null);
    try {
      const response = await axios.post(action === 'complete' ? LARAVEL_API_URLS.issuance : LARAVEL_API_URLS.transferRequests,
        action === 'complete' ? {
          action: 'transfer', handover_confirmed: true, transfer_request_id: selected.transfer_request_id,
          asset_id: selected.asset_id, new_user_id: selected.proposed_recipient_id,
          accountability_reference_number_transfer: reference.trim(), remarks: remarks.trim()
        } : { action, transfer_request_id: selected.transfer_request_id, review_remarks: remarks.trim() },
        { withCredentials: true });
      invalidateApiCache();
      setNotice({ tone: 'success', text: response.data.message || 'Transfer request updated.' });
      setSelected(null);
      if (action === 'complete') onCompleted?.(response.data.document_ids);
      await load();
      return true;
    } catch (error) {
      setActionError(error.response?.data?.message || 'Unable to process this request. Please try again.');
      return false;
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const rows = filterTransferRequests(records, filter, search, sort);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * pageSize;
  const visibleRows = rows.slice(start, start + pageSize);
  const pendingCount = records.filter(record => record.status === 'pending').length;
  const approvedCount = records.filter(record => record.status === 'approved').length;
  const selectFilter = value => { setFilter(value); setPage(1); };
  const clearFilters = () => { setSearch(''); setFilter('all'); setSort('action'); setPage(1); };
  const openDetails = record => { setActionError(''); setSelected(record); };
  const hasFilters = search.trim() || !['open', 'all'].includes(filter);

  return <section className="transfer-requests" aria-label="Transfer requests">
    <div className="transfer-overview">
      <div><h2 ref={overviewTitle} tabIndex={-1}>Transfer overview</h2><p>{!loaded ? 'Review end-user requests to transfer assets.' : `${pendingCount} awaiting review · ${approvedCount} awaiting handover`}</p></div>
      <button type="button" className={`transfer-all-filter ${filter === 'all' ? 'active' : ''}`} aria-pressed={filter === 'all'} disabled={busy} onClick={() => selectFilter('all')}>All requests <strong>{loaded ? records.length : '—'}</strong></button>
    </div>
    <div className="transfer-stage-tabs" aria-label="Transfer request statuses">
      {stages.map(stage => {
        const count = records.filter(record => stage.statuses.includes(record.status)).length;
        return <button type="button" key={stage.key} className={`transfer-stage transfer-stage-${stage.key}`} aria-pressed={filter === stage.key} disabled={busy} onClick={() => selectFilter(filter === stage.key ? 'open' : stage.key)}>
          <span>{stage.label}</span><strong>{loaded ? count : '—'}</strong><small>{stage.hint}</small>
        </button>;
      })}
    </div>
    <p className="transfer-accountability-note"><i className="fas fa-info-circle" aria-hidden="true" /> Approval keeps accountability with the current holder. It changes when handover is confirmed and the transfer is completed.</p>
    <div className="transfer-request-toolbar">
      <label className="transfer-search">Search requests<input type="search" placeholder="Search asset, property no., people, or TR-#" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
      <label>Status<select value={filter} onChange={event => selectFilter(event.target.value)}>
        <option value="open">Open requests</option><option value="all">All statuses</option>
        <option value="pending">Pending review</option><option value="approved">Awaiting handover</option>
        <option value="completed">Completed</option><option value="closed">Rejected or cancelled</option>
        <option value="rejected">Rejected</option><option value="cancelled">Cancelled</option>
      </select></label>
      <label>Sort by<select value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}><option value="action">Action needed first</option><option value="oldest">Oldest request first</option><option value="newest">Newest request first</option></select></label>
      <button type="button" className="transfer-refresh" disabled={busy || loading} onClick={() => load()}><i className="fas fa-sync-alt" aria-hidden="true" />{loading ? 'Refreshing...' : 'Refresh'}</button>
    </div>
    {notice && <p className={`transfer-notice ${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
    {loadError && <div className="transfer-notice error" role="alert"><p>{loadError}</p><button type="button" disabled={loading || busy} onClick={() => load(initialRequestId)}>Try again</button></div>}
    <div aria-busy={loading}>
      {loading && !loaded ? <div className="transfer-empty" role="status"><i className="fas fa-spinner fa-spin" aria-hidden="true" /><strong>Loading transfer requests...</strong></div>
        : !loaded && loadError ? null : rows.length ? <>
          <div className="transfer-table-wrap" role="region" aria-label="Transfer request records" tabIndex={0}>
            <table className="transfer-requests-table">
              <thead><tr><th scope="col">Request #</th><th scope="col">Asset / Property No.</th><th scope="col">Requested By</th><th scope="col">Proposed Recipient</th><th scope="col">Requested Date</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
              <tbody>{visibleRows.map(record => <tr key={record.transfer_request_id}>
                <td data-label="Request #"><strong>TR-{record.transfer_request_id}</strong></td>
                <td data-label="Asset / Property No."><strong>{record.asset_name || 'Unnamed asset'}</strong><small>{record.property_number || `Asset #${record.asset_id}`}</small></td>
                <td data-label="Requested By">{transferPersonName(record)}</td><td data-label="Proposed Recipient">{transferPersonName(record, true)}</td>
                <td data-label="Requested Date">{formatTransferDate(record.created_at)}</td>
                <td data-label="Status"><span className={`transfer-status status-${record.status}`}>{statusLabel(record.status)}</span></td>
                <td data-label="Action"><button type="button" className={['pending', 'approved'].includes(record.status) ? 'transfer-primary' : 'transfer-secondary'} disabled={busy || loading} onClick={() => openDetails(record)}>{record.status === 'pending' ? 'Review Request' : record.status === 'approved' ? 'Complete Transfer' : 'View Details'}</button></td>
              </tr>)}</tbody>
            </table>
          </div>
          <TablePagination total={rows.length} page={currentPage} pages={pageCount} start={start} end={Math.min(start + pageSize, rows.length)} pageSize={pageSize} loading={loading} label="transfer requests" onPageChange={setPage} onPageSizeChange={value => { setPageSize(value); setPage(1); }} />
        </> : <div className="transfer-empty">
          <span className="transfer-empty-icon"><i className="fas fa-exchange-alt" aria-hidden="true" /></span>
          <h3>{!records.length ? 'No transfer requests yet' : hasFilters ? 'No matching transfer requests' : filter === 'open' ? 'No open transfer requests' : 'No transfer requests'}</h3>
          <p>{!records.length ? 'Requests will appear here when end users submit a transfer for an asset assigned to them.' : hasFilters ? 'Try another name, property number, or status.' : 'There are no requests awaiting review or handover. Completed and closed requests remain in history.'}</p>
          {!!records.length && <button type="button" className="transfer-secondary" onClick={clearFilters}>{hasFilters ? 'Clear filters' : 'View all requests'}</button>}
        </div>}
    </div>
    {selected && <TransferRequestDetails key={selected.transfer_request_id} record={selected} busy={busy} error={actionError} onAction={act} onClose={() => { if (!submitting.current) setSelected(null); }} fallbackFocusRef={overviewTitle} />}
  </section>;
}
