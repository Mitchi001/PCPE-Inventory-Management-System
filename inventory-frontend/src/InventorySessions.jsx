import PageTitleCard from './PageTitleCard';
import HelperJoinCodes from './HelperJoinCodes';
import SessionDetailsModal from './SessionDetailsModal';
import InventoryCountControls from './InventoryCountControls';
import ScopeQrDialog from './ScopeQrDialog';
import useSessionHelperAccess from './useSessionHelperAccess';
import './InventorySessionsOverview.css';
import './HelperInvitations.css';
import PaginatedTable from './PaginatedTable';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { invalidateApiCache, LARAVEL_API_URLS } from './api';
import { formatDate, getInventorySessionTone, getSessionScanningMessage, InventoryEmptyState, InventoryStatusBadge } from './inventoryPanels/InventoryPanelShared';

const defaultForm = {
  session_name: '',
  scheduled_start_date: '',
  scheduled_end_date: '',
  scope_type: 'office',
  scope_department_id: '',
  scope_office_ids: [],
  remarks: '',
};

const groupOfficesByDepartment = (offices) => {
  const groups = new Map();

  (Array.isArray(offices) ? offices : []).forEach((office) => {
    const key = office.department_id ? String(office.department_id) : 'independent';
    const label = office.department_name || 'Independent Offices';

    if (!groups.has(key)) {
      groups.set(key, { key, label, offices: [] });
    }

    groups.get(key).offices.push(office);
  });

  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      offices: [...group.offices].sort((left, right) =>
        String(left.office_name || '').localeCompare(String(right.office_name || '')),
      ),
    }))
    .sort((left, right) => {
      if (left.key === 'independent') return 1;
      if (right.key === 'independent') return -1;
      return left.label.localeCompare(right.label);
    });
};

