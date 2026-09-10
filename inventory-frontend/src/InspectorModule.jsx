import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import PaginatedTable from './PaginatedTable';
import { groupInspectionAssignments } from './inspectionGroups';
import './InspectionGroups.css';
import { formatInspectorDate as formatDate } from './inspectorUi';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const today = () => new Date().toISOString().slice(0, 10);
const formatCurrencyPhp = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '-';
  return amount.toLocaleString(undefined, {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2
  });
};
const isManagerRole = (role) => role === 'Property Custodian';
const isDeliveryInspection = (item) => Number(item?.group_asset_count || 0) > 1 || String(item?.inspection_scope || '') === 'Delivery';
const isReturnInspection = (item) => {
  const scope = String(item?.inspection_scope || '').trim().toLowerCase();
  const reason = String(item?.reason_for_inspection || '').trim().toLowerCase();
  return scope === 'return' || reason.includes('returned asset');
};
const assignmentTitle = (item) => {
  if (isReturnInspection(item)) return `Returned Asset Inspection - ${item.asset_name || 'Unnamed Asset'}`;
  if (!isDeliveryInspection(item)) return item.asset_name || 'Unnamed Asset';
  const supplier = item.supplier_name || 'Delivery Inspection';
  const po = item.po_number ? `PO ${item.po_number}` : (item.delivery_code || '');
  return [supplier, po].filter(Boolean).join(' - ');
};
const assignmentSubtitle = (item) => {
  if (!isDeliveryInspection(item)) return `${item.property_number || `Asset #${item.asset_id}`} - ${item.current_location || '-'}`;
  const count = Number(item.group_asset_count || 0);
  return `${count || 1} asset${count === 1 ? '' : 's'}${item.delivery_code ? ` - ${item.delivery_code}` : ''}`;
};
const latestReturnRequest = (records = []) => {
  return [...records]
    .filter((row) => String(row?.maintenance_type || '').toLowerCase().includes('return'))
    .sort((a, b) => String(b.created_at || b.maintenance_date || '').localeCompare(String(a.created_at || a.maintenance_date || '')))[0] || null;
};
const returnOutcomeFromCondition = (conditionId) => {
  const id = Number(conditionId || 0);
  if (id >= 5) {
    return {
      label: 'For Disposal Review',
      detail: 'Recommend disposal review after return approval and physical receipt. Disposal approval remains separate.',
      tone: 'danger'
    };
  }
  if (id === 4) {
    return {
      label: 'For Repair',
      detail: 'Recommend repair after the custodian approves and physically receives the return.',
      tone: 'warning'
    };
  }
  if (id > 0) {
    return {
      label: 'Suitable for Reissuance',
      detail: 'The asset becomes available only after return approval and physical receipt.',
      tone: 'success'
    };
  }
  return {
    label: 'Select Return Condition',
    detail: 'The next asset status will appear after choosing the returned asset condition.',
    tone: 'neutral'
  };
};

