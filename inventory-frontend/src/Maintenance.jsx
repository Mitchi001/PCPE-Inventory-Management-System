import { Fragment, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const API_URL = LARAVEL_API_URLS.alerts;

const formatMoney = (value) => {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return 'PHP 0';
  return `PHP ${amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
};

const formatDateSafe = (value) => {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString();
};

const toDateKey = (value) => {
  if (!value) return '';
  const raw = String(value).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const getLocalDateInputValue = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const inferType = (rawType = '') => {
  const value = String(rawType || '').trim().toLowerCase();
  if (value.includes('transfer')) return 'transfer';
  if (value.includes('return')) return 'return';
  if (value.includes('prevent')) return 'preventive';
  if (value.includes('inspect')) return 'inspection';
  if (value.includes('upgrade')) return 'upgrade';
  return 'repair';
};

const inferStatus = (log) => {
  const dbStatus = String(log?.maintenance_status || '').trim().toLowerCase();
  if (dbStatus) return dbStatus;
  const text = `${log?.remarks || ''} ${log?.maintenance_type || ''}`.toLowerCase();
  if (/resolve|resolved|complete|completed|done/.test(text)) return 'resolved';
  if (/ongoing|progress|started|in-progress/.test(text)) return 'ongoing';
  if (/scheduled|pending/.test(text)) return 'scheduled';
  return 'requested';
};

const prettyType = {
  repair: 'Repair',
  return: 'Return',
  transfer: 'Transfer',
  preventive: 'Preventive',
  inspection: 'Inspection',
  upgrade: 'Upgrade'
};

const prettyStatus = {
  requested: 'Requested',
  reported: 'Requested',
  ongoing: 'Ongoing',
  scheduled: 'Scheduled',
  resolved: 'Resolved',
  declined: 'Declined'
};

const technicianSpecializationLabel = (value) => {
  if (value === 'it') return 'IT Equipment';
  if (value === 'non_it') return 'Furniture / Non-IT Equipment';
  return 'Unassigned';
};

const Maintenance = ({ userType }) => {
  const canManage = userType === 'Admin' || userType === 'Property Custodian';
  const canRequest = userType === 'End User';
  const canLogTechnicianMaintenance = userType === 'Technician';
  const canCreateMaintenance = canRequest || canLogTechnicianMaintenance;
  const canWorkAssignedMaintenance = canManage || userType === 'Technician';
  const canUseCalendarChecklist = userType === 'Technician';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [logs, setLogs] = useState([]);
  const [assets, setAssets] = useState([]);
  const [technicians, setTechnicians] = useState([]);

  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('calendar');
  const [selectedCalendarLocation, setSelectedCalendarLocation] = useState('all');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestErrors, setRequestErrors] = useState({});
  const [expandedLogs, setExpandedLogs] = useState({});
  const [requestForm, setRequestForm] = useState({
    asset_id: '',
    maintenance_type: 'Repair',
    issue_description: ''
  });

  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [scheduleErrors, setScheduleErrors] = useState({});
  const [scheduleForm, setScheduleForm] = useState({
    technician_user_id: '',
    technician_name: '',
    technician_contact: '',
    scheduled_date: getLocalDateInputValue(),
    remarks: ''
  });

  const [resolveTarget, setResolveTarget] = useState(null);
  const [resolveErrors, setResolveErrors] = useState({});
  const [resolveForm, setResolveForm] = useState({
    work_done: '',
    date_resolved: getLocalDateInputValue(),
    repair_cost: '',
    follow_up_maintenance_date: '',
    remarks: ''
  });

  const fetchMaintenance = async ({ silent = false, useCache = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const requester = useCache ? getCachedApi : axios.get;
      const res = await requester(API_URL, {
        withCredentials: true,
        params: { action: 'maintenance_logs', limit: 200 }
      });
      setLogs(Array.isArray(res.data?.maintenance_logs) ? res.data.maintenance_logs : []);
      setAssets(Array.isArray(res.data?.maintenance_assets) ? res.data.maintenance_assets : []);
      setTechnicians(Array.isArray(res.data?.maintenance_technicians) ? res.data.maintenance_technicians : []);
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to load maintenance logs.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchMaintenance({ useCache: true });
    const timer = setInterval(() => fetchMaintenance({ silent: true }), 15000);
    return () => clearInterval(timer);
  }, []);

  const normalized = useMemo(
    () =>
      logs.map((log) => {
        const inferredType = inferType(log?.maintenance_type || '');
        const status = inferStatus(log);
        const normalizedStatus = status === 'reported' ? 'requested' : status;
        return { ...log, _type: inferredType, _status: normalizedStatus };
      }),
    [logs]
  );

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalized.filter((log) => {
      const typeMatch = typeFilter === 'all' || log._type === typeFilter;
      const statusMatch = statusFilter === 'all' || log._status === statusFilter;
      const text = `${log.asset_name || ''} ${log.property_number || ''} ${log.fault_type || ''} ${log.maintenance_type || ''}`.toLowerCase();
      const searchMatch = q.length === 0 || text.includes(q);
      return typeMatch && statusMatch && searchMatch;
    });
  }, [normalized, typeFilter, statusFilter, search]);

  const kpi = useMemo(() => {
    const totalLogs = normalized.length;
    const ongoing = normalized.filter((l) => l._status === 'ongoing').length;
    const scheduled = normalized.filter((l) => l._status === 'scheduled' || l._status === 'requested').length;
    const resolved = normalized.filter((l) => l._status === 'resolved').length;
    const totalCost = normalized.reduce((sum, l) => sum + Number(l.repair_cost || 0), 0);
    return { totalLogs, ongoing, scheduled, resolved, totalCost };
  }, [normalized]);

  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const calendarLabel = calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const calendarDates = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const lastDay = new Date(year, month + 1, 0);
    const days = [];

    for (let day = 1; day <= lastDay.getDate(); day += 1) {
      const date = new Date(year, month, day);
      const key = toDateKey(date);
      days.push({ key, day, weekday: date.toLocaleDateString(undefined, { weekday: 'short' }) });
    }

    return days;
  }, [calendarMonth]);

  const getAssetLocationKey = (asset) => {
    const locationId = asset?.location_id || asset?.asset_location_id;
    if (locationId) return `location:${locationId}`;
    const locationName = String(asset?.location_name || asset?.office_name || '').trim();
    return locationName ? `name:${locationName.toLowerCase()}` : 'unassigned';
  };

  const getAssetLocationLabel = (asset) => (
    asset?.location_name || asset?.office_name || 'Unassigned Location'
  );

  const calendarLocationOptions = useMemo(() => {
    const map = new Map();
    assets.forEach((asset) => {
      const key = getAssetLocationKey(asset);
      if (!map.has(key)) {
        map.set(key, {
          key,
          label: getAssetLocationLabel(asset),
          count: 0
        });
      }
      map.get(key).count += 1;
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [assets]);

  useEffect(() => {
    if (selectedCalendarLocation === 'all') return;
    const stillExists = calendarLocationOptions.some((location) => location.key === selectedCalendarLocation);
    if (!stillExists) setSelectedCalendarLocation('all');
  }, [calendarLocationOptions, selectedCalendarLocation]);

  const calendarAssets = useMemo(() => {
    return assets.filter((asset) => (
      selectedCalendarLocation === 'all' || getAssetLocationKey(asset) === selectedCalendarLocation
    ));
  }, [assets, selectedCalendarLocation]);

  const maintenanceByAssetDate = useMemo(() => {
    return normalized.reduce((acc, log) => {
      const assetId = Number(log.asset_id || 0);
      const dateKey = toDateKey(log.maintenance_date);
      if (!assetId || !dateKey) return acc;
      const key = `${assetId}:${dateKey}`;
      if (!acc[key]) acc[key] = [];
      acc[key].push(log);
      return acc;
    }, {});
  }, [normalized]);

  const submitRequest = async () => {
    if (!canCreateMaintenance) return;
    setRequestErrors({});
    setSaving(true);
    try {
      const payload = {
        action: 'add_maintenance_log',
        asset_id: Number(requestForm.asset_id),
        maintenance_type: requestForm.maintenance_type,
        fault_type: requestForm.issue_description,
        maintenance_status: canLogTechnicianMaintenance ? 'ongoing' : 'requested',
        repair_cost: 0
      };
      const res = await axios.post(API_URL, payload, { withCredentials: true });
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || (canLogTechnicianMaintenance ? 'Maintenance work logged.' : 'Maintenance request submitted.'));
      setShowRequestModal(false);
      setRequestForm({
        asset_id: '',
        maintenance_type: 'Repair',
        issue_description: ''
      });
      await fetchMaintenance({ silent: true });
    } catch (err) {
      const apiErrors = err?.response?.data?.errors;
      if (apiErrors && typeof apiErrors === 'object') setRequestErrors(apiErrors);
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to submit maintenance request.');
    } finally {
      setSaving(false);
    }
  };

  const openScheduleModal = (log) => {
    const currentStatus = inferStatus(log) === 'reported' ? 'requested' : inferStatus(log);
    setScheduleTarget(log);
    setScheduleErrors({});
    setScheduleForm({
      technician_user_id: log?.technician_user_id ? String(log.technician_user_id) : '',
      technician_name: log?.technician_name || '',
      technician_contact: log?.technician_contact || '',
      scheduled_date: currentStatus === 'requested' ? getLocalDateInputValue() : (log?.maintenance_date || getLocalDateInputValue()).slice(0, 10),
      remarks: log?.remarks || ''
    });
  };

  const saveSchedule = async () => {
    if (!canManage || !scheduleTarget) return;
    setScheduleErrors({});
    setSaving(true);
    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'schedule_maintenance_request',
          maintenance_log_id: Number(scheduleTarget.maintenance_log_id),
          technician_user_id: Number(scheduleForm.technician_user_id),
          technician_name: scheduleForm.technician_name,
          technician_contact: scheduleForm.technician_contact,
          scheduled_date: scheduleForm.scheduled_date,
          remarks: scheduleForm.remarks
        },
        { withCredentials: true }
      );
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance request scheduled.');
      setScheduleTarget(null);
      await fetchMaintenance({ silent: true });
    } catch (err) {
      const apiErrors = err?.response?.data?.errors;
      if (apiErrors && typeof apiErrors === 'object') setScheduleErrors(apiErrors);
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to schedule request.');
    } finally {
      setSaving(false);
    }
  };

  const startScheduled = async (log) => {
    if (!canWorkAssignedMaintenance) return;
    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'update_maintenance_status',
          maintenance_log_id: Number(log.maintenance_log_id),
          maintenance_status: 'ongoing'
        },
        { withCredentials: true }
      );
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance started.');
      await fetchMaintenance({ silent: true });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to start maintenance.');
    }
  };

  const declineRequested = async (log) => {
    if (!canManage) return;
    if (!window.confirm('Decline this maintenance request?')) return;
    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'update_maintenance_status',
          maintenance_log_id: Number(log.maintenance_log_id),
          maintenance_status: 'declined'
        },
        { withCredentials: true }
      );
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance request declined.');
      await fetchMaintenance({ silent: true });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to decline request.');
    }
  };

  const openResolveModal = (log) => {
    setResolveTarget(log);
    setResolveErrors({});
    setResolveForm({
      work_done: '',
      date_resolved: getLocalDateInputValue(),
      repair_cost: Number(log?.repair_cost || 0) > 0 ? String(log.repair_cost) : '',
      follow_up_maintenance_date: '',
      remarks: log?.remarks || ''
    });
  };

  const saveResolve = async () => {
    if (!canWorkAssignedMaintenance || !resolveTarget) return;
    setResolveErrors({});
    setSaving(true);
    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'resolve_maintenance_log',
          maintenance_log_id: Number(resolveTarget.maintenance_log_id),
          work_done: resolveForm.work_done,
          date_resolved: resolveForm.date_resolved,
          repair_cost: Number(resolveForm.repair_cost || 0),
          follow_up_maintenance_date: resolveForm.follow_up_maintenance_date,
          remarks: resolveForm.remarks
        },
        { withCredentials: true }
      );
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance marked as resolved.');
      setResolveTarget(null);
      await fetchMaintenance({ silent: true });
    } catch (err) {
      const apiErrors = err?.response?.data?.errors;
      if (apiErrors && typeof apiErrors === 'object') setResolveErrors(apiErrors);
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to resolve maintenance.');
    } finally {
      setSaving(false);
    }
  };

  const deleteLog = async (maintenanceLogId) => {
    if (!canManage) return;
    if (!window.confirm('Delete this maintenance log?')) return;

    try {
      const res = await axios.post(
        API_URL,
        { action: 'delete_maintenance_log', maintenance_log_id: Number(maintenanceLogId) },
        { withCredentials: true }
      );
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance log deleted.');
      await fetchMaintenance({ silent: true });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to delete maintenance log.');
    }
  };

  const handleTechnicianSelect = (userId) => {
    const selected = technicians.find((t) => String(t.user_id) === String(userId));
    setScheduleForm((prev) => ({
      ...prev,
      technician_user_id: userId,
      technician_name: selected?.full_name || '',
      technician_contact: selected?.contact_number || ''
    }));
  };

  const completeFromCalendar = (log) => {
    if (!canUseCalendarChecklist || log?._status !== 'ongoing') return;
    setActiveTab('requests');
    openResolveModal(log);
  };

  const toggleExpanded = (logId) => {
    setExpandedLogs((prev) => ({
      ...prev,
      [logId]: !prev[logId]
    }));
  };

  const moveCalendarMonth = (delta) => {
    setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  };

  const requiredTechnicianSpecialization = scheduleTarget?.required_technician_specialization || '';
  const matchingTechnicians = technicians.filter((tech) => {
    const specialization = tech.technician_specialization || '';
    return !requiredTechnicianSpecialization || specialization === '' || specialization === requiredTechnicianSpecialization;
  });
  const technicianOptions = matchingTechnicians.length > 0 ? matchingTechnicians : technicians;

  return (
    <div className="app-container maint-track-page">
      <div className="maint-track-head">
        <div>
          <h1><i className="fas fa-tools"></i> Maintenance Tracking</h1>
          <p>{canManage ? 'Manage requests, scheduling, and repair resolution workflow' : 'Submit maintenance requests for your assigned assets'}</p>
        </div>
      </div>

      {message && (
        <div className={`alert-message ${messageType}`} style={{ marginBottom: '12px' }}>
          <span>{message}</span>
        </div>
      )}

      {canManage && (
        <div className="maint-track-kpi-grid">
          <article className="maint-kpi navy"><span>Total Logs</span><strong>{kpi.totalLogs}</strong></article>
          <article className="maint-kpi amber"><span>Ongoing</span><strong>{kpi.ongoing}</strong></article>
          <article className="maint-kpi blue"><span>Requested / Scheduled</span><strong>{kpi.scheduled}</strong></article>
          <article className="maint-kpi green"><span>Resolved</span><strong>{kpi.resolved}</strong></article>
          <article className="maint-kpi slate"><span>Total Repair Cost</span><strong>{formatMoney(kpi.totalCost)}</strong></article>
        </div>
      )}

      <section className="maint-view-tabs">
        <button type="button" className={activeTab === 'calendar' ? 'active' : ''} onClick={() => setActiveTab('calendar')}>
          <i className="far fa-calendar-alt"></i> Calendar
        </button>
        <button type="button" className={activeTab === 'requests' ? 'active' : ''} onClick={() => setActiveTab('requests')}>
          <i className="fas fa-clipboard-list"></i> Requests
        </button>
      </section>

      {activeTab === 'calendar' && (
        <section className="maint-calendar-panel">
          <div className="maint-calendar-head">
            <div>
              <h3>Maintenance Calendar</h3>
              <p>{canUseCalendarChecklist ? 'Select a location, then check off assigned ongoing work for each asset.' : 'Select a location to review maintained and pending assets by date.'}</p>
            </div>
            <div className="maint-calendar-nav">
              <button type="button" onClick={() => moveCalendarMonth(-1)} aria-label="Previous month">
                <i className="fas fa-chevron-left"></i>
              </button>
              <strong>{calendarLabel}</strong>
              <button type="button" onClick={() => moveCalendarMonth(1)} aria-label="Next month">
                <i className="fas fa-chevron-right"></i>
              </button>
            </div>
          </div>
          <div className="maint-calendar-controls">
            <label>
              <span>Location</span>
              <select
                value={selectedCalendarLocation}
                onChange={(e) => setSelectedCalendarLocation(e.target.value)}
              >
                <option value="all">All Locations</option>
                {calendarLocationOptions.map((location) => (
                  <option key={location.key} value={location.key}>
                    {location.label} ({location.count})
                  </option>
                ))}
              </select>
            </label>
            <div className="maint-calendar-legend">
              <span><i className="resolved"></i> Maintained</span>
              <span><i className="ongoing"></i> Ongoing</span>
              <span><i className="scheduled"></i> Scheduled</span>
              <span><i className="empty"></i> No maintenance</span>
            </div>
          </div>
          <div className="maint-asset-calendar-wrap">
            <div
              className="maint-asset-calendar-grid"
              style={{ gridTemplateColumns: `minmax(230px, 1.35fr) repeat(${calendarDates.length}, minmax(28px, 1fr))` }}
            >
              <div className="maint-asset-calendar-corner">Asset</div>
              {calendarDates.map((day) => (
                <div key={day.key} className={`maint-asset-calendar-date ${day.key === todayKey ? 'today' : ''}`}>
                  <strong>{day.day}</strong>
                  <small>{day.weekday}</small>
                </div>
              ))}
              {calendarAssets.map((asset) => (
                <Fragment key={asset.asset_id}>
                  <div key={`asset-${asset.asset_id}`} className="maint-asset-calendar-asset">
                    <strong>{asset.asset_name || 'Unnamed Asset'}</strong>
                    <small>{asset.property_number || `Asset #${asset.asset_id}`} - {getAssetLocationLabel(asset)}</small>
                  </div>
                  {calendarDates.map((day) => {
                    const dayLogs = maintenanceByAssetDate[`${Number(asset.asset_id)}:${day.key}`] || [];
                    const log = dayLogs.find((item) => item._status === 'ongoing')
                      || dayLogs.find((item) => item._status === 'resolved')
                      || dayLogs.find((item) => item._status === 'scheduled')
                      || dayLogs.find((item) => item._status === 'requested')
                      || dayLogs[0];
                    const status = log?._status || 'empty';
                    const isToday = day.key === todayKey;
                    const canCheck = !!log && canUseCalendarChecklist && status === 'ongoing';
                    const title = log
                      ? `${asset.asset_name || 'Asset'} - ${prettyStatus[status] || status}`
                      : `${asset.asset_name || 'Asset'} - no maintenance`;
                    return (
                      <label
                        key={`${asset.asset_id}-${day.key}`}
                        className={`maint-asset-calendar-check ${status} ${isToday ? 'today' : ''}`}
                        title={title}
                      >
                        <input
                          type="checkbox"
                          checked={status === 'resolved'}
                          disabled={!canCheck || saving}
                          onChange={(e) => {
                            if (e.target.checked && log) completeFromCalendar(log);
                          }}
                        />
                      </label>
                    );
                  })}
                </Fragment>
              ))}
            </div>
            {calendarAssets.length === 0 && (
              <p className="faculty-empty">No assets found for this location.</p>
            )}
          </div>
        </section>
      )}

      {activeTab === 'requests' && (
        <>
          <section className="maint-track-toolbar">
            <div className="maint-type-tabs">
              {['all', 'repair', 'return', 'transfer'].map((type) => (
                <button
                  key={type}
                  type="button"
                  className={typeFilter === type ? 'active' : ''}
                  onClick={() => setTypeFilter(type)}
                >
                  {type === 'all' ? 'All' : prettyType[type]}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="maint-search"
              placeholder="Search asset..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="maint-status-filter">
              <option value="all">All Statuses</option>
              <option value="requested">Requested</option>
              <option value="scheduled">Scheduled</option>
              <option value="ongoing">Ongoing</option>
              <option value="resolved">Resolved</option>
              <option value="declined">Declined</option>
            </select>
            {canCreateMaintenance && (
              <button type="button" className="btn btn-navy maint-log-btn" onClick={() => setShowRequestModal(true)}>
                <i className="fas fa-plus"></i> {canLogTechnicianMaintenance ? 'Log Maintenance' : 'Request Maintenance'}
              </button>
            )}
          </section>

      {showRequestModal && (
        <div className="maint-modal-overlay" onClick={() => !saving && setShowRequestModal(false)}>
          <section className="maint-form-panel maint-form-modal" onClick={(e) => e.stopPropagation()}>
            <div className="maint-form-head">
              <h3>{canLogTechnicianMaintenance ? 'Log Maintenance Work' : 'Request Maintenance'}</h3>
              <button type="button" className="maint-form-close" onClick={() => setShowRequestModal(false)} disabled={saving}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="maint-form-grid maint-form-style2">
              <label className="maint-full">
                <span>Maintenance Type <em>*</em></span>
                <div className="maint-modal-type-tabs">
                  {['Repair'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      className={requestForm.maintenance_type === type ? 'active' : ''}
                      onClick={() => setRequestForm((prev) => ({ ...prev, maintenance_type: type }))}
                      disabled={saving}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </label>
              <label className="maint-full">
                <span>Asset <em>*</em></span>
                <select
                  value={requestForm.asset_id}
                  onChange={(e) => setRequestForm((prev) => ({ ...prev, asset_id: e.target.value }))}
                  disabled={saving}
                >
                  <option value="">-- Select asset --</option>
                  {assets.map((asset) => (
                    <option key={asset.asset_id} value={asset.asset_id}>
                      {(asset.property_number || `Asset #${asset.asset_id}`)} - {asset.asset_name || 'Unnamed Asset'}
                    </option>
                  ))}
                </select>
                {requestErrors.asset_id ? <small className="maint-field-error">{requestErrors.asset_id}</small> : null}
              </label>
              <label className="maint-full">
                <span>{canLogTechnicianMaintenance ? 'Work / Issue Description' : 'Description / Issue'} <em>*</em></span>
                <textarea
                  rows="4"
                  placeholder={canLogTechnicianMaintenance ? 'Describe the maintenance work or issue...' : 'Describe the issue...'}
                  value={requestForm.issue_description}
                  onChange={(e) => setRequestForm((prev) => ({ ...prev, issue_description: e.target.value }))}
                  disabled={saving}
                />
                {requestErrors.fault_type ? <small className="maint-field-error">{requestErrors.fault_type}</small> : null}
              </label>
            </div>
            <div className="maint-form-actions">
              <button type="button" className="btn-reset-light" onClick={() => setShowRequestModal(false)} disabled={saving}>Cancel</button>
              <button type="button" className="btn btn-navy maint-save-btn" onClick={submitRequest} disabled={saving}>{saving ? 'Saving...' : (canLogTechnicianMaintenance ? 'Start Maintenance' : 'Save Request')}</button>
            </div>
          </section>
        </div>
      )}

      {scheduleTarget && (
        <div className="maint-modal-overlay" onClick={() => !saving && setScheduleTarget(null)}>
          <section className="maint-form-panel maint-form-modal" onClick={(e) => e.stopPropagation()}>
            <div className="maint-form-head">
              <h3>Schedule Maintenance</h3>
              <button type="button" className="maint-form-close" onClick={() => setScheduleTarget(null)} disabled={saving}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="maint-form-grid maint-form-style2">
              <label className="maint-full">
                <span>Technician Name <em>*</em></span>
                <select
                  value={scheduleForm.technician_user_id}
                  onChange={(e) => handleTechnicianSelect(e.target.value)}
                  disabled={saving}
                >
                  <option value="">-- Select technician --</option>
                  {technicianOptions.map((tech) => (
                    <option key={tech.user_id} value={tech.user_id}>
                      {(tech.full_name || `User #${tech.user_id}`)} - {technicianSpecializationLabel(tech.technician_specialization)}
                    </option>
                  ))}
                </select>
                {requiredTechnicianSpecialization ? (
                  <small>
                    Required: {technicianSpecializationLabel(requiredTechnicianSpecialization)}
                  </small>
                ) : null}
                {scheduleErrors.technician_user_id ? <small className="maint-field-error">{scheduleErrors.technician_user_id}</small> : null}
                {scheduleErrors.technician_name ? <small className="maint-field-error">{scheduleErrors.technician_name}</small> : null}
              </label>
              <label>
                <span>Contact Number</span>
                <input
                  type="text"
                  value={scheduleForm.technician_contact}
                  onChange={(e) => setScheduleForm((prev) => ({ ...prev, technician_contact: e.target.value }))}
                  disabled={saving}
                />
                {scheduleErrors.technician_contact ? <small className="maint-field-error">{scheduleErrors.technician_contact}</small> : null}
              </label>
              <label>
                <span>Scheduled Date <em>*</em></span>
                <input
                  type="date"
                  value={scheduleForm.scheduled_date}
                  onChange={(e) => setScheduleForm((prev) => ({ ...prev, scheduled_date: e.target.value }))}
                  disabled={saving}
                />
                {scheduleErrors.scheduled_date ? <small className="maint-field-error">{scheduleErrors.scheduled_date}</small> : null}
              </label>
              <label className="maint-full">
                <span>Additional Notes (Remarks)</span>
                <textarea
                  rows="3"
                  value={scheduleForm.remarks}
                  onChange={(e) => setScheduleForm((prev) => ({ ...prev, remarks: e.target.value }))}
                  disabled={saving}
                />
                {scheduleErrors.remarks ? <small className="maint-field-error">{scheduleErrors.remarks}</small> : null}
              </label>
            </div>
            <div className="maint-form-actions">
              <button type="button" className="btn-reset-light" onClick={() => setScheduleTarget(null)} disabled={saving}>Cancel</button>
              <button type="button" className="btn btn-navy maint-save-btn" onClick={saveSchedule} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
            </div>
          </section>
        </div>
      )}

      {resolveTarget && (
        <div className="maint-modal-overlay" onClick={() => !saving && setResolveTarget(null)}>
          <section className="maint-form-panel maint-form-modal" onClick={(e) => e.stopPropagation()}>
            <div className="maint-form-head">
              <h3>Resolve Maintenance</h3>
              <button type="button" className="maint-form-close" onClick={() => setResolveTarget(null)} disabled={saving}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="maint-form-grid maint-form-style2">
              <label className="maint-full">
                <span>Work Done <em>*</em></span>
                <textarea
                  rows="4"
                  placeholder="Describe what was done..."
                  value={resolveForm.work_done}
                  onChange={(e) => setResolveForm((prev) => ({ ...prev, work_done: e.target.value }))}
                  disabled={saving}
                />
                {resolveErrors.work_done ? <small className="maint-field-error">{resolveErrors.work_done}</small> : null}
              </label>
              <label>
                <span>Date Resolved</span>
                <input
                  type="date"
                  value={resolveForm.date_resolved}
                  onChange={(e) => setResolveForm((prev) => ({ ...prev, date_resolved: e.target.value }))}
                  disabled={saving}
                />
                {resolveErrors.date_resolved ? <small className="maint-field-error">{resolveErrors.date_resolved}</small> : null}
              </label>
              <label>
                <span>Cost (PHP)</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={resolveForm.repair_cost}
                  onChange={(e) => setResolveForm((prev) => ({ ...prev, repair_cost: e.target.value }))}
                  disabled={saving}
                />
                {resolveErrors.repair_cost ? <small className="maint-field-error">{resolveErrors.repair_cost}</small> : null}
              </label>
              <label className="maint-full">
                <span>Follow Up Maintenance Schedule (Optional)</span>
                <input
                  type="date"
                  value={resolveForm.follow_up_maintenance_date}
                  onChange={(e) => setResolveForm((prev) => ({ ...prev, follow_up_maintenance_date: e.target.value }))}
                  disabled={saving}
                />
                {resolveErrors.follow_up_maintenance_date ? <small className="maint-field-error">{resolveErrors.follow_up_maintenance_date}</small> : null}
              </label>
            </div>
            <div className="maint-form-actions">
              <button type="button" className="btn-reset-light" onClick={() => setResolveTarget(null)} disabled={saving}>Cancel</button>
              <button type="button" className="btn btn-navy maint-save-btn" onClick={saveResolve} disabled={saving}>{saving ? 'Saving...' : 'Mark as Resolved'}</button>
            </div>
          </section>
        </div>
      )}

      <section className="maint-list-panel">
        {loading ? (
          <p className="faculty-empty">Loading maintenance logs...</p>
        ) : filteredLogs.length > 0 ? (
          <div className="maint-log-list">
            {filteredLogs.map((log) => {
              const status = log._status;
              const type = log._type;
              const actionLabel = status === 'requested' && canManage ? 'Accept' : status === 'scheduled' ? 'Start' : status === 'ongoing' ? 'Resolve' : '';
              const scheduledDisplay = (status === 'scheduled' || status === 'ongoing' || status === 'resolved') ? formatDateSafe(log.maintenance_date) : '-';
              const isExpanded = !!expandedLogs[log.maintenance_log_id];
              const canDeclineLog = canManage && ['requested', 'scheduled'].includes(status);
              const canDeleteLog = canManage && ['requested', 'declined'].includes(status);
              return (
                <article key={log.maintenance_log_id} className="maint-log-item">
                  <div className={`maint-log-icon ${type}`}>
                    <i className="fas fa-wrench"></i>
                  </div>
                  <div className="maint-log-main">
                    <div className="maint-log-tags">
                      <span className={`maint-chip type ${type}`}>{prettyType[type]}</span>
                      <span className={`maint-chip status ${status}`}>{prettyStatus[status] || status}</span>
                    </div>
                    <h4 className="maint-log-title">
                      {log.asset_name || 'Unnamed Asset'} <small>{log.property_number || `Asset #${log.asset_id}`}</small>
                    </h4>
                    <p className="maint-log-meta">
                      Requested: {formatDateSafe(log.created_at)}
                      {' · '}Scheduled: {scheduledDisplay}
                    </p>
                    {isExpanded && (
                      <div className="maint-log-details">
                        <div className="maint-detail-item">
                          <p className="maint-detail-label"><i className="far fa-file-alt"></i> Description / Issue</p>
                          <p className="maint-detail-value">{log.fault_type || '-'}</p>
                        </div>
                        <div className="maint-detail-item">
                          <p className="maint-detail-label"><i className="far fa-user"></i> Technician</p>
                          <p className="maint-detail-value">
                            {log.technician_name || '-'}
                            {log.technician_contact ? ` · ${log.technician_contact}` : ''}
                          </p>
                        </div>
                        <div className="maint-detail-item">
                          <p className="maint-detail-label">Remarks</p>
                          <p className="maint-detail-value"><em>"{log.remarks || '-'}"</em></p>
                        </div>
                        <div className="maint-detail-foot">
                          {log.requested_by_name ? `Requested by: ${log.requested_by_name}` : ''}
                          {' · '}Resolved: {formatDateSafe(log.resolved_at)}
                          {status === 'resolved' ? ` · Work Done: ${log.work_done || '-'}` : ''}
                          {status === 'resolved' ? ` · Follow Up: ${formatDateSafe(log.follow_up_maintenance_date)}` : ''}
                          {Number(log.downtime_hours || 0) > 0 ? ` · Downtime: ${Number(log.downtime_hours).toFixed(1)}h` : ''}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="maint-log-actions">
                    {canWorkAssignedMaintenance && actionLabel && (
                      <button
                        type="button"
                        className={`btn-mini ${status === 'ongoing' ? 'btn-mini-green' : 'btn-mini-amber'}`}
                        onClick={() => {
                          if (status === 'requested') openScheduleModal(log);
                          if (status === 'scheduled') startScheduled(log);
                          if (status === 'ongoing') openResolveModal(log);
                        }}
                      >
                        {actionLabel}
                      </button>
                    )}
                    {canDeclineLog && (
                      <button type="button" className="btn-mini" onClick={() => declineRequested(log)}>
                        Decline
                      </button>
                    )}
                    {status === 'resolved' && <span className="maint-cost-pill">{formatMoney(log.repair_cost)}</span>}
                    {canDeleteLog && <button type="button" className="btn-mini" onClick={() => deleteLog(log.maintenance_log_id)}>Delete</button>}
                    <button type="button" className="btn-mini" onClick={() => toggleExpanded(log.maintenance_log_id)}>
                      {isExpanded ? 'Hide' : 'Details'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="faculty-empty">No maintenance logs match your filters.</p>
        )}
      </section>
        </>
      )}
    </div>
  );
};

export default Maintenance;
