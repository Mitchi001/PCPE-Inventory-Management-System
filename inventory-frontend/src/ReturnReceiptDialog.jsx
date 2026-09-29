import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './ReturnReceiptDialog.css';
import axios from 'axios';
import { LARAVEL_API_URLS, invalidateApiCache } from './api';

export default function ReturnReceiptDialog({ log, onClose, onComplete }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element.showModal();
    return () => { element.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  const [form, setForm] = useState({ asset_identifier: '', received_location: '', receipt_notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const retry = log.return_workflow_status === 'awaiting_assignment';
  const [source, setSource] = useState(null);
  useEffect(() => {
    if (retry) return;
    const controller = new AbortController();
    axios.get(LARAVEL_API_URLS.returnReceipts, { params: { request_id: Number(log.maintenance_log_id) }, withCredentials: true, signal: controller.signal })
      .then(({ data }) => setSource(data.source))
      .catch(() => {}); // Eligibility is checked again inside the receipt transaction.
    return () => controller.abort();
  }, [log.maintenance_log_id, retry]);
  const cancelApproval = async () => {
    if (saving || !window.confirm('Cancel this return approval? The asset remains under its current accountability.')) return;
    setSaving(true);
    setError('');
    try {
      const response = await axios.post(LARAVEL_API_URLS.alerts, {
        action: 'cancel_return_approval', maintenance_log_id: Number(log.maintenance_log_id),
      }, { withCredentials: true });
      invalidateApiCache(LARAVEL_API_URLS.alerts);
      onComplete(response.data.message, response.data.rrsp_id);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to cancel return approval.');
    } finally {
      setSaving(false);
    }
  };
  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const response = await axios.post(LARAVEL_API_URLS.alerts, {
        action: retry ? 'retry_return_inspection' : 'receive_return_asset',
        maintenance_log_id: Number(log.maintenance_log_id),
        ...(retry ? {} : form),
      }, { withCredentials: true });
      invalidateApiCache(LARAVEL_API_URLS.alerts);
      onComplete(response.data.message, response.data.rrsp_id);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to update the return.');
    } finally {
      setSaving(false);
    }
  };
  return createPortal(
    <dialog ref={dialog} className="return-receipt-dialog" aria-labelledby="return-receipt-title" onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
      <form onSubmit={submit}>
        <header>
        <h3 id="return-receipt-title">{retry ? 'Assign Return Inspection' : 'Receive Returned Asset'}</h3>
        <p>{log.asset_name || 'Returned asset'} &middot; {log.property_number || `Asset #${log.asset_id}`}</p>
        </header>
        <div className="return-receipt-body">
        {retry ? <p>The asset is received and held from issuance. Retry assignment after an inspector becomes available or another active inspection is closed.</p> : <>
          <p>Confirm physical handover before submitting. For inspected returns, receipt completes the return and applies the inspection outcome.</p>
          {source && <p><strong>Annex A.6 will be saved on receipt.</strong><br />ICS: {source.ics_number} · End-user: {source.returned_by.name}</p>}
          <label htmlFor="return-identifier">Scan QR or enter property / serial number</label>
          <input id="return-identifier" autoFocus required maxLength={1000} value={form.asset_identifier} onChange={(e) => setForm({ ...form, asset_identifier: e.target.value })} />
          <label htmlFor="return-location">Receiving / storage location</label>
          <input id="return-location" required maxLength={255} value={form.received_location} onChange={(e) => setForm({ ...form, received_location: e.target.value })} />
          <label htmlFor="return-notes">Condition and accessories received or missing</label>
          <textarea id="return-notes" required maxLength={5000} rows={4} value={form.receipt_notes} onChange={(e) => setForm({ ...form, receipt_notes: e.target.value })} />
        </>}
        {error && <p role="alert" className="text-red">{error}</p>}
        </div>
        <footer className="return-receipt-actions">
          <button type="button" className="btn-reset-light" disabled={saving} onClick={onClose}>Cancel</button>
          {!retry && <button type="button" className="btn-reset-light" disabled={saving} onClick={cancelApproval}>Cancel Approval</button>}
          <button type="submit" className="btn btn-navy" disabled={saving}>{saving ? 'Saving...' : retry ? 'Retry Assignment' : 'Confirm Physical Receipt'}</button>
        </footer>
      </form>
    </dialog>, document.body
  );
}
