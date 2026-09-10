import { useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import { InventoryStatusBadge } from './inventoryPanels/InventoryPanelShared';

export default function DashboardHelperSessions({ inventory, isActive, onNavigate, refreshKey }) {
  const [result, setResult] = useState({ id: null, sessions: [], error: '' });
  const sessionId = inventory.inventory_count_session_id;
  useEffect(() => {
    if (!isActive || !sessionId) return undefined;
    let cancelled = false;
    axios.post(LARAVEL_API_URLS.inventorySessions, { action: 'helper_session_cards', session_id: sessionId }, { withCredentials: true })
      .then(response => { if (!cancelled) setResult({ id: sessionId, sessions: response.data?.sessions || [], error: '' }); })
      .catch(failure => { if (!cancelled) setResult({ id: sessionId, sessions: [], error: failure.response?.data?.message || 'Unable to load helper session progress.' }); });
    return () => { cancelled = true; };
  }, [sessionId, isActive, refreshKey]);
  const activeSessions = result.sessions.filter(session => ['planned', 'ongoing', 'paused'].includes(String(session.status).trim().toLowerCase()));
  return <section className="panel">
    <div className="panel-header-row"><h3>Helper Session Progress</h3><button className="btn-mini" onClick={() => onNavigate?.('inventorySessions')}>Manage Sessions</button></div>
    {result.id !== sessionId ? <p>Loading helper sessions...</p> : result.error ? <p role="alert">{result.error}</p> : !activeSessions.length
      ? <div className="clerk-dashboard-empty"><p>No active helper sessions. Open Manage Sessions to create a session or view completed sessions.</p></div>
      : <div className="clerk-helper-progress-list">{activeSessions.map(session => <button key={session.id} onClick={() => onNavigate?.('clerkInventorySessions', { sessionId: Number(session.id) })}>
        <span className="clerk-helper-progress-heading"><strong>{session.name}</strong><InventoryStatusBadge label={session.status} /></span>
        <span>{session.coverage.scanned}/{session.coverage.target} assets counted · {new Set(session.members.map(member => member.inventory_session_helper_id)).size} joined helpers</span>
        <progress value={session.coverage.scanned} max={Math.max(1, session.coverage.target)} aria-label={`${session.name} asset coverage`} />
      </button>)}</div>}
  </section>;
}
