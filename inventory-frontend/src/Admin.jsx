import PageTitleCard from './PageTitleCard';
import './AdminWorkspace.css';
import PaginatedTable from './PaginatedTable';
import AdminRowActions from './AdminRowActions';
import TemporaryPasswordDialog from './TemporaryPasswordDialog';
import AdminDialog from './AdminDialog';
import AccountStatusDialog from './AccountStatusDialog';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';
import { STAFF_NAV_ITEMS } from './access';
import { accountPasswordStatus } from './accountPasswordStatus';
import { accountCounts, groupPermissions, matchesAccount, permissionSignature } from './adminPresentation';

const TECHNICIAN_SPECIALIZATION_LABELS = {
  it: 'IT Equipment',
  non_it: 'Furniture / Non-IT Equipment'
};

const technicianSpecializationLabel = (value) => TECHNICIAN_SPECIALIZATION_LABELS[value] || 'Unassigned';

const isTechnicianLikeRole = (role = '') => String(role || '').toLowerCase().includes('technician');

const specializationForRole = (role = '') => {
  const normalized = String(role || '').toLowerCase();
  if (normalized.includes('non-it')) return 'non_it';
  if (normalized.includes('head technician') && normalized.includes('it')) return 'it';
  return '';
};

const Admin = ({ userInfo = {} }) => {
  const isHead = String(userInfo.user_type || '').toLowerCase().includes('head technician');
  const teamName = String(userInfo.user_type || '').toLowerCase().includes('non-it') ? 'Non-IT' : 'IT';
  const API_URL = LARAVEL_API_URLS.users;
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [filterText, setFilterText] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [passwordFilter, setPasswordFilter] = useState('');
  const [fetchError, setFetchError] = useState('');
  const [hasLoaded, setHasLoaded] = useState(false);
  const [statusTarget, setStatusTarget] = useState(null);
  const [responsibilities, setResponsibilities] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const [accountSaving, setAccountSaving] = useState(false);
  const accountRequestPending = useRef(false);
  const [userPermissions, setUserPermissions] = useState({});
  const [permissionDrafts, setPermissionDrafts] = useState({});
  const [permissionErrors, setPermissionErrors] = useState({});
  const [discardTarget, setDiscardTarget] = useState(null);
  const [expandedUserId, setExpandedUserId] = useState('');
  const [savingUserPermissionId, setSavingUserPermissionId] = useState('');
  const [formData, setFormData] = useState({
    user_id: '',
    first_name: '',
    middle_name: '',
    last_name: '',
    username: '',
    email: '',
    position: '',
    contact_number: '',
    technician_specialization: '',
    user_type_id: '2',
    status_id: '16'
  });

  const showToast = useCallback((message, type = 'success') => {
    setToast({ show: true, message, type });
  }, []);

  const fetchUsers = useCallback(async (useCache = true) => {
    try {
      setLoading(true);
      const requester = useCache ? getCachedApi : axios.get;
      const res = await requester(API_URL, { withCredentials: true });
      if (res.data?.success) {
        setUsers(Array.isArray(res.data.users) ? res.data.users : []);
        setRoles(Array.isArray(res.data.roles) ? res.data.roles : []);
        setUserPermissions(res.data.user_permissions && typeof res.data.user_permissions === 'object' ? res.data.user_permissions : {});
        setFetchError('');
        setHasLoaded(true);
      } else {
        throw new Error('Account list could not be loaded.');
      }
    } catch (error) {
      setFetchError(error.response?.data?.message || error.response?.data?.error || 'Account list could not be loaded. Please retry.');
    } finally {
      setLoading(false);
    }
  }, [API_URL]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    if (roles.length === 0) return;
    setFormData((prev) => {
      if (roles.some((role) => String(role.user_type_id) === String(prev.user_type_id))) {
        return prev;
      }
      const fallbackRole = roles[0];
      return {
        ...prev,
        user_type_id: String(fallbackRole.user_type_id),
        technician_specialization: specializationForRole(fallbackRole.role) || (isTechnicianLikeRole(fallbackRole.role) ? prev.technician_specialization : '')
      };
    });
  }, [roles]);

  useEffect(() => {
    if (!toast.show) return undefined;
    const timer = setTimeout(() => setToast((prev) => ({ ...prev, show: false })), 3000);
    return () => clearTimeout(timer);
  }, [toast.show]);

  const filteredUsers = useMemo(() => users.filter(user => matchesAccount(user, { search: filterText, role: roleFilter, status: statusFilter, password: passwordFilter })), [users, filterText, roleFilter, statusFilter, passwordFilter]);
  const counts = accountCounts(users);
  const resetFilters = () => { setFilterText(''); setRoleFilter(''); setStatusFilter(''); setPasswordFilter(''); };
  const chooseCount = key => { resetFilters(); if (key === 'temporary') setPasswordFilter('temporary'); else setStatusFilter(key === 'active' ? '16' : '17'); };

  const resetForm = () => {
    setFormData({
      user_id: '',
      first_name: '',
      middle_name: '',
      last_name: '',
      username: '',
      email: '',
      position: '',
      contact_number: '',
      technician_specialization: '',
      user_type_id: isHead ? String(roles.find(role => role.role === 'Technician')?.user_type_id || '6') : '2',
      status_id: '16'
    });
  };

  const closeModal = () => {
    setModalOpen(false);
    setConfirmResetOpen(false);
    resetForm();
  };

  const handleEdit = (user) => {
    setResponsibilities(null);
    axios.get(API_URL, { withCredentials: true, params: { mode: 'responsibilities', user_id: user.user_id } }).then(res => setResponsibilities(res.data)).catch(() => setResponsibilities({ unavailable: true }));
    setFormData({
      user_id: String(user.user_id),
      first_name: user.first_name || '',
      middle_name: user.middle_name || '',
      last_name: user.last_name || '',
      username: user.username || '',
      email: user.email || '',
      position: user.position || '',
      contact_number: user.contact_number || '',
      technician_specialization: user.technician_specialization || '',
      user_type_id: String(user.user_type_id || '2'),
      status_id: String(user.status_id || '16')
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (accountRequestPending.current) return;
    accountRequestPending.current = true;
    setAccountSaving(true);
    const action = formData.user_id ? 'update' : 'create';
    try {
      const response = await axios.post(
        API_URL,
        {
          action,
          ...formData,
          technician_specialization: isHead ? specializationForRole(userInfo.user_type) : formData.technician_specialization,
          user_type_id: Number(formData.user_type_id),
          status_id: Number(formData.status_id)
        },
        { withCredentials: true }
      );
      const temporaryPassword = response.data?.temporary_password;
      if (action === 'create') setCredentials({ username: formData.username, password: temporaryPassword, operation: 'created' });
      showToast(
        action === 'create'
          ? 'User created. Review the temporary password dialog.'
          : (action === 'create' ? 'User created' : 'User updated'),
        'success'
      );
      closeModal();
      invalidateApiCache(API_URL);
      fetchUsers(false);
    } catch (error) {
      showToast(error.response?.data?.message || error.response?.data?.error || 'Failed to save user', 'error');
    } finally {
      accountRequestPending.current = false;
      setAccountSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!formData.user_id || accountRequestPending.current) return;
    const target = { user_id: Number(formData.user_id), username: formData.username };
    accountRequestPending.current = true;
    setAccountSaving(true);
    try {
      const response = await axios.post(
        API_URL,
        { action: 'reset_password', user_id: target.user_id },
        { withCredentials: true }
      );
      closeModal();
      const temporaryPassword = response.data?.temporary_password;
      setCredentials({ username: target.username, password: temporaryPassword, operation: 'reset' });
      showToast('Password reset. Review the temporary password dialog.', 'success');
      invalidateApiCache(API_URL);
      void fetchUsers(false);
    } catch (error) {
      showToast(error.response?.data?.message || error.response?.data?.error || 'Failed to reset password', 'error');
    } finally {
      accountRequestPending.current = false;
      setAccountSaving(false);
    }
  };

  const roleName = (id) => {
    const role = roles.find((r) => String(r.user_type_id) === String(id));
    return role ? role.role : 'Unknown';
  };

  const selectedRoleName = roleName(formData.user_type_id);
  const isTechnicianRole = isTechnicianLikeRole(selectedRoleName);
  const lockedTechnicianSpecialization = isHead ? specializationForRole(userInfo.user_type) : specializationForRole(selectedRoleName);

  const handleRoleChange = (userTypeId) => {
    const nextRole = roleName(userTypeId);
    setFormData((prev) => ({
      ...prev,
      user_type_id: userTypeId,
      technician_specialization: specializationForRole(nextRole) || (isTechnicianLikeRole(nextRole) ? prev.technician_specialization : '')
    }));
  };

  const getUserPermissionGroups = user => groupPermissions(STAFF_NAV_ITEMS[user.user_type || roleName(user.user_type_id)] || []);
  const permissionDirty = userId => permissionSignature(permissionDrafts[userId] ?? userPermissions[userId]) !== permissionSignature(userPermissions[userId]);
  const discardPermissions = userId => {
    setPermissionDrafts(current => { const next = { ...current }; delete next[userId]; return next; });
    setPermissionErrors(current => { const next = { ...current }; delete next[userId]; return next; });
  };
  const focusPermissionTrigger = userId => document.querySelector(`[data-admin-user="${userId}"] .admin-more-actions`)?.focus();
  const changeExpanded = nextUserId => {
    if (savingUserPermissionId) return;
    if (expandedUserId && permissionDirty(expandedUserId)) { setDiscardTarget({ userId: expandedUserId, nextUserId }); return; }
    if (!nextUserId) focusPermissionTrigger(expandedUserId);
    setExpandedUserId(nextUserId);
    if (nextUserId) window.requestAnimationFrame(() => {
      const panel = document.querySelector(`[data-admin-user="${nextUserId}"]`)?.nextElementSibling?.querySelector('.admin-user-permissions-panel');
      if (window.matchMedia('(max-width: 650px)').matches) {
        const wrapper = panel?.closest('.table-wrapper');
        if (wrapper) wrapper.scrollLeft = 0;
      }
      panel?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  };

  const toggleUserFunction = (userId, page) => {
    const userKey = String(userId);
    if (!userKey) return;

    setPermissionDrafts((prev) => {
      const disabled = new Set(prev[userKey] ?? userPermissions[userKey] ?? []);
      if (disabled.has(page)) {
        disabled.delete(page);
      } else {
        disabled.add(page);
      }

      return {
        ...prev,
        [userKey]: Array.from(disabled)
      };
    });
  };

  const saveUserPermissions = async (userId) => {
    if (!userId || savingUserPermissionId) return;
    const userKey = String(userId);
    const submitted = permissionDrafts[userKey] ?? userPermissions[userKey] ?? [];

    try {
      setSavingUserPermissionId(String(userId));
      const response = await axios.post(
        API_URL,
        {
          action: 'update_user_permissions',
          user_id: Number(userId),
          disabled_pages: submitted
        },
        { withCredentials: true }
      );

      setUserPermissions(current => ({ ...current, ...(response.data?.user_permissions || {}), [userKey]: response.data?.user_permissions?.[userKey] ?? submitted }));
      discardPermissions(userKey);
      invalidateApiCache(API_URL);
      showToast('Access permissions saved', 'success');
    } catch (error) {
      setPermissionErrors(current => ({ ...current, [userKey]: error.response?.data?.message || error.response?.data?.error || 'Permissions could not be saved. Please retry.' }));
    } finally {
      setSavingUserPermissionId('');
    }
  };

  return (
    <div className="app-container admin-page">
      <PageTitleCard className="page-header-row">
        <div><h2 className="page-title"><i className="fas fa-users-cog"></i> {isHead ? `${teamName} Technicians` : 'User Management'}</h2><p className="admin-page-subtitle">{isHead ? `Manage accounts and access for your ${teamName} technician team.` : 'Manage accounts, roles, and access permissions.'}</p></div>
      </PageTitleCard>

      {credentials && <TemporaryPasswordDialog credentials={credentials} onClose={() => setCredentials(null)} />}
      <div className="admin-account-overview"><div className="admin-account-overview-heading"><span>{isHead ? `All ${teamName} technicians` : 'All accounts'}</span><div className="admin-account-toolbar"><button type="button" className="btn btn-gray" onClick={() => { invalidateApiCache(API_URL); void fetchUsers(false); }} disabled={loading || accountSaving || Boolean(savingUserPermissionId)}>Refresh accounts</button><button type="button" className="btn btn-blue" disabled={accountSaving} onClick={() => { resetForm(); setModalOpen(true); }}>{isHead ? 'Add Technician' : 'Add User'}</button></div></div>
        <div className="admin-account-counts" aria-label="Account summary">{[['active', 'Active'], ['inactive', 'Inactive'], ['temporary', 'Temporary password issued']].map(([key, label]) => <button type="button" key={key} disabled={!hasLoaded || loading} aria-pressed={key === 'temporary' ? passwordFilter === 'temporary' : !passwordFilter && statusFilter === (key === 'active' ? '16' : '17')} onClick={() => chooseCount(key)}><span>{label}</span><strong>{!hasLoaded ? loading ? '…' : 'Unavailable' : counts[key]}</strong></button>)}</div>
      </div>
      {fetchError && <div className="admin-inline-error" role="alert"><p>{fetchError}{hasLoaded ? ' The last loaded accounts are still shown.' : ''}</p><button type="button" className="btn btn-gray" disabled={loading} onClick={() => fetchUsers(false)}>Retry accounts</button></div>}
      <div className="filter-bar admin-user-filters">
        <div className="filter-inputs">
          <div className="search-wrapper">
            <i className="fas fa-search"></i>
            <input
              type="text"
              placeholder="Search by name, username, email..."
              aria-label="Search users"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
          </div>
          <select aria-label="Filter by role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">All Roles</option>
            {roles.map((r) => (
              <option key={r.user_type_id} value={r.user_type_id}>{r.role}</option>
            ))}
          </select>
          <select aria-label="Filter by status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">All statuses</option><option value="16">Active</option><option value="17">Inactive</option></select>
          <select aria-label="Filter by password status" value={passwordFilter} onChange={e => setPasswordFilter(e.target.value)}><option value="">All password statuses</option><option value="temporary">Temporary password issued</option><option value="user_set">Password changed by user</option><option value="unknown">Password status unknown</option></select>
        </div>
        <button type="button" className="btn-reset" onClick={resetFilters} disabled={loading}>
          <i className="fas fa-sync-alt" aria-hidden="true"></i> Reset Filters
        </button>
      </div>
      {hasLoaded && <p className="admin-result-count" role="status">{filteredUsers.length} of {users.length} accounts match these filters.</p>}

      <div className="table-wrapper">
        {loading && !hasLoaded ? (
          <div className="loading-spinner"><i className="fas fa-spinner fa-spin"></i> Loading...</div>
        ) : (
          <PaginatedTable className="custom-table">
            <thead>
              <tr>
                <th>User</th><th>Role / specialization</th><th>Status</th><th>Contact</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.length > 0 ? (
                filteredUsers.map((u) => {
                  const userKey = String(u.user_id);
                  const userRole = u.user_type || roleName(u.user_type_id);
                  const canConfigureFunctions = userRole !== 'Admin';
                  const isExpanded = expandedUserId === userKey;
                  const permissionGroups = getUserPermissionGroups(u);
                  const permissionItems = permissionGroups.flatMap(group => group.pages);
                  const disabledPages = new Set(permissionDrafts[userKey] ?? userPermissions[userKey] ?? []);
                  const dirty = permissionDirty(userKey);
                  const isSavingUserPermissions = savingUserPermissionId === userKey;
                  const passwordStatus = accountPasswordStatus(u.password_status);

                  return (
                    <Fragment key={u.user_id}>
                      <tr data-admin-user={userKey}>
                        <td><strong>{`${u.first_name || ''} ${u.middle_name || ''} ${u.last_name || ''}`.replace(/\s+/g, ' ').trim()}</strong><small className="admin-secondary">{u.username}</small></td>
                        <td>{userRole}{isTechnicianLikeRole(userRole) && <small className="admin-secondary">{technicianSpecializationLabel(u.technician_specialization)}</small>}</td>
                        <td><span className={`admin-status ${Number(u.status_id) === 16 ? 'active' : 'inactive'}`}>{Number(u.status_id) === 16 ? 'Active' : 'Inactive'}</span><small className="account-password-status" data-password-status={passwordStatus.state}>{passwordStatus.label}</small>{passwordStatus.changedAtLabel && <small className="account-password-status"><time dateTime={passwordStatus.changedAt}>{passwordStatus.changedAtLabel}</time></small>}</td>
                        <td>{u.email || 'No email'}<small className="admin-secondary">{u.contact_number || 'No contact number'}</small></td>
                        <td><div className="admin-user-actions"><button type="button" className="btn btn-primary" onClick={() => handleEdit(u)}>Edit</button>
                          <AdminRowActions user={u} expanded={isExpanded} canConfigure={canConfigureFunctions} onStatus={() => setStatusTarget(u)} onReset={() => { setFormData({ ...u, user_id: String(u.user_id) }); setConfirmResetOpen(true); }} onPermissions={() => changeExpanded(isExpanded ? '' : userKey)} /></div></td>
                      </tr>
                      {isExpanded && (
                        <tr className="admin-user-permissions-row" data-pagination-detail="true">
                          <td colSpan="5">
                            <div className="admin-user-permissions-panel">
                              <div className="admin-user-permissions-head">
                                <div>
                                  <h3>Access Permissions</h3>
                                  <p>{u.username} · {userRole}</p><p>{permissionItems.filter(item => !disabledPages.has(item.page)).length} of {permissionItems.length} pages available</p>
                                </div>
                                <div className="admin-permission-actions"><span className={dirty ? 'admin-permission-dirty' : 'admin-muted'} role="status">{dirty ? 'Unsaved changes' : 'All changes saved'}</span><button type="button" className="btn btn-gray" disabled={!dirty || isSavingUserPermissions} onClick={() => discardPermissions(userKey)}>Discard</button><button type="button" className="btn btn-blue" onClick={() => saveUserPermissions(u.user_id)} disabled={!dirty || isSavingUserPermissions}>
                                  {isSavingUserPermissions ? 'Saving...' : 'Save permissions'}
                                </button>
                                <button type="button" className="admin-permission-close" disabled={isSavingUserPermissions} aria-label={`Hide permissions for ${u.username}`} title="Hide permissions" onClick={() => changeExpanded('')}>&times;</button></div>
                              </div>
                              {permissionErrors[userKey] && <p className="admin-inline-error" role="alert">{permissionErrors[userKey]}</p>}
                              <div className="admin-permission-groups">{permissionGroups.map(group => <fieldset key={group.label}><legend>{group.label}</legend><div className="admin-permission-grid">
                                {group.pages.map(item => <label className="admin-permission-option" key={item.page}>
                                  <input type="checkbox" checked={!disabledPages.has(item.page)} onChange={() => toggleUserFunction(u.user_id, item.page)} disabled={isSavingUserPermissions} />
                                  <span><strong>{item.label}</strong><small>{disabledPages.has(item.page) ? 'Restricted for this account' : 'Available to this account'}</small></span>
                                </label>)}
                              </div></fieldset>)}</div>
                              {!permissionItems.length && <p className="admin-permissions-empty">No configurable pages for this role.</p>}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                    {fetchError && !hasLoaded ? 'Accounts are unavailable. Use Retry accounts above.' : 'No matching users'}
                  </td>
                </tr>
              )}
            </tbody>
          </PaginatedTable>
        )}
      </div>

      {modalOpen && (
        <div className="modal-overlay" onClick={() => { if (!accountSaving) closeModal(); }}>
          <div className="modal-card modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{isHead ? (formData.user_id ? 'Edit Technician' : 'Add Technician') : (formData.user_id ? 'Edit User' : 'Add New User')}</h3>
              <button disabled={accountSaving} onClick={closeModal} className="close-btn">&times;</button>
            </div>

            <form onSubmit={handleSubmit} className="modal-body">
              {formData.user_id && <p className="admin-notice">{!responsibilities ? 'Loading linked responsibilities...' : responsibilities.unavailable ? 'Linked responsibilities could not be loaded. The server will check before saving.' : `${responsibilities.active_assets} active assets · ${responsibilities.open_inspections} open inspections · ${responsibilities.open_repairs} open repairs. Reassign or complete active responsibilities before deactivation or a role change.`}</p>}
              <div className="end-user-form-grid">
                <div className="form-section">
                  <h4>Personal Information</h4>
                  <div className="form-group">
                    <label>First Name <span className="text-red">*</span></label>
                    <input className="form-control" value={formData.first_name} onChange={(e) => setFormData({ ...formData, first_name: e.target.value })} required />
                  </div>
                  <div className="form-group">
                    <label>Middle Name</label>
                    <input className="form-control" value={formData.middle_name} onChange={(e) => setFormData({ ...formData, middle_name: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Last Name <span className="text-red">*</span></label>
                    <input className="form-control" value={formData.last_name} onChange={(e) => setFormData({ ...formData, last_name: e.target.value })} required />
                  </div>
                </div>

                <div className="form-section">
                  <h4>Account</h4>
                  <div className="form-group">
                    <label>Username <span className="text-red">*</span></label>
                    <input className="form-control" value={formData.username} onChange={(e) => setFormData({ ...formData, username: e.target.value })} disabled={!!formData.user_id} required />
                  </div>
                  <div className="form-group">
                    <label>Role <span className="text-red">*</span></label>
                    <select className="form-control" value={formData.user_type_id} onChange={(e) => handleRoleChange(e.target.value)} required>
                      {roles.map((r) => (
                        <option key={r.user_type_id} value={r.user_type_id}>{r.role}</option>
                      ))}
                    </select>
                  </div>
                  {isTechnicianRole && (
                    <div className="form-group">
                      <label>Technician Type <span className="text-red">*</span></label>
                      <select
                        className="form-control"
                        value={lockedTechnicianSpecialization || formData.technician_specialization}
                        onChange={(e) => setFormData({ ...formData, technician_specialization: e.target.value })}
                        disabled={Boolean(lockedTechnicianSpecialization)}
                        required
                      >
                        <option value="">Select technician type</option>
                        <option value="it">IT Equipment</option>
                        <option value="non_it">Furniture / Non-IT Equipment</option>
                      </select>
                    </div>
                  )}
                  <div className="form-group">
                    <label>Status</label>
                    <select className="form-control" value={formData.status_id} onChange={(e) => setFormData({ ...formData, status_id: e.target.value })}>
                      <option value="16">Active</option>
                      <option value="17">Inactive</option>
                    </select>
                  </div>
                  {!formData.user_id && (
                    <div className="form-group">
                      <label>Temporary Password</label>
                      <input className="form-control" value="Generated after account creation" readOnly />
                    </div>
                  )}
                </div>

                <div className="form-section">
                  <h4>Contact Information</h4>
                  <div className="form-group">
                    <label>Email</label>
                    <input className="form-control" type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Position</label>
                    <input className="form-control" value={formData.position} onChange={(e) => setFormData({ ...formData, position: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Contact Number</label>
                    <input className="form-control" value={formData.contact_number} onChange={(e) => setFormData({ ...formData, contact_number: e.target.value })} />
                  </div>
                </div>
              </div>

              <div className="modal-footer full-width">
                {formData.user_id && (
                  <button type="button" className="btn btn-blue" disabled={accountSaving} onClick={() => setConfirmResetOpen(true)}>
                    Reset and show temporary password
                  </button>
                )}
                <button type="button" className="btn btn-gray" disabled={accountSaving} onClick={closeModal}>Cancel</button>
                <button type="submit" className="btn btn-green" disabled={accountSaving}>{accountSaving ? 'Saving...' : `${formData.user_id ? 'Update' : 'Create'} User`}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmResetOpen && <AdminDialog title="Reset password" busy={accountSaving} onClose={() => setConfirmResetOpen(false)} footer={<>
        <button type="button" className="btn btn-gray" disabled={accountSaving} onClick={() => setConfirmResetOpen(false)}>Cancel</button>
        <button type="button" className="btn btn-blue" disabled={accountSaving} onClick={handleResetPassword}>{accountSaving ? 'Resetting...' : 'Reset and show temporary password'}</button>
      </>}><p>Replace the current password for <strong>{formData.username}</strong> with a new temporary password?</p><p>The old password will stop working. The new password will be shown once so you can copy it.</p></AdminDialog>}
      {statusTarget && <AccountStatusDialog user={statusTarget} onClose={() => setStatusTarget(null)} onSaved={message => { setStatusTarget(null); showToast(message); invalidateApiCache(); void fetchUsers(false); }} />}
      {discardTarget && <AdminDialog title="Discard permission changes?" onClose={() => setDiscardTarget(null)} footer={<>
        <button type="button" className="btn btn-gray" onClick={() => setDiscardTarget(null)}>Keep editing</button>
        <button type="button" className="btn btn-blue" onClick={() => { const target = discardTarget; discardPermissions(target.userId); setExpandedUserId(target.nextUserId); setDiscardTarget(null); window.requestAnimationFrame(() => focusPermissionTrigger(target.nextUserId || target.userId)); }}>Discard changes</button>
      </>}><p>The access permission changes for this account have not been saved.</p></AdminDialog>}

      {toast.show && (
        <div className={`toast-notification ${toast.type === 'error' ? 'toast-error' : 'toast-success'}`}>
          <i className={`fas ${toast.type === 'error' ? 'fa-exclamation-circle' : 'fa-check-circle'}`}></i>
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

export default Admin;
