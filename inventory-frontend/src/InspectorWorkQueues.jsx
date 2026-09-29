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
  const refreshReports = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await axios.get(`${LARAVEL_API_BASE_URL}/shared-unserviceable-reports`, { withCredentials: true });
      setReports(Array.isArray(data.reports) ? data.reports : []);
      setError('');
    } catch {
      setError('Report counts unavailable');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    if (!isActive) return undefined;
    refreshReports();
    const timer = setInterval(refreshReports, 20000);
    return () => clearInterval(timer);
  }, [isActive, refreshReports]);
  const year = sessions.inventoryYear || new Date().getFullYear();
  const currentSessions = sessions.sessions.filter(session => sessionInventoryYear(session) === year);
  const pending = buildInventoryReviewRows(periodReviewRecords(findings.records, currentSessions)).filter(row => row.review.needsReview).length;
  return <section className="panel inspector-work-queues" aria-label="Related work">
    <div className="panel-header-row"><h3>Related work</h3><button type="button" className="btn btn-gray" disabled={loading || sessions.loading || findings.loading} onClick={() => { sessions.refresh(); findings.refresh(); refreshReports(); }}>Refresh queues</button></div>
    <div className="inspector-queue-grid">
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
