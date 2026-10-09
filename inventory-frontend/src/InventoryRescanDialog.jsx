import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Scanner } from '@yudiel/react-qr-scanner';
import axios from 'axios';
import { invalidateApiCache, LARAVEL_API_URLS } from './api';
import { formatDateTime } from './inventoryPanels/InventoryPanelShared';
import './InventoryRescanDialog.css';

export default function InventoryRescanDialog({ target, review = false, onClose, onSaved }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [camera, setCamera] = useState(false);
  const [matchedQr, setMatchedQr] = useState('');
  const [qr, setQr] = useState('');
  const [form, setForm] = useState({ condition: '', location: '', remarks: '', reason: '' });
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [decision, setDecision] = useState('approved');
  const [savedMessage, setSavedMessage] = useState('');
  const pending = data?.history.find(row => row.status === 'pending');
  const secure = window.isSecureContext || ['localhost', '127.0.0.1'].includes(window.location.hostname);

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => { dialog.close(); document.body.style.overflow = overflow; if (trigger?.isConnected) trigger.focus(); };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(LARAVEL_API_URLS.inventoryRescans, { withCredentials: true, signal: controller.signal,
      params: { ...target, ...(review ? { view: 'review' } : {}) } })
      .then(response => {
        if (controller.signal.aborted) return;
        setData(response.data);
        const record = response.data.record;
        setForm({ condition: String(record.observed_condition_rate_id || ''), location: record.scanned_location_text || '', remarks: record.remarks || '', reason: '' });
      })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.response?.data?.message || 'Unable to load the scan. Close and try again.'); });
    return () => controller.abort();
  }, [target, review]);

  const identify = value => {
    const candidate = String(value || '').trim();
    setQr(candidate); setMatchedQr('');
    if (!candidate || ![data?.asset.qr_code_string, data?.asset.property_number].filter(Boolean).includes(candidate)) {
      setError('This is not the selected asset. Scan its QR code or enter its exact property number.');
      return;
    }
    setMatchedQr(candidate); setCamera(false); setError('');
  };
  const update = (field, value) => setForm(current => ({ ...current, [field]: value }));
  const conditionName = id => data?.conditions.find(row => Number(row.condition_rate_id) === Number(id))?.condition_label || 'Not recorded';
  const save = async event => {
    event.preventDefault();
    if (saving || savedMessage) return;
    if (!review && (!matchedQr || !form.reason.trim())) { setError('Identify the same asset and enter a correction reason.'); return; }
    setSaving(true); setCamera(false); setError('');
    try {
      const payload = review ? { action: 'review', rescan_id: pending.rescan_id, decision, review_remarks: reviewRemarks.trim() }
        : { action: 'rescan', inventory_count_id: data.record.inventory_count_id, version: data.version,
          qr_code_string: matchedQr, observed_condition_rate_id: Number(form.condition), scanned_location: form.location.trim(), remarks: form.remarks.trim(), reason: form.reason.trim() };
      const response = await axios.post(LARAVEL_API_URLS.inventoryRescans, payload, { withCredentials: true });
      for (const endpoint of ['inventoryCounts', 'inventorySessions', 'physicalVerifications', 'reports', 'inventoryRescans']) invalidateApiCache(LARAVEL_API_URLS[endpoint]);
      setSavedMessage(response.data.message);
      onSaved?.();
    } catch (failure) { setError(failure.response?.data?.message || 'Unable to save the correction.'); }
    finally { setSaving(false); }
  };
  const observation = record => <dl className="rescan-observation">
    <div><dt>Condition</dt><dd>{conditionName(record.observed_condition_rate_id)}</dd></div>
    <div><dt>Observed location</dt><dd>{record.scanned_location_text || 'Not recorded'}</dd></div>
    <div><dt>Remarks</dt><dd>{record.remarks || 'None'}</dd></div>
    <div><dt>Scanned at</dt><dd>{formatDateTime(record.scanned_at || record.scan_datetime)}</dd></div>
  </dl>;

  return createPortal(<dialog ref={dialogRef} className="inventory-rescan-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
    <header><h2 id={titleId}>{review ? 'Review scan correction' : 'Rescan asset'}</h2><button type="button" className="btn-reset-light" disabled={saving} onClick={onClose} aria-label="Close rescan">Close</button></header>
    <div className="rescan-body">
      {error && <p className="rescan-error" role="alert">{error}</p>}
      {savedMessage ? <><p role="status">{savedMessage}</p><button type="button" className="btn btn-blue" onClick={onClose}>Done</button></> : !data ? (!error && <p role="status">Loading current observation and history...</p>) : <>
        <p><strong>{data.asset.property_number}</strong> · {data.session.session_name}</p>
        <p>The asset remains counted once. Previous observations are preserved.</p>
        <section aria-label="Current observation"><h3>Current observation</h3>{observation(data.record)}</section>
        {data.unavailable_reason && <p role="status">{data.unavailable_reason}</p>}
        {review && pending && <section aria-label="Proposed correction"><h3>Proposed correction</h3>{observation(pending.corrected_observation)}<p><strong>Reason:</strong> {pending.reason}</p></section>}
        {review && pending && data.can_review && <form onSubmit={save}>
          <p>Approval replaces the scan observation. A finalized committee finding will be reopened for recheck; asset master records remain unchanged.</p>
          <label>Decision<select value={decision} disabled={saving} onChange={event => setDecision(event.target.value)}><option value="approved">Approve correction</option><option value="rejected">Reject correction</option></select></label>
          <label>Review remarks<textarea required maxLength={4000} value={reviewRemarks} disabled={saving} onChange={event => setReviewRemarks(event.target.value)} /></label>
          <button className="btn btn-blue" disabled={saving || !reviewRemarks.trim()}>{saving ? 'Saving...' : 'Save review decision'}</button>
        </form>}
        {!review && data.can_submit && <form onSubmit={save}>
          {data.requires_review && <p className="rescan-notice">This observation has entered review. Your correction will require reviewer approval before it replaces the current observation.</p>}
          <fieldset disabled={saving}>
            <legend>Identify the same asset</legend>
            <label>QR code / exact property number<input autoComplete="off" value={qr} onChange={event => { setQr(event.target.value); setMatchedQr(''); }} /></label>
            <div className="rescan-actions"><button type="button" className="btn btn-gray" onClick={() => identify(qr)}>Check asset</button><button type="button" className="btn btn-blue" disabled={!secure} onClick={() => { setCamera(value => !value); setError(''); }}>{camera ? 'Close camera' : 'Scan QR code'}</button></div>
            {!secure && <p>Camera scanning requires HTTPS or localhost. You can enter the exact property number above.</p>}
            {camera && <div className="rescan-camera"><Scanner formats={['qr_code']} sound={false} constraints={{ facingMode: 'environment' }}
              onScan={codes => { if (codes?.[0]?.rawValue) identify(codes[0].rawValue); }} onError={() => { setCamera(false); setError('Camera unavailable. Allow camera access or enter the exact property number.'); }} /></div>}
            {matchedQr && <p role="status">Same asset confirmed.</p>}
          </fieldset>
          <fieldset disabled={saving || !matchedQr}>
            <legend>Corrected observation</legend>
            <label>Observed condition<select required value={form.condition} onChange={event => update('condition', event.target.value)}><option value="">Select condition</option>{data.conditions.map(row => <option key={row.condition_rate_id} value={row.condition_rate_id}>{row.condition_label}</option>)}</select></label>
            <label>Observed location<input required maxLength={255} value={form.location} onChange={event => update('location', event.target.value)} /></label>
            <small>Expected location: {data.expected_location || 'Unassigned'}</small>
            <label>Observation remarks<textarea maxLength={4000} value={form.remarks} onChange={event => update('remarks', event.target.value)} /></label>
            <label>Correction reason<textarea required maxLength={2000} value={form.reason} onChange={event => update('reason', event.target.value)} /></label>
          </fieldset>
          <button className="btn btn-green" disabled={saving || !matchedQr || !form.reason.trim()}>{saving ? 'Saving...' : data.requires_review ? 'Submit corrected observation for review' : 'Save corrected observation'}</button>
        </form>}
        <section aria-label="Rescan history"><h3>Rescan history</h3>{data.history.length ? <ol className="rescan-history">{data.history.map(item => <li key={item.rescan_id}>
          <p><strong>{item.status}</strong> · {formatDateTime(item.created_at)} · {item.submitted_by_name || `User #${item.submitted_by_user_id}`}</p>
          <p>{item.reason}</p><details><summary>Previous and corrected observations</summary><h4>Previous observation</h4>{observation(item.previous_observation)}<h4>Corrected observation</h4>{observation(item.corrected_observation)}</details>
          {item.reviewed_at && <p>Reviewed by {item.reviewed_by_name || `User #${item.reviewed_by_user_id}`} · {formatDateTime(item.reviewed_at)} — {item.review_remarks}</p>}
        </li>)}</ol> : <p>No corrections recorded.</p>}</section>
      </>}
    </div>
  </dialog>, document.body);
}
