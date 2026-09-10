import ScopeQrDialog from './ScopeQrDialog';
import './HelperInvitations.css';
import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import QRCode from 'qrcode';
import { LARAVEL_API_URLS } from './api';

export default function HelperInvitations({ sessions = [], compact = false }) {
  const [sessionId, setSessionId] = useState('');
  const [officeId, setOfficeId] = useState('');
  const [hours, setHours] = useState('24');
  const [data, setData] = useState({ offices: [], invitations: [] });
  const [qr, setQr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const eligible = sessions;
  const selectedId = eligible.some(session => String(session.inventory_count_session_id) === sessionId) ? sessionId : String(eligible[0]?.inventory_count_session_id || '');
  const canInvite = [12, 13, 16].includes(Number(sessions.find(session => String(session.inventory_count_session_id) === selectedId)?.status_id));
  const request = useCallback(async (action, values = {}) => {
    const response = await axios.post(LARAVEL_API_URLS.inventorySessions, { action, session_id: Number(selectedId), ...values }, { withCredentials: true });
    return response.data;
  }, [selectedId]);
  const refresh = useCallback(async () => {
    if (!selectedId) return;
    setBusy(true); setError('');
    try { setData(await request('helper_invitations')); }
    catch (err) { setError(err.response?.data?.message || 'Unable to load invitations.'); }
    finally { setBusy(false); }
  }, [request, selectedId]);
  useEffect(() => { refresh(); }, [refresh]);
  const create = async event => {
    event.preventDefault(); setBusy(true); setError(''); setQr(null);
    try {
      const invitation = await request('helper_invite', { office_id: Number(officeId), expires_hours: Number(hours) });
      const image = await QRCode.toDataURL(invitation.qr_code, { width: 280, margin: 4, errorCorrectionLevel: 'M' });
      setQr({ ...invitation, image, sessionId: selectedId, officeName: data.offices.find(office => String(office.office_id) === officeId)?.office_name || 'Assigned office', sessionName: sessions.find(session => String(session.inventory_count_session_id) === selectedId)?.session_name, hours });
      setData(await request('helper_invitations'));
    } catch (err) { setError(err.response?.data?.message || 'Unable to create the invitation.'); }
    finally { setBusy(false); }
  };
  const revoke = async id => {
    setBusy(true); setError('');
    try {
      setData(await request('helper_revoke', { invitation_id: id }));
      if (qr?.invitation_id === id) setQr(null);
    } catch (err) { setError(err.response?.data?.message || 'Unable to revoke invitation.'); }
    finally { setBusy(false); }
  };
  return <section className="panel helper-invitations" >
    <div className="panel-header-row"><h3>{compact ? 'Helper Assignments' : 'Helpers and Join QR Codes'}</h3><button type="button" className="btn btn-gray" disabled={busy || !selectedId} onClick={refresh}>Refresh Helpers</button></div>
    <p>Share an office QR with helpers. Each enters their own name to join; all scans contribute to this count.</p>
    {!selectedId ? <p>Create or join a planned inventory session to invite helpers.</p> : <>
      {error && <p role="alert">{error} <button type="button" onClick={refresh}>Retry</button></p>}
      {canInvite && <form onSubmit={create} className="inspection-form-grid">
        {sessions.length === 1 ? (compact ? null : <p><strong>Inventory:</strong> {sessions[0].session_name}</p>) : <label>Session<select value={selectedId} disabled={busy} onChange={event => { setSessionId(event.target.value); setOfficeId(''); setQr(null); }}>{eligible.map(session => <option key={session.inventory_count_session_id} value={session.inventory_count_session_id}>{session.session_name}</option>)}</select></label>}
        <label>Assigned office<select value={officeId} required disabled={busy} onChange={event => setOfficeId(event.target.value)}><option value="">Select office</option>{data.offices.map(office => <option key={office.office_id} value={office.office_id}>{office.office_name}</option>)}</select></label>
        <label>Access expires in<select value={hours} onChange={event => setHours(event.target.value)}><option value="4">4 hours</option><option value="24">24 hours</option><option value="72">3 days</option><option value="168">7 days</option></select></label>
        <button className="btn btn-blue" disabled={busy || !officeId}>{busy ? 'Please wait...' : 'Create Scope QR'}</button>
      </form>}
      {qr?.sessionId === selectedId && <ScopeQrDialog qr={qr} onClose={() => setQr(null)} />}
      <div className="table-wrapper"><table className="custom-table"><thead><tr><th>Office</th><th>Joined Helpers</th><th>Access Status</th><th>Expires</th><th>Action</th></tr></thead><tbody>
        {data.invitations.map(invitation => {
          const expired = new Date(invitation.expires_at.replace(' ', 'T')) <= new Date();
          const accessStatus = invitation.revoked_at ? 'Revoked' : expired ? 'Expired' : !canInvite ? 'Count closed' : 'Open to join';
          return <tr key={invitation.id}>
            <td><strong>{invitation.office_name}</strong></td>
            <td>{invitation.members?.length ? <details className="helper-members"><summary>{invitation.members.length} {invitation.members.length === 1 ? 'helper' : 'helpers'}</summary><ul>{invitation.members.map(member => <li key={member.inventory_session_helper_id}><strong>{member.helper_name}</strong><small>{Number(member.total_scans || 0)} scans{member.last_scanned_at ? ` | Last scan: ${member.last_scanned_at}` : ' | No scans yet'}</small></li>)}</ul></details> : <span className="helper-muted">No helpers joined</span>}</td>
            <td><span className={`helper-access-badge ${accessStatus === 'Open to join' ? 'is-open' : ''}`}>{accessStatus}</span></td>
            <td>{invitation.expires_at}</td>
            <td><button type="button" className="btn-mini helper-revoke" disabled={busy || Boolean(invitation.revoked_at)} onClick={() => revoke(invitation.id)}>Revoke scope access</button><small className="helper-muted">Stops all helpers in this scope</small></td>
          </tr>;
        })}
        {!data.invitations.length && <tr><td colSpan="5">{busy ? 'Loading invitations...' : 'No office scope QR codes yet.'}</td></tr>}
      </tbody></table></div>
    </>}
  </section>;
}
