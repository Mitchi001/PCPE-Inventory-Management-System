import PageTitleCard from './PageTitleCard';
import './AdminWorkspace.css';
import PaginatedTable from './PaginatedTable';
import AdminRowActions from './AdminRowActions';
import TemporaryPasswordDialog from './TemporaryPasswordDialog';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';
import { STAFF_NAV_ITEMS } from './access';
import { accountPasswordStatus } from './accountPasswordStatus';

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

const flattenNavItems = (items = []) => items.flatMap((item) => (
  Array.isArray(item.children) ? flattenNavItems(item.children) : [item]
));

const Admin = () => {
  const API_URL = LARAVEL_API_URLS.users;
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [filterText, setFilterText] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [responsibilities, setResponsibilities] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const [accountSaving, setAccountSaving] = useState(false);
  const accountRequestPending = useRef(false);
  const [userPermissions, setUserPermissions] = useState({});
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
      }
    } catch (error) {
      showToast(error.response?.data?.error || 'Failed to fetch users', 'error');
    } finally {
      setLoading(false);
    }
  }, [API_URL, showToast]);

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

  const filteredUsers = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return users.filter((u) => {
      const fullName = `${u.first_name || ''} ${u.middle_name || ''} ${u.last_name || ''}`.toLowerCase();
      const matchesSearch =
        q === '' ||
        fullName.includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q);
      const matchesRole = roleFilter ? String(u.user_type_id) === roleFilter : true;
      return matchesSearch && matchesRole && (!statusFilter || String(u.status_id) === statusFilter);
    });
  }, [users, filterText, roleFilter, statusFilter]);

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
      user_type_id: '2',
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

  const handleStatus = async user => {
    try {
      const res = await axios.get(API_URL, { withCredentials: true, params: { mode: 'responsibilities', user_id: user.user_id } });
      const active = Number(user.status_id) === 16;
      const counts = res.data;
      const summary = `${counts.active_assets} active assets, ${counts.open_inspections} open inspections, ${counts.open_repairs} open repairs.`;
      if (active && Object.values(counts).some(value => Number(value) > 0)) { showToast(`${summary} Reassign or complete these responsibilities before deactivation.`, 'error'); return; }
      if (!window.confirm(`${active ? 'Deactivate' : 'Reactivate'} ${user.username}? ${summary} Historical records will be preserved.`)) return;
      await axios.post(API_URL, { action: 'set_status', user_id: user.user_id, status_id: active ? 17 : 16 }, { withCredentials: true });
      showToast(active ? 'Account deactivated' : 'Account reactivated');
      invalidateApiCache(); await fetchUsers(false);
    } catch (error) { showToast(error.response?.data?.message || error.response?.data?.error || 'Unable to change account status.', 'error'); }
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
  const lockedTechnicianSpecialization = specializationForRole(selectedRoleName);

  const handleRoleChange = (userTypeId) => {
    const nextRole = roleName(userTypeId);
    setFormData((prev) => ({
      ...prev,
      user_type_id: userTypeId,
      technician_specialization: specializationForRole(nextRole) || (isTechnicianLikeRole(nextRole) ? prev.technician_specialization : '')
    }));
  };

  const getUserPermissionItems = (user) => flattenNavItems(STAFF_NAV_ITEMS[user.user_type || roleName(user.user_type_id)] || []);

  const toggleUserFunction = (userId, page) => {
    const userKey = String(userId);
    if (!userKey) return;

    setUserPermissions((prev) => {
      const disabled = new Set(prev[userKey] || []);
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
    if (!userId) return;

    try {
      setSavingUserPermissionId(String(userId));
      const response = await axios.post(
        API_URL,
        {
          action: 'update_user_permissions',
          user_id: Number(userId),
          disabled_pages: userPermissions[String(userId)] || []
        },
        { withCredentials: true }
      );

      setUserPermissions(response.data?.user_permissions || userPermissions);
      invalidateApiCache(API_URL);
      showToast('User functions updated', 'success');
    } catch (error) {
      showToast(error.response?.data?.error || 'Failed to update user functions', 'error');
    } finally {
      setSavingUserPermissionId('');
    }
  };

  return (
    <div className="app-container admin-page">
      <PageTitleCard className="page-header-row">
        <h2 className="page-title"><i className="fas fa-users-cog"></i> User Management</h2>
      </PageTitleCard>

      {credentials && <TemporaryPasswordDialog credentials={credentials} onClose={() => setCredentials(null)} />}
      <div className="filter-bar admin-user-filters">
        <button type="button" className="btn btn-gray" onClick={() => { invalidateApiCache(API_URL); void fetchUsers(false); }} disabled={loading || accountSaving}>Refresh accounts</button>
        <button type="button" className="btn btn-green" onClick={() => { resetForm(); setModalOpen(true); }}>
          <i className="fas fa-plus" aria-hidden="true"></i> Add User
        </button>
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
        </div>
        <button type="button" className="btn-reset" onClick={() => { setFilterText(''); setRoleFilter(''); setStatusFilter(''); }} disabled={loading}>
          <i className="fas fa-sync-alt" aria-hidden="true"></i> Reset Filters
        </button>
      </div>

      <div className="table-wrapper">
        {loading ? (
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
                  const permissionItems = getUserPermissionItems(u);
                  const disabledPages = new Set(userPermissions[userKey] || []);
                  const isSavingUserPermissions = savingUserPermissionId === userKey;
                  const passwordStatus = accountPasswordStatus(u.password_status);

                  return (
                    <Fragment key={u.user_id}>
                      <tr>
                        <td><strong>{`${u.first_name || ''} ${u.middle_name || ''} ${u.last_name || ''}`.replace(/\s+/g, ' ').trim()}</strong><small className="admin-secondary">{u.username}</small></td>
                        <td>{userRole}{isTechnicianLikeRole(userRole) && <small className="admin-secondary">{technicianSpecializationLabel(u.technician_specialization)}</small>}</td>
                        <td><span className={`admin-status ${Number(u.status_id) === 16 ? 'active' : 'inactive'}`}>{Number(u.status_id) === 16 ? 'Active' : 'Inactive'}</span><small className="account-password-status" data-password-status={passwordStatus.state}>{passwordStatus.label}</small>{passwordStatus.changedAtLabel && <small className="account-password-status"><time dateTime={passwordStatus.changedAt}>{passwordStatus.changedAtLabel}</time></small>}</td>
                        <td>{u.email || 'No email'}<small className="admin-secondary">{u.contact_number || 'No contact number'}</small></td>
                        <td><div className="admin-user-actions"><button type="button" className="btn btn-primary" onClick={() => handleEdit(u)}>Edit</button>
                          <AdminRowActions user={u} expanded={isExpanded} canConfigure={canConfigureFunctions} onStatus={() => handleStatus(u)} onReset={() => { setFormData({ ...u, user_id: String(u.user_id) }); setConfirmResetOpen(true); }} onPermissions={() => setExpandedUserId(isExpanded ? '' : userKey)} /></div></td>
                      </tr>
                      {isExpanded && (
                        <tr className="admin-user-permissions-row" data-pagination-detail="true">
                          <td colSpan="5">
                            <div className="admin-user-permissions-panel">
                              <div className="admin-user-permissions-head">
                                <div>
                                  <h3>Function Settings</h3>
                                  <p>{u.username} - {userRole}</p>
                                </div>
                                <div className="admin-permission-actions"><button className="btn btn-green" onClick={() => saveUserPermissions(u.user_id)} disabled={isSavingUserPermissions}>
                                  {isSavingUserPermissions ? 'Saving...' : 'Save Functions'}
                                </button>
                                <button type="button" className="admin-permission-close" aria-label={`Hide permissions for ${u.username}`} title="Hide permissions" onClick={event => { const trigger = event.currentTarget.closest('tr')?.previousElementSibling?.querySelector('.admin-more-actions'); setExpandedUserId(''); trigger?.focus(); }}>&times;</button></div>
                              </div>
                              <div className="admin-permission-grid">
                                {permissionItems.map((item) => (
                                  <label className="admin-permission-option" key={item.page}>
                                    <input
                                      type="checkbox"
                                      checked={!disabledPages.has(item.page)}
                                      onChange={() => toggleUserFunction(u.user_id, item.page)}
                                      disabled={isSavingUserPermissions}
                                    />
                                    <span>
                                      <strong><i className={item.icon}></i> {item.label}</strong>
                                      <small>{disabledPages.has(item.page) ? 'Hidden from this user' : 'Available to this user'}</small>
                                    </span>
                                  </label>
                                ))}
                                {permissionItems.length === 0 && (
                                  <div className="admin-permissions-empty">No configurable functions for this user.</div>
                                )}
                              </div>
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
                    No matching users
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
              <h3>{formData.user_id ? 'Edit User' : 'Add New User'}</h3>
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
                        value={formData.technician_specialization}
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

      {confirmResetOpen && (
        <div className="modal-overlay confirm-overlay" onClick={() => { if (!accountSaving) setConfirmResetOpen(false); }}>
          <div className="modal-card confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Reset and show temporary password</h3>
              <button disabled={accountSaving} onClick={() => setConfirmResetOpen(false)} className="close-btn">&times;</button>
            </div>
            <div className="modal-body">
              <p className="confirm-modal-message">
                Replace the current password for {formData.username} with a new temporary password? The old password will stop working. The new password will be shown once so you can copy it.
              </p>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-gray" disabled={accountSaving} onClick={() => setConfirmResetOpen(false)}>Cancel</button>
              <button type="button" className="btn btn-blue" disabled={accountSaving} onClick={handleResetPassword}>{accountSaving ? 'Resetting...' : 'Reset and show temporary password'}</button>
            </div>
          </div>
        </div>
      )}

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
