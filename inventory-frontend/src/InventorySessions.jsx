import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import { formatDate, InventoryStatusBadge } from './inventoryPanels/InventoryPanelShared';

const defaultForm = {
  session_name: '',
  scope_type: 'office',
  scope_department_id: '',
  scope_office_ids: [],
  assigned_clerk_user_id: '',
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

export const InventorySessions = () => {
  const [sessions, setSessions] = useState([]);
  const [currentSession, setCurrentSession] = useState(null);
  const [clerks, setClerks] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [offices, setOffices] = useState([]);
  const [form, setForm] = useState(defaultForm);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState(0);

  const officeGroups = groupOfficesByDepartment(offices);
  const selectedDepartment =
    departments.find((item) => String(item.department_id) === String(form.scope_department_id)) || null;
  const selectedOffices = offices.filter((item) => form.scope_office_ids.includes(String(item.office_id)));
  const selectedSession = useMemo(
    () => sessions.find((item) => Number(item.inventory_count_session_id) === Number(selectedSessionId)) || null,
    [selectedSessionId, sessions]
  );

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(LARAVEL_API_URLS.inventorySessions, {
        withCredentials: true,
      });
      setSessions(Array.isArray(res.data?.sessions) ? res.data.sessions : []);
      setCurrentSession(res.data?.current_session || null);
      setClerks(Array.isArray(res.data?.clerks) ? res.data.clerks : []);
      setDepartments(Array.isArray(res.data?.scope_options?.departments) ? res.data.scope_options.departments : []);
      setOffices(Array.isArray(res.data?.scope_options?.offices) ? res.data.scope_options.offices : []);
      setError('');
    } catch (fetchError) {
      setError(fetchError?.response?.data?.message || 'Unable to load inventory sessions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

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

  const submitAction = async (payload, successMessage) => {
    setSaving(true);
    try {
      await axios.post(LARAVEL_API_URLS.inventorySessions, payload, { withCredentials: true });
      setMessage(successMessage);
      setError('');
      setForm(defaultForm);
      setShowCreateForm(false);
      await fetchSessions();
    } catch (submitError) {
      const validationErrors = submitError?.response?.data?.errors || {};
      const firstValidationMessage = Object.values(validationErrors)?.[0]?.[0];
      setError(firstValidationMessage || submitError?.response?.data?.message || 'Unable to save inventory session.');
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
        scope_type: form.scope_type,
        scope_department_id: form.scope_type === 'department' ? Number(form.scope_department_id) : null,
        scope_office_ids: form.scope_type === 'office' ? form.scope_office_ids.map((value) => Number(value)) : [],
        assigned_clerk_user_id: form.assigned_clerk_user_id ? Number(form.assigned_clerk_user_id) : null,
        remarks: form.remarks,
      },
      'Inventory session created successfully.',
    );
  };

  const handleSessionAction = async (action, sessionId) => {
    const successMessage = action === 'start'
      ? 'Inventory session started.'
      : 'Inventory session closed.';

    await submitAction(
      {
        action,
        session_id: Number(sessionId),
      },
      successMessage,
    );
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
    <div className="app-container">
      <div className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-clipboard-check"></i> Inventory Sessions</h2>
          <p className="report-subtitle">Create, start, and close physical count sessions for Clerk Inventory with property custodian review.</p>
        </div>
      </div>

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

      <div className={`inventory-sessions-page ${selectedSession ? 'has-preview' : ''}`}>
        <div className="panel inventory-sessions-panel">
          <div className="panel-header-row">
            <div>
              <h3>Session Overview</h3>
              <p className="inventory-sessions-caption">Review session status, then open the form only when you need to create a new count session.</p>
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
                Refresh
              </button>
            </div>
          </div>

          {currentSession ? (
            <div className="admin-monitor-list inventory-sessions-active">
              <div className="admin-monitor-item"><span>Active Session</span><strong>{currentSession.session_name}</strong></div>
              <div className="admin-monitor-item"><span>Scope</span><strong>{currentSession.scope_label || '-'}</strong></div>
              <div className="admin-monitor-item"><span>Clerk</span><strong>{currentSession.assigned_clerk_name || '-'}</strong></div>
            </div>
          ) : (
            <p className="faculty-empty inventory-sessions-empty">No active inventory session.</p>
          )}

          <div className="inventory-sessions-table-wrap">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Scope</th>
                  <th>Status</th>
                  <th>Clerk</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', padding: '20px' }}>Loading sessions...</td>
                  </tr>
                ) : sessions.length > 0 ? (
                  sessions.map((session) => (
                    <tr
                      key={session.inventory_count_session_id}
                      className={Number(selectedSessionId) === Number(session.inventory_count_session_id) ? 'inventory-session-row is-selected' : 'inventory-session-row'}
                    >
                      <td>{session.session_name}</td>
                      <td>{session.scope_label || '-'}</td>
                      <td><InventoryStatusBadge label={session.status_label || '-'} /></td>
                      <td>{session.assigned_clerk_name || '-'}</td>
                      <td>
                        <div className="action-buttons">
                          {Number(session.status_id) !== 13 && Number(session.status_id) !== 14 && (
                            <button
                              type="button"
                              className="btn-icon btn-edit"
                              title="Start session"
                              onClick={() => handleSessionAction('start', session.inventory_count_session_id)}
                            >
                              <i className="fas fa-play"></i>
                            </button>
                          )}
                          {Number(session.status_id) === 13 && (
                            <button
                              type="button"
                              className="btn-icon btn-delete"
                              title="Close session"
                              onClick={() => handleSessionAction('close', session.inventory_count_session_id)}
                            >
                              <i className="fas fa-stop"></i>
                            </button>
                          )}
                          {Number(session.status_id) === 14 && (
                            <button
                              type="button"
                              className={`btn-icon btn-edit ${Number(selectedSessionId) === Number(session.inventory_count_session_id) ? 'active' : ''}`}
                              title={Number(selectedSessionId) === Number(session.inventory_count_session_id) ? 'Hide session preview' : 'View session'}
                              onClick={() => handleViewSession(session.inventory_count_session_id)}
                            >
                              <i className="fas fa-eye"></i>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', padding: '20px' }}>No sessions yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {selectedSession ? (
          <aside className="panel inventory-review-summary-panel inventory-session-preview-panel">
            <div className="inventory-session-preview-head">
              <div>
                <span className="inventory-preview-eyebrow">Session Preview</span>
                <h3>Viewing Completed Session</h3>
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
              <InventoryStatusBadge label={selectedSession.status_label || 'Completed'} />
              <h2 className="inventory-review-title">{selectedSession.session_name}</h2>
              <p className="inventory-review-subtitle">{selectedSession.scope_label || 'Campus-wide review scope'}</p>

              <div className="inventory-review-metrics">
                <span>Clerk: <strong>{selectedSession.assigned_clerk_name || '-'}</strong></span>
                <span>Review Role: <strong>Property Custodian</strong></span>
              </div>

              <div className="inventory-session-preview-stats">
                <div className="inventory-session-preview-stat">
                  <span>Total Scanned</span>
                  <strong>{Number(selectedSession.total_scanned || 0)}</strong>
                </div>
                <div className="inventory-session-preview-stat">
                  <span>Discrepancies</span>
                  <strong>{Number(selectedSession.discrepancy_count || 0)}</strong>
                </div>
              </div>
            </div>

            <div className="inventory-session-preview-section">
              <h3>Session Details</h3>
              <dl className="inventory-detail-list inventory-session-preview-detail-list">
                <div><dt>Status</dt><dd>{selectedSession.status_label || '-'}</dd></div>
                <div><dt>Scope</dt><dd>{selectedSession.scope_label || '-'}</dd></div>
                <div><dt>Clerk</dt><dd>{selectedSession.assigned_clerk_name || '-'}</dd></div>
                <div><dt>Start Date</dt><dd>{formatDate(selectedSession.started_at)}</dd></div>
                <div><dt>End Date</dt><dd>{formatDate(selectedSession.ended_at)}</dd></div>
                <div><dt>Review Role</dt><dd>Property Custodian</dd></div>
              </dl>
            </div>

            <div className="inventory-session-preview-section inventory-session-preview-remarks">
              <h3>Remarks</h3>
              <p>{selectedSession.remarks || 'No session remarks available.'}</p>
            </div>
          </aside>
        ) : null}
      </div>

      {showCreateForm && (
        <div className="modal-overlay" onClick={() => !saving && setShowCreateForm(false)}>
          <div className="modal-card inventory-session-modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Create Session</h3>
                <p className="inventory-sessions-caption">Set the scope, assign inventory staff, and save the session when everything is ready.</p>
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
                  placeholder="Annual count - Science Office"
                  required
                />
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
                        ? `This session will cover all offices under ${selectedDepartment.department_name}.`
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
                      ? `${selectedOffices.length} office${selectedOffices.length > 1 ? 's' : ''} selected.`
                      : 'Select one or more offices, including independent offices if needed.'}
                  </small>
                )}
              </div>

              <div className="inventory-sessions-form-staff">
                <div className="form-group">
                  <label>Assigned Clerk</label>
                  <select
                    className="form-control"
                    value={form.assigned_clerk_user_id}
                    onChange={(event) => setForm((prev) => ({ ...prev, assigned_clerk_user_id: event.target.value }))}
                  >
                    <option value="">Select Clerk Inventory</option>
                    {clerks.map((user) => (
                      <option key={user.user_id} value={user.user_id}>{user.full_name}</option>
                    ))}
                  </select>
                </div>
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
