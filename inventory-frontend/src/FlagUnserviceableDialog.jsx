import { useRef, useState } from 'react';
import axios from 'axios';
import { invalidateApiCache, LARAVEL_API_URLS } from './api';
import UnserviceableDialog from './UnserviceableDialog';

export default function FlagUnserviceableDialog({ asset, sessionId, onClose, onSaved }) {
  const [location, setLocation] = useState(asset.verification?.observed_location || asset.office_name || '');
  const [reason, setReason] = useState('');
  const [found, setFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const save = async event => {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setError('');
    try {
      const { data } = await axios.post(LARAVEL_API_URLS.unserviceableAssets, { action: 'flag', asset_id: asset.asset_id, session_id: sessionId, observed_location: location.trim(), reason: reason.trim(), asset_found: found }, { withCredentials: true });
      invalidateApiCache(LARAVEL_API_URLS.unserviceableAssets);
      onSaved(data.message);
    } catch (failure) { setError(failure.response?.data?.message || 'Unable to flag the asset. Please try again.'); }
    finally { submitting.current = false; setBusy(false); }
  };
  return <UnserviceableDialog title="Report unserviceable asset" onClose={onClose} busy={busy} footer={<><button type="button" className="ua-secondary" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" form="unserviceable-flag-form" className="ua-primary" disabled={busy || !found || !reason.trim() || !location.trim()}>{busy ? 'Saving...' : 'Flag Unserviceable'}</button></>}>
    <form id="unserviceable-flag-form" onSubmit={save} className="ua-form">
      <div className="ua-identity"><strong>{asset.asset_name || 'Asset'}</strong><span>{asset.property_number || `Asset #${asset.asset_id}`}</span></div>
      <p>This asset will appear in Unserviceable Property for the inspector to assess directly. Inspection will confirm its actual condition.</p>
      <label>Observed location<input required maxLength={255} value={location} disabled={busy} onChange={event => setLocation(event.target.value)} /></label>
      <label>Asset problem / reason<textarea required rows={4} maxLength={4000} value={reason} disabled={busy} placeholder="Describe the damage or fault and why the asset cannot be used." onChange={event => setReason(event.target.value)} /></label>
      <label className="ua-checkbox"><input type="checkbox" required checked={found} disabled={busy} onChange={event => setFound(event.target.checked)} /><span>I physically found this asset and am reporting its observed problem.</span></label>
      <p className="ua-help">This report does not approve disposal or change the end user’s accountability.</p>
      {error && <p className="ua-error" role="alert">{error}</p>}
    </form>
  </UnserviceableDialog>;
}
