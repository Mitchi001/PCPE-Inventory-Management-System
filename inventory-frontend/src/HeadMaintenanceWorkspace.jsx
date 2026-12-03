import { useEffect, useMemo, useRef, useState } from 'react';
import HeadMaintenanceTable, { HeadWorkloadTable } from './HeadMaintenanceTable';
import { headAgendaDate, headCalendarDays, headDateLabel, headMonthLabel, headPriority, headQueue, headQueueCounts, headSpecialization, headTeamRecords, headWorkloads } from './headMaintenancePresentation';
import './HeadMaintenance.css';

const initialFilters = { search: '', technician: 'all', location: 'all', status: 'all' };
export default function HeadMaintenanceWorkspace({ role, logs, technicians, assets, today, tab, onTabChange, loading, loaded, error, onRefresh, onAssign, onView, saving, target, onTargetHandled }) {
  const [filters, setFilters] = useState(initialFilters);
  const [focus, setFocus] = useState('active');
  const [completionMonth, setCompletionMonth] = useState(today.slice(0, 7));
  const [calendarView, setCalendarView] = useState('agenda');
  const [agendaDate, setAgendaDate] = useState(today);
  const [calendarMonth, setCalendarMonth] = useState(today.slice(0, 7));
  const [calendarFilters, setCalendarFilters] = useState(initialFilters);
  const [notice, setNotice] = useState('');
  const handled = useRef(null);
  const records = useMemo(() => headTeamRecords(logs, role), [logs, role]);
  const team = useMemo(() => technicians.filter(technician => technician.technician_specialization === headSpecialization(role)), [technicians, role]);
  const counts = headQueueCounts(records, today);
  const workload = headWorkloads(records, team, completionMonth, today);
  const locations = [...new Set(records.map(log => log.location_name || assets[Number(log.asset_id)]?.location_name || assets[Number(log.asset_id)]?.office_name).filter(Boolean))].sort();
  const filterRecords = (rows, values) => rows.filter(log => {
    const location = log.location_name || assets[Number(log.asset_id)]?.location_name || assets[Number(log.asset_id)]?.office_name;
    const text = [log.asset_name, log.property_number, log.fault_type, log.technician_name, log.requested_by_name].filter(Boolean).join(' ').toLowerCase();
    return (!values.search.trim() || text.includes(values.search.trim().toLowerCase())) && (values.technician === 'all' || String(log.technician_user_id || '') === values.technician)
      && (values.location === 'all' || values.location === location) && (values.status === 'all' || log._status === values.status);
  });
  const queueRows = filterRecords(tab === 'requests' ? records.filter(log => Number(log.requested_by_user_id) > 0) : headQueue(records, focus, today), filters);
  const sortedQueue = tab === 'requests' ? [...queueRows].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))) : headPriority(queueRows, today);
  const calendarRecords = filterRecords(records.filter(log => headAgendaDate(log)), calendarFilters);
  const agendaRows = calendarRecords.filter(log => headAgendaDate(log) === agendaDate);
  const changeTab = value => onTabChange(value);
  const showTechnician = userId => { setFocus('active'); setFilters({ ...initialFilters, technician: String(userId) }); changeTab('scheduledWork'); };

  useEffect(() => {
    if (!target?.key || !loaded || handled.current === target.key) return;
    handled.current = target.key;
    // Synchronize a dashboard navigation request with this queue's local filters.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFocus(['unassigned', 'overdue', 'due_today'].includes(target.stage) ? target.stage : 'active');
    setFilters({ ...initialFilters, technician: target.technicianId ? String(target.technicianId) : 'all', status: ['requested', 'scheduled', 'ongoing'].includes(target.stage) ? target.stage : 'all' });
    setNotice('');
    if (target.maintenanceLogId) {
      const record = records.find(log => Number(log.maintenance_log_id) === Number(target.maintenanceLogId));
      if (record) { if (target.action === 'assign') onAssign(record); else onView(record); }
      else setNotice('This job is no longer in your loaded team records. Review the current queue or refresh maintenance.');
      onTargetHandled?.();
    }
  }, [target, loaded, records, onAssign, onView, onTargetHandled]);

  const renderFilters = (values, update, calendar = false) => <div className="head-maintenance-filters">
    <label>Search<input aria-label={calendar ? 'Search calendar jobs' : 'Search team jobs'} type="search" placeholder="Asset, property number, problem, or technician" value={values.search} onChange={event => update({ ...values, search: event.target.value })}/></label>
    <label>Technician<select aria-label={calendar ? 'Calendar technician' : 'Team job technician'} value={values.technician} onChange={event => update({ ...values, technician: event.target.value })}><option value="all">All technicians</option>{team.map(technician => <option key={technician.user_id} value={technician.user_id}>{technician.full_name || `Technician #${technician.user_id}`}</option>)}</select></label>
    <label>Location<select aria-label={calendar ? 'Calendar location' : 'Team job location'} value={values.location} onChange={event => update({ ...values, location: event.target.value })}><option value="all">All locations</option>{locations.map(location => <option key={location} value={location}>{location}</option>)}</select></label>
    {!calendar && <label>Status<select aria-label="Team job status" value={values.status} onChange={event => update({ ...values, status: event.target.value })}><option value="all">All statuses</option>{(tab === 'requests' ? ['requested', 'scheduled', 'ongoing', 'resolved', 'beyond_repair', 'declined'] : ['requested', 'scheduled', 'ongoing']).map(status => <option key={status} value={status}>{({ beyond_repair: 'Beyond repair' }[status]) || status.charAt(0).toUpperCase() + status.slice(1)}</option>)}</select></label>}
    <button type="button" onClick={() => { update(initialFilters); if (!calendar) setFocus('active'); }}>Clear filters</button>
  </div>;
  const title = { workload: 'Technician Workload', requests: 'Maintenance Requests', scheduledWork: 'Assigned Work', calendar: 'Maintenance Calendar' }[tab] || 'Assigned Work';
  return <section className="head-maintenance-workspace">
    <div className="head-maintenance-panel-heading"><div><h2 tabIndex={-1}>{title}</h2><p>{tab === 'workload' ? 'Compare current assignments and open each technician’s jobs.' : tab === 'calendar' ? 'Plan scheduled work and review dated completion records.' : 'Assign requests and monitor your team’s maintenance work.'}</p></div><button type="button" disabled={loading} onClick={onRefresh}>{loading ? 'Refreshing...' : 'Refresh'}</button></div>
    {error && <div className="head-maintenance-error" role="alert"><p>{error}{loaded ? ' The last loaded records are still shown.' : ''}</p><button type="button" disabled={loading} onClick={onRefresh}>Retry maintenance</button></div>}
    {notice && <p className="head-maintenance-error" role="status">{notice}</p>}
    {logs.length >= 200 && <p className="head-maintenance-note">Showing the latest 200 loaded records. Counts, workload and filters cover these records.</p>}
    {!loaded ? <p role="status">{loading ? 'Loading team maintenance...' : 'Use Retry maintenance to load team records.'}</p> : <>
      {tab === 'workload' && <><div className="head-maintenance-month"><label>Completion month<input aria-label="Workload completion month" type="month" value={completionMonth} onChange={event => { if (event.target.value) setCompletionMonth(event.target.value); }}/></label><span>{team.length} active technicians · Active totals include requested, scheduled and ongoing jobs.</span></div><HeadWorkloadTable rows={workload} monthLabel={headMonthLabel(completionMonth)} onViewJobs={showTechnician}/><p className="head-maintenance-note">Overdue jobs are part of active work. Completed totals use the recorded completion date.</p></>}
      {['scheduledWork', 'requests'].includes(tab) && <>
        {tab === 'scheduledWork' && <div className="head-maintenance-focus" role="group" aria-label="Team queue filters">{[['active', 'All active'], ['unassigned', 'Unassigned'], ['due_today', 'Due Today'], ['overdue', 'Overdue']].map(([key, label]) => <button type="button" key={key} aria-pressed={focus === key} onClick={() => { setFocus(key); setFilters(initialFilters); }}><span>{label}</span><strong>{counts[key]}</strong></button>)}</div>}
        {renderFilters(filters, setFilters)}<p className="head-maintenance-note" role="status">{sortedQueue.length} jobs match these filters.</p><HeadMaintenanceTable logs={sortedQueue} assets={assets} today={today} onAssign={onAssign} onView={onView} saving={saving}/>
      </>}
      {tab === 'calendar' && <>
        <div className="head-maintenance-calendar-toolbar"><div className="head-maintenance-view-switch" role="group" aria-label="Calendar view"><button type="button" aria-pressed={calendarView === 'agenda'} onClick={() => setCalendarView('agenda')}>Daily agenda</button><button type="button" aria-pressed={calendarView === 'month'} onClick={() => setCalendarView('month')}>Month view</button></div><label>{calendarView === 'month' ? 'Month' : 'Date'}<input aria-label={calendarView === 'month' ? 'Calendar month' : 'Agenda date'} type={calendarView === 'month' ? 'month' : 'date'} value={calendarView === 'month' ? calendarMonth : agendaDate} onChange={event => { if (event.target.value) { if (calendarView === 'month') setCalendarMonth(event.target.value); else setAgendaDate(event.target.value); } }}/></label><button type="button" onClick={() => { setAgendaDate(today); setCalendarMonth(today.slice(0, 7)); }}>Today</button></div>
        {renderFilters(calendarFilters, setCalendarFilters, true)}
        {calendarView === 'month' && <div className="head-maintenance-month-grid" aria-label={headMonthLabel(calendarMonth)}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <span key={day} className="head-calendar-weekday">{day}</span>)}{headCalendarDays(calendarMonth).map((date, index) => date ? <button type="button" key={date} aria-pressed={agendaDate === date} aria-label={`${headDateLabel(date)}, ${calendarRecords.filter(log => headAgendaDate(log) === date).length} jobs`} className={date === today ? 'is-today' : ''} onClick={() => setAgendaDate(date)}><strong>{Number(date.slice(-2))}</strong><small>{calendarRecords.filter(log => headAgendaDate(log) === date).length || ''}</small></button> : <span key={`empty-${index}`} />)}</div>}
        <h3 className="head-maintenance-agenda-title">{headDateLabel(agendaDate)}</h3><p className="head-maintenance-note">Scheduled and ongoing jobs use their schedule date. Completed jobs use their recorded completion date. Unscheduled requests stay in Requests.</p><HeadMaintenanceTable logs={agendaRows} assets={assets} today={today} onAssign={onAssign} onView={onView} saving={saving} empty="No scheduled work or dated completions for this day."/>
      </>}
    </>}
  </section>;
}
