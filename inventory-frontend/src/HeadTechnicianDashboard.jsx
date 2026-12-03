import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import PageTitleCard from './PageTitleCard';
import { LARAVEL_API_URLS } from './api';
import HeadMaintenanceTable, { HeadWorkloadTable } from './HeadMaintenanceTable';
import { headMonthLabel, headPriority, headQueueCounts, headSpecialization, headTeamName, headTeamRecords, headToday, headWorkloads } from './headMaintenancePresentation';
import './HeadMaintenance.css';

export default function HeadTechnicianDashboard({ userInfo, onNavigate }) {
  const [data, setData] = useState({ logs: [], technicians: [], assets: [] });
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [today, setToday] = useState(headToday);
  const generation = useRef(0);
  const role = userInfo.user_type;
  const team = headTeamName(role);
  const refresh = useCallback(async (silent = false) => {
    const id = ++generation.current;
    setToday(headToday());
    if (!silent) setLoading(true);
    try {
      const response = await axios.get(LARAVEL_API_URLS.alerts, { withCredentials: true, params: { action: 'maintenance_logs', limit: 200 } });
      if (id !== generation.current) return;
      const list = key => Array.isArray(response.data?.[key]) ? response.data[key] : [];
      setData({ logs: list('maintenance_logs'), technicians: list('maintenance_technicians'), assets: list('maintenance_assets') });
      setLoaded(true); setError('');
    } catch (failure) { if (id === generation.current) setError(failure.response?.data?.message || 'Team maintenance could not refresh. Please retry.'); }
    finally { if (id === generation.current) setLoading(false); }
  }, []);
  useEffect(() => {
    refresh();
    const update = () => refresh(true);
    const timer = window.setInterval(update, 20000);
    window.addEventListener('maintenance:changed', update);
    return () => { generation.current += 1; window.clearInterval(timer); window.removeEventListener('maintenance:changed', update); };
  }, [refresh]);
  const records = headTeamRecords(data.logs, role);
  const counts = headQueueCounts(records, today);
  const technicians = data.technicians.filter(technician => technician.technician_specialization === headSpecialization(role));
  const workload = headWorkloads(records, technicians, today.slice(0, 7), today);
  const assets = Object.fromEntries(data.assets.map(asset => [Number(asset.asset_id), asset]));
  const openQueue = options => onNavigate?.('maintenanceAssigned', options);
  return <div className="app-container head-technician-dashboard">
    <PageTitleCard><div><h2>{team} Maintenance Overview</h2><p>Assign requests, balance technician workload, and follow overdue jobs.</p></div></PageTitleCard>
    <div className="head-maintenance-dashboard-actions"><button type="button" disabled={!loaded} onClick={() => openQueue({ stage: 'unassigned' })}>Review unassigned requests</button><button type="button" onClick={() => onNavigate?.('maintenanceWorkload')}>Technician workload</button><button type="button" onClick={() => onNavigate?.('users')}>Manage technicians</button><button type="button" disabled={loading} onClick={() => refresh()}>{loading ? 'Refreshing...' : 'Refresh'}</button></div>
    {error && <div className="head-maintenance-error" role="alert"><p>{error}{loaded ? ' The last loaded records are still shown.' : ''}</p><button type="button" disabled={loading} onClick={() => refresh()}>Retry maintenance</button></div>}
    {data.logs.length >= 200 && <p className="head-maintenance-note">Counts and priorities cover the latest 200 loaded records.</p>}
    <div className="head-maintenance-summary" aria-label="Team maintenance summary" aria-busy={loading}>{[['unassigned', 'Unassigned'], ['due_today', 'Due Today'], ['overdue', 'Overdue'], ['active', 'Active Work']].map(([key, label]) => <button type="button" key={key} disabled={!loaded} className={key === 'overdue' && counts[key] ? 'has-overdue' : ''} onClick={() => openQueue({ stage: key })}><span>{label}</span><strong>{loaded ? counts[key] : loading ? '…' : 'Unavailable'}</strong><small>View matching jobs →</small></button>)}</div>
    <p className="head-maintenance-note">Due today and overdue are scheduled or ongoing jobs. Unscheduled requests remain awaiting assignment.</p>
    <section className="head-maintenance-workspace"><div className="head-maintenance-panel-heading"><h2>Priority work</h2><button type="button" disabled={!loaded} onClick={() => openQueue({ stage: 'active' })}>View all work</button></div>{loaded ? <HeadMaintenanceTable logs={headPriority(records, today).slice(0, 5)} assets={assets} today={today} onAssign={log => openQueue({ maintenanceLogId: log.maintenance_log_id, action: 'assign' })} onView={log => openQueue({ maintenanceLogId: log.maintenance_log_id })} empty="No active jobs for your team."/> : <p>{loading ? 'Loading team jobs...' : 'Use Retry maintenance to load team jobs.'}</p>}</section>
    <section className="head-maintenance-workspace"><div className="head-maintenance-panel-heading"><h2>Team workload</h2><button type="button" onClick={() => onNavigate?.('maintenanceWorkload')}>View full workload</button></div>{loaded && <HeadWorkloadTable rows={workload.slice(0, 5)} monthLabel={headMonthLabel(today.slice(0, 7))} onViewJobs={technicianId => openQueue({ stage: 'active', technicianId })}/>}</section>
  </div>;
}
