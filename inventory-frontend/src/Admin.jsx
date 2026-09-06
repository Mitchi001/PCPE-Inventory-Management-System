import PaginatedTable from './PaginatedTable';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';
import { STAFF_NAV_ITEMS } from './access';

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
      return matchesSearch && matchesRole;
    });
  }, [users, filterText, roleFilter]);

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
      showToast(
        action === 'create' && temporaryPassword
          ? `User created. Temporary password: ${temporaryPassword}`
          : (action === 'create' ? 'User created' : 'User updated'),
        'success'
      );
      closeModal();
      invalidateApiCache(API_URL);
      fetchUsers(false);
    } catch (error) {
      showToast(error.response?.data?.error || 'Failed to save user', 'error');
    }
  };

  const handleDelete = async (userId) => {
    if (!window.confirm('Delete this user account?')) return;
    try {
      await axios.post(
        API_URL,
        { action: 'delete', user_id: userId },
        { withCredentials: true }
      );
      showToast('User deleted', 'success');
      invalidateApiCache(API_URL);
      fetchUsers(false);
    } catch (error) {
      showToast(error.response?.data?.error || 'Failed to delete user', 'error');
    }
  };

  const handleResetPassword = async () => {
    if (!formData.user_id) return;
    try {
      const response = await axios.post(
        API_URL,
        { action: 'reset_password', user_id: Number(formData.user_id) },
        { withCredentials: true }
      );
      setConfirmResetOpen(false);
      const temporaryPassword = response.data?.temporary_password;
      showToast(
        temporaryPassword
          ? `Password reset. Temporary password: ${temporaryPassword}`
          : 'Password reset successfully.',
        'success'
      );
    } catch (error) {
      showToast(error.response?.data?.error || 'Failed to reset password', 'error');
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
      <div className="page-header-row">
        <h2 className="page-title"><i className="fas fa-users-cog"></i> Users Management</h2>
        <div className="header-actions">
          <button className="btn btn-green" onClick={() => { resetForm(); setModalOpen(true); }}>
            <i className="fas fa-plus"></i> Add User
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <button className="btn-reset" onClick={() => { setFilterText(''); setRoleFilter(''); }} disabled={loading}>
          <i className="fas fa-sync-alt"></i> Reset Filters
        </button>
        <div className="filter-inputs">
          <div className="search-wrapper">
            <i className="fas fa-search"></i>
            <input
              type="text"
              placeholder="Search by name, username, email..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
          </div>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">All Roles</option>
            {roles.map((r) => (
              <option key={r.user_type_id} value={r.user_type_id}>{r.role}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="table-wrapper">
        {loading ? (
          <div className="loading-spinner"><i className="fas fa-spinner fa-spin"></i> Loading...</div>
        ) : (
          <PaginatedTable className="custom-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Full Name</th>
                <th>Role</th>
                <th>Technician Type</th>
                <th>Status</th>
                <th>Email</th>
                <th>Contact</th>
                <th>Action</th>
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

                  return (
                    <Fragment key={u.user_id}>
                      <tr>
                        <td className="fw-bold text-dark">{u.username}</td>
                        <td>{`${u.first_name || ''} ${u.middle_name || ''} ${u.last_name || ''}`.replace(/\s+/g, ' ').trim()}</td>
                        <td>{userRole}</td>
                        <td>{isTechnicianLikeRole(userRole) ? technicianSpecializationLabel(u.technician_specialization) : '-'}</td>
                        <td>{u.status_label || (Number(u.status_id) === 16 ? 'Active' : `Status ${u.status_id}`)}</td>
                        <td>{u.email || '-'}</td>
                        <td>{u.contact_number || '-'}</td>
                        <td>
                          <div className="action-buttons">
                            <button className="btn-icon btn-edit" onClick={() => handleEdit(u)} title="Edit user">
                              <i className="fas fa-edit"></i>
                            </button>
                            <button
                              className={`btn-icon btn-more ${isExpanded ? 'active' : ''}`}
                              onClick={() => setExpandedUserId(isExpanded ? '' : userKey)}
                              title={canConfigureFunctions ? 'Function settings' : 'Admin functions cannot be changed'}
                              disabled={!canConfigureFunctions}
                            >
                              <i className="fas fa-ellipsis-h"></i>
                            </button>
                            <button className="btn-icon btn-delete" onClick={() => handleDelete(u.user_id)} title="Delete user">
                              <i className="fas fa-trash"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="admin-user-permissions-row">
                          <td colSpan="8">
                            <div className="admin-user-permissions-panel">
                              <div className="admin-user-permissions-head">
                                <div>
                                  <h3>Function Settings</h3>
                                  <p>{u.username} - {userRole}</p>
                                </div>
                                <button className="btn btn-green" onClick={() => saveUserPermissions(u.user_id)} disabled={isSavingUserPermissions}>
                                  {isSavingUserPermissions ? 'Saving...' : 'Save Functions'}
                                </button>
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
                  <td colSpan="8" style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                    No matching users
                  </td>
                </tr>
              )}
            </tbody>
          </PaginatedTable>
        )}
      </div>

      {modalOpen && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-card modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{formData.user_id ? 'Edit User' : 'Add New User'}</h3>
              <button onClick={closeModal} className="close-btn">&times;</button>
            </div>

            <form onSubmit={handleSubmit} className="modal-body">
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
                      <option value="17">Disabled</option>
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
                  <button type="button" className="btn btn-blue" onClick={() => setConfirmResetOpen(true)}>
                    Reset Password
                  </button>
                )}
                <button type="button" className="btn btn-gray" onClick={closeModal}>Cancel</button>
                <button type="submit" className="btn btn-green">{formData.user_id ? 'Update' : 'Create'} User</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmResetOpen && (
        <div className="modal-overlay confirm-overlay" onClick={() => setConfirmResetOpen(false)}>
          <div className="modal-card confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Confirm Reset Password</h3>
              <button onClick={() => setConfirmResetOpen(false)} className="close-btn">&times;</button>
            </div>
            <div className="modal-body">
              <p className="confirm-modal-message">
                Reset this user's password and generate a new temporary password?
              </p>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-gray" onClick={() => setConfirmResetOpen(false)}>Cancel</button>
              <button type="button" className="btn btn-blue" onClick={handleResetPassword}>Confirm Reset</button>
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
