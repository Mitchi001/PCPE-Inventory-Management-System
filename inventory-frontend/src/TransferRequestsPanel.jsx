import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, invalidateApiCache } from './api';
import { transferStatusMeta } from './transferRequests';

export default function TransferRequestsPanel({ onCompleted }) {
  const [records, setRecords] = useState([]);
  const [selected, setSelected] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [reference, setReference] = useState('');
  const [handover, setHandover] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState('open');
  const load = useCallback(async () => {
    const response = await axios.get(LARAVEL_API_URLS.transferRequests, { withCredentials: true });
    setRecords(response.data.transfer_requests || []);
  }, []);
  useEffect(() => { load().catch(error => setMessage(error.response?.data?.message || 'Unable to load transfer requests.')); }, [load]);

  const act = async action => {
    if (!selected || busy) return;
    if (action === 'reject' && !remarks.trim()) { setMessage('Enter a reason for rejection.'); return; }
    if (action === 'complete' && (!reference.trim() || !handover)) { setMessage('Enter the new accountability reference and confirm handover.'); return; }
    setBusy(true);
    setMessage('');
    try {
      const response = await axios.post(action === 'complete' ? LARAVEL_API_URLS.issuance : LARAVEL_API_URLS.transferRequests,
        action === 'complete' ? {
          action: 'transfer', handover_confirmed: true, transfer_request_id: selected.transfer_request_id,
          asset_id: selected.asset_id, new_user_id: selected.proposed_recipient_id,
          accountability_reference_number_transfer: reference.trim(), remarks: remarks.trim()
        } : { action, transfer_request_id: selected.transfer_request_id, review_remarks: remarks.trim() },
        { withCredentials: true });
      invalidateApiCache();
      setMessage(response.data.message);
      setSelected(null);
      await load();
      if (action === 'complete') onCompleted(response.data.document_ids);
    } catch (error) { setMessage(error.response?.data?.message || 'Unable to process this request.'); }
    finally { setBusy(false); }
  };

  return <section className="panel" aria-label="Transfer requests" style={{ padding: 16, marginBottom: 20 }}>
    <h3>Transfer Requests</h3>
    <p>Review requests here. Approval keeps accountability with the current holder until transfer completion.</p>
    <label>Show <select value={filter} onChange={event => setFilter(event.target.value)}><option value="open">Open requests</option><option value="all">All requests</option></select></label>
    <button type="button" className="btn btn-gray" disabled={busy} onClick={() => load().catch(error => setMessage(error.response?.data?.message || 'Unable to refresh requests.'))}>Refresh</button>
    {message && <p role="status">{message}</p>}
    <div style={{ overflowX: 'auto' }}><table className="inventory-table"><thead><tr><th>Request</th><th>Asset</th><th>From</th><th>To</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>{records.filter(record => filter === 'all' || ['pending', 'approved'].includes(record.status)).map(record => <tr key={record.transfer_request_id}>
        <td>TR-{record.transfer_request_id}</td><td>{record.property_number} {record.asset_name}</td>
        <td>{record.first_name} {record.last_name}</td><td>{record.recipient_first_name} {record.recipient_last_name}</td>
        <td>{transferStatusMeta[record.status]?.label || record.status}</td>
        <td><button type="button" disabled={busy} className="btn btn-gray" onClick={() => { setSelected(record); setRemarks(''); setReference(''); setHandover(false); setMessage(''); }}>View</button></td>
      </tr>)}</tbody></table></div>
    {!records.some(record => filter === 'all' || ['pending', 'approved'].includes(record.status)) && <p>No transfer requests.</p>}
    {selected && <div style={{ marginTop: 16 }}>
      <h4>TR-{selected.transfer_request_id}: {selected.property_number}</h4>
      <p>Reason: {selected.reason}</p>
      {selected.review_remarks && <p>Review remarks: {selected.review_remarks}</p>}
      {['pending', 'approved'].includes(selected.status) && <label>Review / handover remarks<textarea maxLength={4000} value={remarks} onChange={event => setRemarks(event.target.value)} /></label>}
      {selected.status === 'pending' && <button type="button" className="btn btn-green" disabled={busy} onClick={() => act('approve')}>Approve</button>}
      {selected.status === 'approved' && <>
        <label>New PAR / ICS reference<input value={reference} onChange={event => setReference(event.target.value)} /></label>
        <label><input type="checkbox" checked={handover} onChange={event => setHandover(event.target.checked)} /> Handover and required accountability documentation are complete.</label>
        <button type="button" className="btn btn-green" disabled={busy || !handover || !reference.trim()} onClick={() => act('complete')}>Complete Transfer &amp; View Form</button>
      </>}
      {['pending', 'approved'].includes(selected.status) && <button type="button" className="btn btn-gray" disabled={busy} onClick={() => act('reject')}>Reject{selected.status === 'approved' ? ' / Withdraw Approval' : ''}</button>}
      <button type="button" className="btn btn-gray" disabled={busy} onClick={() => setSelected(null)}>Close</button>
    </div>}
  </section>;
}
