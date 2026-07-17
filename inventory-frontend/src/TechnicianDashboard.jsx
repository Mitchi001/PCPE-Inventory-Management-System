import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi } from './api';

const API_URL = LARAVEL_API_URLS.alerts;

const statusLabel = {
  requested: 'Requested',
  reported: 'Requested',
  scheduled: 'Scheduled',
  ongoing: 'Ongoing',
  resolved: 'Resolved',
  declined: 'Declined'
};

const formatDate = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10) || '-';
  return date.toLocaleDateString();
};

const normalizeStatus = (value) => {
  const status = String(value || '').trim().toLowerCase();
  return status === 'reported' ? 'requested' : (status || 'requested');
};

const TechnicianDashboard = ({ onNavigate }) => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;

    const fetchAssignedWork = async () => {
      try {
        setLoading(true);
        const res = await getCachedApi(API_URL, {
          withCredentials: true,
          params: { action: 'maintenance_logs', limit: 200 }
        });
        if (active) {
          setLogs(Array.isArray(res.data?.maintenance_logs) ? res.data.maintenance_logs : []);
        }
      } catch (error) {
        if (active) setMessage(error?.response?.data?.message || 'Unable to load assigned maintenance.');
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchAssignedWork();
    const timer = window.setInterval(fetchAssignedWork, 20000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const normalized = useMemo(
    () => logs.map((log) => ({ ...log, _status: normalizeStatus(log.maintenance_status) })),
    [logs]
  );

  const activeJobs = normalized.filter((log) => ['scheduled', 'ongoing'].includes(log._status));
  const completedJobs = normalized.filter((log) => log._status === 'resolved');
  const nextJob = [...activeJobs].sort((a, b) => String(a.maintenance_date || '').localeCompare(String(b.maintenance_date || '')))[0] || null;
  const todayKey = new Date().toISOString().slice(0, 10);
  const dueToday = activeJobs.filter((log) => String(log.maintenance_date || '').slice(0, 10) === todayKey);

  return (
    <div className="app-container technician-page">
      <section className="tech-hero">
        <div>
          <span>Technician Workspace</span>
          <h1>Assigned Maintenance</h1>
          <p>Review today&apos;s work, track ongoing repairs, and complete assigned maintenance from one focused view.</p>
        </div>
        <button type="button" className="btn btn-navy" onClick={() => onNavigate?.('maintenance')}>
          <i className="fas fa-calendar-check"></i> Open Calendar
        </button>
      </section>

      {message && <div className="alert-message error"><span>{message}</span></div>}

      <section className="tech-kpi-grid">
        <article><span>Assigned</span><strong>{normalized.length}</strong></article>
        <article><span>Due Today</span><strong>{dueToday.length}</strong></article>
        <article><span>Ongoing</span><strong>{activeJobs.filter((log) => log._status === 'ongoing').length}</strong></article>
        <article><span>Completed</span><strong>{completedJobs.length}</strong></article>
      </section>

      <section className="tech-dashboard-grid">
        <div className="tech-panel tech-next-panel">
          <div className="tech-panel-head">
            <h2>Next Job</h2>
            <button type="button" onClick={() => onNavigate?.('maintenance')}>View All</button>
          </div>
          {loading ? (
            <p className="faculty-empty">Loading assigned work...</p>
          ) : nextJob ? (
            <div className="tech-next-job">
              <span className={`tech-status ${nextJob._status}`}>{statusLabel[nextJob._status] || nextJob._status}</span>
              <h3>{nextJob.asset_name || 'Unnamed Asset'}</h3>
              <p>{nextJob.property_number || `Asset #${nextJob.asset_id}`} · {formatDate(nextJob.maintenance_date)}</p>
              <small>{nextJob.fault_type || 'No issue description provided.'}</small>
            </div>
          ) : (
            <p className="faculty-empty">No scheduled or ongoing maintenance assigned.</p>
          )}
        </div>

        <div className="tech-panel">
          <div className="tech-panel-head">
            <h2>Active Work</h2>
          </div>
          <div className="tech-work-list">
            {activeJobs.slice(0, 6).map((log) => (
              <button key={log.maintenance_log_id} type="button" onClick={() => onNavigate?.('maintenance')}>
                <span className={`tech-dot ${log._status}`}></span>
                <span>
                  <strong>{log.asset_name || 'Unnamed Asset'}</strong>
                  <small>{formatDate(log.maintenance_date)} · {statusLabel[log._status] || log._status}</small>
                </span>
              </button>
            ))}
            {!loading && activeJobs.length === 0 && <p className="faculty-empty">No active work right now.</p>}
          </div>
        </div>
      </section>
    </div>
  );
};

export default TechnicianDashboard;
