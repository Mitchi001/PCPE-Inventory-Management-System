import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import QRCode from 'qrcode';
import ScopeQrDialog from './ScopeQrDialog';
import { LARAVEL_API_URLS } from './api';
import { formatDate, getInventorySessionTone, getSessionScanningMessage, InventoryStatusBadge } from './inventoryPanels/InventoryPanelShared';
import './HelperInvitations.css';

export default function HelperSessionCards({ inventory, onNavigate, isActive, sessionTarget }) {
  const focusedTarget = useRef(null);
  const [cards, setCards] = useState([]);
  const [filter, setFilter] = useState('active');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [qr, setQr] = useState(null);
  const [hours, setHours] = useState({});
  const request = useCallback(async (action, extra = {}) => (await axios.post(LARAVEL_API_URLS.inventorySessions, { action, session_id: inventory.inventory_count_session_id, ...extra }, { withCredentials: true })).data, [inventory.inventory_count_session_id]);
  const refresh = useCallback(async () => {
    setBusy(true); setError('');
    try { setCards((await request('helper_session_cards')).sessions); }
    catch (failure) { setError(failure.response?.data?.message || 'Unable to load helper sessions.'); }
    finally { setBusy(false); }
  }, [request]);
  useEffect(() => {
    if (!isActive) return undefined;
    refresh();
    const timer = window.setInterval(refresh, 20000);
    return () => window.clearInterval(timer);
  }, [refresh, isActive, inventory.status_id, sessionTarget?.key]);
  useEffect(() => {
    if (!isActive || busy || !sessionTarget?.sessionId || focusedTarget.current === sessionTarget.key) return;
    const card = cards.find(item => Number(item.id) === Number(sessionTarget.sessionId));
    if (!card) return;
    const nextFilter = String(card.status).toLowerCase() === 'completed' ? 'completed' : 'active';
    if (filter !== nextFilter) { setFilter(nextFilter); return; }
    const element = document.getElementById(`helper-session-${card.id}`);
    if (element) {
      focusedTarget.current = sessionTarget.key;
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      element.focus({ preventScroll: true });
    }
  }, [cards, busy, filter, isActive, sessionTarget]);
  const showQr = async card => {
    setBusy(true); setError('');
    try {
      const result = await request('helper_session_qr', { scope_session_id: card.id, expires_hours: Number(hours[card.id] || 24) });
      const image = await QRCode.toDataURL(result.qr_code, { width: 280, margin: 4 });
      setQr({ ...result, image, officeName: result.scope_name, sessionName: result.session_name, expiresAt: result.expires_at, sessionScope: true });
    } catch (failure) { setError(failure.response?.data?.message || 'Unable to show session QR.'); }
    finally { setBusy(false); }
  };
  const revoke = async card => {
    setBusy(true); setError('');
    try { await request('helper_session_revoke', { scope_session_id: card.id }); await refresh(); }
    catch (failure) { setError(failure.response?.data?.message || 'Unable to revoke session QR.'); }
    finally { setBusy(false); }
  };
  const activeCards = cards.filter(card => ['planned', 'ongoing', 'paused'].includes(String(card.status).toLowerCase()));
  const completedCards = cards.filter(card => String(card.status).toLowerCase() === 'completed');
  const visibleCards = filter === 'active' ? activeCards : completedCards;
  return <section className="panel helper-session-cards helper-invitations">
    <div className="panel-header-row"><h3>Helper Sessions</h3><div className="count-primary-actions"><button className="btn btn-gray" disabled={busy} onClick={refresh}>Refresh Helpers</button><button className="btn btn-blue" onClick={() => onNavigate?.('inventorySessions')}>Manage Sessions</button></div></div>
    <p>Share a session QR so helpers can join their assigned scope. Open sessions include planned, ongoing, and paused sessions.</p>
    <div className="helper-session-toolbar">
    <div className="helper-session-filters" role="group" aria-label="Filter helper sessions">
      <button type="button" aria-pressed={filter === 'active'} onClick={() => setFilter('active')}>Open Sessions <span>{activeCards.length}</span></button>
      <button type="button" aria-pressed={filter === 'completed'} onClick={() => setFilter('completed')}>Completed <span>{completedCards.length}</span></button>
    </div>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="helper-session-grid">{visibleCards.map(card => <article id={`helper-session-${card.id}`} tabIndex={-1} className={`helper-session-card${Number(sessionTarget?.sessionId) === Number(card.id) ? ' is-highlighted' : ''}`} key={card.id}>
      <div className="helper-session-card-heading"><h4>{card.name}</h4><InventoryStatusBadge label={card.status} tone={getInventorySessionTone(card.status)} /></div>
      <p><strong>Scope:</strong> {card.scope}</p>
      <p className={`helper-session-scanning ${String(card.status).toLowerCase() === 'ongoing' && Number(inventory.status_id) === 13 ? 'is-ready' : ''}`}>{getSessionScanningMessage(card.status, inventory.status_id)}</p>
      <div className="helper-session-progress"><strong>{card.coverage.scanned}/{card.coverage.target} assets scanned</strong><span>{card.members.length} joined helpers</span></div>
      <progress className="count-progress-bar" value={card.coverage.scanned} max={Math.max(1, card.coverage.target)} aria-label={`${card.name} scan progress`} />
      <div className="helper-session-card-footer">
        {filter === 'active' && <button className="btn btn-blue" disabled={busy || !card.can_join} onClick={() => showQr(card)}><i className="fas fa-qrcode" aria-hidden="true" /> Show Join QR</button>}
        <details>
          <summary>Session details{filter === 'active' ? ' & QR access' : ''}</summary>
          <p><strong>Schedule:</strong> {card.scheduled_start_date ? `${formatDate(card.scheduled_start_date)}${card.scheduled_end_date ? ` to ${formatDate(card.scheduled_end_date)}` : ''}` : 'Not scheduled'}</p>
          {card.started_at && <p>Started {formatDate(card.started_at)}</p>}
          <p>Inventory: {inventory.session_name}</p>
          <p>Progress includes everyone's scans within this session's scope. Overlapping sessions can include the same assets.</p>
          {card.members.length ? <ul>{card.members.map(member => <li key={member.inventory_session_helper_id}>{member.helper_name}{member.revoked_at ? ' - access revoked' : ''}</li>)}</ul> : <p>No helpers joined yet.</p>}
          {filter === 'active' ? <div className="helper-session-access-settings">
            <label className="session-qr-expiry">New QR access expires in
              <select value={hours[card.id] || '24'} onChange={event => setHours(previous => ({ ...previous, [card.id]: event.target.value }))}>
                <option value="24">24 hours</option><option value="72">3 days</option><option value="168">7 days</option>
              </select>
            </label>
            <p>Applies when a new QR code is created. Existing codes keep their expiration.</p>
            <p>Revoking access stops every helper using this session QR.</p>
            <button className="btn btn-outline" disabled={busy} onClick={() => revoke(card)}>Revoke QR Access</button>
          </div> : <p>This session is completed. Joining and scanning are closed.</p>}
        </details>
      </div>
    </article>)}</div>
    {!visibleCards.length && <p role="status">{busy ? 'Loading helper sessions...' : error ? 'Unable to show helper sessions. Try Refresh Helpers.' : filter === 'completed' ? 'No completed helper sessions for this year.' : 'No open helper sessions. Create an office or department session in Manage Sessions, or select Completed to view past sessions.'}</p>}
    {qr && isActive && <ScopeQrDialog qr={qr} onClose={() => setQr(null)} />}
  </section>;
}
