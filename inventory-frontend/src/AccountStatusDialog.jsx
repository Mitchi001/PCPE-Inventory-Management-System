import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import AdminDialog from './AdminDialog';

const labels = { active_assets: 'Assigned assets', open_inspections: 'Open inspections', open_repairs: 'Open repairs' };

export default function AccountStatusDialog({ user, onClose, onSaved }) {
  const [result, setResult] = useState({ counts: null, error: '' });
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const active = Number(user.status_id) === 16;
  useEffect(() => {
    let current = true;
    axios.get(LARAVEL_API_URLS.users, { withCredentials: true, params: { mode: 'responsibilities', user_id: user.user_id } })
      .then(response => { if (current) setResult({ counts: response.data, error: '' }); })
      .catch(error => { if (current) setResult({ counts: null, error: error.response?.data?.message || 'Linked responsibilities could not load. Please retry.' }); });
    return () => { current = false; };
  }, [user.user_id, retry]);
  const blocked = active && result.counts && Object.keys(labels).some(key => Number(result.counts[key] || 0) > 0);
  const submit = async () => {
    if (pending.current || !result.counts || blocked) return;
    pending.current = true; setSaving(true);
    try {
      await axios.post(LARAVEL_API_URLS.users, { action: 'set_status', user_id: user.user_id, status_id: active ? 17 : 16 }, { withCredentials: true });
      onSaved(active ? 'Account deactivated' : 'Account reactivated');
    } catch (error) { setResult(current => ({ ...current, error: error.response?.data?.message || error.response?.data?.error || 'Account status could not be saved. Please retry.' })); }
    finally { pending.current = false; setSaving(false); }
  };
  return <AdminDialog title={active ? 'Deactivate account' : 'Reactivate account'} className="admin-account-status-dialog" busy={saving} onClose={onClose}
    footer={<><button type="button" className="btn btn-gray" disabled={saving} onClick={onClose}>Cancel</button><button type="button" className="btn btn-blue" disabled={saving || !result.counts || blocked} onClick={submit}>{saving ? 'Saving...' : active ? 'Deactivate account' : 'Reactivate account'}</button></>}>
    <p><strong>{[user.first_name, user.last_name].filter(Boolean).join(' ') || user.username}</strong><span className="admin-secondary">{user.username}</span></p>
    {!result.counts && !result.error && <p role="status">Checking linked responsibilities...</p>}
    {result.counts && <dl className="admin-responsibility-counts">{Object.entries(labels).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{Number(result.counts[key] || 0)}</dd></div>)}</dl>}
    {blocked ? <p className="admin-notice">Reassign or complete these responsibilities before deactivating this account.</p>
      : result.counts && <p>{active ? 'This user will no longer be able to sign in. Their historical records will be preserved.' : 'This user will be able to sign in with their existing account.'}</p>}
    {result.error && <div className="admin-inline-error" role="alert"><p>{result.error}</p>{!result.counts && <button type="button" className="btn btn-gray" onClick={() => { setResult({ counts: null, error: '' }); setRetry(value => value + 1); }}>Retry responsibilities</button>}</div>}
  </AdminDialog>;
}
