import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import QRCode from 'qrcode';
import ScopeQrDialog from './ScopeQrDialog';
import { LARAVEL_API_URLS } from './api';
import { formatDate, InventoryStatusBadge } from './inventoryPanels/InventoryPanelShared';
import './HelperInvitations.css';

export default function HelperSessionCards({ inventory, onNavigate, isActive, sessionTarget }) {
  const focusedTarget = useRef(null);
  const [cards, setCards] = useState([]);
  const [filter, setFilter] = useState('active');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [qr, setQr] = useState(null);
  const [hours, setHours] = useState('24');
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
      const result = await request('helper_session_qr', { scope_session_id: card.id, expires_hours: Number(hours) });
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
    <p>Helpers join by name and session QR. Progress includes everyone’s scans within each session’s scope.</p>
    <div className="helper-session-toolbar">
    <div className="helper-session-filters" role="group" aria-label="Filter helper sessions">
      <button type="button" aria-pressed={filter === 'active'} onClick={() => setFilter('active')}>Active Sessions <span>{activeCards.length}</span></button>
      <button type="button" aria-pressed={filter === 'completed'} onClick={() => setFilter('completed')}>Completed <span>{completedCards.length}</span></button>
    </div>
    {filter === 'active' && <label className="session-qr-expiry">New QR access expires in<select value={hours} onChange={event => setHours(event.target.value)}><option value="24">24 hours</option><option value="72">3 days</option><option value="168">7 days</option></select></label>}
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="helper-session-grid">{visibleCards.map(card => <article id={`helper-session-${card.id}`} tabIndex={-1} className={`helper-session-card${Number(sessionTarget?.sessionId) === Number(card.id) ? ' is-highlighted' : ''}`} key={card.id}>
      <div className="panel-header-row"><h4>{card.name}</h4><InventoryStatusBadge label={card.status} tone={card.can_join ? 'blue' : 'yellow'} /></div>
      <p><strong>Scope:</strong> {card.scope}</p>
      {String(card.status).toLowerCase() === 'ongoing' && Number(inventory.status_id) === 13 && <p role="status">Session running. Helpers can scan.</p>}
      {filter === 'active' && (String(card.status).toLowerCase() !== 'ongoing' || Number(inventory.status_id) !== 13) && <p>Scanning requires an ongoing session and main inventory.</p>}
      <div className="helper-session-progress"><strong>{card.coverage.scanned}/{card.coverage.target} assets scanned</strong><span>{card.members.length} joined helpers</span></div>
      <progress className="count-progress-bar" value={card.coverage.scanned} max={Math.max(1, card.coverage.target)} aria-label={`${card.name} scan progress`} />
      {filter === 'active' && <div className="count-primary-actions"><button className="btn btn-blue" disabled={busy || !card.can_join} onClick={() => showQr(card)}>Show Join QR</button><button className="btn btn-gray" disabled={busy} onClick={() => revoke(card)}>Revoke QR Access</button></div>}
      <details><summary>View Details</summary><p><strong>Schedule:</strong> {card.scheduled_start_date ? `${formatDate(card.scheduled_start_date)} to ${formatDate(card.scheduled_end_date)}` : 'Not scheduled'}</p>{card.started_at && <p>Started {formatDate(card.started_at)}</p>}<p>Inventory: {inventory.session_name}</p><p>{filter === 'completed' ? 'This helper session is completed. Joining and scanning are closed.' : 'Revoking QR access stops every helper using that session QR.'}</p>{card.members.length ? <ul>{card.members.map(member => <li key={member.inventory_session_helper_id}>{member.helper_name}{member.revoked_at ? ' - access revoked' : ''}</li>)}</ul> : <p>No helpers joined yet.</p>}</details>
    </article>)}</div>
    {!visibleCards.length && <p role="status">{busy ? 'Loading helper sessions...' : error ? 'Unable to show helper sessions. Try Refresh Helpers.' : filter === 'completed' ? 'No completed helper sessions for this year.' : 'No active helper sessions. Create an office or department session in Manage Sessions, or select Completed to view past sessions.'}</p>}
    {qr && isActive && <ScopeQrDialog qr={qr} onClose={() => setQr(null)} />}
  </section>;
}
