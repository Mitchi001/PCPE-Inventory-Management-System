import { useState, useEffect, useImperativeHandle, forwardRef } from 'react';
import axios from 'axios';
import Messages from './Messages';

const EndUserDashboard = forwardRef(({ userInfo, onLogout, onProfileUpdate }, ref) => {
  const [issuedAssets, setIssuedAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profileTab, setProfileTab] = useState('profile');
  const [formData, setFormData] = useState({
    first_name: '',
    middle_name: '',
    last_name: '',
    username: '',
    position: '',
    contact_number: '',
    email: '',
    user_type: ''
  });
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: ''
  });
  const [profilePicture, setProfilePicture] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('/default-avatar.png');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);
  const [assetSearch, setAssetSearch] = useState('');
  const [assetListTab, setAssetListTab] = useState('active');
  const [selectedAssetId, setSelectedAssetId] = useState(null);

  const API_URL = 'http://localhost/PCPE-Inventory-Management-System/api/settings.php';
  const toConditionId = (value) => Number(value || 0);
  const getConditionLabel = (value) => {
    const id = toConditionId(value);
    if (id === 1) return 'New';
    if (id === 2) return 'Good';
    if (id === 3) return 'Fair';
    if (id === 4) return 'Aging';
    if (id === 5) return 'Needs Replacement';
    return 'Unknown';
  };

  useImperativeHandle(ref, () => ({
    openProfileTab: () => {
      setActiveTab('profile');
    }
  }));

  useEffect(() => {
    // Fetch assets issued to this end user
    const fetchIssuedAssets = async () => {
      try {
        setLoading(true);
        const endUserId = userInfo?.end_user_id || userInfo?.user_id;
        if (!endUserId) {
          setIssuedAssets([]);
          return;
        }
        const response = await axios.get(
          `http://localhost/PCPE-Inventory-Management-System/api/issuance.php?end_user_id=${endUserId}`,
          { withCredentials: true }
        );
        if (response.data && Array.isArray(response.data)) {
          setIssuedAssets(response.data);
        }
      } catch (error) {
        console.error('Error fetching issued assets:', error);
      } finally {
        setLoading(false);
      }
    };

    if (userInfo?.user_id || userInfo?.end_user_id) {
      fetchIssuedAssets();
    }
  }, [userInfo?.user_id, userInfo?.end_user_id]);

  // Initialize form data when userInfo changes
  useEffect(() => {
    if (userInfo) {
      setFormData({
        first_name: userInfo.first_name || '',
        middle_name: userInfo.middle_name || '',
        last_name: userInfo.last_name || '',
        username: userInfo.username || '',
        position: userInfo.position || '',
        contact_number: userInfo.contact_number || '',
        email: userInfo.email || '',
        user_type: userInfo.user_type || ''
      });
      if (userInfo.profile_picture) {
        setPreviewUrl(userInfo.profile_picture);
      }
    }
  }, [userInfo]);

  const handleProfilePictureChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setProfilePicture(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewUrl(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (!profilePicture) {
      setMessageType('error');
      setMessage('Please select a profile picture first.');
      return;
    }
    setProfileLoading(true);
    setMessage('');

    try {
      const data = new FormData();
      data.append('action', 'update_profile_picture');
      data.append('profile_picture', profilePicture);

      const response = await axios.post(API_URL, data, {
        headers: { 'Content-Type': 'multipart/form-data' },
        withCredentials: true
      });

      setMessageType('success');
      setMessage(response.data.message || 'Profile updated successfully!');

      if (response.data.profile_picture) {
        setPreviewUrl(response.data.profile_picture);
      }
      setProfilePicture(null);
      
      // Update App.jsx state with the new profile picture
      if (onProfileUpdate && response.data.profile_picture) {
        onProfileUpdate({
          first_name: formData.first_name || userInfo?.first_name || '',
          last_name: formData.last_name || userInfo?.last_name || '',
          username: formData.username || userInfo?.username || '',
          profile_picture: response.data.profile_picture
        });
      }

      setTimeout(() => {
        setMessage('');
      }, 3000);
    } catch (error) {
      setMessageType('error');
      setMessage(error.response?.data?.message || 'Error updating profile');
      console.error(error);
    } finally {
      setProfileLoading(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setProfileLoading(true);
    setMessage('');

    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setMessageType('error');
      setMessage('Passwords do not match!');
      setProfileLoading(false);
      return;
    }

    if (passwordForm.new_password.length < 6) {
      setMessageType('error');
      setMessage('Password must be at least 6 characters long!');
      setProfileLoading(false);
      return;
    }

    try {
      const response = await axios.post(API_URL, {
        action: 'change_password',
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password
      }, {
        withCredentials: true
      });

      setMessageType('success');
      setMessage(response.data.message || 'Password changed successfully!');
      setPasswordForm({
        current_password: '',
        new_password: '',
        confirm_password: ''
      });

      setTimeout(() => {
        setMessage('');
      }, 3000);
    } catch (error) {
      setMessageType('error');
      setMessage(error.response?.data?.message || 'Error changing password');
      console.error(error);
    } finally {
      setProfileLoading(false);
    }
  };

  const activeIssuedAssets = issuedAssets.filter((asset) => Number(asset.status_id || 2) === 2);
  const returnedIssuedAssets = issuedAssets.filter((asset) => Number(asset.status_id) === 3);
  const selectedListAssets = assetListTab === 'returned' ? returnedIssuedAssets : activeIssuedAssets;

  const filteredIssuedAssets = selectedListAssets.filter((asset) => {
    const query = assetSearch.trim().toLowerCase();
    if (!query) return true;

    const searchable = [
      asset.property_number,
      asset.asset_name,
      asset.classification_name,
      asset.remarks,
      asset.accountability_reference_number,
      asset.category_name,
      asset.supplier_name
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return searchable.includes(query);
  });

  const selectedAsset = filteredIssuedAssets.find((asset) => Number(asset.issuance_id || asset.asset_id) === Number(selectedAssetId)) || null;
  useEffect(() => {
    const existsInList = filteredIssuedAssets.some((asset) => Number(asset.issuance_id || asset.asset_id) === Number(selectedAssetId));
    if (!existsInList) {
      setSelectedAssetId(null);
    }
  }, [filteredIssuedAssets, selectedAssetId]);

  useEffect(() => {
    setSelectedAssetId(null);
  }, [assetListTab]);

  const formatDate = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleDateString();
  };

  const formatMoney = (value) => {
    const amount = Number(value || 0);
    if (!Number.isFinite(amount)) return 'PHP 0';
    return `PHP ${amount.toLocaleString()}`;
  };

  const getLifeMetrics = (asset) => {
    const usefulLifeYears = Math.max(1, Number(asset?.useful_life_years || 5));
    if (!asset?.date_acquired) {
      return {
        usedPercent: 0,
        remainingYearsText: `${usefulLifeYears.toFixed(1)} yrs remaining`
      };
    }

    const acquired = new Date(asset.date_acquired);
    if (Number.isNaN(acquired.getTime())) {
      return {
        usedPercent: 0,
        remainingYearsText: `${usefulLifeYears.toFixed(1)} yrs remaining`
      };
    }

    const today = new Date();
    const ageMs = Math.max(0, today.getTime() - acquired.getTime());
    const ageYears = ageMs / (1000 * 60 * 60 * 24 * 365.25);
    const usedPercentRaw = (ageYears / usefulLifeYears) * 100;
    const usedPercent = Math.max(0, Math.min(100, Math.round(usedPercentRaw)));
    const remainingYears = Math.max(0, usefulLifeYears - ageYears);

    return {
      usedPercent,
      remainingYearsText: `${remainingYears.toFixed(1)} yrs remaining`
    };
  };
  const selectedAssetLifeMetrics = selectedAsset
    ? getLifeMetrics(selectedAsset)
    : { usedPercent: 0, remainingYearsText: '0.0 yrs remaining' };
  const fullName = `${userInfo?.first_name || ''} ${userInfo?.last_name || ''}`.trim() || userInfo?.username || 'User';
  const firstName = userInfo?.first_name || fullName;
  const roleLabel = userInfo?.user_type || 'End User';
  const userPosition = userInfo?.position || '';
  const userOffice = userInfo?.department || userInfo?.office || '';
  const normalizedPosition = userPosition.trim().toLowerCase();
  const normalizedOffice = userOffice.trim().toLowerCase();
  const welcomeSubtitle = normalizedPosition && normalizedOffice && normalizedPosition !== normalizedOffice
    ? `${userPosition} | ${userOffice}`
    : '';
  const returnedCount = returnedIssuedAssets.length;
  const activeAssetValue = activeIssuedAssets.reduce((sum, asset) => sum + Number(asset.asset_value || 0), 0);
  const overviewCards = [
    {
      key: 'assigned',
      title: 'Assets Assigned',
      value: activeIssuedAssets.length,
      icon: 'fas fa-cube',
      tone: 'blue'
    },
    {
      key: 'docs',
      title: 'Active Docs',
      value: activeIssuedAssets.length,
      icon: 'far fa-file-alt',
      tone: 'green'
    },
    {
      key: 'returned',
      title: 'Returned',
      value: returnedCount,
      icon: 'far fa-check-circle',
      tone: 'slate'
    }
  ];
  return (
    <div className="dashboard-layout">
      {/* SIDEBAR */}
      <div className={`enduser-sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <button
          type="button"
          className="enduser-sidebar-toggle-btn"
          onClick={() => setSidebarCollapsed((prev) => !prev)}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <i className={`fas ${sidebarCollapsed ? 'fa-chevron-right' : 'fa-chevron-left'}`}></i>
        </button>

        <div className="enduser-signed-in-card">
          <span className="enduser-signed-label">SIGNED IN AS</span>
          <h4>{fullName}</h4>
          <span className="enduser-signed-role">{roleLabel}</span>
        </div>

        <ul className="enduser-nav-menu">
          <li>
            <button
              className={activeTab === 'overview' ? 'active' : ''}
              onClick={() => setActiveTab('overview')}
              title="Dashboard"
            >
              <i className="fas fa-th-large"></i> <span className="enduser-nav-text">Dashboard</span>
            </button>
          </li>
          <li>
            <button
              className={activeTab === 'assets' ? 'active' : ''}
              onClick={() => setActiveTab('assets')}
              title="My Assets"
            >
              <i className="fas fa-boxes"></i> <span className="enduser-nav-text">My Assets</span>
            </button>
          </li>
          <li>
            <button
              className={activeTab === 'messages' ? 'active' : ''}
              onClick={() => setActiveTab('messages')}
              title="Messages"
            >
              <i className="fas fa-comments"></i> <span className="enduser-nav-text">Messages</span>
            </button>
          </li>
        </ul>

        <div className="enduser-sidebar-footer">
          <button
            className={activeTab === 'profile' ? 'active' : ''}
            onClick={() => setActiveTab('profile')}
            title="Profile & Settings"
          >
            <i className="fas fa-cog"></i> <span className="enduser-nav-text">Profile & Settings</span>
          </button>
          <button className="logout-btn" onClick={onLogout} title="Logout">
            <i className="fas fa-sign-out-alt"></i> <span className="enduser-nav-text">Logout</span>
          </button>
        </div>
      </div>

      {/* CONTENT AREA */}
      <div className="content-area">
        {/* End User Overview */}
        {activeTab === 'overview' && (
          <div className="dashboard-container enduser-overview-dashboard">
            <div className="enduser-overview-heading">
              <h2>Dashboard</h2>
              <p>Overview of your campus assets and activities</p>
            </div>

            <div className="enduser-overview-welcome">
              <h1>Welcome, {firstName}!</h1>
              {welcomeSubtitle && <p>{welcomeSubtitle}</p>}
            </div>

            <div className="enduser-overview-stat-grid">
              {overviewCards.map((card) => (
                <div className="enduser-overview-stat-card" key={card.key}>
                  <div className="enduser-overview-stat-copy">
                    <p>{card.title}</p>
                    <h3>{card.value}</h3>
                  </div>
                  <div className={`enduser-overview-stat-icon ${card.tone}`}>
                    <i className={card.icon}></i>
                  </div>
                </div>
              ))}
            </div>
            <div className="enduser-overview-assets-panel">
              <div className="enduser-overview-assets-header">
                <h2>My Assigned Assets</h2>
              </div>
              {loading ? (
                <div className="enduser-overview-loading">
                  <i className="fas fa-spinner fa-spin"></i> Loading...
                </div>
              ) : (
                <div className="enduser-overview-table-wrap">
                  <table className="enduser-overview-table">
                    <thead>
                      <tr>
                        <th>Property No.</th>
                        <th>Item Name</th>
                        <th>Condition</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeIssuedAssets.length > 0 ? (
                        activeIssuedAssets.map((asset) => {
                          const conditionId = toConditionId(asset.condition_id);
                          const conditionLabel = getConditionLabel(conditionId);
                          const conditionTone = conditionId <= 2 ? 'good' : conditionId === 3 ? 'fair' : 'poor';

                          return (
                            <tr key={asset.asset_id}>
                              <td className="property-cell">{asset.property_number || '-'}</td>
                              <td>{asset.asset_name || '-'}</td>
                              <td>
                                <span className={`enduser-condition-pill ${conditionTone}`}>
                                  <span className="dot"></span>
                                  {conditionLabel}
                                </span>
                              </td>
                              <td>
                                <span className="enduser-status-pill">
                                  <span className="dot"></span>
                                  Issued
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={4} className="enduser-overview-empty">No assets issued yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

      {/* My Assets Tab */}
      {activeTab === 'assets' && (
        <div className="enduser-assets-page">
          <div className="enduser-overview-heading">
            <h2>My Assets</h2>
            <p>View and manage assets assigned to you</p>
          </div>

          <div className="enduser-assets-summary">
            <div className="enduser-assets-summary-card">
              <span className="icon blue"><i className="fas fa-cube"></i></span>
              <div>
                <p>Assets Under Accountability</p>
                <h3>{activeIssuedAssets.length}</h3>
              </div>
            </div>
            <div className="enduser-assets-summary-card">
              <span className="icon green"><i className="fas fa-dollar-sign"></i></span>
              <div>
                <p>Total Accountability Value</p>
                <h3>{formatMoney(activeAssetValue)}</h3>
              </div>
            </div>
            <div className="enduser-assets-summary-card">
              <span className="icon gray"><i className="fas fa-history"></i></span>
              <div>
                <p>Previously Returned</p>
                <h3>{returnedIssuedAssets.length}</h3>
              </div>
            </div>
          </div>

          <div className={`enduser-assets-workspace ${selectedAsset ? 'split' : ''}`}>
            <div className="enduser-assets-list-panel">
              <div className="enduser-assets-list-tabs">
                <button
                  type="button"
                  className={assetListTab === 'active' ? 'active' : ''}
                  onClick={() => setAssetListTab('active')}
                >
                  Active ({activeIssuedAssets.length})
                </button>
                <button
                  type="button"
                  className={assetListTab === 'returned' ? 'active' : ''}
                  onClick={() => setAssetListTab('returned')}
                >
                  Returned ({returnedIssuedAssets.length})
                </button>
              </div>
              <div className="enduser-assets-search">
                <i className="fas fa-search"></i>
                <input
                  type="text"
                  placeholder="Search assets..."
                  value={assetSearch}
                  onChange={(e) => setAssetSearch(e.target.value)}
                />
              </div>

              {loading ? (
                <div className="enduser-assets-empty"><i className="fas fa-spinner fa-spin"></i> Loading...</div>
              ) : filteredIssuedAssets.length === 0 ? (
                <div className="enduser-assets-empty">
                  {assetSearch ? 'No matching assets found.' : `No ${assetListTab} assets found.`}
                </div>
              ) : (
                <div className="enduser-assets-list">
                  {filteredIssuedAssets.map((asset) => {
                    const conditionId = toConditionId(asset.condition_id);
                    const conditionTone = conditionId <= 2 ? 'good' : conditionId === 3 ? 'fair' : 'poor';
                    const conditionLabel = getConditionLabel(asset.condition_id);
                    const isSelected = Number(asset.issuance_id || asset.asset_id) === Number(selectedAssetId);

                    return (
                      <button
                        key={asset.issuance_id || asset.asset_id}
                        type="button"
                        className={`enduser-asset-item ${isSelected ? 'selected' : ''}`}
                        onClick={() => setSelectedAssetId(asset.issuance_id || asset.asset_id)}
                      >
                        <span className="item-icon"><i className="fas fa-cube"></i></span>
                        <span className="item-main">
                          <strong>{asset.asset_name || '-'}</strong>
                          <small>{asset.property_number || '-'}</small>
                          <span className="item-meta-row">
                            <span className={`enduser-condition-pill ${conditionTone}`}>
                              <span className="dot"></span>
                              {conditionLabel}
                            </span>
                            {asset.remarks && <span className="enduser-request-pill">{asset.remarks}</span>}
                            {asset.accountability_reference_number && <span className="item-ref">{asset.accountability_reference_number}</span>}
                          </span>
                        </span>
                        <span className="item-arrow"><i className="fas fa-chevron-right"></i></span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedAsset && (
              <div className="enduser-assets-detail-panel">
                <div className="detail-head">
                  <div>
                    <h3>{selectedAsset.asset_name || '-'}</h3>
                    <p>{selectedAsset.property_number || '-'}</p>
                  </div>
                  <div className="detail-head-actions">
                    <button type="button" className="detail-close" onClick={() => setSelectedAssetId(null)}>
                      <i className="fas fa-times"></i>
                    </button>
                  </div>
                </div>

                <div className="detail-block">
                  <span className="label">Description</span>
                  <p>{selectedAsset.description || '-'}</p>
                </div>

                <div className="detail-grid">
                  <div className="detail-block"><span className="label">Classification</span><p>{selectedAsset.classification_name || '-'}</p></div>
                  <div className="detail-block"><span className="label">Category</span><p>{selectedAsset.category_name || '-'}</p></div>
                  <div className="detail-block"><span className="label">Supplier</span><p>{selectedAsset.supplier_name || '-'}</p></div>
                  <div className="detail-block"><span className="label">Unit Value</span><p>{formatMoney(selectedAsset.asset_value)}</p></div>
                  <div className="detail-block"><span className="label">Date Issued</span><p>{formatDate(selectedAsset.date_issued)}</p></div>
                  <div className="detail-block"><span className="label">Date Returned</span><p>{formatDate(selectedAsset.date_returned)}</p></div>
                </div>

                <div className="detail-block condition-block">
                  <div className="condition-top">
                    <span className="label">Current Condition</span>
                    <span className={`enduser-condition-pill ${toConditionId(selectedAsset.condition_id) <= 2 ? 'good' : toConditionId(selectedAsset.condition_id) === 3 ? 'fair' : 'poor'}`}>
                      <span className="dot"></span>
                      {getConditionLabel(selectedAsset.condition_id)}
                    </span>
                  </div>
                  <div className="condition-meter">
                    <div className="condition-meter-head">
                      <span>Useful Life Used</span>
                      <span>{selectedAssetLifeMetrics.usedPercent}% used · {selectedAssetLifeMetrics.remainingYearsText}</span>
                    </div>
                    <div className="condition-meter-track">
                      <span
                        style={{
                          width: `${selectedAssetLifeMetrics.usedPercent}%`
                        }}
                      ></span>
                    </div>
                  </div>
                </div>

                <div className="detail-doc-card">
                  <h4><i className="fas fa-check-circle"></i> Accountability Document</h4>
                  <div className="detail-grid">
                    <div className="detail-block">
                      <span className="label">Reference No.</span>
                      <p>{selectedAsset.accountability_reference_number || '-'}</p>
                    </div>
                    <div className="detail-block">
                      <span className="label">Type</span>
                      <p>{selectedAsset.reference_type || '-'}</p>
                    </div>
                    <div className="detail-block">
                      <span className="label">Date Issued</span>
                      <p>{formatDate(selectedAsset.date_issued)}</p>
                    </div>
                    <div className="detail-block">
                      <span className="label">Issued By</span>
                      <p>{`${selectedAsset.issued_by_first_name || ''} ${selectedAsset.issued_by_last_name || ''}`.trim() || '-'}</p>
                    </div>
                  </div>
                </div>

                <div className="detail-history-card">
                  <h4><i className="fas fa-history"></i> Asset Accountability History</h4>
                  <div className="detail-history-line">
                    <span className="history-dot"></span>
                    <div className="detail-history-item">
                      <div className="detail-history-top">
                        <strong>{selectedAsset.accountability_reference_number || '-'}</strong>
                        <span className={`history-status ${Number(selectedAsset.status_id) === 3 ? 'returned' : 'active'}`}>
                          <span className="dot"></span>
                          {Number(selectedAsset.status_id) === 3 ? 'Returned' : 'Active'}
                        </span>
                      </div>
                      <p>Issued to: <strong>{fullName}</strong></p>
                      <p className="history-date-range">
                        {formatDate(selectedAsset.date_issued)} - {selectedAsset.date_returned ? formatDate(selectedAsset.date_returned) : 'Present'}
                      </p>
                      {selectedAsset.remarks && (
                        <p className="history-remark">"{selectedAsset.remarks}"</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'messages' && (
        <Messages />
      )}

      {/* Profile Tab */}
      {activeTab === 'profile' && (
        <div className="app-container settings-layout-container">
          <div className="page-header-row" style={{ marginBottom: '10px' }}>
            <h2 className="page-title"><i className="fas fa-user-circle"></i> My Profile</h2>
          </div>
          <div className="settings-wrapper">
            <div className="settings-tabs" role="tablist" aria-label="My Profile Sections">
              <button 
                type="button"
                role="tab"
                aria-selected={profileTab === 'profile'}
                className={`settings-tab ${profileTab === 'profile' ? 'active' : ''}`}
                onClick={() => setProfileTab('profile')}
              >
                <i className="fas fa-user-circle"></i> Profile
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={profileTab === 'password'}
                className={`settings-tab ${profileTab === 'password' ? 'active' : ''}`}
                onClick={() => setProfileTab('password')}
              >
                <i className="fas fa-lock"></i> Change Password
              </button>
            </div>

            {/* CONTENT PANELS */}
            <div className="settings-content">
              
              {message && (
                <div className={`alert-message ${messageType}`}>
                  {messageType === 'success' ? <i className="fas fa-check-circle"></i> : <i className="fas fa-exclamation-circle"></i>}
                  <span>{message}</span>
                </div>
              )}

              {/* --- PROFILE SETTINGS PANEL --- */}
              {profileTab === 'profile' && (
                <div className="settings-panel fade-in">
                  <div className="panel-header">
                    <h3>Profile Information</h3>
                    <p>View your personal details and profile picture.</p>
                  </div>

                  <form onSubmit={handleProfileSubmit}>
                    {/* Profile Picture Section */}
                    <div className="profile-picture-section">
                      <div className="profile-pic-wrapper">
                        {previewUrl ? (
                          <img src={previewUrl} alt="Profile" className="profile-pic-large" />
                        ) : (
                          <div className="profile-pic-placeholder">
                            <i className="fas fa-user"></i>
                          </div>
                        )}
                        <label htmlFor="profile-pic-input" className="pic-upload-overlay">
                          <i className="fas fa-camera"></i>
                          <span>Change Photo</span>
                        </label>
                        <input
                          id="profile-pic-input"
                          type="file"
                          accept="image/*"
                          onChange={handleProfilePictureChange}
                          style={{ display: 'none' }}
                        />
                      </div>
                      <p className="pic-hint">JPG, PNG, or GIF. Max 2MB.</p>

                      {/* Save Button - Only Shows When Picture Is Selected */}
                      {profilePicture && (
                        <div className="pic-save-section">
                          <button 
                            type="button"
                            className="btn btn-blue btn-save-picture"
                            disabled={profileLoading}
                            onClick={handleProfileSubmit}
                          >
                            {profileLoading ? <><i className="fas fa-spinner fa-spin"></i> Saving...</> : <>Save Profile Picture</>}
                          </button>
                          <p className="save-hint">Click to save your new profile picture</p>
                        </div>
                      )}
                    </div>

                    {/* Name Information - READ ONLY */}
                    <div className="info-section">
                      <h4>Personal Information</h4>
                      <div className="form-row-split">
                        <div className="form-group">
                          <label>First Name</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.first_name}
                            disabled
                          />
                        </div>
                        <div className="form-group">
                          <label>Middle Name</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.middle_name || ''}
                            disabled
                          />
                        </div>
                      </div>

                      <div className="form-row-split">
                        <div className="form-group">
                          <label>Last Name</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.last_name}
                            disabled
                          />
                        </div>
                        <div className="form-group">
                          <label>Username</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.username}
                            disabled
                          />
                        </div>
                      </div>

                      <div className="form-row-split">
                        <div className="form-group">
                          <label>Position</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.position || 'N/A'}
                            disabled
                          />
                        </div>
                        <div className="form-group">
                          <label>Designated Role</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.user_type || ''}
                            disabled
                          />
                        </div>
                      </div>

                      <div className="form-row-split">
                        <div className="form-group">
                          <label>Contact Number</label>
                          <input 
                            type="tel"
                            className="form-control" 
                            value={formData.contact_number || 'N/A'}
                            disabled
                          />
                        </div>
                        <div className="form-group">
                          <label>Email</label>
                          <input 
                            type="email"
                            className="form-control" 
                            value={formData.email || 'N/A'}
                            disabled
                          />
                        </div>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {/* --- SECURITY PANEL --- */}
              {profileTab === 'password' && (
                <div className="settings-panel fade-in">
                  <div className="panel-header">
                    <h3>Change Password</h3>
                    <p>Update your password to keep your account secure.</p>
                  </div>

                  <form onSubmit={handlePasswordSubmit}>
                    <div className="form-group" style={{ maxWidth: '50%' }}>
                      <label>Current Password</label>
                      <input 
                        type="password"
                        className="form-control" 
                        placeholder="Enter your current password"
                        value={passwordForm.current_password}
                        onChange={(e) => setPasswordForm({ ...passwordForm, current_password: e.target.value })}
                        required
                      />
                    </div>

                    <div className="form-group" style={{ maxWidth: '50%' }}>
                      <label>New Password</label>
                      <input 
                        type="password"
                        className="form-control" 
                        placeholder="Enter new password"
                        value={passwordForm.new_password}
                        onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })}
                        required
                      />
                    </div>

                    <div className="form-group" style={{ maxWidth: '50%' }}>
                      <label>Confirm New Password</label>
                      <input 
                        type="password"
                        className="form-control" 
                        placeholder="Confirm new password"
                        value={passwordForm.confirm_password}
                        onChange={(e) => setPasswordForm({ ...passwordForm, confirm_password: e.target.value })}
                        required
                      />
                    </div>

                    <div className="form-footer-plain">
                      <button type="submit" className="btn btn-blue" disabled={profileLoading}>
                        {profileLoading ? <><i className="fas fa-spinner fa-spin"></i> Updating...</> : <>Change Password</>}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
});

EndUserDashboard.displayName = 'EndUserDashboard';
export default EndUserDashboard;