const statusFilters = [
  { value: 'all', label: 'All Statuses' },
  { value: 'planned', label: 'Planned' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const scopeFilters = [
  { value: 'all', label: 'All Scopes' },
  { value: 'office', label: 'Office' },
  { value: 'department', label: 'Department' },
];

const normalize = (value) => String(value || '').trim().toLowerCase();

const getSessionStatusKey = (session) => {
  const statusId = Number(session?.status_id || 0);
  if (statusId === 13) return 'ongoing';
  if (statusId === 14) return 'completed';
  if (statusId === 16) return 'paused';
  if (statusId === 15) return 'cancelled';
  return 'planned';
};

const getProgressLabel = (session) => {
  const targetAssets = Number(session?.target_assets || 0);
  const uniqueScanned = Number(session?.unique_scanned_assets || 0);
  const percent = Number(session?.completion_percent || 0);

  if (targetAssets <= 0) {
    return `${Number(session?.total_scanned || 0)} scans`;
  }

  return `${uniqueScanned}/${targetAssets} scanned (${percent}%)`;
};

const getSessionScopeDetails = (session) => {
  const fallbackLabel = session?.scope_label || '-';
  const scopeType = String(session?.scope_type || '').trim();
  const labelPrefix = scopeType
    ? `${scopeType.charAt(0).toUpperCase()}${scopeType.slice(1).toLowerCase()}`
    : 'Scope';

  if (normalize(scopeType) !== 'office') {
    return {
      prefix: labelPrefix,
      visible: [String(session?.scope_value || fallbackLabel).replace(/^Department:\s*/i, '').replace(/^Office:\s*/i, '')],
      hidden: [],
      fallbackLabel,
    };
  }

  let scopeMeta = null;
  try {
    scopeMeta = JSON.parse(String(session?.scope_meta || ''));
  } catch {
    scopeMeta = null;
  }

  const officeNames = Array.isArray(scopeMeta?.offices)
    ? scopeMeta.offices.map((office) => office.office_name).filter(Boolean)
    : [];

  if (officeNames.length === 0) {
    return {
      prefix: labelPrefix,
      visible: [String(session?.scope_value || fallbackLabel).replace(/^Office:\s*/i, '')],
      hidden: [],
      fallbackLabel,
    };
  }

  return {
    prefix: labelPrefix,
    visible: officeNames.slice(0, 2),
    hidden: officeNames.slice(2),
    fallbackLabel,
  };
};

const SessionScopeDisclosure = ({ session, expanded, onToggle }) => {
  const scope = getSessionScopeDetails(session);
  const hasHidden = scope.hidden.length > 0;
  const offices = expanded ? [...scope.visible, ...scope.hidden] : scope.visible;

  if (!hasHidden && offices.length <= 1) {
    return <span>{scope.fallbackLabel}</span>;
  }

  return (
    <span className="inventory-session-scope-disclosure">
      <span>
        {scope.prefix}: {offices.join(', ')}
      </span>
      {hasHidden ? (
        <button type="button" onClick={onToggle}>
          {expanded ? 'show less' : `+${scope.hidden.length} more`}
        </button>
      ) : null}
    </span>
  );
};

const getSessionClerkNames = (session) => {
  const groupedNames = String(session?.assigned_clerk_names || '')
    .split('||')
    .map((name) => name.trim())
    .filter(Boolean);

  if (groupedNames.length > 0) {
    return groupedNames;
  }

  return session?.assigned_clerk_name ? [session.assigned_clerk_name] : [];
};

const formatClerkPreview = (session) => {
  const names = getSessionClerkNames(session);
  if (names.length === 0) return '-';
  if (names.length === 1) return names[0];
  return `${names[0]}, +${names.length - 1} more`;
};

const SessionClerkDisclosure = ({ session, expanded, onToggle }) => {
  const names = getSessionClerkNames(session);
  const hasHidden = names.length > 1;
  const visibleNames = expanded ? names : names.slice(0, 1);

  if (names.length === 0) {
    return <span>-</span>;
  }

  return (
    <span className="inventory-session-scope-disclosure">
      <span>{visibleNames.join(', ')}</span>
      {hasHidden ? (
        <button type="button" onClick={onToggle}>
          {expanded ? 'show less' : `+${names.length - 1} more`}
        </button>
      ) : null}
    </span>
  );
};

export const InventorySessions = ({ onNavigate, isActive = true, userInfo, sessionTarget }) => {
  const handledTarget = useRef(null);
  const [createdCodes, setCreatedCodes] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [currentSession, setCurrentSession] = useState(null);
  const [inventoryYear, setInventoryYear] = useState(null);
  const responsibleClerk = [userInfo?.first_name, userInfo?.last_name].filter(Boolean).join(' ').trim() || userInfo?.full_name || userInfo?.username || 'Current clerk';
  const [departments, setDepartments] = useState([]);
  const [offices, setOffices] = useState([]);
  const [form, setForm] = useState(defaultForm);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [scopeFilter, setScopeFilter] = useState('all');
  const [expandedScopeDetails, setExpandedScopeDetails] = useState(false);
  const [expandedClerkDetails, setExpandedClerkDetails] = useState(false);

  const officeGroups = groupOfficesByDepartment(offices);
  const selectedDepartment =
    departments.find((item) => String(item.department_id) === String(form.scope_department_id)) || null;
  const selectedOffices = offices.filter((item) => form.scope_office_ids.includes(String(item.office_id)));
  const selectedSession = useMemo(
    () => sessions.find((item) => Number(item.inventory_count_session_id) === Number(selectedSessionId)) || null,
    [selectedSessionId, sessions]
  );
  const mainInventory = sessions.find(session => session.scope_type === 'all' && Number(session.inventory_year) === Number(inventoryYear))
    || (currentSession?.scope_type === 'all' && Number(currentSession.inventory_year) === Number(inventoryYear) ? currentSession : null);
  const helperSessions = useMemo(() => sessions.filter(session => ['office', 'department'].includes(session.scope_type)), [sessions]);
  const helperAccess = useSessionHelperAccess(mainInventory?.inventory_count_session_id, isActive, sessions);
  const selectedHelper = helperAccess.cards.find(card => Number(card.id) === Number(selectedSessionId));
  const sessionSummary = useMemo(() => {
    const summary = helperSessions.reduce(
      (acc, session) => {
        acc.total += 1;
        acc[getSessionStatusKey(session)] += 1;
        acc.scanned += Number(session.unique_scanned_assets || 0);
        acc.target += Number(session.target_assets || 0);
        acc.discrepancies += Number(session.discrepancy_count || 0);
        acc.pending += Number(session.pending_validation || 0);
        return acc;
      },
      { total: 0, planned: 0, ongoing: 0, completed: 0, paused: 0, cancelled: 0, scanned: 0, target: 0, discrepancies: 0, pending: 0 },
    );

    // Use the latest all-assets inventory; scope totals overlap.
    const main = mainInventory;
    summary.scanned = Number(main?.unique_scanned_assets || 0);
    summary.target = Number(main?.target_assets || 0);
    summary.completion = summary.target > 0 ? Math.round(Math.min(100, (summary.scanned / summary.target) * 100)) : 0;
    summary.remaining = Math.max(0, summary.target - summary.scanned);
    return summary;
  }, [helperSessions, mainInventory]);
  const filteredSessions = useMemo(() => {
    const query = normalize(searchTerm);

    return helperSessions.filter((session) => {
      const matchesSearch = !query || [
        session.session_name,
        session.scope_label,
        session.assigned_clerk_names,
        session.assigned_clerk_name,
        session.status_label,
      ].some((value) => normalize(value).includes(query));
      const matchesStatus = statusFilter === 'all' || getSessionStatusKey(session) === statusFilter;
      const matchesScope = scopeFilter === 'all' || normalize(session.scope_type) === scopeFilter;

      return matchesSearch && matchesStatus && matchesScope;
    });
  }, [scopeFilter, searchTerm, helperSessions, statusFilter]);
  const selectedScopeEstimate = useMemo(() => {
    if (form.scope_type === 'department') {
      return Number(selectedDepartment?.asset_count || 0);
    }

    return selectedOffices.reduce((total, office) => total + Number(office.asset_count || 0), 0);
  }, [form.scope_type, selectedDepartment, selectedOffices]);

  const fetchSessions = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await axios.get(LARAVEL_API_URLS.inventorySessions, {
        withCredentials: true,
      });
      setSessions(Array.isArray(res.data?.sessions) ? res.data.sessions : []);
      setCurrentSession(res.data?.current_session || null);
      setInventoryYear(Number(res.data?.inventory_year) || null);
      setDepartments(Array.isArray(res.data?.scope_options?.departments) ? res.data.scope_options.departments : []);
      setOffices(Array.isArray(res.data?.scope_options?.offices) ? res.data.scope_options.offices : []);
      setError('');
    } catch (fetchError) {
      setError(fetchError?.response?.data?.message || 'Unable to load inventory sessions.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);


  useEffect(() => {
    if (!selectedSessionId) {
      return;
    }

    const sessionStillExists = sessions.some(
      (item) => Number(item.inventory_count_session_id) === Number(selectedSessionId),
    );

    if (!sessionStillExists) {
      setSelectedSessionId(0);
    }
  }, [selectedSessionId, sessions]);

  useEffect(() => {
    setExpandedScopeDetails(false);
    setExpandedClerkDetails(false);
  }, [selectedSessionId]);

  useEffect(() => {
    if (!showCreateForm) {
      return undefined;
    }

    const handleEscape = (event) => {
      if (event.key === 'Escape' && !saving) {
        setShowCreateForm(false);
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [showCreateForm, saving]);

  useEffect(() => {
    if (!isActive) return;
    fetchSessions();
    const timer = window.setInterval(() => fetchSessions({ silent: true }), 20000);
    return () => window.clearInterval(timer);
  }, [isActive, fetchSessions]);

  useEffect(() => {
    if (!isActive || !sessionTarget?.sessionId || handledTarget.current === sessionTarget.key) return;
    if (!sessions.some(session => Number(session.inventory_count_session_id) === Number(sessionTarget.sessionId))) return;
    handledTarget.current = sessionTarget.key;
    setSelectedSessionId(Number(sessionTarget.sessionId));
  }, [isActive, sessionTarget, sessions]);

  const submitAction = async (payload, successMessage) => {
    setSaving(true);
    try {
      const response = await axios.post(LARAVEL_API_URLS.inventorySessions, payload, { withCredentials: true });
      if (payload.action === 'create') {
        setCreatedCodes(response.data.helper_invitations || []);
        setSelectedSessionId(response.data.inventory_count_session_id);
      }
      setMessage(successMessage);
      setError('');
      setForm(defaultForm);
      setShowCreateForm(false);
      invalidateApiCache(LARAVEL_API_URLS.inventorySessions);
      invalidateApiCache(LARAVEL_API_URLS.inventoryCounts);
      await fetchSessions();
      return true;
    } catch (submitError) {
      const validationErrors = submitError?.response?.data?.errors || {};
      const firstValidationMessage = Object.values(validationErrors)?.[0]?.[0];
      setError(firstValidationMessage || submitError?.response?.data?.message || 'Unable to save inventory session.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();

    if (form.scope_type === 'department' && !form.scope_department_id) {
      setError('Please select a department scope.');
      return;
    }

    if (form.scope_type === 'office' && form.scope_office_ids.length === 0) {
      setError('Please select at least one office scope.');
      return;
    }

    await submitAction(
      {
        action: 'create',
        session_name: form.session_name,
        scheduled_start_date: form.scheduled_start_date || null,
        scheduled_end_date: form.scheduled_end_date || null,
        scope_type: form.scope_type,
        scope_department_id: form.scope_type === 'department' ? Number(form.scope_department_id) : null,
        scope_office_ids: form.scope_type === 'office' ? form.scope_office_ids.map((value) => Number(value)) : [],
        remarks: form.remarks,
      },
      'Inventory session created successfully.',
    );
  };

  const handleSessionAction = async (action, sessionId) => {
    const successMessage = action === 'start'
      ? 'Inventory session started.'
      : 'Inventory session closed.';

    const succeeded = await submitAction(
      {
        action,
        session_id: Number(sessionId),
      },
      successMessage,
    );
    if (succeeded && action === 'start') {
      setSelectedSessionId(Number(sessionId));
    }
  };

  const handleScopeTypeChange = (scopeType) => {
    setForm((prev) => ({
      ...prev,
      scope_type: scopeType,
      scope_department_id: '',
      scope_office_ids: [],
    }));
    setError('');
  };

  const toggleOfficeSelection = (officeId) => {
    const nextOfficeId = String(officeId);

    setForm((prev) => {
      const alreadySelected = prev.scope_office_ids.includes(nextOfficeId);
      return {
        ...prev,
        scope_office_ids: alreadySelected
          ? prev.scope_office_ids.filter((value) => value !== nextOfficeId)
          : [...prev.scope_office_ids, nextOfficeId],
      };
    });
    setError('');
  };

  const handleViewSession = (sessionId) => {
    setSelectedSessionId((prev) => (Number(prev) === Number(sessionId) ? 0 : Number(sessionId)));
  };

  return (
    <div className="app-container inventory-role-page start-inventory-page combined-inventory-page">
      <PageTitleCard className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-clipboard-check"></i> Physical Inventory</h2>
          <p className="report-subtitle">Manage the annual count, helper sessions, and QR access in one place.</p>
        </div>
      </PageTitleCard>

      {message && (
        <div className="panel" style={{ marginBottom: '12px', borderLeft: '4px solid #16a34a' }}>
          <p style={{ margin: 0, color: '#166534' }}>{message}</p>
        </div>
      )}

      {error && (
        <div className="panel" style={{ marginBottom: '12px', borderLeft: '4px solid #dc2626' }}>
          <p style={{ margin: 0, color: '#991b1b' }}>{error}</p>
        </div>
      )}

      <div className="inventory-sessions-page">
        <InventoryCountControls session={mainInventory} year={inventoryYear} loading={loading} error={error} refresh={fetchSessions} saving={saving || helperAccess.busy} setSaving={setSaving} onNavigate={onNavigate} />
        <div className="panel inventory-sessions-panel">
          {helperAccess.error && <p role="alert">{helperAccess.error} <button type="button" className="btn-reset-light" onClick={fetchSessions}>Retry helper access</button></p>}
          <div className="panel-header-row">
            <div>
              <h3>Helper Sessions</h3>
              <p className="inventory-sessions-caption">Plan sessions by office or department. Open details to manage helpers and schedules, or use the QR icon to invite helpers.</p>
            </div>
            <div className="inventory-sessions-actions">
              <button
                type="button"
                className={`btn-mini ${showCreateForm ? '' : 'btn-mini-green'}`}
                onClick={() => setShowCreateForm((prev) => !prev)}
                disabled={saving}
              >
                <i className={`fas ${showCreateForm ? 'fa-times' : 'fa-plus-circle'}`}></i> {showCreateForm ? 'Hide Form' : 'Create Session'}
              </button>
              <button type="button" className="btn-mini" onClick={fetchSessions} disabled={loading}>
                <i className="fas fa-sync-alt"></i> Refresh
              </button>
            </div>
          </div>

          {!loading && Number(mainInventory?.status_id) !== 13 && <p className="inventory-sessions-start-help" role="status">
            {Number(mainInventory?.status_id) === 16 ? 'Main inventory is paused.' : 'Main inventory must be ongoing to start helper sessions.'}{' '}
            Use the inventory controls above to start or continue the annual count. You can still plan sessions here.
          </p>}

          <div className="inventory-sessions-summary-grid">
            <div className="inventory-sessions-summary-card">
              <span>Total Helper Sessions</span>
              <strong>{sessionSummary.total}</strong>
            </div>
            <div className="inventory-sessions-summary-card">
              <span>Planned</span>
              <strong>{sessionSummary.planned}</strong>
            </div>
            <div className="inventory-sessions-summary-card">
              <span>Ongoing</span>
              <strong>{sessionSummary.ongoing}</strong>
            </div>
            <div className="inventory-sessions-summary-card">
              <span>Paused</span>
              <strong>{sessionSummary.paused}</strong>
            </div>
            <div className="inventory-sessions-summary-card">
              <span>Completed</span>
              <strong>{sessionSummary.completed}</strong>
            </div>
            {sessionSummary.cancelled > 0 && <div className="inventory-sessions-summary-card">
              <span>Cancelled</span>
              <strong>{sessionSummary.cancelled}</strong>
            </div>}
          </div>


          <div className="inventory-sessions-toolbar">
            <label className="inventory-sessions-search">
              <i className="fas fa-search"></i>
              <input
                type="search"
                aria-label="Search session, scope, or clerk"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search session, scope, or clerk"
              />
            </label>
            <select className="form-control" aria-label="Filter sessions by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              {statusFilters.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <select className="form-control" aria-label="Filter sessions by scope" value={scopeFilter} onChange={(event) => setScopeFilter(event.target.value)}>
              {scopeFilters.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </div>

          <div className="inventory-sessions-table-wrap">
            <PaginatedTable className="custom-table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Scope</th>
                  <th>Schedule</th>
                  <th>Status</th>
                  <th>Progress</th>
                  <th>Clerks</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '20px' }}>Loading sessions...</td>
                  </tr>
                ) : filteredSessions.length > 0 ? (
                  filteredSessions.map((session) => (
                    <tr
                      key={session.inventory_count_session_id}
                      className={Number(selectedSessionId) === Number(session.inventory_count_session_id) ? 'inventory-session-row is-selected' : 'inventory-session-row'}
                    >
                      <td>
                        <button
                          type="button"
                          className="inventory-session-link"
                          onClick={() => handleViewSession(session.inventory_count_session_id)}
                        >
                          {session.session_name}
                        </button>
                      </td>
                      <td>{session.scope_label || '-'}</td>
                      <td>{session.scheduled_start_date ? <><span>{formatDate(session.scheduled_start_date)}</span><span className="inventory-session-row-meta">to {formatDate(session.scheduled_end_date)}</span></> : 'Not scheduled'}</td>
                      <td><InventoryStatusBadge label={session.status_label || '-'} tone={getInventorySessionTone(getSessionStatusKey(session))} />
                        {Number(session.status_id) === 13 && Number(mainInventory?.status_id) !== 13 && <span className="inventory-session-blocked">{getSessionScanningMessage('ongoing', mainInventory?.status_id)}</span>}
                      </td>
                      <td>
                        <div className="inventory-session-progress-cell">
                          <strong>{getProgressLabel(session)}</strong>
                          <div className="inventory-progress-track">
                            <span style={{ width: `${Number(session.completion_percent || 0)}%` }}></span>
                          </div>
                          {Number(session.pending_validation) > 0 && <span className="inventory-session-row-meta">{session.pending_validation} findings pending review</span>}
                        </div>
                      </td>
                      <td>{formatClerkPreview(session)}</td>
                      <td>
                        <div className="action-buttons">
                          <button type="button" className="btn-icon btn-qr" title={mainInventory ? 'Show session join QR' : 'Start the annual inventory to enable QR access'} aria-label="Show session join QR" disabled={saving || helperAccess.busy || helperAccess.loading || !!helperAccess.error || !helperAccess.cards.some(card => Number(card.id) === Number(session.inventory_count_session_id) && card.can_join)} onClick={() => helperAccess.showQr(session.inventory_count_session_id)}>
                            <i className="fas fa-qrcode" aria-hidden="true" />
                          </button>
                          {[12, 16].includes(Number(session.status_id)) && (
                            <button
                              type="button"
                              className="btn-icon btn-blue"
                              title={Number(mainInventory?.status_id) !== 13 ? getSessionScanningMessage(getSessionStatusKey(session), mainInventory?.status_id) : Number(session.status_id) === 16 ? 'Resume session' : 'Start session'}
                              aria-label={Number(session.status_id) === 16 ? 'Resume session' : 'Start session'}
                              disabled={saving || loading || Number(mainInventory?.status_id) !== 13}
                              onClick={() => handleSessionAction('start', session.inventory_count_session_id)}
                            >
                              <i className="fas fa-play" aria-hidden="true"></i>
                            </button>
                          )}
                          {Number(session.status_id) === 13 && (
                            <button
                              type="button"
                              className="btn-icon btn-delete"
                              title={session.verification_remaining_assets == null ? 'Refresh to check physical verification' : Number(session.verification_remaining_assets) > 0 ? `${session.verification_remaining_assets} assets await physical verification` : 'Complete session'}
                              aria-label="Complete session"
                              disabled={saving || loading || session.verification_remaining_assets == null || Number(session.verification_remaining_assets) > 0}
                              onClick={() => handleSessionAction('close', session.inventory_count_session_id)}
                            >
                              <i className="fas fa-stop"></i>
                              <span className="sr-only">Close</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className={`btn-icon btn-edit ${Number(selectedSessionId) === Number(session.inventory_count_session_id) ? 'active' : ''}`}
                            title={Number(selectedSessionId) === Number(session.inventory_count_session_id) ? 'Hide session details' : 'View session details'}
                            onClick={() => handleViewSession(session.inventory_count_session_id)}
                          >
                            <i className="fas fa-eye"></i>
                            <span className="sr-only">View session details</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7">
                      <InventoryEmptyState
                        icon="fas fa-clipboard-list"
                        title={sessions.length > 0 ? 'No sessions match the filters' : 'No sessions yet'}
                        description={sessions.length > 0 ? 'Try a different search, status, or scope filter.' : 'Create the first physical count session to assign a clerk and define the inventory scope.'}
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </PaginatedTable>
          </div>
        </div>

        {selectedSession && isActive ? (
          <SessionDetailsModal onClose={() => setSelectedSessionId(0)}>
            <div className="inventory-session-preview-head">
              <div>
                <span className="inventory-preview-eyebrow">Session Details</span>
                <h3>{selectedSession.status_label || 'Inventory Session'}</h3>
              </div>
              <button
                type="button"
                className="inventory-session-preview-close"
                onClick={() => setSelectedSessionId(0)}
                aria-label="Close session preview"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            <div className="inventory-session-preview-card">
              <InventoryStatusBadge label={selectedSession.status_label || 'Completed'} tone={getInventorySessionTone(getSessionStatusKey(selectedSession))} />
              <h2 className="inventory-review-title">{selectedSession.session_name}</h2>
              <p className="inventory-review-subtitle">
                <SessionScopeDisclosure
                  session={selectedSession}
                  expanded={expandedScopeDetails}
                  onToggle={() => setExpandedScopeDetails((prev) => !prev)}
                />
              </p>

              <div className="inventory-review-metrics">
                <span>
                  Clerks: <strong>
                    <SessionClerkDisclosure
                      session={selectedSession}
                      expanded={expandedClerkDetails}
                      onToggle={() => setExpandedClerkDetails((prev) => !prev)}
                    />
                  </strong>
                </span>
                <span>Review Role: <strong>Property Custodian</strong></span>
              </div>

              <div className="inventory-session-preview-stats">
                <div className="inventory-session-preview-stat">
                  <span>Progress</span>
                  <strong>{Number(selectedSession.completion_percent || 0)}%</strong>
                </div>
                <div className="inventory-session-preview-stat">
                  <span>Scanned Assets</span>
                  <strong>{Number(selectedSession.unique_scanned_assets || 0)}/{Number(selectedSession.target_assets || 0)}</strong>
                </div>
                <div className="inventory-session-preview-stat">
                  <span>Total Scans</span>
                  <strong>{Number(selectedSession.total_scanned || 0)}</strong>
                </div>
                <div className="inventory-session-preview-stat">
                  <span>Discrepancies</span>
                  <strong>{Number(selectedSession.discrepancy_count || 0)}</strong>
                </div>
              </div>

              <div className="inventory-progress-track inventory-session-preview-progress">
                <span style={{ width: `${Number(selectedSession.completion_percent || 0)}%` }}></span>
              </div>
            </div>

            <div className="inventory-session-preview-section">
              <h3>Session Details</h3>
              <dl className="inventory-detail-list inventory-session-preview-detail-list">
                <div><dt>Status</dt><dd>{selectedSession.status_label || '-'}</dd></div>
                <div>
                  <dt>Scope</dt>
                  <dd>
                    <SessionScopeDisclosure
                      session={selectedSession}
                      expanded={expandedScopeDetails}
                      onToggle={() => setExpandedScopeDetails((prev) => !prev)}
                    />
                  </dd>
                </div>
                <div>
                  <dt>Clerks</dt>
                  <dd>
                    <SessionClerkDisclosure
                      session={selectedSession}
                      expanded={expandedClerkDetails}
                      onToggle={() => setExpandedClerkDetails((prev) => !prev)}
                    />
                  </dd>
                </div>
                <div><dt>Remaining Assets</dt><dd>{Number(selectedSession.remaining_assets || 0)}</dd></div>
                <div><dt>Pending Review</dt><dd>{Number(selectedSession.pending_validation || 0)}</dd></div>
                <div><dt>Duplicate Scans</dt><dd>{Number(selectedSession.duplicates || 0)}</dd></div>
                <div><dt>Scheduled start</dt><dd>{selectedSession.scheduled_start_date ? formatDate(selectedSession.scheduled_start_date) : 'Not scheduled'}</dd></div>
                <div><dt>Scheduled end</dt><dd>{selectedSession.scheduled_end_date ? formatDate(selectedSession.scheduled_end_date) : 'Not scheduled'}</dd></div>
                <div><dt>Actual start</dt><dd>{formatDate(selectedSession.started_at)}</dd></div>
                <div><dt>End Date</dt><dd>{formatDate(selectedSession.ended_at)}</dd></div>
                <div><dt>Review Role</dt><dd>Property Custodian</dd></div>
              </dl>
            </div>

            {selectedSession.scope_type !== 'all' && [12, 13, 16].includes(Number(selectedSession.status_id)) && <form key={`${selectedSession.inventory_count_session_id}-${selectedSession.scheduled_start_date}-${selectedSession.scheduled_end_date}`} className="inventory-session-preview-section" onSubmit={async event => {
              event.preventDefault();
              const dates = new FormData(event.currentTarget);
              await submitAction({ action: 'schedule', session_id: selectedSession.inventory_count_session_id, scheduled_start_date: dates.get('scheduled_start_date') || null, scheduled_end_date: dates.get('scheduled_end_date') || null }, 'Session schedule saved.');
            }}>
              <h3>Schedule</h3>
              <label htmlFor="edit-scheduled-start">Planned start</label>
              <input id="edit-scheduled-start" name="scheduled_start_date" type="date" className="form-control" defaultValue={selectedSession.scheduled_start_date || ''} />
              <label htmlFor="edit-scheduled-end">Planned end</label>
              <input id="edit-scheduled-end" name="scheduled_end_date" type="date" className="form-control" defaultValue={selectedSession.scheduled_end_date || ''} />
              <p>Enter both dates, or clear both to remove the schedule. Actual start and completion dates are recorded separately.</p>
              <button type="submit" className="btn btn-blue" disabled={saving}>Save Schedule</button>
            </form>}

            <div className="inventory-session-preview-section helper-invitations">
              <h3>Helpers &amp; QR Access</h3>
              {helperAccess.error ? <p role="alert">{helperAccess.error} <button type="button" className="btn-reset-light" onClick={fetchSessions}>Retry</button></p> : helperAccess.loading && !selectedHelper ? <p role="status">Loading helper access...</p> : !selectedHelper ? <p>{mainInventory ? 'Helper access is available for sessions in the current annual inventory.' : 'Start the annual inventory above to enable helper access.'}</p> : <>
                <p>{getSessionScanningMessage(selectedHelper.status, mainInventory?.status_id)}</p>
                <p><strong>{selectedHelper.members.length} joined helpers</strong></p>
                {selectedHelper.members.length ? <ul>{selectedHelper.members.map((member, index) => <li key={`${member.inventory_session_helper_id}-${index}`}>{member.helper_name}{member.revoked_at ? ' — access revoked' : member.expires_at && new Date(member.expires_at) <= new Date() ? ' — access expired' : ''}</li>)}</ul> : <p>No helpers have joined yet.</p>}
                {selectedHelper.can_join && <>
                  <label>New QR access expires in
                    <select value={helperAccess.hours[selectedSessionId] || '24'} onChange={event => helperAccess.setHours(previous => ({ ...previous, [selectedSessionId]: event.target.value }))}>
                      <option value="24">24 hours</option><option value="72">3 days</option><option value="168">7 days</option>
                    </select>
                  </label>
                  <p>Existing QR codes keep their expiration. Revoking access stops helpers using this session QR.</p>
                  <div className="count-primary-actions">
                    <button type="button" className="btn btn-blue" disabled={saving || helperAccess.busy} onClick={() => helperAccess.showQr(selectedSessionId)}><i className="fas fa-qrcode" aria-hidden="true" /> Show Join QR</button>
                    <button type="button" className="btn btn-outline" disabled={saving || helperAccess.busy} onClick={() => helperAccess.revoke(selectedSessionId)}>Revoke QR Access</button>
                  </div>
                </>}
              </>}
            </div>

            <div className="inventory-session-preview-section">
              <h3>Workflow</h3>
              <div className="inventory-session-timeline">
                <div className="inventory-session-timeline-item is-done">
                  <span></span>
                  <div><strong>Created</strong><small>Session prepared for physical count.</small></div>
                </div>
                <div className={`inventory-session-timeline-item ${selectedSession.started_at ? 'is-done' : ''}`}>
                  <span></span>
                  <div><strong>Started</strong><small>{selectedSession.started_at ? formatDate(selectedSession.started_at) : 'Waiting for custodian start.'}</small></div>
                </div>
                <div className={`inventory-session-timeline-item ${Number(selectedSession.status_id) === 14 ? 'is-done' : ''}`}>
                  <span></span>
                  <div><strong>Closed</strong><small>{selectedSession.ended_at ? formatDate(selectedSession.ended_at) : 'Close after clerk count and review.'}</small></div>
                </div>
              </div>
            </div>

            <div className="inventory-session-preview-section inventory-session-preview-remarks">
              <h3>Remarks</h3>
              <p>Helpers inherit this session's scope. Scan progress includes everyone's scans within that scope.</p>
              <p>{selectedSession.remarks || 'No session remarks available.'}</p>
            </div>

            <div className="inventory-session-preview-actions">
              {[12, 16].includes(Number(selectedSession.status_id)) ? (
                <button type="button" className="btn btn-green" onClick={() => handleSessionAction('start', selectedSession.inventory_count_session_id)} disabled={saving || loading || Number(mainInventory?.status_id) !== 13}>
                  <i className="fas fa-play"></i> {Number(selectedSession.status_id) === 16 ? 'Resume Session' : 'Start Session'}
                </button>
              ) : null}
              {Number(selectedSession.status_id) === 13 ? (
                <button type="button" className="btn btn-red" onClick={() => handleSessionAction('close', selectedSession.inventory_count_session_id)} disabled={saving || loading || selectedSession.verification_remaining_assets == null || Number(selectedSession.verification_remaining_assets) > 0}>
                  <i className="fas fa-stop"></i> Close Session
                </button>
              ) : null}
            </div>
          </SessionDetailsModal>
        ) : null}
      </div>

      {createdCodes.length > 0 && <div className="modal-overlay"><section className="modal-card" role="dialog" aria-modal="true" aria-label="Helper join QR codes" style={{ padding: 24, maxHeight: '90vh', overflowY: 'auto' }}><h3>Session created - helper join QR codes</h3><p>Save these QR codes before leaving. Share each office code with its helpers. They enter their own names in the scanner app.</p><HelperJoinCodes invitations={createdCodes} /><button type="button" className="btn btn-gray" onClick={() => setCreatedCodes([])}>Done saving codes</button></section></div>}
      {helperAccess.qr && isActive && <ScopeQrDialog qr={helperAccess.qr} onClose={() => helperAccess.setQr(null)} />}
      {showCreateForm && isActive && (
        <div className="modal-overlay" onClick={() => !saving && setShowCreateForm(false)}>
          <div className="modal-card inventory-session-modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Create Session</h3>
                <p className="inventory-sessions-caption">Set the helper scope and schedule. You are automatically assigned as the responsible clerk.</p>
              </div>
              <button
                type="button"
                className="close-btn"
                onClick={() => setShowCreateForm(false)}
                disabled={saving}
                aria-label="Close create session modal"
              >
                &times;
              </button>
            </div>

            <form className="modal-body inventory-sessions-form" onSubmit={handleCreate}>
              <div className="form-group">
                <label>Session Name</label>
                <input
                  className="form-control"
                  value={form.session_name}
                  onChange={(event) => setForm((prev) => ({ ...prev, session_name: event.target.value }))}
                  placeholder="Science Office inventory"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="session-schedule-start">Scheduled start (optional)</label>
                <input id="session-schedule-start" type="date" className="form-control" value={form.scheduled_start_date} required={!!form.scheduled_end_date} onChange={event => setForm(prev => ({ ...prev, scheduled_start_date: event.target.value }))} />
              </div>
              <div className="form-group">
                <label htmlFor="session-schedule-end">Scheduled end (optional)</label>
                <input id="session-schedule-end" type="date" className="form-control" value={form.scheduled_end_date} min={form.scheduled_start_date || undefined} required={!!form.scheduled_start_date} onChange={event => setForm(prev => ({ ...prev, scheduled_end_date: event.target.value }))} />
                <small>Planned dates only. Start Session begins scanning and records the actual start.</small>
              </div>

              <div className="form-group">
                <label>Scope Type</label>
                <select
                  className="form-control"
                  value={form.scope_type}
                  onChange={(event) => handleScopeTypeChange(event.target.value)}
                >
                  <option value="office">Office</option>
                  <option value="department">Department</option>
                </select>
              </div>

              <div className="form-group">
                <label>Scope Value</label>

                {form.scope_type === 'department' ? (
                  <>
                    <select
                      className="form-control"
                      value={form.scope_department_id}
                      onChange={(event) => {
                        setForm((prev) => ({ ...prev, scope_department_id: event.target.value }));
                        setError('');
                      }}
                    >
                      <option value="">Select Department</option>
                      {departments.map((department) => (
                        <option key={department.department_id} value={department.department_id}>
                          {department.department_name}
                        </option>
                      ))}
                    </select>
                    <small style={{ display: 'block', marginTop: '8px', color: '#64748b' }}>
                      {selectedDepartment
                        ? `This session will cover all offices under ${selectedDepartment.department_name}, about ${selectedScopeEstimate} asset${selectedScopeEstimate === 1 ? '' : 's'}.`
                        : 'Selecting a department includes its offices automatically.'}
                    </small>
                  </>
                ) : (
                  <div
                    className="inventory-scope-office-picker"
                    style={{
                      border: '1px solid #d6d9e0',
                      borderRadius: '10px',
                      padding: '12px',
                      maxHeight: '220px',
                      overflowY: 'auto',
                      background: '#fff',
                    }}
                  >
                    {officeGroups.length > 0 ? officeGroups.map((group) => (
                      <div key={group.key} className="inventory-scope-group" style={{ marginBottom: '12px' }}>
                        <div style={{ fontWeight: 600, color: '#334155', marginBottom: '8px' }}>{group.label}</div>
                        {group.offices.map((office) => {
                          const officeId = String(office.office_id);
                          const checked = form.scope_office_ids.includes(officeId);

                          return (
                            <label
                              key={office.office_id}
                              className="inventory-scope-option"
                            >
                              <input
                                className="inventory-scope-checkbox"
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleOfficeSelection(office.office_id)}
                              />
                              <span className="inventory-scope-option-text">{office.office_name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )) : (
                      <div style={{ color: '#64748b' }}>No offices available yet. Add offices in Data Management first.</div>
                    )}
                  </div>
                )}

                {form.scope_type === 'office' && (
                  <small style={{ display: 'block', marginTop: '8px', color: '#64748b' }}>
                    {selectedOffices.length > 0
                      ? `${selectedOffices.length} office${selectedOffices.length > 1 ? 's' : ''} selected with about ${selectedScopeEstimate} asset${selectedScopeEstimate === 1 ? '' : 's'} in scope.`
                      : 'Select one or more offices, including independent offices if needed.'}
                  </small>
                )}
              </div>

              <div className="inventory-sessions-form-staff">
                <div className="form-group">
                  <label htmlFor="session-responsible-clerk">Responsible clerk</label>
                  <input id="session-responsible-clerk" className="form-control" value={responsibleClerk} readOnly aria-describedby="session-responsible-clerk-help" />
                  <small id="session-responsible-clerk-help" style={{ display: 'block', marginTop: '8px', color: '#64748b' }}>
                    Assigned automatically to you as the session creator. You can scan all assets through the ongoing main inventory; this scope applies to helpers.
                  </small>
                </div>
              </div>

              <p className="full-width">Helpers inherit this session's scope. After saving, use its QR icon to invite helpers.</p>
              <div className="inventory-session-create-preview">
                <span>Estimated Assets</span>
                <strong>{selectedScopeEstimate}</strong>
                <small>
                  {form.scope_type === 'department' && selectedDepartment
                    ? selectedDepartment.department_name
                    : selectedOffices.length > 0
                      ? `${selectedOffices.length} selected office${selectedOffices.length === 1 ? '' : 's'}`
                      : 'Select a scope to preview coverage.'}
                </small>
              </div>

              <div className="form-group inventory-sessions-form-remarks">
                <label>Remarks</label>
                <textarea
                  className="form-control"
                  rows="3"
                  value={form.remarks}
                  onChange={(event) => setForm((prev) => ({ ...prev, remarks: event.target.value }))}
                  placeholder="Optional session notes"
                />
              </div>

              {error && <p role="alert" className="full-width">{error}</p>}
              <div className="modal-footer full-width inventory-sessions-form-actions">
                <button type="button" className="btn btn-gray" onClick={() => setShowCreateForm(false)} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-green" disabled={saving}>
                  <i className="fas fa-plus-circle"></i> {saving ? 'Saving...' : 'Create Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default InventorySessions;
