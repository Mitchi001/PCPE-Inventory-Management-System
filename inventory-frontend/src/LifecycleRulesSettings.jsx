import { useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, invalidateApiCache } from './api';

const fields = [
  ['warning_threshold_percent', 'Useful-life warning threshold (%)', 1, 99],
  ['frequent_repair_threshold', 'Completed repairs that trigger escalation', 1, 50],
  ['repair_window_months', 'Repair-history period (months)', 1, 60]
];

export default function LifecycleRulesSettings() {
  const [current, setCurrent] = useState(null);
  const [parameters, setParameters] = useState({});
  const [history, setHistory] = useState([]);
  const [preview, setPreview] = useState(null);
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = async () => {
    const { data } = await axios.get(LARAVEL_API_URLS.lifecycleRules, { withCredentials: true });
    setCurrent(data); setParameters(data.parameters); setHistory(data.history || []);
  };
  useEffect(() => { load().catch(error => setMessage(error.response?.data?.message || 'Unable to load lifecycle rules.')); }, []);
  const submit = async event => {
    event.preventDefault(); setBusy(true); setMessage(''); setConfirmed(false); setPreview(null);
    try {
      const { data } = await axios.post(LARAVEL_API_URLS.lifecycleRules, { action: 'preview', ...parameters }, { withCredentials: true });
      setPreview(data);
    } catch (error) { setMessage(error.response?.data?.message || 'Unable to preview rules.'); }
    finally { setBusy(false); }
  };
  const apply = async () => {
    setBusy(true); setMessage('');
    try {
      const { data } = await axios.post(LARAVEL_API_URLS.lifecycleRules, { action: 'apply', preview_token: preview.preview_token, reason: reason.trim(), confirmed }, { withCredentials: true });
      invalidateApiCache(); setPreview(null); setReason(''); setConfirmed(false);
      await load(); setMessage(data.message);
    } catch (error) { setMessage(error.response?.data?.message || 'Unable to apply rules.'); setPreview(null); setConfirmed(false); }
    finally { setBusy(false); }
  };
  return <section className="admin-settings-section lifecycle-rules-settings" aria-label="Lifecycle Rules">
    <h4>Lifecycle Rules{current ? ` — Version ${current.version}` : ''}</h4>
    <p className="lifecycle-rules-intro">Set approved thresholds to flag assets for review. Preview the impact before applying changes.</p>
    <details className="lifecycle-rules-guidance">
      <summary>How lifecycle rules work</summary>
      <p>These rules flag assets for review; they do not approve replacement or disposal. Critical remains at 100% useful life and Overdue above 100%. Condition escalation remains fixed. Accountability and verification findings require separate action and do not increase physical lifecycle risk.</p>
      <p>Useful life follows the asset-specific value, then classification life, then the default in System Settings.</p>
    </details>
    {message && <p role="status">{message}</p>}
    {current && <form onSubmit={submit}>
      <div className="lifecycle-rule-fields">
      {fields.map(([key, label, min, max]) => <div className="form-group" key={key}>
        <label htmlFor={`rule-${key}`}>{label} ({min}–{max})</label>
        <input id={`rule-${key}`} className="form-control" type="number" min={min} max={max} step="1" required disabled={busy} value={parameters[key] ?? ''} onChange={event => { setParameters({ ...parameters, [key]: event.target.value === '' ? '' : Number(event.target.value) }); setPreview(null); setConfirmed(false); }} />
        <small>Current: {current.parameters[key]}</small>
      </div>)}
      </div>
      <button className="btn btn-primary" disabled={busy || fields.every(([key]) => Number(parameters[key]) === current.parameters[key])}>{busy ? 'Working…' : 'Preview Impact'}</button>
    </form>}
    {preview && <div>
      <h4>Preview: {preview.affected} affected of {preview.evaluated} active assets</h4>
      <p>No assessments or notifications have been changed. Preview expires after 10 minutes; changes to rules or asset findings require a new preview.</p>
      <div style={{ maxHeight: 350, overflow: 'auto' }}><table className="inventory-table"><thead><tr><th>Asset</th><th>Current risk</th><th>Proposed risk</th><th>Current findings</th><th>Proposed findings</th></tr></thead><tbody>
        {preview.changes.map(row => <tr key={row.asset_id}><td>{row.property_number || `Asset #${row.asset_id}`}</td><td>{row.before.replaceAll('_', ' ')}</td><td>{row.after.replaceAll('_', ' ')}</td><td>{row.before_rules.join('; ') || 'None'}</td><td>{row.after_rules.join('; ') || 'None'}</td></tr>)}
      </tbody></table></div>
      <label htmlFor="lifecycle-change-reason">Reason / approval reference</label>
      <textarea id="lifecycle-change-reason" className="form-control" maxLength={1000} disabled={busy} value={reason} onChange={event => setReason(event.target.value)} />
      <label><input type="checkbox" disabled={busy} checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> I reviewed the impact and confirm these approved parameters should be applied.</label>
      <button type="button" className="btn btn-primary" disabled={busy || !confirmed || !reason.trim()} onClick={apply}>Apply Rules and Recalculate</button>
    </div>}
    <details><summary>Rule version history</summary>{history.map(row => <p key={row.version}><strong>Version {row.version}</strong> — {row.created_at} — {row.created_by ? `Admin #${row.created_by}` : 'Initial defaults'}<br />{row.reason}<br />{fields.map(([key, label]) => `${label}: ${JSON.parse(row.parameters_json)[key]}`).join(' · ')}</p>)}</details>
  </section>;
}
