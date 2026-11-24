import PageTitleCard from './PageTitleCard';
import PaginatedTable from './PaginatedTable';
import TemporaryPasswordDialog from './TemporaryPasswordDialog';
import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';
import { accountPasswordStatus } from './accountPasswordStatus';

const EndUsers = () => {
  const [endUsers, setEndUsers] = useState([]);
  const [filterText, setFilterText] = useState('');
  const [positionFilter, setPositionFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const [accountSaving, setAccountSaving] = useState(false);
  const accountRequestPending = useRef(false);
  const [holdingsModalOpen, setHoldingsModalOpen] = useState(false);
  const [selectedEndUser, setSelectedEndUser] = useState(null);
  const [heldAssets, setHeldAssets] = useState([]);
  const [selectedHeldAsset, setSelectedHeldAsset] = useState(null);
  const [holdingsLoading, setHoldingsLoading] = useState(false);
  const [holdingsError, setHoldingsError] = useState('');
  const [options, setOptions] = useState({ positions: [], offices: [] });
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [formData, setFormData] = useState({
    user_id: '',
    first_name: '',
    middle_name: '',
    last_name: '',
    username: '',
    position: '',
    office_id: '',
    contact_number: '',
    email: ''
  });

  const API_URL = LARAVEL_API_URLS.endUsers;
  const ISSUANCE_API_URL = LARAVEL_API_URLS.issuance;

  // Fetch all end users and options
  const fetchData = useCallback(async (useCache = true) => {
    try {
      setLoading(true);
      const requester = useCache ? getCachedApi : axios.get;
      const response = await requester(API_URL, {
        withCredentials: true
      });
      if (response.data.success) {
        setEndUsers(response.data.end_users);
        setOptions({
          positions: response.data.positions || [],
          offices: response.data.offices || []
        });
      }
    } catch (error) {
      console.error("Error fetching end users:", error);
      alert('Failed to fetch end users');
    } finally {
      setLoading(false);
    }
  }, [API_URL]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);
  useEffect(() => {
    if (!toast.show) return undefined;
    const timer = setTimeout(() => {
      setToast(prev => ({ ...prev, show: false }));
    }, 3000);
    return () => clearTimeout(timer);
  }, [toast.show]);

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
  };

  const safeText = (value) => String(value ?? '').toLowerCase();
  const getFullName = (user) =>
    `${user?.first_name || ''} ${user?.middle_name || ''} ${user?.last_name || ''}`.replace(/\s+/g, ' ').trim() || user?.username || 'End User';
  const formatDate = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString();
  };
  const getFundLabel = (fundSource) => {
    const normalizedFund = String(fundSource || '').toUpperCase();
    if (normalizedFund === 'GF') return 'General Fund (GF)';
    if (normalizedFund === 'STF') return 'Special Trust Fund (STF)';
    return fundSource || '-';
  };
  const formatAssetValue = (value) => {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return '-';
    return numericValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Filter end users
  const filteredEndUsers = endUsers.filter(item => {
    const search = safeText(filterText).trim();
    const firstName = safeText(item.first_name);
    const lastName = safeText(item.last_name);
    const username = safeText(item.username);
    const email = safeText(item.email);

    const matchesSearch = 
      firstName.includes(search) ||
      lastName.includes(search) ||
      username.includes(search) ||
      email.includes(search);
    const matchesPosition = positionFilter ? String(item.position ?? '') === positionFilter : true;
    return matchesSearch && matchesPosition;
  });

  // Handle add/edit submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (accountRequestPending.current) return;
    accountRequestPending.current = true;
    setAccountSaving(true);
    try {
      const action = formData.user_id ? 'update' : 'create';
      
      const payload = {
        action,
        ...formData
      };

      const response = await axios.post(API_URL, payload, {
        withCredentials: true
      });

      setModalOpen(false);
      resetForm();
      invalidateApiCache(API_URL);
      fetchData(false);
      const temporaryPassword = response.data?.temporary_password;
      if (action === 'create') setCredentials({ username: formData.username, password: temporaryPassword, operation: 'created' });
      showToast(
        action === 'create'
          ? 'User created. Review the temporary password dialog.'
          : (action === 'update' ? 'User Updated' : 'User Created'),
        'success'
      );
    } catch (error) {
      showToast(error.response?.data?.message || error.response?.data?.error || 'Failed to process request', 'error');
      console.error(error);
    } finally {
      accountRequestPending.current = false;
      setAccountSaving(false);
    }
  };

  // Handle delete
  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this end user?')) {
      try {
        await axios.post(API_URL, { 
          action: 'delete', 
          user_id: id 
        }, {
          withCredentials: true
        });
        invalidateApiCache(API_URL);
        fetchData(false);
        showToast('User Deleted', 'success');
      } catch (error) {
        showToast(error.response?.data?.error || 'Failed to delete', 'error');
        console.error(error);
      }
    }
  };

  const handleResetPassword = async () => {
    if (!formData.user_id || accountRequestPending.current) return;
    const target = { user_id: formData.user_id, username: formData.username };
    accountRequestPending.current = true;
    setAccountSaving(true);

    try {
      const response = await axios.post(API_URL, {
        action: 'reset_password',
        user_id: target.user_id
      }, {
        withCredentials: true
      });
      closeModal();
      const temporaryPassword = response.data?.temporary_password;
      setCredentials({ username: target.username, password: temporaryPassword, operation: 'reset' });
      showToast('Password reset. Review the temporary password dialog.', 'success');
      invalidateApiCache(API_URL);
      void fetchData(false);
    } catch (error) {
      showToast(error.response?.data?.message || error.response?.data?.error || 'Failed to reset password', 'error');
      console.error(error);
    } finally {
      accountRequestPending.current = false;
      setAccountSaving(false);
    }
  };

  const handleViewHoldings = async (user) => {
    setSelectedEndUser(user);
    setHoldingsModalOpen(true);
    setHeldAssets([]);
    setSelectedHeldAsset(null);
    setHoldingsError('');
    setHoldingsLoading(true);

    try {
      const response = await axios.get(ISSUANCE_API_URL, {
        withCredentials: true,
        params: { end_user_id: user.user_id }
      });
      const assets = Array.isArray(response.data) ? response.data : [];
      const currentAssets = assets.filter((asset) => Number(asset.status_id) === 2);
      setHeldAssets(currentAssets);
    } catch (error) {
      setHoldingsError(error.response?.data?.message || 'Failed to load held assets.');
      console.error(error);
    } finally {
      setHoldingsLoading(false);
    }
  };

  // Handle edit - populate form with user data
  const handleEdit = (user) => {
    setFormData({
      user_id: user.user_id,
      first_name: user.first_name,
      middle_name: user.middle_name || '',
      last_name: user.last_name,
      username: user.username,
      position: user.position || '',
      office_id: user.office_id ? String(user.office_id) : '',
      contact_number: user.contact_number || '',
      email: user.email || ''
    });
    setModalOpen(true);
  };

  // Close modal and reset form
  const closeModal = () => {
    setModalOpen(false);
    setConfirmResetOpen(false);
    resetForm();
  };

  const closeHoldingsModal = () => {
    setHoldingsModalOpen(false);
    setSelectedEndUser(null);
    setHeldAssets([]);
    setSelectedHeldAsset(null);
    setHoldingsError('');
  };

  const resetForm = () => {
    setFormData({
      user_id: '',
      first_name: '',
      middle_name: '',
      last_name: '',
      username: '',
      position: '',
      office_id: '',
      contact_number: '',
      email: ''
    });
  };

  return (
    <div className="app-container">
      {credentials && <TemporaryPasswordDialog credentials={credentials} onClose={() => setCredentials(null)} />}
      {/* Page Header */}
      <PageTitleCard className="page-header-row">
        <div>
          <h2 className="page-title">
            <i className="fas fa-users"></i> End Users Management
          </h2>
          <p className="report-subtitle">Manage end-user profiles and assignment details for accountability records.</p>
        </div>
      </PageTitleCard>

      {/* Filter Bar */}
      <div className="filter-bar">
        <button type="button" className="btn btn-gray" onClick={() => { invalidateApiCache(API_URL); void fetchData(false); }} disabled={loading || accountSaving}>Refresh accounts</button>
        <button className="btn-reset" onClick={() => { setFilterText(''); setPositionFilter(''); }} disabled={loading}>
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
              disabled={loading}
            />
          </div>
          <select 
            value={positionFilter} 
            onChange={(e) => setPositionFilter(e.target.value)}
            disabled={loading}
          >
            <option value="">All Positions</option>
            {options.positions.map(pos => (
              <option key={pos} value={pos}>{pos}</option>
            ))}
          </select>
          <button className="btn btn-green" onClick={() => { resetForm(); setModalOpen(true); }} disabled={loading}>
            <i className="fas fa-plus"></i> Add New End User
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="table-wrapper">
        {loading ? (
          <div className="loading-spinner">
            <i className="fas fa-spinner fa-spin"></i> Loading...
          </div>
        ) : (
          <PaginatedTable className="custom-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Full Name</th>
                <th>Office</th>
                <th>Position</th>
                <th>Email</th>
                <th>Contact</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredEndUsers.length > 0 ? (
                filteredEndUsers.map(user => {
                  const passwordStatus = accountPasswordStatus(user.password_status);
                  return (
                  <tr key={user.user_id}>
                    <td className="fw-bold text-dark">{user.username}<small className="account-password-status" data-password-status={passwordStatus.state}>{passwordStatus.label}</small>{passwordStatus.changedAtLabel && <small className="account-password-status"><time dateTime={passwordStatus.changedAt}>{passwordStatus.changedAtLabel}</time></small>}</td>
                    <td>{user.first_name} {user.middle_name} {user.last_name}</td>
                    <td>{user.office_name || '-'}</td>
                    <td>{user.position || '-'}</td>
                    <td>{user.email || '-'}</td>
                    <td>{user.contact_number || '-'}</td>
                    <td>
                      <div className="action-buttons">
                        <button 
                          className="btn-icon btn-view" 
                          onClick={() => handleViewHoldings(user)}
                          title="View held assets"
                        >
                          <i className="fas fa-boxes"></i>
                        </button>
                        <button 
                          className="btn-icon btn-edit" 
                          onClick={() => handleEdit(user)}
                          title="Edit end user"
                        >
                          <i className="fas fa-edit"></i>
                        </button>
                        <button 
                          className="btn-icon btn-delete" 
                          onClick={() => handleDelete(user.user_id)}
                          title="Delete end user"
                        >
                          <i className="fas fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ); })
              ) : (
                <tr>
                  <td colSpan="7" style={{textAlign:'center', padding:'20px', color:'#999'}}>
                    {endUsers.length === 0 ? 'No end users found' : 'No matching users'}
                  </td>
                </tr>
              )}
            </tbody>
          </PaginatedTable>
        )}
      </div>

      {/* Modal for Add/Edit */}
      {modalOpen && (
        <div className="modal-overlay" onClick={() => { if (!accountSaving) closeModal(); }}>
          <div className="modal-card modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                {formData.user_id ? 'Edit End User' : 'Add New End User'}
              </h3>
              <button disabled={accountSaving} onClick={closeModal} className="close-btn">&times;</button>
            </div>

            <form onSubmit={handleSubmit} className="modal-body">
              <div className="end-user-form-grid">
                {/* Personal Information */}
                <div className="form-section">
                  <h4>Personal Information</h4>

                  <div className="form-group">
                    <label>First Name <span className="text-red">*</span></label>
                    <input
                      className="form-control"
                      type="text"
                      placeholder="First Name"
                      value={formData.first_name}
                      onChange={e => setFormData({ ...formData, first_name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Middle Name</label>
                    <input
                      className="form-control"
                      type="text"
                      placeholder="Middle Name"
                      value={formData.middle_name}
                      onChange={e => setFormData({ ...formData, middle_name: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Last Name <span className="text-red">*</span></label>
                    <input
                      className="form-control"
                      type="text"
                      placeholder="Last Name"
                      value={formData.last_name}
                      onChange={e => setFormData({ ...formData, last_name: e.target.value })}
                      required
                    />
                  </div>
                </div>

                {/* Account & Employment Information */}
                <div className="form-section">
                  <h4>Account & Employment</h4>

                  <div className="form-group">
                    <label>Username <span className="text-red">*</span></label>
                    <input
                      className="form-control"
                      type="text"
                      placeholder="Username (used for login)"
                      value={formData.username}
                      onChange={e => setFormData({ ...formData, username: e.target.value })}
                      disabled={!!formData.user_id}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Position</label>
                    <input
                      className="form-control"
                      type="text"
                      placeholder="e.g., Professor, Staff"
                      value={formData.position}
                      onChange={e => setFormData({ ...formData, position: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Office</label>
                    <select
                      className="form-control"
                      value={formData.office_id}
                      onChange={e => setFormData({ ...formData, office_id: e.target.value })}
                    >
                      <option value="">Select Office</option>
                      {options.offices.map((office) => (
                        <option key={office.office_id} value={office.office_id}>
                          {office.office_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {!formData.user_id && (
                    <div className="form-group">
                      <label>Temporary Password</label>
                      <input
                        className="form-control"
                        type="text"
                        value="Generated after account creation"
                        readOnly
                      />
                      <small style={{ color: '#666' }}>A temporary password will be shown once after the account is created.</small>
                    </div>
                  )}
                </div>

                {/* Contact Information */}
                <div className="form-section">
                  <h4>Contact Information</h4>

                  <div className="form-group">
                    <label>Email <span className="text-red">*</span></label>
                    <input
                      className="form-control"
                      type="email"
                      placeholder="e.g., john.doe@bisu.edu.ph"
                      value={formData.email}
                      onChange={e => setFormData({ ...formData, email: e.target.value })}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Contact Number</label>
                    <input
                      className="form-control"
                      type="tel"
                      placeholder="e.g., 09123456789"
                      value={formData.contact_number}
                      onChange={e => setFormData({ ...formData, contact_number: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="modal-footer full-width">
                {formData.user_id && (
                  <button type="button" className="btn btn-blue" disabled={accountSaving} onClick={() => setConfirmResetOpen(true)}>
                    Reset and show temporary password
                  </button>
                )}
                <button type="button" className="btn btn-gray" disabled={accountSaving} onClick={closeModal}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-green" disabled={accountSaving}>
                  {accountSaving ? 'Saving...' : `${formData.user_id ? 'Update' : 'Create'} End User`}
                </button>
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
              <button type="button" className="btn btn-gray" disabled={accountSaving} onClick={() => setConfirmResetOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-blue" disabled={accountSaving} onClick={handleResetPassword}>
                {accountSaving ? 'Resetting...' : 'Reset and show temporary password'}
              </button>
            </div>
          </div>
        </div>
      )}

      {holdingsModalOpen && (
        <div className="modal-overlay" onClick={closeHoldingsModal}>
          <div className="modal-card modal-xl" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Assets Held by {getFullName(selectedEndUser)}</h3>
              <button onClick={closeHoldingsModal} className="close-btn">&times;</button>
            </div>
            <div className="modal-body">
              <div className="held-assets-summary">
                <div>
                  <strong>{heldAssets.length}</strong>
                  <span>Currently Held Assets</span>
                </div>
                <div>
                  <strong>{selectedEndUser?.office_name || '-'}</strong>
                  <span>Office</span>
                </div>
                <div>
                  <strong>{selectedEndUser?.position || '-'}</strong>
                  <span>Position</span>
                </div>
              </div>

              {holdingsLoading ? (
                <div className="loading-spinner">
                  <i className="fas fa-spinner fa-spin"></i> Loading held assets...
                </div>
              ) : holdingsError ? (
                <div className="empty-state">{holdingsError}</div>
              ) : (
                <div className="table-wrapper held-assets-table-wrap">
                  <PaginatedTable className="custom-table">
                    <thead>
                      <tr>
                        <th>Property #</th>
                        <th>Article</th>
                        <th>Description</th>
                        <th>Classification</th>
                        <th>Fund</th>
                        <th>Reference No.</th>
                        <th>Date Issued</th>
                        <th>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {heldAssets.length > 0 ? (
                        heldAssets.map((asset) => (
                          <tr key={asset.issuance_id || asset.asset_id}>
                            <td className="fw-bold text-dark">{asset.property_number || '-'}</td>
                            <td>{asset.asset_name || '-'}</td>
                            <td>{asset.description || '-'}</td>
                            <td>{asset.classification_name || asset.category_name || '-'}</td>
                            <td>{getFundLabel(asset.fund_source)}</td>
                            <td>{asset.accountability_reference_number || '-'}</td>
                            <td>{formatDate(asset.date_issued)}</td>
                            <td>
                              <button
                                type="button"
                                className={`btn-icon btn-view ${Number(selectedHeldAsset?.asset_id) === Number(asset.asset_id) ? 'active' : ''}`}
                                onClick={() => setSelectedHeldAsset(asset)}
                                title="View asset details"
                              >
                                <i className="fas fa-eye"></i>
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="8" style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                            No assets currently held by this end user.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </PaginatedTable>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

      {selectedHeldAsset && (
        <div className="modal-overlay held-asset-detail-overlay" onClick={() => setSelectedHeldAsset(null)}>
          <div className="modal-card modal-xl held-asset-detail-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="asset-view-title-block">
                <h3>{selectedHeldAsset.asset_name || 'Asset Details'}</h3>
                <div className="asset-view-title-meta">
                  <span>{selectedHeldAsset.property_number || '-'}</span>
                  <span className="badge badge-issued">Issued</span>
                  <span className={`asset-condition-pill condition-${String(selectedHeldAsset.condition_label || 'new').trim().toLowerCase().replace(/\s+/g, '-')}`}>
                    {selectedHeldAsset.condition_label || '-'}
                  </span>
                </div>
              </div>
              <button onClick={() => setSelectedHeldAsset(null)} className="close-btn">&times;</button>
            </div>
            <div className="modal-body">
              <div className="asset-view-layout held-asset-view-layout">
                <aside className="asset-view-photo-panel">
                  {selectedHeldAsset.asset_image_url ? (
                    <img className="asset-view-image" src={selectedHeldAsset.asset_image_url} alt={`${selectedHeldAsset.asset_name || 'Held asset'} asset`} />
                  ) : (
                    <div className="asset-view-image-placeholder">
                      <i className="fas fa-image"></i>
                      <span>No item picture</span>
                      <small>Add one from Assets</small>
                    </div>
                  )}
                  <div className="asset-view-photo-identity">
                    <div>
                      <span>Description</span>
                      <strong>{selectedHeldAsset.description || '-'}</strong>
                    </div>
                    <div>
                      <span>Serial Number</span>
                      <strong>{selectedHeldAsset.serial_number || selectedHeldAsset.serial_no || '-'}</strong>
                    </div>
                    <div>
                      <span>Classification</span>
                      <strong>{selectedHeldAsset.classification_name || selectedHeldAsset.category_name || '-'}</strong>
                    </div>
                  </div>
                </aside>

                <div className="asset-view-grid">
                  <div className="asset-view-section-title">Acquisition</div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Fund</span>
                    <strong>{getFundLabel(selectedHeldAsset.fund_source)}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Asset Value</span>
                    <strong>{formatAssetValue(selectedHeldAsset.asset_value)}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Unit of Measure</span>
                    <strong>{selectedHeldAsset.unit_of_measure || 'unit'}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Date Acquired</span>
                    <strong>{selectedHeldAsset.date_acquired || '-'}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Supplier</span>
                    <strong>{selectedHeldAsset.supplier_name || '-'}</strong>
                  </div>

                  <div className="asset-view-section-title">Assignment</div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Current Holder</span>
                    <strong>{getFullName(selectedEndUser)}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Office</span>
                    <strong>{selectedHeldAsset.office_name || selectedEndUser?.office_name || '-'}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Location</span>
                    <strong>{selectedHeldAsset.location_name || '-'}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Department</span>
                    <strong>{selectedHeldAsset.department_name || (selectedHeldAsset.office_id ? 'Independent Office' : '-')}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Accountability Reference</span>
                    <strong>{selectedHeldAsset.accountability_reference_number || '-'}</strong>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-gray" onClick={() => setSelectedHeldAsset(null)}>
                Close
              </button>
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

export default EndUsers;
