import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';

const API_URL = 'http://localhost/PCPE-Inventory-Management-System/api/alerts.php';

const formatMoney = (value) => {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return 'PHP 0';
  return `PHP ${amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
};

const inferType = (rawType = '') => {
  const value = String(rawType || '').trim().toLowerCase();
  if (value.includes('prevent')) return 'preventive';
  if (value.includes('inspect')) return 'inspection';
  if (value.includes('upgrade')) return 'upgrade';
  return 'repair';
};

const inferStatus = (log) => {
  const text = `${log?.remarks || ''} ${log?.maintenance_type || ''}`.toLowerCase();
  if (/resolve|resolved|complete|completed|done/.test(text)) return 'resolved';
  if (/ongoing|progress|started|in-progress/.test(text)) return 'ongoing';
  if (/scheduled|pending/.test(text)) return 'scheduled';
  return 'reported';
};

const prettyType = {
  repair: 'Repair',
  preventive: 'Preventive',
  inspection: 'Inspection',
  upgrade: 'Upgrade'
};

const prettyStatus = {
  reported: 'Reported',
  ongoing: 'Ongoing',
  scheduled: 'Pending / Scheduled',
  resolved: 'Resolved'
};

const Maintenance = ({ userType }) => {
  const canManage = userType === 'Admin' || userType === 'Property Custodian';
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState([]);
  const [assets, setAssets] = useState([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [statusOverrides, setStatusOverrides] = useState({});
  const [form, setForm] = useState({
    asset_id: '',
    maintenance_date: new Date().toISOString().slice(0, 10),
    maintenance_type: 'Repair',
    fault_type: '',
    repair_cost: '',
    downtime_hours: '',
    remarks: ''
  });

  const fetchMaintenance = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await axios.get(API_URL, {
        withCredentials: true,
        params: { action: 'maintenance_logs', limit: 200 }
      });
      setLogs(Array.isArray(res.data?.maintenance_logs) ? res.data.maintenance_logs : []);
      setAssets(Array.isArray(res.data?.maintenance_assets) ? res.data.maintenance_assets : []);
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to load maintenance logs.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchMaintenance();
    const timer = setInterval(() => fetchMaintenance({ silent: true }), 15000);
    return () => clearInterval(timer);
  }, []);

  const normalized = useMemo(
    () =>
      logs.map((log) => {
        const inferredType = inferType(log?.maintenance_type || '');
        const dbStatus = String(log?.maintenance_status || '').trim().toLowerCase();
        const allowed = ['reported', 'ongoing', 'scheduled', 'resolved'];
        const status = allowed.includes(dbStatus) ? dbStatus : inferStatus(log);
        return {
          ...log,
          _type: inferredType,
          _status: status
        };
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
    const scheduled = normalized.filter((l) => l._status === 'scheduled' || l._status === 'reported').length;
    const resolved = normalized.filter((l) => l._status === 'resolved').length;
    const totalCost = normalized.reduce((sum, l) => sum + Number(l.repair_cost || 0), 0);
    return { totalLogs, ongoing, scheduled, resolved, totalCost };
  }, [normalized]);

  const resetForm = () => {
    setForm({
      asset_id: '',
      maintenance_date: new Date().toISOString().slice(0, 10),
      maintenance_type: 'Repair',
      fault_type: '',
      repair_cost: '',
      downtime_hours: '',
      remarks: ''
    });
  };

  const saveLog = async () => {
    if (!canManage) return;
    if (!form.asset_id) {
      setMessageType('error');
      setMessage('Select an asset before saving maintenance log.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        action: 'add_maintenance_log',
        asset_id: Number(form.asset_id),
        maintenance_date: form.maintenance_date,
        maintenance_type: form.maintenance_type,
        fault_type: form.fault_type,
        repair_cost: form.repair_cost === '' ? 0 : Number(form.repair_cost),
        downtime_hours: form.downtime_hours === '' ? 0 : Number(form.downtime_hours),
        remarks: form.remarks
      };
      const res = await axios.post(API_URL, payload, { withCredentials: true });
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance log saved.');
      resetForm();
      setShowForm(false);
      fetchMaintenance({ silent: true });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to save maintenance log.');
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
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance log deleted.');
      fetchMaintenance({ silent: true });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to delete maintenance log.');
    }
  };

  const markStatus = async (logId, status) => {
    if (!canManage) return;
    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'update_maintenance_status',
          maintenance_log_id: Number(logId),
          maintenance_status: status
        },
        { withCredentials: true }
      );
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance status updated.');
      fetchMaintenance({ silent: true });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to update maintenance status.');
    }
  };

  return (
    <div className="app-container maint-track-page">
      <div className="maint-track-head">
        <div>
          <h1><i className="fas fa-tools"></i> Maintenance Tracking</h1>
          <p>Log and monitor asset repair and preventive maintenance schedules</p>
        </div>
      </div>

      {message && (
        <div className={`alert-message ${messageType}`} style={{ marginBottom: '12px' }}>
          <span>{message}</span>
        </div>
      )}

      <div className="maint-track-kpi-grid">
        <article className="maint-kpi navy"><span>Total Logs</span><strong>{kpi.totalLogs}</strong></article>
        <article className="maint-kpi amber"><span>Ongoing</span><strong>{kpi.ongoing}</strong></article>
        <article className="maint-kpi blue"><span>Pending / Scheduled</span><strong>{kpi.scheduled}</strong></article>
        <article className="maint-kpi green"><span>Resolved</span><strong>{kpi.resolved}</strong></article>
        <article className="maint-kpi slate"><span>Total Repair Cost</span><strong>{formatMoney(kpi.totalCost)}</strong></article>
      </div>

      <section className="maint-track-toolbar">
        <div className="maint-type-tabs">
          {['all', 'repair', 'preventive', 'inspection', 'upgrade'].map((type) => (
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
          <option value="reported">Reported</option>
          <option value="ongoing">Ongoing</option>
          <option value="scheduled">Pending / Scheduled</option>
          <option value="resolved">Resolved</option>
        </select>
        <button type="button" className="btn btn-navy maint-log-btn" onClick={() => setShowForm((v) => !v)} disabled={!canManage}>
          <i className="fas fa-plus"></i> {showForm ? 'Close Form' : 'Log Maintenance'}
        </button>
      </section>

      {showForm && (
        <section className="maint-form-panel">
          <div className="near-eol-maintenance-grid">
            <label>
              <span>Asset</span>
              <select
                value={form.asset_id}
                onChange={(e) => setForm((prev) => ({ ...prev, asset_id: e.target.value }))}
                disabled={!canManage || saving}
              >
                <option value="">Select asset</option>
                {assets.map((asset) => (
                  <option key={asset.asset_id} value={asset.asset_id}>
                    {(asset.property_number || `Asset #${asset.asset_id}`)} - {asset.asset_name || 'Unnamed Asset'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Date</span>
              <input
                type="date"
                value={form.maintenance_date}
                onChange={(e) => setForm((prev) => ({ ...prev, maintenance_date: e.target.value }))}
                disabled={!canManage || saving}
              />
            </label>
            <label>
              <span>Type</span>
              <select
                value={form.maintenance_type}
                onChange={(e) => setForm((prev) => ({ ...prev, maintenance_type: e.target.value }))}
                disabled={!canManage || saving}
              >
                <option>Repair</option>
                <option>Preventive</option>
                <option>Inspection</option>
                <option>Upgrade</option>
              </select>
            </label>
            <label>
              <span>Fault Type</span>
              <input type="text" value={form.fault_type} onChange={(e) => setForm((p) => ({ ...p, fault_type: e.target.value }))} disabled={!canManage || saving} />
            </label>
            <label>
              <span>Repair Cost (PHP)</span>
              <input type="number" min="0" step="0.01" value={form.repair_cost} onChange={(e) => setForm((p) => ({ ...p, repair_cost: e.target.value }))} disabled={!canManage || saving} />
            </label>
            <label>
              <span>Downtime (hours)</span>
              <input type="number" min="0" step="0.1" value={form.downtime_hours} onChange={(e) => setForm((p) => ({ ...p, downtime_hours: e.target.value }))} disabled={!canManage || saving} />
            </label>
          </div>
          <label className="near-eol-maintenance-remarks">
            <span>Remarks</span>
            <textarea rows="3" value={form.remarks} onChange={(e) => setForm((p) => ({ ...p, remarks: e.target.value }))} disabled={!canManage || saving}></textarea>
          </label>
          <div className="near-eol-maintenance-actions">
            <button type="button" className="btn btn-blue" onClick={saveLog} disabled={!canManage || saving}>{saving ? 'Saving...' : 'Save Log'}</button>
            <button type="button" className="btn-reset-light" onClick={resetForm} disabled={!canManage || saving}>Reset</button>
          </div>
        </section>
      )}

      <section className="maint-list-panel">
        {loading ? (
          <p className="faculty-empty">Loading maintenance logs...</p>
        ) : filteredLogs.length > 0 ? (
          <div className="maint-log-list">
            {filteredLogs.map((log) => {
              const status = log._status;
              const type = log._type;
              return (
                <article key={log.maintenance_log_id} className="maint-log-item">
                  <div className={`maint-log-icon ${type}`}>
                    <i className="fas fa-wrench"></i>
                  </div>
                  <div className="maint-log-main">
                    <div className="maint-log-tags">
                      <span className={`maint-chip type ${type}`}>{prettyType[type]}</span>
                      <span className={`maint-chip status ${status}`}>{prettyStatus[status]}</span>
                    </div>
                    <h4>{log.asset_name || 'Unnamed Asset'} <small>{log.property_number || `Asset #${log.asset_id}`}</small></h4>
                    <p>
                      Logged: {log.maintenance_date || '-'}
                      {log.fault_type ? ` - Fault: ${log.fault_type}` : ''}
                      {Number(log.downtime_hours || 0) > 0 ? ` - Downtime: ${Number(log.downtime_hours).toFixed(1)}h` : ''}
                    </p>
                  </div>
                  <div className="maint-log-actions">
                    {status !== 'resolved' && (
                      <button
                        type="button"
                        className={`btn-mini ${status === 'ongoing' ? 'btn-mini-green' : 'btn-mini-amber'}`}
                        onClick={() => markStatus(log.maintenance_log_id, status === 'ongoing' ? 'resolved' : 'ongoing')}
                      >
                        {status === 'ongoing' ? 'Resolve' : 'Start'}
                      </button>
                    )}
                    <span className="maint-cost-pill">{formatMoney(log.repair_cost)}</span>
                    <button type="button" className="btn-mini" onClick={() => deleteLog(log.maintenance_log_id)} disabled={!canManage}>Delete</button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="faculty-empty">No maintenance logs match your filters.</p>
        )}
      </section>
    </div>
  );
};

export default Maintenance;
