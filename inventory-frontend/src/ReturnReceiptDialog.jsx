import { useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, invalidateApiCache } from './api';

export default function ReturnReceiptDialog({ log, onClose, onComplete }) {
  const [form, setForm] = useState({ asset_identifier: '', received_location: '', receipt_notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const retry = log.return_workflow_status === 'awaiting_assignment';
  const cancelApproval = async () => {
    if (saving || !window.confirm('Cancel this return approval? The asset remains under its current accountability.')) return;
    setSaving(true);
    setError('');
    try {
      const response = await axios.post(LARAVEL_API_URLS.alerts, {
        action: 'cancel_return_approval', maintenance_log_id: Number(log.maintenance_log_id),
      }, { withCredentials: true });
      invalidateApiCache(LARAVEL_API_URLS.alerts);
      onComplete(response.data.message);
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
      onComplete(response.data.message);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to update the return.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="modal-overlay" role="presentation">
      <form className="modal-content" role="dialog" aria-modal="true" aria-labelledby="return-receipt-title" onSubmit={submit} style={{ maxWidth: 560, padding: 24 }}>
        <h3 id="return-receipt-title">{retry ? 'Assign Return Inspection' : 'Receive Returned Asset'}</h3>
        <p>{log.property_number || log.asset_name || `Asset #${log.asset_id}`}</p>
        {retry ? <p>The asset is received and held from issuance. Retry assignment after an inspector becomes available or another active inspection is closed.</p> : <>
          <p>Confirm physical handover before submitting. The asset will remain unavailable until inspection clears it.</p>
          <label htmlFor="return-identifier">Scan QR or enter property / serial number</label>
          <input id="return-identifier" autoFocus required maxLength={1000} value={form.asset_identifier} onChange={(e) => setForm({ ...form, asset_identifier: e.target.value })} />
          <label htmlFor="return-location">Receiving / storage location</label>
          <input id="return-location" required maxLength={255} value={form.received_location} onChange={(e) => setForm({ ...form, received_location: e.target.value })} />
          <label htmlFor="return-notes">Condition and accessories received or missing</label>
          <textarea id="return-notes" required maxLength={5000} rows={4} value={form.receipt_notes} onChange={(e) => setForm({ ...form, receipt_notes: e.target.value })} />
        </>}
        {error && <p role="alert" className="text-red">{error}</p>}
        <div className="maint-form-actions">
          <button type="button" className="btn-reset-light" disabled={saving} onClick={onClose}>Cancel</button>
          {!retry && <button type="button" className="btn-reset-light" disabled={saving} onClick={cancelApproval}>Cancel Approval</button>}
          <button type="submit" className="btn btn-navy" disabled={saving}>{saving ? 'Saving...' : retry ? 'Retry Assignment' : 'Confirm Physical Receipt'}</button>
        </div>
      </form>
    </div>
  );
}
