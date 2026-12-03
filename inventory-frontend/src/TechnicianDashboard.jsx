import PageTitleCard from './PageTitleCard';
import HeadTechnicianDashboard from './HeadTechnicianDashboard';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import { maintenanceDate, maintenanceOverdueDays, technicianDashboardData } from './maintenancePresentation';
import './TechnicianDashboard.css';

const statusLabel = { requested: 'Requested', scheduled: 'Scheduled', ongoing: 'Ongoing', resolved: 'Resolved', beyond_repair: 'Beyond Repair' };
const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const formatDate = value => {
  const key = maintenanceDate(value);
  return key ? new Date(`${key}T00:00:00`).toLocaleDateString() : 'Not recorded';
};

export default function TechnicianDashboard({ onNavigate, userInfo = {} }) {
  return String(userInfo.user_type || '').toLowerCase().includes('head technician')
    ? <HeadTechnicianDashboard onNavigate={onNavigate} userInfo={userInfo} />
    : <PersonalTechnicianDashboard onNavigate={onNavigate} userInfo={userInfo} />;
}

function PersonalTechnicianDashboard({ onNavigate, userInfo }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const [today, setToday] = useState(localDate);
  const mounted = useRef(false);
  const sequence = useRef(0);
  const isHead = String(userInfo.user_type || '').toLowerCase().includes('head technician');
  const name = [userInfo.first_name, userInfo.last_name].filter(Boolean).join(' ').trim() || userInfo.username || 'Technician';

  const refresh = useCallback(async (silent = false) => {
    const request = ++sequence.current;
    if (!silent) setLoading(true);
    try {
      const response = await axios.get(LARAVEL_API_URLS.alerts, { withCredentials: true, params: { action: 'maintenance_logs', limit: 200 } });
      if (!mounted.current || request !== sequence.current) return;
      setLogs(Array.isArray(response.data?.maintenance_logs) ? response.data.maintenance_logs : []);
      setLoaded(true);
      setMessage('');
      setUpdatedAt(new Date());
      setToday(localDate());
    } catch (error) {
      if (mounted.current && request === sequence.current) setMessage(error?.response?.data?.message || 'Unable to refresh maintenance. Check your connection and retry.');
    } finally {
      if (mounted.current && request === sequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    refresh();
    const update = () => refresh(true);
    const interval = window.setInterval(update, 20000);
    window.addEventListener('maintenance:changed', update);
    return () => { mounted.current = false; window.clearInterval(interval); window.removeEventListener('maintenance:changed', update); };
  }, [refresh]);

  const data = useMemo(() => technicianDashboardData(logs, today), [logs, today]);
  const nextJob = data.priority[0];
  const SummaryCard = isHead ? 'article' : 'button';
  const openWork = (stage = 'active', log = null) => onNavigate?.(isHead ? 'maintenanceAssigned' : 'maintenanceWork', { stage, maintenanceLogId: log?.maintenance_log_id });
  const openHistory = (log, stage = 'active') => onNavigate?.(isHead ? 'maintenanceRequests' : 'maintenanceHistory', { stage, maintenanceLogId: log?.maintenance_log_id });
  const kpis = [
    { label: 'Active assignments', count: data.active.length, stage: 'active', hint: 'Requested, scheduled, and ongoing' },
    { label: 'Scheduled today', count: data.scheduledToday.length, stage: 'due_today', hint: 'Open jobs scheduled for today' },
    { label: 'Ongoing', count: data.active.filter(log => log._status === 'ongoing').length, stage: 'ongoing', hint: 'Work already started' },
    { label: 'Overdue', count: data.overdue.length, stage: 'overdue', hint: 'Open jobs past their scheduled date' },
    { label: 'Completed this month', count: data.completedMonth.length, stage: 'resolved', hint: 'Resolved and Beyond Repair outcomes' },
  ];

  return <div className="app-container technician-page technician-overview">
    <PageTitleCard><div><h2>Dashboard</h2><p>Your maintenance work and priorities</p></div></PageTitleCard>
    <section className="tech-hero">
      <div><span>{isHead ? 'Maintenance overview' : 'Technician workspace'}</span><h1>Hello, {name}</h1><p>Review priorities and open a job to continue your maintenance work.</p></div>
      <div className="tech-hero-actions">
        <button type="button" className="btn btn-navy" onClick={() => openWork()}>Open work queue</button>
        <div className="tech-refresh"><span>{updatedAt ? `Last updated ${updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : loaded ? 'Maintenance loaded' : loading ? 'Loading maintenance...' : 'Maintenance unavailable'}</span><button type="button" disabled={loading} onClick={() => refresh()}>{loading ? 'Refreshing...' : 'Refresh'}</button></div>
      </div>
    </section>
    {message && <div className="tech-load-error" role="alert"><span>{message}</span><button type="button" disabled={loading} onClick={() => refresh()}>Retry</button></div>}
    {logs.length >= 200 && <p className="tech-limit-note">Showing the latest 200 records. Counts and priorities cover these loaded records.</p>}
    <section className="tech-kpi-grid" aria-label="Maintenance summary" aria-busy={loading}>
      {kpis.map(item => <SummaryCard type={isHead ? undefined : 'button'} key={item.stage} className={item.stage === 'overdue' && item.count > 0 ? 'is-overdue' : ''} onClick={isHead ? undefined : () => item.stage === 'resolved' ? openHistory(null, 'resolved') : openWork(item.stage)}>
        <span>{item.label}</span><strong>{loaded ? item.count : '--'}</strong><small>{item.hint}</small>
      </SummaryCard>)}
    </section>
    <p className="tech-summary-note">Scheduled today, ongoing, and overdue are groups within active assignments. A job can appear in more than one group.</p>
    {!loaded ? <section className="tech-panel"><p role="status">{loading ? 'Loading your assignments...' : 'Use Retry to load your assignments.'}</p></section> : <section className="tech-dashboard-grid">
      <div className="tech-panel tech-next-panel">
        <div className="tech-panel-head"><h2>Priority work</h2><button type="button" onClick={() => openWork()}>View all work</button></div>
        {nextJob ? <>
          <div className="tech-next-job">
            <div className="tech-job-badges"><span className={`tech-status ${nextJob._status}`}>{statusLabel[nextJob._status]}</span>
              {maintenanceOverdueDays(nextJob, today) > 0 && <span className="tech-status overdue">{maintenanceOverdueDays(nextJob, today)} days overdue</span>}
            </div>
            <h3>{nextJob.asset_name || 'Unnamed asset'}</h3>
            <dl><div><dt>Property number</dt><dd>{nextJob.property_number || 'Not recorded'}</dd></div><div><dt>Scheduled date</dt><dd>{nextJob._status === 'requested' ? 'Not scheduled yet' : formatDate(nextJob.maintenance_date)}</dd></div></dl>
            <p>{nextJob.fault_type || 'No issue description provided.'}</p>
            <button type="button" className="btn btn-navy" onClick={() => openWork('active', nextJob)}>Review job</button>
          </div>
          <p className="tech-priority-note">Past scheduled dates come first, followed by ongoing and upcoming work.</p>
          {data.priority.length > 1 && <div className="tech-work-list"><h3>Other active jobs</h3>{data.priority.slice(1, 4).map(log => <button key={log.maintenance_log_id} type="button" onClick={() => openWork('active', log)}><span><strong>{log.asset_name || 'Unnamed asset'} / {log.property_number || 'No property number'}</strong><small>{statusLabel[log._status]} / Scheduled: {log._status === 'requested' ? 'Not scheduled' : formatDate(log.maintenance_date)}</small></span><span aria-hidden="true">&rarr;</span></button>)}</div>}
        </> : <div className="tech-empty"><h3>No active assignments</h3><p>Refresh to check for new work, or review saved maintenance outcomes.</p><button type="button" onClick={() => openHistory()}>View history</button></div>}
      </div>
      <div className="tech-panel">
        <div className="tech-panel-head"><h2>Recent outcomes</h2><button type="button" onClick={() => openHistory()}>View history</button></div>
        <div className="tech-work-list">{data.completed.slice(0, 4).map(log => <button key={log.maintenance_log_id} type="button" onClick={() => openHistory(log)}><span><strong>{log.asset_name || 'Unnamed asset'} / {log.property_number || 'No property number'}</strong><small>{statusLabel[log._status]} / Completed: {formatDate(log.resolved_at || log.completed_at)}</small><small>Condition: {log.resulting_condition_label || 'Not recorded'}</small></span><span aria-hidden="true">&rarr;</span></button>)}</div>
        {data.completed.length === 0 && <div className="tech-empty"><h3>No completed work yet</h3><p>Submitted maintenance outcomes will appear here.</p></div>}
      </div>
    </section>}
  </div>;
}