const InspectorModule = ({ userInfo, mode = 'dashboard', isActive = true, onNavigate }) => {
  const API_URL = LARAVEL_API_URLS.inspections;
  const canManage = isManagerRole(userInfo?.user_type);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadErrors, setLoadErrors] = useState({});
  const [message, setMessage] = useState({ text: '', type: 'success' });
  const [dashboard, setDashboard] = useState({ stats: {}, assigned_inspections: [], recent_inspections: [] });
  const [assignments, setAssignments] = useState([]);
  const [history, setHistory] = useState([]);
  const [inspectors, setInspectors] = useState([]);
  const [assets, setAssets] = useState([]);
  const [conditions, setConditions] = useState([]);
  const [detail, setDetail] = useState(null);
  const [assetGroup, setAssetGroup] = useState(null);
  const [groupLoading, setGroupLoading] = useState(false);
  const [groupError, setGroupError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(mode === 'assigned' ? 'active' : '');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [form, setForm] = useState({
    inspection_date: today(),
    observed_location: '',
    observed_condition_rate_id: '',
    identity_verified: false,
    location_verified: false,
    condition_verified: false,
    findings: '',
    remarks: ''
  });
  const [assignmentForm, setAssignmentForm] = useState({
    asset_id: '',
    assigned_to_user_id: '',
    priority: 'Normal',
    reason_for_inspection: ''
  });

  const showMessage = useCallback((text, type = 'success') => {
    setMessage({ text, type });
  }, []);

  useEffect(() => {
    if (!message.text) return undefined;
    const timer = setTimeout(() => setMessage({ text: '', type: 'success' }), 3500);
    return () => clearTimeout(timer);
  }, [message.text]);

  const fetchDashboard = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await getCachedApi(API_URL, { withCredentials: true }, { ttlMs: 12000 });
      setDashboard(res.data || {});
      setLoadErrors(prev => ({ ...prev, dashboard: '' }));
    } catch (error) {
      setLoadErrors(prev => ({ ...prev, dashboard: error.response?.data?.message || 'Unable to load inspection records. Please retry.' }));
      showMessage(error.response?.data?.message || 'Unable to load inspections.', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [API_URL, showMessage]);

  const fetchAssignments = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await getCachedApi(API_URL, {
        withCredentials: true,
        params: { action: 'assignments' }
      }, { ttlMs: 12000 });
      setAssignments(Array.isArray(res.data?.assignments) ? res.data.assignments : []);
      setConditions(Array.isArray(res.data?.conditions) ? res.data.conditions : []);
      setLoadErrors(prev => ({ ...prev, assigned: '' }));
    } catch (error) {
      setLoadErrors(prev => ({ ...prev, assigned: error.response?.data?.message || 'Unable to load inspection records. Please retry.' }));
      showMessage(error.response?.data?.message || 'Unable to load assigned inspections.', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [API_URL, showMessage]);

  const fetchHistory = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await getCachedApi(API_URL, {
        withCredentials: true,
        params: { action: 'history' }
      }, { ttlMs: 12000 });
      setHistory(Array.isArray(res.data?.records) ? res.data.records : []);
      setLoadErrors(prev => ({ ...prev, history: '' }));
    } catch (error) {
      setLoadErrors(prev => ({ ...prev, history: error.response?.data?.message || 'Unable to load inspection records. Please retry.' }));
      showMessage(error.response?.data?.message || 'Unable to load inspection history.', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [API_URL, showMessage]);

  const fetchOptions = useCallback(async () => {
    if (!canManage) return;
    try {
      const res = await getCachedApi(API_URL, {
        withCredentials: true,
        params: { action: 'options' }
      }, { ttlMs: 20000 });
      setInspectors(Array.isArray(res.data?.inspectors) ? res.data.inspectors : []);
      setAssets(Array.isArray(res.data?.assets) ? res.data.assets : []);
      setConditions(Array.isArray(res.data?.conditions) ? res.data.conditions : []);
    } catch (error) {
      showMessage(error.response?.data?.message || 'Unable to load assignment options.', 'error');
    }
  }, [API_URL, canManage, showMessage]);

  useEffect(() => {
    if (!isActive) return undefined;
    fetchDashboard({ silent: mode !== 'dashboard' });
    if (mode === 'assigned' || mode === 'manage') fetchAssignments();
    if (mode === 'history' || mode === 'manage') fetchHistory({ silent: mode === 'manage' });
    fetchOptions();
    const timer = setInterval(() => {
      fetchDashboard({ silent: true });
      if (mode === 'assigned' || mode === 'manage') fetchAssignments({ silent: true });
      if (mode === 'history' || mode === 'manage') fetchHistory({ silent: true });
    }, 20000);
    return () => clearInterval(timer);
  }, [fetchAssignments, fetchDashboard, fetchHistory, fetchOptions, isActive, mode]);

  const visibleAssignments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments.filter((item) => {
      const matchesSearch = !q || `${item.property_number || ''} ${item.asset_name || ''} ${item.serial_number || ''} ${item.current_location || ''} ${item.inspector_name || ''} ${item.supplier_name || ''} ${item.po_number || ''} ${item.delivery_code || ''}`.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'active' ? !['Completed', 'Cancelled'].includes(item.status) : statusFilter ? String(item.status || '') === statusFilter : true;
      const matchesPriority = priorityFilter ? String(item.priority || '') === priorityFilter : true;
      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [assignments, priorityFilter, search, statusFilter]);

  const visibleHistory = history.filter((record) => {
    const date = String(record.inspection_date || '').slice(0, 10);
    const matchesSearch = [record.asset_name, record.property_number, record.findings, record.remarks].some(value => String(value || '').toLowerCase().includes(search.trim().toLowerCase()));
    return matchesSearch && (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo);
  });
  const assignmentGroups = groupInspectionAssignments(visibleAssignments);
  const openAssetGroup = async (group) => {
    setAssetGroup({ ...group, rows: [] });
    setGroupLoading(true);
    setGroupError('');
    try {
      const rows = (await Promise.all(group.assignments.map(async (assignment) => {
        if (Number(assignment.group_asset_count) <= 1) return [{ asset: assignment, assignment }];
        const response = await axios.get(API_URL, { withCredentials: true, params: { action: 'detail', inspection_assignment_id: assignment.inspection_assignment_id } });
        const groupAssets = response.data.group_assets || [];
        return (groupAssets.length ? groupAssets : [response.data.asset || assignment]).map(asset => ({ asset, assignment }));
      }))).flat();
      setAssetGroup(current => current?.key === group.key ? { ...current, rows } : current);
    } catch (error) {
      setGroupError(error.response?.data?.message || 'Unable to load assets. Please close and try again.');
    } finally {
      setGroupLoading(false);
    }
  };
  const loadDetail = async (assignment) => {
    setLoading(true);
    try {
      const res = await axios.get(API_URL, {
        withCredentials: true,
        params: { action: 'detail', inspection_assignment_id: assignment.inspection_assignment_id }
      });
      const nextDetail = res.data;
      setDetail(nextDetail);
      setConditions(Array.isArray(nextDetail.conditions) ? nextDetail.conditions : []);
      setForm({
        inspection_date: today(),
        observed_location: nextDetail.asset?.current_location || '',
        observed_condition_rate_id: nextDetail.asset?.condition_rate_id ? String(nextDetail.asset.condition_rate_id) : '',
        identity_verified: false,
        location_verified: false,
        condition_verified: false,
        findings: '',
        remarks: ''
      });
    } catch (error) {
      showMessage(error.response?.data?.message || 'Unable to load inspection details.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const startInspection = async (assignment) => {
    setSaving(true);
    try {
      await axios.post(API_URL, {
        action: 'start',
        inspection_assignment_id: assignment.inspection_assignment_id
      }, { withCredentials: true });
      invalidateApiCache(API_URL);
      showMessage('Inspection started.');
      await loadDetail(assignment);
      fetchAssignments({ silent: true });
    } catch (error) {
      showMessage(error.response?.data?.message || 'Unable to start inspection.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const inspectAssignment = async (assignment) => {
    if (['Completed', 'Cancelled'].includes(assignment.status) || assignment.status === 'In Progress') {
      await loadDetail(assignment);
      return;
    }

    await startInspection(assignment);
  };

  const submitInspection = async (event) => {
    event.preventDefault();
    if (!detail?.assignment || saving) return;
    if (['Completed', 'Cancelled'].includes(String(detail.assignment.status || ''))) {
      showMessage('This inspection is already closed.', 'error');
      setDetail(null);
      fetchDashboard({ silent: true });
      fetchAssignments({ silent: true });
      fetchHistory({ silent: true });
      return;
    }
    const isRegistrationInspection = String(detail.asset?.registration_status || '') === 'Pending Inspection';
    const isApproved = Boolean(form.identity_verified && form.location_verified && form.condition_verified);
    if (isRegistrationInspection && !isApproved && !String(form.remarks || '').trim()) {
      showMessage('Remarks are required when returning an asset for correction.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await axios.post(API_URL, {
        action: 'submit',
        inspection_assignment_id: detail.assignment.inspection_assignment_id,
        ...form,
        observed_condition_rate_id: Number(form.observed_condition_rate_id)
      }, { withCredentials: true });
      invalidateApiCache(API_URL);
      showMessage(res.data?.message || 'Inspection submitted.');
      setDetail(null);
      fetchDashboard({ silent: true });
      fetchAssignments({ silent: true });
      fetchHistory({ silent: true });
    } catch (error) {
      if (error.response?.status === 409 && String(error.response?.data?.message || '').toLowerCase().includes('completed')) {
        setDetail(null);
        fetchDashboard({ silent: true });
        fetchAssignments({ silent: true });
        fetchHistory({ silent: true });
      }
      showMessage(error.response?.data?.message || 'Unable to submit inspection.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const createAssignment = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await axios.post(API_URL, {
        action: 'assign',
        ...assignmentForm,
        asset_id: Number(assignmentForm.asset_id),
        assigned_to_user_id: Number(assignmentForm.assigned_to_user_id)
      }, { withCredentials: true });
      invalidateApiCache(API_URL);
      setAssignmentForm({ asset_id: '', assigned_to_user_id: '', priority: 'Normal', reason_for_inspection: '' });
      showMessage('Inspection assignment created.');
      fetchDashboard({ silent: true });
      fetchAssignments({ silent: true });
    } catch (error) {
      showMessage(error.response?.data?.message || 'Unable to create inspection assignment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const cancelAssignment = async (assignment) => {
    if (!window.confirm('Cancel this inspection assignment?')) return;
    setSaving(true);
    try {
      await axios.post(API_URL, {
        action: 'cancel',
        inspection_assignment_id: assignment.inspection_assignment_id
      }, { withCredentials: true });
      invalidateApiCache(API_URL);
      showMessage('Inspection assignment cancelled.');
      fetchAssignments({ silent: true });
      fetchDashboard({ silent: true });
    } catch (error) {
      showMessage(error.response?.data?.message || 'Unable to cancel assignment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const requestClarification = async (assignment) => {
    const reason = window.prompt('What should the inspector clarify?');
    if (!reason || !reason.trim()) return;
    setSaving(true);
    try {
      await axios.post(API_URL, {
        action: 'request_clarification',
        inspection_assignment_id: assignment.inspection_assignment_id,
        clarification_reason: reason.trim()
      }, { withCredentials: true });
      invalidateApiCache(API_URL);
      showMessage('Inspection returned for clarification.');
      fetchAssignments({ silent: true });
      fetchDashboard({ silent: true });
      if (detail?.assignment?.inspection_assignment_id === assignment.inspection_assignment_id) {
        setDetail(null);
      }
    } catch (error) {
      showMessage(error.response?.data?.message || 'Unable to return inspection.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const totalInspections = Number(dashboard.stats?.total || 0);
  const statCards = [
    {
      key: 'pending',
      title: 'Pending Inspections',
      value: Number(dashboard.stats?.pending || 0),
      icon: 'fas fa-clipboard-list',
      tone: 'blue'
    },
    {
      key: 'in-progress',
      title: 'In Progress',
      value: Number(dashboard.stats?.in_progress || 0),
      icon: 'fas fa-spinner',
      tone: 'orange'
    },
    {
      key: 'completed',
      title: 'Completed',
      value: Number(dashboard.stats?.completed || 0),
      icon: 'fas fa-check-circle',
      tone: 'green'
    },
    {
      key: 'total',
      title: 'Total Inspections',
      value: totalInspections,
      icon: 'fas fa-list-check',
      tone: 'navy'
    }
  ];

  const renderAssignmentList = (rows = visibleAssignments) => (
    <div className="inspection-list">
      {rows.length > 0 ? rows.map((item) => (
        <article className="inspection-row" key={item.inspection_assignment_id}>
          <div>
            <strong>{assignmentTitle(item)}</strong>
            <span>{assignmentSubtitle(item)}</span>
          </div>
          <div><span>Condition</span><strong>{item.condition_label || '-'}</strong></div>
          <div><span>Assigned</span><strong>{formatDate(item.assigned_date)}</strong></div>
          <div><span>Priority</span><strong className={`inspector-priority ${String(item.priority || 'Normal').toLowerCase()}`}>{item.priority || 'Normal'}</strong></div>
          <span className={`inspection-status ${String(item.status || '').toLowerCase().replace(/\s+/g, '-')}`}>{item.status}</span>
          <div className="inspection-actions">
            {!canManage ? (
              <button
                type="button"
                className={`btn-mini ${item.status === 'Completed' || item.status === 'Cancelled' ? '' : 'btn-mini-navy'}`}
                onClick={() => inspectAssignment(item)}
                disabled={saving}
              >
                {item.status === 'Completed' || item.status === 'Cancelled' ? 'View report' : item.status === 'In Progress' ? 'Continue' : 'Start inspection'}
              </button>
            ) : (
              <button type="button" className="btn-mini" onClick={() => loadDetail(item)}>View</button>
            )}
            {canManage && item.status !== 'Completed' && item.status !== 'Cancelled' && (
              <button type="button" className="btn-mini btn-mini-amber" onClick={() => cancelAssignment(item)} disabled={saving}>Cancel</button>
            )}
            {canManage && item.status === 'Completed' && (
              <button type="button" className="btn-mini btn-mini-amber" onClick={() => requestClarification(item)} disabled={saving}>Clarify</button>
            )}
          </div>
        </article>
      )) : (
        <div className="inventory-table-state">{mode === 'dashboard' ? 'No outstanding inspection assignments.' : 'No assignments match these filters. Choose All statuses to include completed inspections.'}</div>
      )}
    </div>
  );

  return (
    <div className="app-container inspection-page">
      <div className="page-header-row">
        <h2 className="page-title"><i className="fas fa-user-check"></i> {canManage ? 'Inspections' : mode === 'assigned' ? 'My Inspections' : mode === 'history' ? 'Inspection History' : 'Inspector Dashboard'}</h2>
        <p className="inspector-page-description">{mode === 'history' ? 'Search completed inspection records and review findings.' : mode === 'assigned' ? 'Prioritize active assignments and continue inspections.' : 'Review your outstanding assignments and latest inspection activity.'}</p>
      </div>

      {(loadErrors[mode] || (mode === 'manage' && (loadErrors.assigned || loadErrors.history))) && <div className="inventory-table-state" role="alert">
        {loadErrors[mode] || loadErrors.assigned || loadErrors.history}
        <button className="btn-mini" onClick={() => { if (mode === 'dashboard') fetchDashboard(); else if (mode === 'history') fetchHistory(); else { fetchAssignments(); if (mode === 'manage') fetchHistory({ silent: true }); } }}>Retry</button>
      </div>}
      {message.text && (
        <div className={`toast-notification ${message.type === 'error' ? 'toast-error' : 'toast-success'}`}>
          <i className={`fas ${message.type === 'error' ? 'fa-exclamation-circle' : 'fa-check-circle'}`}></i>
          <span>{message.text}</span>
        </div>
      )}

      {mode === 'dashboard' && <div className="inspector-queue-links">
        <button className="btn-mini" onClick={() => onNavigate?.('inspectorAssigned')}>Open assigned inspections</button>
        <button className="btn-mini" onClick={() => onNavigate?.('discrepancyValidation')}>Open Inventory Review</button>
      </div>}
      {mode !== 'history' && <div className="custodian-kpi-grid inspection-summary-grid">
        {statCards.map((card) => (
          <div className="custodian-kpi-card inspection-summary-card" key={card.key}>
            <div className="custodian-kpi-head">
              <div>
                <p>{card.title}</p>
                <h3>{loading ? '...' : card.value}</h3>
              </div>
              <span className={`custodian-kpi-icon ${card.tone}`}>
                <i className={card.icon}></i>
              </span>
            </div>

          </div>
        ))}
      </div>}

      {canManage && mode === 'manage' && (
        <form className="inspection-assign-panel" onSubmit={createAssignment}>
          <h3>Assign Asset for Inspection</h3>
          <select value={assignmentForm.asset_id} onChange={(e) => setAssignmentForm((prev) => ({ ...prev, asset_id: e.target.value }))} required>
            <option value="">Select asset</option>
            {assets.map((asset) => (
              <option key={asset.asset_id} value={asset.asset_id}>
                {asset.property_number || `Asset #${asset.asset_id}`} - {asset.asset_name || 'Unnamed Asset'}
              </option>
            ))}
          </select>
          <select value={assignmentForm.assigned_to_user_id} onChange={(e) => setAssignmentForm((prev) => ({ ...prev, assigned_to_user_id: e.target.value }))} required>
            <option value="">Select inspector</option>
            {inspectors.map((inspector) => (
              <option key={inspector.user_id} value={inspector.user_id}>{inspector.full_name}</option>
            ))}
          </select>
          <select value={assignmentForm.priority} onChange={(e) => setAssignmentForm((prev) => ({ ...prev, priority: e.target.value }))}>
            <option>Low</option>
            <option>Normal</option>
            <option>High</option>
            <option>Urgent</option>
          </select>
          <input value={assignmentForm.reason_for_inspection} onChange={(e) => setAssignmentForm((prev) => ({ ...prev, reason_for_inspection: e.target.value }))} placeholder="Reason for inspection" />
          <button type="submit" className="btn btn-green" disabled={saving || inspectors.length === 0}>{saving ? 'Saving...' : 'Assign'}</button>
        </form>
      )}

      {(mode === 'assigned' || mode === 'manage') && (
        <section className="panel inspection-panel">
          <div className="panel-header-row">
            <h3>{canManage ? 'Inspection Assignments' : 'My Inspections'}</h3>
            <div className="inspection-filter-row">
              <label className="inspection-search">Search inspections
                <input aria-label="Search inspections" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Asset, property number, PO, or delivery" />
              </label>
              <label>Status<select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="active">Active assignments</option><option value="">All statuses</option>
                <option value="Assigned">Assigned</option>
                <option value="In Progress">In Progress</option><option value="Awaiting Tag Scan">Awaiting Tag Scan</option>
                <option value="Returned for Clarification">Returned</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select></label>
              <label>Priority<select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
                <option value="">All Priority</option>
                <option value="Low">Low</option>
                <option value="Normal">Normal</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select></label>
              <button className="btn btn-gray" onClick={() => { setSearch(''); setStatusFilter(''); setPriorityFilter(''); }}>Clear filters</button>
            </div>
          </div>
          {loading ? <div className="inventory-table-state" role="status">Loading inspections...</div> : !loadErrors.assigned && (
            <div className="table-wrapper">
              <PaginatedTable className="custom-table">
                <thead><tr><th>PO / Delivery</th><th>Assets</th><th>Inspection status</th><th>Action</th></tr></thead>
                <tbody>{assignmentGroups.length ? assignmentGroups.map(group => (
                  <tr key={group.key}>
                    <td><strong>{group.grouped ? [group.first.supplier_name || 'Delivery', group.first.po_number ? `PO ${group.first.po_number}` : ''].filter(Boolean).join(' - ') : assignmentTitle(group.first)}</strong><div>{group.grouped ? group.first.delivery_code || `Delivery #${group.first.delivery_id}` : assignmentSubtitle(group.first)}</div></td>
                    <td>{group.assetCount}</td>
                    <td>{[...new Set(group.assignments.map(item => item.status || 'Assigned'))].map(status => <div key={status}>{status}: {group.assignments.filter(item => (item.status || 'Assigned') === status).reduce((count, item) => count + Math.max(1, Number(item.group_asset_count) || 0), 0)}</div>)}</td>
                    <td><button type="button" className="btn-mini btn-mini-navy" onClick={() => openAssetGroup(group)}>View Assets</button></td>
                  </tr>
                )) : <tr><td colSpan="4" className="inventory-table-state">No assignments match these filters.</td></tr>}</tbody>
              </PaginatedTable>
            </div>
          )}
        </section>
      )}
{(mode === 'dashboard' || (canManage && mode !== 'manage')) && (
        <div className="inspection-two-col">
          <section className="panel inspection-panel">
            <div className="panel-header-row"><h3>Attention needed</h3></div>
            {loading ? <div className="inventory-table-state" role="status">Loading assignments...</div> : !loadErrors.dashboard && renderAssignmentList((dashboard.assigned_inspections || []).filter(item => !['Completed', 'Cancelled'].includes(item.status)))}
          </section>
          <section className="panel inspection-panel">
            <div className="panel-header-row"><h3>Recent Inspections</h3></div>
            <div className="inspection-history-list">
              {loading ? <div className="inventory-table-state" role="status">Loading recent inspections...</div> : (dashboard.recent_inspections || []).length > 0 ? dashboard.recent_inspections.map((record) => (
                <div className="inspection-history-row" key={record.inspection_id}>
                  <strong>{record.asset_name || 'Unnamed Asset'}</strong>
                  <span>{record.property_number || '-'} &middot; {formatDate(record.inspection_date)}</span>
                  <small>{record.findings}</small>
                </div>
              )) : <div className="inventory-table-state">No inspection records yet.</div>}
            </div>
          </section>
        </div>
      )}

      {mode === 'history' && (
        <section className="panel inspection-panel">
          <div className="inspector-toolbar">
            <label className="inspector-search">Search history<input type="search" placeholder="Asset, property number, or findings" value={search} onChange={e => setSearch(e.target.value)} /></label>
            <label>From<input type="date" value={dateFrom} max={dateTo || undefined} onChange={e => setDateFrom(e.target.value)} /></label>
            <label>To<input type="date" value={dateTo} min={dateFrom || undefined} onChange={e => setDateTo(e.target.value)} /></label>
            <button className="btn btn-gray" onClick={() => { setSearch(''); setDateFrom(''); setDateTo(''); }}>Clear filters</button>
          </div>
          <div className="table-wrapper">
            <PaginatedTable className="custom-table" loading={loading}>
              <thead><tr><th>Asset</th><th>Property number</th><th>Condition</th><th>Inspected</th><th>Findings / remarks</th><th>Action</th></tr></thead>
              <tbody>{loading ? <tr><td colSpan="6" className="inventory-table-state">Loading inspection history...</td></tr> : visibleHistory.length ? visibleHistory.map(record => (
                <tr key={record.inspection_id}>
                  <td><strong>{record.asset_name || 'Unnamed asset'}</strong></td><td>{record.property_number || '-'}</td>
                  <td>{record.observed_condition_label || '-'}</td><td>{formatDate(record.inspection_date)}</td>
                  <td className="inspector-findings">{record.findings || '-'}{record.remarks && <small>{record.remarks}</small>}</td>
                  <td>{record.inspection_assignment_id ? <button className="btn-mini" onClick={() => loadDetail(record)}>View report</button> : 'No linked assignment'}</td>
                </tr>
              )) : <tr><td colSpan="6" className="inventory-table-state">No inspection records match these filters.</td></tr>}</tbody>
            </PaginatedTable>
          </div>
        </section>
      )}

      {assetGroup && !detail && (
        <div className="modal-overlay" onClick={() => !saving && setAssetGroup(null)}>
          <div className="modal-card inspection-group-modal" role="dialog" aria-modal="true" aria-labelledby="inspection-group-title" onClick={event => event.stopPropagation()}>
            <div className="modal-header">
              <div><h3 id="inspection-group-title">{assetGroup.grouped ? `Assets — PO ${assetGroup.first.po_number || '-'}` : 'Inspection Assets'}</h3><p>{[assetGroup.first.supplier_name, assetGroup.first.delivery_code].filter(Boolean).join(' · ')}</p></div>
              <button type="button" className="close-btn" aria-label="Close assets" disabled={saving} onClick={() => setAssetGroup(null)}>&times;</button>
            </div>
            <div className="modal-body">
              {groupError ? <p role="alert">{groupError}</p> : <div className="table-wrapper"><PaginatedTable className="custom-table" loading={groupLoading}>
                <thead><tr><th>Asset</th><th>Property number</th><th>Condition</th><th>Assigned</th><th>Priority</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>{groupLoading ? <tr><td colSpan="7">Loading assets...</td></tr> : assetGroup.rows.map(({ asset, assignment }) => {
                  const current = assignments.find(item => item.inspection_assignment_id === assignment.inspection_assignment_id) || assignment;
                  return <tr key={`${assignment.inspection_assignment_id}-${asset.asset_id}`}>
                    <td><strong>{asset.asset_name || asset.article_name || 'Unnamed asset'}</strong><div>{asset.description || ''}</div>{Number(current.group_asset_count) > 1 && <small>Shared inspection for {current.group_asset_count} assets</small>}</td>
                    <td>{asset.property_number || '-'}</td><td>{asset.condition_label || '-'}</td>
                    <td>{formatDate(current.assigned_date)}</td><td>{current.priority || 'Normal'}</td><td>{current.status}</td>
                    <td><div className="inspection-actions">
                      <button type="button" className="btn-mini btn-mini-navy" disabled={saving || loading} onClick={() => canManage ? loadDetail(current) : inspectAssignment(current)}>{canManage ? 'View' : ['Completed', 'Cancelled'].includes(current.status) ? 'View report' : current.status === 'In Progress' ? 'Continue' : 'Start inspection'}</button>
                      {canManage && !['Completed', 'Cancelled'].includes(current.status) && <button type="button" className="btn-mini" disabled={saving} onClick={() => cancelAssignment(current)}>Cancel</button>}
                      {canManage && current.status === 'Completed' && <button type="button" className="btn-mini" disabled={saving} onClick={() => requestClarification(current)}>Clarify</button>}
                    </div></td>
                  </tr>;
                })}</tbody>
              </PaginatedTable></div>}
            </div>
            <div className="modal-footer"><button type="button" className="btn btn-gray" disabled={saving} onClick={() => setAssetGroup(null)}>Close</button></div>
          </div>
        </div>
      )}

      {detail && (
        <div className="modal-overlay" onClick={() => !saving && setDetail(null)}>
          <div className="modal-card modal-lg inspection-detail-modal" onClick={(e) => e.stopPropagation()}>
            {(() => {
              const returnInspection = isReturnInspection(detail.assignment);
              const returnRequest = returnInspection ? latestReturnRequest(detail.maintenance_history || []) : null;
              const returnOutcome = returnInspection ? returnOutcomeFromCondition(form.observed_condition_rate_id) : null;
              const observedConditionLabel = returnInspection ? 'Return Condition' : 'Observed Condition';
              const observedLocationLabel = returnInspection ? 'Returned Location' : 'Actual Location';
              const recordedConditionLabel = returnInspection ? 'Previous Condition' : 'Recorded Condition';

              return (
            <>
            <div className="modal-header">
              <h3>{assignmentTitle({ ...detail.asset, ...detail.assignment }) || 'Asset Inspection'}</h3>
              <button className="close-btn" onClick={() => setDetail(null)}>&times;</button>
            </div>
            <div className="modal-body inspection-detail-body">
              {returnInspection && (
                <div className="inspection-return-banner">
                  <i className="fas fa-undo-alt"></i>
                  <div>
                    <strong>Returned Asset Inspection</strong>
                    <span>Inspect the asset at its current location and record findings for the custodian's return decision. Accountability remains active until physical receipt.</span>
                  </div>
                </div>
              )}

              <div className="inspection-asset-grid">
                {[
                  ['Property Number', detail.asset?.property_number],
                  ['Serial Number', detail.asset?.serial_number],
                  ...(returnInspection ? [['Receiving Location', detail.assignment?.received_location], ['Receipt / Accessories', detail.assignment?.receipt_notes]] : []),
                  ['Supplier', detail.assignment?.supplier_name || detail.asset?.supplier_name],
                  ['PO Number', detail.assignment?.po_number || detail.asset?.po_number],
                  ['Classification', detail.asset?.classification_name],
                  ['Description', detail.asset?.description],
                  ['Office / Department', detail.asset?.office_name || detail.asset?.department_name],
                  ['Current Location', detail.asset?.current_location],
                  ['Accountable Person', detail.asset?.accountable_person],
                  [recordedConditionLabel, detail.asset?.condition_label],
                  ['Amount', formatCurrencyPhp(detail.asset?.asset_value)],
                ].map(([label, value]) => (
                  <div key={label}><span>{label}</span><strong>{value || '-'}</strong></div>
                ))}
              </div>

              {returnInspection && (
                <section className="inspection-return-context">
                  <div>
                    <span>Return Reason</span>
                    <strong>{returnRequest?.fault_type || returnRequest?.remarks || 'No return reason recorded.'}</strong>
                  </div>
                  <div>
                    <span>Requested Date</span>
                    <strong>{formatDate(returnRequest?.created_at || returnRequest?.maintenance_date)}</strong>
                  </div>
                  <div>
                    <span>Custodian Notes</span>
                    <strong>{returnRequest?.work_done || '-'}</strong>
                  </div>
                </section>
              )}

              {(detail.group_assets || []).length > 1 && (
                <section className="inspection-result-review">
                  <div className="panel-header-row">
                    <h4>Delivery Assets</h4>
                    <span className="asset-inspection-muted">{detail.group_assets.length} items in this inspection</span>
                  </div>
                  {(detail.group_assets || []).map((asset) => (
                    <div className="inspection-result-card" key={asset.asset_id}>
                      <div><span>Property Number</span><strong>{asset.property_number || `Asset #${asset.asset_id}`}</strong></div>
                      <div><span>Article</span><strong>{asset.asset_name || '-'}</strong></div>
                      <div><span>Serial Number</span><strong>{asset.serial_number || '-'}</strong></div>
                      <div><span>Location</span><strong>{asset.current_location || '-'}</strong></div>
                    </div>
                  ))}
                </section>
              )}

              {detail.assignment?.clarification_reason && (
                <div className="inspection-clarification-note">
                  <i className="fas fa-comment-dots"></i>
                  <div>
                    <strong>Clarification Requested</strong>
                    <span>{detail.assignment.clarification_reason}</span>
                  </div>
                </div>
              )}

              {detail.asset?.registration_correction_note && (
                <div className="inspection-clarification-note">
                  <i className="fas fa-reply"></i>
                  <div>
                    <strong>Custodian Correction Note</strong>
                    <span>{detail.asset.registration_correction_note}</span>
                  </div>
                </div>
              )}

              {(detail.current_inspections || []).length > 0 && (
                <section className="inspection-result-review">
                  <div className="panel-header-row">
                    <h4>Submitted Result</h4>
                    {canManage && detail.assignment?.status === 'Completed' && (
                      <button type="button" className="btn-mini btn-mini-amber" onClick={() => requestClarification(detail.assignment)} disabled={saving}>Return for Clarification</button>
                    )}
                  </div>
                  {(detail.current_inspections || []).map((row) => (
                    <div className="inspection-result-card" key={row.inspection_id}>
                      <div><span>Date</span><strong>{formatDate(row.inspection_date)}</strong></div>
                      <div><span>Observed Condition</span><strong>{row.observed_condition_label || '-'}</strong></div>
                      <div><span>Observed Location</span><strong>{row.observed_location || '-'}</strong></div>
                      <div><span>Verified</span><strong>{[row.identity_verified ? 'Identity' : '', row.location_verified ? 'Location' : '', row.condition_verified ? 'Condition' : ''].filter(Boolean).join(', ') || '-'}</strong></div>
                      <p><strong>Findings:</strong> {row.findings || '-'}</p>
                      {row.remarks ? <p><strong>Remarks:</strong> {row.remarks}</p> : null}
                    </div>
                  ))}
                </section>
              )}

              {!canManage && detail.assignment?.status !== 'Completed' && detail.assignment?.status !== 'Cancelled' && (
                <form className="inspection-form" onSubmit={submitInspection}>
                  <div className="inspection-form-grid">
                    <label><span>Inspection Date</span><input type="date" value={form.inspection_date} onChange={(e) => setForm((prev) => ({ ...prev, inspection_date: e.target.value }))} required /></label>
                    <label><span>{observedConditionLabel}</span><select value={form.observed_condition_rate_id} onChange={(e) => setForm((prev) => ({ ...prev, observed_condition_rate_id: e.target.value }))} required>
                      <option value="">Select condition</option>
                      {conditions.map((condition) => <option key={condition.condition_rate_id} value={condition.condition_rate_id}>{condition.condition_label}</option>)}
                    </select></label>
                    {returnInspection && (
                      <div className={`inspection-return-outcome ${returnOutcome.tone}`}>
                        <span>Result Preview</span>
                        <strong>{returnOutcome.label}</strong>
                        <small>{returnOutcome.detail}</small>
                      </div>
                    )}
                    <label className="wide"><span>{observedLocationLabel}</span><input value={form.observed_location} onChange={(e) => setForm((prev) => ({ ...prev, observed_location: e.target.value }))} /></label>
                    <label className="inspection-check"><input type="checkbox" checked={form.identity_verified} onChange={(e) => setForm((prev) => ({ ...prev, identity_verified: e.target.checked }))} /> {returnInspection ? 'Asset identity confirmed' : 'Identity verified'}</label>
                    <label className="inspection-check"><input type="checkbox" checked={form.location_verified} onChange={(e) => setForm((prev) => ({ ...prev, location_verified: e.target.checked }))} /> {returnInspection ? 'Current asset location verified' : 'Location verified'}</label>
                    <label className="inspection-check"><input type="checkbox" checked={form.condition_verified} onChange={(e) => setForm((prev) => ({ ...prev, condition_verified: e.target.checked }))} /> {returnInspection ? 'Return condition assessed' : 'Condition verified'}</label>
                    <label className="wide"><span>{returnInspection ? 'Findings *' : 'Findings'}</span><textarea rows="4" value={form.findings} onChange={(e) => setForm((prev) => ({ ...prev, findings: e.target.value }))} required /></label>
                    <label className="wide">
                      <span>Remarks{String(detail.asset?.registration_status || '') === 'Pending Inspection' && !(form.identity_verified && form.location_verified && form.condition_verified) ? ' *' : ''}</span>
                      <textarea
                        rows="3"
                        value={form.remarks}
                        onChange={(e) => setForm((prev) => ({ ...prev, remarks: e.target.value }))}
                      />
                    </label>
                  </div>
                  <div className="modal-footer full-width">
                    <button type="button" className="btn btn-gray" onClick={() => setDetail(null)}>Cancel</button>
                    <button type="submit" className="btn btn-green" disabled={saving}>{saving ? 'Submitting...' : 'Submit Inspection'}</button>
                  </div>
                </form>
              )}
            </div>
            </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};

export default InspectorModule;
