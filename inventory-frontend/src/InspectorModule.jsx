import PageTitleCard from './PageTitleCard';
import InspectorWorkQueues from './InspectorWorkQueues';
import InspectionDetailDialog from './InspectionDetailDialog';
import { inspectionAction, inspectionType } from './inspectorPresentation';
import { defaultInspectionLocation, inspectionLocationLabel, registeredInspectionLocations, validInspectionLocation } from './inspectionLocations';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import PaginatedTable from './PaginatedTable';
import { groupInspectionAssignments } from './inspectionGroups';
import './InspectionGroups.css';
import { formatInspectorDate as formatDate } from './inspectorUi';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const today = () => new Date().toISOString().slice(0, 10);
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

const InspectorModule = ({ userInfo, mode = 'dashboard', isActive = true, onNavigate, initialStatus = 'active', reportTarget = null, assignmentTarget = null }) => {
  const API_URL = LARAVEL_API_URLS.inspections;
  const canManage = isManagerRole(userInfo?.user_type);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadErrors, setLoadErrors] = useState({});
  const [message, setMessage] = useState({ text: '', type: 'success' });
  const [dashboard, setDashboard] = useState({ stats: {}, assigned_inspections: [], recent_inspections: [] });
  const [assignments, setAssignments] = useState([]);
  const [reportScope, setReportScope] = useState(reportTarget);
  const reportId = Number(reportScope?.reportId || 0);
  const [history, setHistory] = useState([]);
  const [inspectors, setInspectors] = useState([]);
  const [assets, setAssets] = useState([]);
  const [conditions, setConditions] = useState([]);
  const [detail, setDetail] = useState(null);
  const detailTrigger = useRef(null);
  const detailRequest = useRef(0);
  const detailRetry = useRef(null);
  const openedAssignmentTarget = useRef(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [assetGroup, setAssetGroup] = useState(null);
  const [groupLoading, setGroupLoading] = useState(false);
  const [groupError, setGroupError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(mode === 'assigned' ? initialStatus : '');
  const [typeFilter, setTypeFilter] = useState('');
  const [conditionFilter, setConditionFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [form, setForm] = useState({
    inspection_date: today(),
    appraised_value: '',
    observed_location_id: '',
    observed_condition_rate_id: '',
    identity_verified: false,
    location_verified: false,
    condition_verified: false,
    findings: '',
    unserviceable_reason: '',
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
        params: { action: 'assignments', ...(reportId ? { report_id: reportId } : {}) }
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
  }, [API_URL, reportId, showMessage]);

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
      const matchesStatus = statusFilter === 'active' ? !['Completed', 'Cancelled'].includes(item.status) : statusFilter === 'pending' ? ['Pending', 'Assigned', 'Returned for Clarification', 'Awaiting Tag Scan'].includes(item.status) : statusFilter ? String(item.status || '') === statusFilter : true;
      const matchesPriority = priorityFilter ? String(item.priority || '') === priorityFilter : true;
      return matchesSearch && matchesStatus && matchesPriority && (!typeFilter || inspectionType(item) === typeFilter);
    });
  }, [assignments, priorityFilter, search, statusFilter, typeFilter]);

  const visibleHistory = history.filter((record) => {
    const date = String(record.inspection_date || '').slice(0, 10);
    const matchesSearch = [record.asset_name, record.property_number, record.findings, record.remarks, record.reason_for_inspection, record.inspection_id, record.inspection_assignment_id].some(value => String(value || '').toLowerCase().includes(search.trim().toLowerCase()));
    return matchesSearch && (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo) && (!typeFilter || inspectionType(record) === typeFilter) && (!conditionFilter || record.observed_condition_label === conditionFilter);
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
  const loadDetail = async (assignment, trigger = document.activeElement, preserveForm = false) => {
    const requestId = ++detailRequest.current;
    detailTrigger.current = trigger;
    detailRetry.current = assignment;
    setDetailLoading(true);
    setDetailError('');
    setLoading(true);
    try {
      const res = await axios.get(API_URL, {
        withCredentials: true,
        params: { action: 'detail', inspection_assignment_id: assignment.inspection_assignment_id }
      });
      if (requestId !== detailRequest.current) return;
      const nextDetail = res.data;
      setDetail(nextDetail);
      setConditions(Array.isArray(nextDetail.conditions) ? nextDetail.conditions : []);
      if (!canManage && !['Completed', 'Cancelled'].includes(nextDetail.assignment?.status) && !Array.isArray(nextDetail.locations)) {
        setDetailError('Location choices could not be loaded. Retry before submitting the inspection.');
      }
      if (preserveForm) setForm(previous => {
        const selected = validInspectionLocation(previous.observed_location_id, nextDetail.locations) ? previous.observed_location_id : '';
        return { ...previous, observed_location_id: selected, location_verified: selected === previous.observed_location_id && previous.location_verified };
      });
      else setForm({
        inspection_date: today(),
        appraised_value: '',
        observed_location_id: defaultInspectionLocation(nextDetail.asset, nextDetail.locations),
        observed_condition_rate_id: nextDetail.asset?.condition_rate_id ? String(nextDetail.asset.condition_rate_id) : '',
        identity_verified: false,
        location_verified: false,
        condition_verified: false,
        findings: '',
        unserviceable_reason: '',
        remarks: ''
      });
    } catch (error) {
      if (requestId !== detailRequest.current) return;
      setDetailError(error.response?.data?.message || 'Unable to load inspection details and location choices. Retry to continue.');
    } finally {
      if (requestId === detailRequest.current) { setLoading(false); setDetailLoading(false); }
    }
  };

  useEffect(() => {
    const assignmentId = Number(assignmentTarget?.assignmentId || 0);
    if (!isActive || !assignmentId || openedAssignmentTarget.current === assignmentId) return;
    openedAssignmentTarget.current = assignmentId;
    void loadDetail({ inspection_assignment_id: assignmentId });
  }, [isActive, assignmentTarget?.assignmentId]);

  const startInspection = async (assignment) => {
    const trigger = document.activeElement;
    setSaving(true);
    try {
      await axios.post(API_URL, {
        action: 'start',
        inspection_assignment_id: assignment.inspection_assignment_id
      }, { withCredentials: true });
      invalidateApiCache(API_URL);
      showMessage('Inspection started.');
      await loadDetail(assignment, trigger);
      fetchAssignments({ silent: true });
    } catch (error) {
      showMessage(error.response?.data?.message || 'Unable to start inspection.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const inspectAssignment = async (assignment) => {
    if (['Completed', 'Cancelled', 'In Progress', 'Awaiting Tag Scan'].includes(assignment.status)) {
      await loadDetail(assignment);
      return;
    }

    await startInspection(assignment);
  };

  const submitInspection = async (event) => {
    event.preventDefault();
    if (!detail?.assignment || saving) return;
    if (detailLoading || detailError || !validInspectionLocation(form.observed_location_id, detail.locations)) {
      showMessage(detailError || 'Select a registered observed location before submitting the inspection.', 'error');
      document.getElementById('inspection-observed-location')?.focus();
      return;
    }
    if (Number(form.observed_condition_rate_id) >= 5 && !form.unserviceable_reason.trim()) {
      const field = document.getElementById('inspection-unserviceable-reason');
      field?.setCustomValidity('Explain why the asset is unserviceable.');
      field?.reportValidity();
      return;
    }
    if (['Completed', 'Cancelled'].includes(String(detail.assignment.status || ''))) {
      showMessage('This inspection is already closed.', 'error');
      setDetail(null);
      fetchDashboard({ silent: true });
      fetchAssignments({ silent: true });
      fetchHistory({ silent: true });
      if (assignmentTarget?.returnTo === 'disposalVerification' && Number(assignmentTarget.assignmentId) === Number(detail.assignment.inspection_assignment_id)) {
        invalidateApiCache(LARAVEL_API_URLS.unserviceableAssets);
        onNavigate?.('disposalVerification');
      }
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
        observed_location_id: Number(form.observed_location_id),
        appraised_value: form.appraised_value === '' ? null : Number(form.appraised_value),
        observed_condition_rate_id: Number(form.observed_condition_rate_id),
        unserviceable_reason: Number(form.observed_condition_rate_id) >= 5 ? form.unserviceable_reason.trim() : null
      }, { withCredentials: true });
      invalidateApiCache(API_URL);
      showMessage(res.data?.message || 'Inspection submitted.');
      setDetail(null);
      fetchDashboard({ silent: true });
      fetchAssignments({ silent: true });
      fetchHistory({ silent: true });
      if (assignmentTarget?.returnTo === 'disposalVerification' && Number(assignmentTarget.assignmentId) === Number(detail.assignment.inspection_assignment_id)) {
        invalidateApiCache(LARAVEL_API_URLS.unserviceableAssets);
        onNavigate?.('disposalVerification');
      }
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

  const returnInspection = isReturnInspection(detail?.assignment);
  const returnOutcome = returnInspection ? returnOutcomeFromCondition(form.observed_condition_rate_id) : null;
  const observedConditionLabel = returnInspection ? 'Return condition' : 'Observed condition';
  const locations = registeredInspectionLocations(detail?.locations);
  const observedLocationSelected = validInspectionLocation(form.observed_location_id, locations);
  const totalInspections = Number(dashboard.stats?.total || 0);
  const clearAssignmentFilters = () => { setSearch(''); setStatusFilter('active'); setPriorityFilter(''); setTypeFilter(''); };
  const refreshPage = () => {
    invalidateApiCache(API_URL);
    fetchDashboard({ silent: mode !== 'dashboard' });
    if (['assigned', 'manage'].includes(mode)) fetchAssignments();
    if (['history', 'manage'].includes(mode)) fetchHistory();
  };
  const openSummary = key => {
    if (key === 'completed') { onNavigate?.('inspectorHistory'); return; }
    const filter = key === 'pending' ? 'pending' : key === 'in-progress' ? 'In Progress' : '';
    if (mode === 'dashboard') onNavigate?.('inspectorAssigned', { status: filter });
    else { setStatusFilter(filter); setSearch(''); setPriorityFilter(''); setTypeFilter(''); }
  };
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
                {inspectionAction(item)}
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
      <PageTitleCard className="page-header-row">
        <div>
        <h2 className="page-title"><i className="fas fa-user-check"></i> {canManage ? 'Inspections' : mode === 'assigned' ? 'My Inspections' : mode === 'history' ? 'Inspection History' : 'Inspector Dashboard'}</h2>
        <p className="inspector-page-description">{mode === 'history' ? 'Search completed inspection records and review findings.' : mode === 'assigned' ? 'Prioritize active assignments and continue inspections.' : 'Review your outstanding assignments and latest inspection activity.'}</p>
        </div>
        {canManage && mode !== 'dashboard' && <button type="button" className="btn btn-gray" disabled={loading || saving} onClick={refreshPage}><i className="fas fa-sync-alt" aria-hidden="true" /> Refresh</button>}
      </PageTitleCard>

      {!canManage && assignmentTarget?.returnTo === 'disposalVerification' && <button type="button" className="btn btn-gray" disabled={saving} onClick={() => onNavigate?.('disposalVerification')}>Back to Unserviceable List</button>}
      {!canManage && ['assigned', 'history'].includes(mode) && <p className="inspector-report-link">Appendix 74 and Annex A.10 are available in <button type="button" className="inspector-text-link" onClick={() => onNavigate?.('disposalVerification', { tab: 'reports' })}>Unserviceable Property → Reports</button>.</p>}
      {reportId > 0 && mode === 'assigned' && <div className="inspector-report-context" role="status">
        <strong>Inspections for {reportScope.reportNumber || `report #${reportId}`}</strong>
        <p>Only assignments linked to this report are shown. Status and search filters apply within this report.</p>
        <button type="button" className="btn btn-gray" onClick={() => onNavigate?.('disposalVerification', { tab: 'reports', reportId, reportNumber: reportScope.reportNumber })}>Back to report</button>{' '}
        <button type="button" className="btn btn-outline" onClick={() => { setReportScope(null); clearAssignmentFilters(); }}>Show all my inspections</button>
      </div>}
      {(loadErrors[mode] || (mode === 'manage' && (loadErrors.assigned || loadErrors.history))) && <div className="inventory-table-state" role="alert">
        {loadErrors[mode] || loadErrors.assigned || loadErrors.history}
        <button className="btn-mini" onClick={() => { if (mode === 'dashboard') fetchDashboard(); else if (mode === 'history') fetchHistory(); else { fetchAssignments(); if (mode === 'manage') fetchHistory({ silent: true }); } }}>Retry</button>
      </div>}
      {detailError && !detail && <div className="inventory-table-state" role="alert">{detailError}<button type="button" className="btn-mini" disabled={detailLoading || saving} onClick={() => detailRetry.current && loadDetail(detailRetry.current, detailTrigger.current)}>Retry inspection</button></div>}

      {message.text && (
        <div className={`toast-notification ${message.type === 'error' ? 'toast-error' : 'toast-success'}`}>
          <i className={`fas ${message.type === 'error' ? 'fa-exclamation-circle' : 'fa-check-circle'}`}></i>
          <span>{message.text}</span>
        </div>
      )}

      {mode === 'dashboard' && <div className="inspector-queue-links">
        <button className="btn-mini" onClick={() => onNavigate?.('inspectorAssigned', { status: 'active' })}>Open My Inspections</button>
        <button className="btn-mini" onClick={() => onNavigate?.('discrepancyValidation')}>Open Inventory Review</button>
      </div>}
      {mode !== 'history' && <div className="custodian-kpi-grid inspection-summary-grid">
        {statCards.map((card) => (
          <button type="button" className="custodian-kpi-card inspection-summary-card" key={card.key} disabled={loading || Boolean(loadErrors.dashboard) || (canManage && card.key === 'completed')} onClick={() => openSummary(card.key)}>
            <div className="custodian-kpi-head">
              <div>
                <p>{card.title}</p>
                <h3>{loadErrors.dashboard ? '—' : loading ? '...' : card.value}</h3>
              </div>
              <span className={`custodian-kpi-icon ${card.tone}`}>
                <i className={card.icon}></i>
              </span>
            </div>

          </button>
        ))}
      </div>}
      {mode === 'dashboard' && !canManage && <InspectorWorkQueues userInfo={userInfo} isActive={isActive} onNavigate={onNavigate} />}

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
                <option value="pending">Pending inspections</option>
                <option value="Assigned">Assigned</option>
                <option value="In Progress">In Progress</option><option value="Awaiting Tag Scan">Awaiting Tag Scan</option>
                <option value="Returned for Clarification">Needs clarification</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select></label>
              <label>Priority<select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
                <option value="">All priorities</option>
                <option value="Low">Low</option>
                <option value="Normal">Normal</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select></label>
              <label>Inspection type<select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}><option value="">All types</option>{['Asset', 'Delivery', 'Return', 'Maintenance', 'Inventory report'].map(type => <option key={type}>{type}</option>)}</select></label>
              <button className="btn btn-gray" onClick={clearAssignmentFilters}>Clear filters</button>
            </div>
          </div>
          {loading ? <div className="inventory-table-state" role="status">Loading inspections...</div> : !loadErrors.assigned && (
            <div className="table-wrapper">
              <PaginatedTable className="custom-table" hidePaginationWhenEmpty>
                <thead><tr><th>Asset / Reference</th><th>Type</th><th>Items</th><th>Assigned / Priority</th><th>Inspection status</th><th>Action</th></tr></thead>
                <tbody>{assignmentGroups.map(group => (
                  <tr key={group.key}>
                    <td><strong>{group.grouped ? [group.first.supplier_name || 'Delivery', group.first.po_number ? `PO ${group.first.po_number}` : ''].filter(Boolean).join(' - ') : assignmentTitle(group.first)}</strong><div>{group.grouped ? group.first.delivery_code || `Delivery #${group.first.delivery_id}` : assignmentSubtitle(group.first)}</div></td>
                    <td>{inspectionType(group.first)}</td><td>{group.assetCount}</td>
                    <td className="inspector-session-name"><span>{group.assignments.length > 1 ? 'Multiple assignments' : formatDate(group.first.assigned_date)}</span><small>{[...new Set(group.assignments.map(item => item.priority || 'Normal'))].map(priority => <span key={priority} className={`inspector-priority ${priority.toLowerCase()}`}>{priority}</span>)}</small></td>
                    <td>{[...new Set(group.assignments.map(item => item.status || 'Assigned'))].map(status => <span className={`inspection-status ${status.toLowerCase().replace(/\s+/g, '-')}`} key={status}>{status}{group.assetCount > 1 ? `: ${group.assignments.filter(item => (item.status || 'Assigned') === status).reduce((count, item) => count + Math.max(1, Number(item.group_asset_count) || 0), 0)}` : ''}</span>)}</td>
                    <td><button type="button" className="btn-mini btn-mini-navy" disabled={saving || groupLoading} onClick={() => group.grouped || group.assetCount > 1 ? openAssetGroup(group) : canManage ? loadDetail(group.first) : inspectAssignment(group.first)}>{group.grouped || group.assetCount > 1 ? 'View Assets' : canManage ? 'View details' : inspectionAction(group.first)}</button></td>
                  </tr>
                ))}{!assignmentGroups.length && <tr><td colSpan="6"><div className="inventory-table-state inspector-empty"><strong>{!assignments.length ? 'No inspection assignments yet.' : statusFilter === 'active' && !search && !priorityFilter && !typeFilter ? 'No active inspections.' : 'No assignments match these filters.'}</strong><span>{!assignments.length ? 'Assignments will appear here when an inspection is requested.' : 'Completed inspections remain available in Inspection History.'}</span>{Number(dashboard.stats?.completed) > 0 && <button type="button" className="btn-mini" onClick={() => onNavigate?.('inspectorHistory')}>View {dashboard.stats.completed} completed inspections</button>}</div></td></tr>}</tbody>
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
                <button type="button" className="inspection-history-row inspector-recent-link" key={record.inspection_id} disabled={!record.inspection_assignment_id || loading} onClick={() => loadDetail(record)}>
                  <strong>{record.asset_name || 'Unnamed Asset'}</strong>
                  <span>{record.property_number || '-'} &middot; {formatDate(record.inspection_date)}</span>
                  <small>{record.findings}</small>
                  <small>Inspection #{record.inspection_id} · View report</small>
                </button>
              )) : <div className="inventory-table-state">No inspection records yet.</div>}
            </div>
          </section>
        </div>
      )}

      {mode === 'history' && (
        <section className="panel inspection-panel">
          <div className="inspector-toolbar">
            <label className="inspector-search">Search history<input type="search" placeholder="Asset, property number, reference, or findings" value={search} onChange={e => setSearch(e.target.value)} /></label>
            <label>Inspection type<select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}><option value="">All types</option>{[...new Set(history.map(inspectionType))].sort().map(type => <option key={type}>{type}</option>)}</select></label>
            <label>Condition<select value={conditionFilter} onChange={e => setConditionFilter(e.target.value)}><option value="">All conditions</option>{[...new Set(history.map(record => record.observed_condition_label).filter(Boolean))].sort().map(condition => <option key={condition}>{condition}</option>)}</select></label>
            <label>From<input type="date" value={dateFrom} max={dateTo || undefined} onChange={e => setDateFrom(e.target.value)} /></label>
            <label>To<input type="date" value={dateTo} min={dateFrom || undefined} onChange={e => setDateTo(e.target.value)} /></label>
            <button className="btn btn-gray" onClick={() => { setSearch(''); setDateFrom(''); setDateTo(''); setTypeFilter(''); setConditionFilter(''); }}>Clear filters</button>
          </div>
          <div className="table-wrapper">
            <PaginatedTable className="custom-table" loading={loading} hidePaginationWhenEmpty>
              <thead><tr><th>Asset / Property number</th><th>Inspection / Source</th><th>Condition</th><th>Inspected</th><th>Findings / remarks</th><th>Action</th></tr></thead>
              <tbody>{loading ? <tr><td colSpan="6" className="inventory-table-state">Loading inspection history...</td></tr> : loadErrors.history ? <tr><td colSpan="6" className="inventory-table-state">Inspection history is unavailable. Use Retry above.</td></tr> : visibleHistory.length ? visibleHistory.map(record => (
                <tr key={record.inspection_id}>
                  <td className="inspector-session-name"><strong>{record.asset_name || 'Unnamed asset'}</strong><small>{record.property_number || '-'}</small></td><td className="inspector-findings"><strong>#{record.inspection_id} · {inspectionType(record)}</strong><small>{record.reason_for_inspection || (record.inspection_assignment_id ? `Assignment #${record.inspection_assignment_id}` : 'Source not recorded')}</small></td>
                  <td>{record.observed_condition_label || '-'}</td><td>{formatDate(record.inspection_date)}</td>
                  <td className="inspector-findings"><span>Findings: {record.findings || '-'}</span>{record.remarks && <small>Remarks: {record.remarks}</small>}</td>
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
              <div><h3 id="inspection-group-title">{assetGroup.grouped ? `Assets â€” PO ${assetGroup.first.po_number || '-'}` : 'Inspection Assets'}</h3><p>{[assetGroup.first.supplier_name, assetGroup.first.delivery_code].filter(Boolean).join(' Â· ')}</p></div>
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
        <InspectionDetailDialog detail={detail} busy={saving} canManage={canManage}
          submitDisabled={detailLoading || Boolean(detailError) || !observedLocationSelected}
          returnFocus={detailTrigger.current} onClose={() => { if (!saving) { detailRequest.current++; setDetailLoading(false); setLoading(false); setDetailError(''); setDetail(null); } }}
          onClarify={() => requestClarification(detail.assignment)}>
              {!canManage && detail.assignment?.status !== 'Completed' && detail.assignment?.status !== 'Cancelled' && (
                <form id="inspector-inspection-form" className="inspection-form" onSubmit={submitInspection}>
                  <div className="inspection-form-grid">
                    <label><span>Inspection Date</span><input type="date" value={form.inspection_date} onChange={(e) => setForm((prev) => ({ ...prev, inspection_date: e.target.value }))} required /></label>
                    <label><span>{observedConditionLabel}</span><select value={form.observed_condition_rate_id} onChange={(e) => setForm((prev) => ({ ...prev, observed_condition_rate_id: e.target.value, unserviceable_reason: Number(e.target.value) >= 5 ? prev.unserviceable_reason : '' }))} required>
                      <option value="">Select assessed condition</option>
                      {conditions.map((condition) => <option key={condition.condition_rate_id} value={condition.condition_rate_id}>{condition.condition_label}</option>)}
                    </select></label>
                    {returnInspection && (
                      <div className={`inspection-return-outcome ${returnOutcome.tone}`}>
                        <span>Result Preview</span>
                        <strong>{returnOutcome.label}</strong>
                        <small>{returnOutcome.detail}</small>
                      </div>
                    )}
                    <label className="wide" htmlFor="inspection-observed-location"><span>Observed location *</span><select id="inspection-observed-location" required value={form.observed_location_id} disabled={detailLoading || Boolean(detailError) || !locations.length} aria-describedby="inspection-location-help" onChange={event => setForm(previous => ({ ...previous, observed_location_id: event.target.value, location_verified: false }))}>
                      <option value="">{detailLoading ? 'Loading locations...' : locations.length ? 'Select where the asset was observed' : 'No registered locations available'}</option>
                      {locations.map(location => <option key={location.location_id} value={location.location_id}>{inspectionLocationLabel(location)}</option>)}
                    </select></label>
                    <div id="inspection-location-help" className="wide inspection-hint">{detailError ? <p role="alert">{detailError}</p> : !locations.length ? <p role="status">No locations are registered. Ask the Property Custodian to add a location, then refresh this list.</p> : <p>Choose where you observed the asset. This records the inspection finding; it does not transfer the asset.</p>}<button type="button" className="btn-mini" disabled={saving || detailLoading} onClick={() => loadDetail(detail.assignment, detailTrigger.current, true)}>{detailLoading ? 'Loading locations...' : detailError ? 'Retry locations' : 'Refresh locations'}</button></div>
                    <label className="inspection-check"><input type="checkbox" checked={form.identity_verified} onChange={(e) => setForm((prev) => ({ ...prev, identity_verified: e.target.checked }))} /> {returnInspection ? 'Asset identity confirmed' : 'Identity verified'}</label>
                    <label className="inspection-check"><input type="checkbox" checked={form.location_verified} onChange={(e) => setForm((prev) => ({ ...prev, location_verified: e.target.checked }))} /> {returnInspection ? 'Current asset location verified' : 'Location verified'}</label>
                    <p className="inspection-hint">Good / Fair conditions remain serviceable. Poor requests a repair assessment. Unserviceable goes to the custodian for a disposal decision; it does not complete disposal.</p>
                    <label className="inspection-check"><input type="checkbox" checked={form.condition_verified} onChange={(e) => setForm((prev) => ({ ...prev, condition_verified: e.target.checked }))} /> {returnInspection ? 'Return condition assessed' : 'Condition verified'}</label>
                    <label><span>Appraised value (optional)</span><input type="number" min="0" step="0.01" value={form.appraised_value ?? ''} onChange={e => setForm(f => ({ ...f, appraised_value: e.target.value }))} /></label>
                    {Number(form.observed_condition_rate_id) >= 5 && <label className="wide"><span>Reason for unserviceable condition *</span><textarea id="inspection-unserviceable-reason" rows="3" maxLength={2000} required value={form.unserviceable_reason} placeholder="Describe the defect and why the asset cannot be used, e.g. the paper-feed mechanism is broken and the printer failed its test print." onChange={e => { e.target.setCustomValidity(e.target.value.trim() ? '' : 'Explain why the asset is unserviceable.'); setForm(prev => ({ ...prev, unserviceable_reason: e.target.value })); }} /></label>}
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

                </form>
              )}
        </InspectionDetailDialog>
      )}
    </div>
  );
};

export default InspectorModule;
