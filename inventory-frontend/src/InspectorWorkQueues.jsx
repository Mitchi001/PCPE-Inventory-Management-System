import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_BASE_URL } from './api';
import { selectReviewSession } from './inspectorUi';
import { buildInventoryReviewRows } from './inventoryReviewRows';
import { periodReviewRecords, sessionInventoryYear } from './inventoryReviewPeriods';
import { useInventoryCountRecords, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

export default function InspectorWorkQueues({ userInfo, isActive, onNavigate }) {
  const sessions = useInventorySessionsData(userInfo, { enabled: isActive, refreshMs: 20000 });
  const findings = useInventoryCountRecords({ sessionId: 0, view: 'review', enabled: isActive, refreshMs: 20000 });
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [flags, setFlags] = useState({ total: 0, loading: true, error: '' });
  const refreshFlags = useCallback(async () => {
    try {
      const { data } = await axios.get(`${LARAVEL_API_BASE_URL}/unserviceable-assets`, { withCredentials: true, params: { status: 'reported', per_page: 1 } });
      setFlags({ total: Number(data.total || 0), loading: false, error: '' });
    } catch { setFlags(previous => ({ ...previous, loading: false, error: 'Flag counts unavailable. Open Unserviceable Property to retry.' })); }
  }, []);
  const refreshReports = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await axios.get(`${LARAVEL_API_BASE_URL}/unserviceable-reports`, { withCredentials: true });
      setReports(Array.isArray(data.reports) ? data.reports : []);
      setError('');
    } catch {
      setError('Report counts unavailable');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    if (!isActive) return undefined;
    refreshReports();
    refreshFlags();
    const timer = setInterval(() => { refreshReports(); refreshFlags(); }, 20000);
    return () => clearInterval(timer);
  }, [isActive, refreshReports, refreshFlags]);
  const year = sessions.inventoryYear || new Date().getFullYear();
  const currentSessions = sessions.sessions.filter(session => sessionInventoryYear(session) === year);
  const pending = buildInventoryReviewRows(periodReviewRecords(findings.records, currentSessions)).filter(row => row.review.needsReview).length;
  return <section className="panel inspector-work-queues" aria-label="Related work">
    <div className="panel-header-row"><h3>Related work</h3></div>
    <div className="inspector-queue-grid">
      <button type="button" className="inspector-queue-card" onClick={() => onNavigate?.('disposalVerification')}>
        <span>Flagged assets awaiting inspection</span><strong>{flags.error ? 'Unavailable' : flags.loading ? '…' : flags.total}</strong>
        <small>{flags.error || 'Start a physical assessment directly from the flagged-assets list.'}</small>
      </button>
      <button type="button" className="inspector-queue-card" onClick={() => { selectReviewSession(0, 'active'); onNavigate?.('discrepancyValidation'); }}>
        <span>Inventory findings needing review</span><strong>{sessions.error || findings.error ? 'Unavailable' : sessions.loading || findings.loading ? '…' : pending}</strong>
        <small>{sessions.error || findings.error ? 'Open Inventory Review to retry.' : `Current inventory · ${year} · All sessions`}</small>
      </button>
      <button type="button" className="inspector-queue-card" onClick={() => onNavigate?.('disposalVerification', { tab: 'reports' })}>
        <span>Reports awaiting inspections</span><strong>{error ? 'Unavailable' : loading ? '…' : reports.filter(report => report.status === 'inspection').length}</strong>
        <small>{error || 'Reports visible to you · Open Unserviceable Property'}</small>
      </button>
    </div>
  </section>;
}
