import { useState, useEffect, useImperativeHandle, forwardRef } from 'react';
import axios from 'axios';
import Messages from './Messages';
import Alerts from './Alerts';
import Maintenance from './Maintenance';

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

  const API_URL = 'http://localhost/PCPE-Inventory-Management-System/api/settings.php';
  const tabHeaderConfig = {
    overview: { icon: 'fas fa-home', title: 'Faculty Dashboard' },
    assets: { icon: 'fas fa-boxes', title: 'My Assets' },
    maintenance: { icon: 'fas fa-tools', title: 'Maintenance Requests' },
    messages: { icon: 'fas fa-comments', title: 'Messages' },
    alerts: { icon: 'fas fa-exclamation-triangle', title: 'Near End-of-Life' },
    profile: { icon: 'fas fa-user-circle', title: 'My Profile' }
  };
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

  const filteredIssuedAssets = issuedAssets.filter((asset) => {
    const query = assetSearch.trim().toLowerCase();
    if (!query) return true;

    const searchable = [
      asset.property_number,
      asset.asset_name,
      asset.classification_name,
      asset.remarks
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return searchable.includes(query);
  });

  const goodCount = issuedAssets.filter(a => toConditionId(a.condition_id) === 2).length;
  const fairCount = issuedAssets.filter(a => toConditionId(a.condition_id) === 3).length;
  const poorCount = issuedAssets.filter(a => {
    const id = toConditionId(a.condition_id);
    return id === 4 || id === 5;
  }).length;
  const totalConditionCount = goodCount + fairCount + poorCount;

  const conditionBreakdown = [
    {
      key: 'good',
      label: 'Good',
      count: goodCount,
      colorClass: 'good'
    },
    {
      key: 'fair',
      label: 'Fair',
      count: fairCount,
      colorClass: 'fair'
    },
    {
      key: 'poor',
      label: 'Poor',
      count: poorCount,
      colorClass: 'poor'
    }
  ];

  const pieLabels = [];
  let accumulatedPercent = 0;
  conditionBreakdown.forEach((item) => {
    const percent = totalConditionCount > 0 ? Math.round((item.count / totalConditionCount) * 100) : 0;
    if (percent <= 0) {
      return;
    }

    const start = accumulatedPercent;
    const end = accumulatedPercent + percent;
    const mid = (start + end) / 2;
    const angle = ((mid / 100) * 360 - 90) * (Math.PI / 180);
    const radius = 33;
    const x = 50 + radius * Math.cos(angle);
    const y = 50 + radius * Math.sin(angle);

    pieLabels.push({
      key: item.key,
      shortLabel: item.label.charAt(0),
      percent,
      left: `${x}%`,
      top: `${y}%`
    });

    accumulatedPercent = end;
  });

  const recentAssets = [...issuedAssets]
    .sort((a, b) => new Date(b.date_issued || 0) - new Date(a.date_issued || 0))
    .slice(0, 5);

  const goodPercent = totalConditionCount > 0 ? Math.round((goodCount / totalConditionCount) * 100) : 0;
  const fairPercent = totalConditionCount > 0 ? Math.round((fairCount / totalConditionCount) * 100) : 0;
  const poorPercent = totalConditionCount > 0 ? Math.round((poorCount / totalConditionCount) * 100) : 0;
  const conditionPieStyle = {
    background: `conic-gradient(
      #16a34a 0% ${goodPercent}%,
      #f59e0b ${goodPercent}% ${goodPercent + fairPercent}%,
      #dc2626 ${goodPercent + fairPercent}% 100%
    )`
  };
  const fullName = `${userInfo?.first_name || ''} ${userInfo?.last_name || ''}`.trim() || userInfo?.username || 'User';
  const roleLabel = userInfo?.user_type || 'End User';
  const facultySummaryCards = [
    {
      key: 'total',
      title: 'Total Assets Issued',
      value: issuedAssets.length,
      icon: 'fas fa-boxes',
      tone: 'navy',
      percent: issuedAssets.length > 0 ? 100 : 0
    },
    {
      key: 'good',
      title: 'Good Condition',
      value: goodCount,
      icon: 'fas fa-check-circle',
      tone: 'green',
      percent: issuedAssets.length > 0 ? Math.round((goodCount / issuedAssets.length) * 100) : 0
    },
    {
      key: 'fair',
      title: 'Fair Condition',
      value: fairCount,
      icon: 'fas fa-exclamation-circle',
      tone: 'blue',
      percent: issuedAssets.length > 0 ? Math.round((fairCount / issuedAssets.length) * 100) : 0
    },
    {
      key: 'poor',
      title: 'Poor Condition',
      value: poorCount,
      icon: 'fas fa-times-circle',
      tone: 'orange',
      percent: issuedAssets.length > 0 ? Math.round((poorCount / issuedAssets.length) * 100) : 0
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
              className={activeTab === 'maintenance' ? 'active' : ''}
              onClick={() => setActiveTab('maintenance')}
              title="Maintenance Requests"
            >
              <i className="fas fa-tools"></i> <span className="enduser-nav-text">Maintenance</span>
            </button>
          </li>
          <li>
            <button
              className={activeTab === 'alerts' ? 'active' : ''}
              onClick={() => setActiveTab('alerts')}
              title="Near End-of-Life"
            >
              <i className="fas fa-exclamation-triangle"></i> <span className="enduser-nav-text">Near End-of-Life</span>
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
        {/* Header Section with Stats */}
        {activeTab === 'overview' && (
          <div className="dashboard-container faculty-dashboard">
            <div className="dashboard-header-main">
              <h1 className="dashboard-title">
                <i className={tabHeaderConfig.overview.icon}></i>{' '}
                Faculty Dashboard
              </h1>
            </div>
            <div className="custodian-kpi-grid faculty-kpi-grid">
              {facultySummaryCards.map((card) => (
                <div className="custodian-kpi-card" key={card.key}>
                  <div className="custodian-kpi-head">
                    <div>
                      <p>{card.title}</p>
                      <h3>{card.value}</h3>
                    </div>
                    <span className={`custodian-kpi-icon ${card.tone}`}>
                      <i className={card.icon}></i>
                    </span>
                  </div>
                  <div className="custodian-kpi-track">
                    <span className={`custodian-kpi-fill ${card.tone}`} style={{ width: `${card.percent}%` }}></span>
                  </div>
                </div>
              ))}
            </div>
            <div className="split-view faculty-overview-grid">
              <div className="panel">
                <h3>Notifications</h3>
                <ul className="faculty-list">
                  {issuedAssets.length === 0 && <li>No assets issued yet.</li>}
                  {issuedAssets.length > 0 && <li>You currently have {issuedAssets.length} issued asset(s).</li>}
                  {poorCount > 0 && <li>{poorCount} asset(s) need immediate condition reporting.</li>}
                  {fairCount > 0 && <li>{fairCount} asset(s) are in fair condition and should be monitored.</li>}
                  {poorCount === 0 && fairCount === 0 && issuedAssets.length > 0 && <li>All issued assets are currently in good condition.</li>}
                </ul>
              </div>

              <div className="panel">
                <h3>Pending Actions</h3>
                <ul className="faculty-list">
                  {poorCount > 0 && <li>Report issues for poor-condition assets to Property Custodian.</li>}
                  {fairCount > 0 && <li>Monitor fair-condition assets and request maintenance if needed.</li>}
                  {issuedAssets.length > 0 && <li>Keep asset remarks updated for your issued items.</li>}
                  {issuedAssets.length === 0 && <li>No pending actions at this time.</li>}
                </ul>
              </div>
            </div>

            <div className="split-view faculty-overview-full">
              <div className="panel faculty-condition-panel">
                <div className="faculty-condition-header">
                  <h3>Condition Chart</h3>
                  <span className="faculty-condition-badge">Live Status</span>
                </div>
                <p className="faculty-condition-subtitle">Condition distribution of assets currently issued to you.</p>
                <div className="faculty-condition-chips">
                  <div className="faculty-condition-chip good">
                    <span className="label">Good</span>
                    <span className="value">{goodCount}</span>
                  </div>
                  <div className="faculty-condition-chip fair">
                    <span className="label">Fair</span>
                    <span className="value">{fairCount}</span>
                  </div>
                  <div className="faculty-condition-chip poor">
                    <span className="label">Poor</span>
                    <span className="value">{poorCount}</span>
                  </div>
                </div>
                <div className="faculty-pie-wrap">
                  <div className="faculty-pie-chart" style={conditionPieStyle}>
                    <div className="faculty-pie-center">{totalConditionCount}</div>
                    {pieLabels.map((label) => (
                      <div
                        key={label.key}
                        className="faculty-pie-slice-label"
                        style={{ left: label.left, top: label.top }}
                      >
                        {label.shortLabel} {label.percent}%
                      </div>
                    ))}
                  </div>
                  <div className="faculty-pie-legend">
                    {conditionBreakdown.map((item) => {
                      const percent = totalConditionCount > 0 ? Math.round((item.count / totalConditionCount) * 100) : 0;
                      return (
                        <div key={item.key} className="faculty-legend-item">
                          <span className={`faculty-legend-dot ${item.colorClass}`}></span>
                          <span>{item.label}: {item.count} ({percent}%)</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <p className="faculty-condition-footnote">Total tracked: <strong>{totalConditionCount}</strong></p>
              </div>

              <div className="panel">
                <h3>Recent Assets</h3>
                <div className="faculty-recent">
                  {recentAssets.length === 0 ? (
                    <p className="faculty-empty">No recent assets found.</p>
                  ) : (
                    <table className="faculty-mini-table">
                      <thead>
                        <tr>
                          <th>Property #</th>
                          <th>Asset</th>
                          <th>Date Issued</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentAssets.map((asset) => (
                          <tr key={asset.asset_id}>
                            <td>{asset.property_number || '-'}</td>
                            <td>{asset.asset_name || '-'}</td>
                            <td>{asset.date_issued ? new Date(asset.date_issued).toLocaleDateString() : '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

      {/* My Assets Tab */}
      {activeTab === 'assets' && (
        <div className="app-container">
          <div className="page-header-row" style={{ marginBottom: '10px' }}>
            <h2 className="page-title"><i className="fas fa-boxes"></i> My Assets</h2>
          </div>
          <div className="filter-bar">
            <div className="filter-inputs">
              <div className="search-wrapper">
                <i className="fas fa-search"></i>
                <input
                  type="text"
                  placeholder="Search assets..."
                  value={assetSearch}
                  onChange={(e) => setAssetSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="filter-inputs">
              <p style={{ margin: 0, fontSize: '13px', color: '#7f8c8d' }}>{filteredIssuedAssets.length} asset(s) found</p>
            </div>
          </div>

          <div className="table-wrapper">
          {loading ? (
            <div style={{textAlign:'center', padding:'40px', color:'#999'}}>
              <i className="fas fa-spinner fa-spin"></i> Loading...
            </div>
          ) : filteredIssuedAssets.length > 0 ? (
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Property #</th>
                  <th>Item</th>
                  <th>Classification</th>
                  <th>Date Issued</th>
                  <th>Condition</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {filteredIssuedAssets.map(asset => (
                  <tr key={asset.asset_id}>
                    <td className="fw-bold text-dark">{asset.property_number}</td>
                    <td>{asset.asset_name}</td>
                    <td>{asset.classification_name}</td>
                    <td>{new Date(asset.date_issued).toLocaleDateString()}</td>
                    <td>
                      <span className={`badge condition-${toConditionId(asset.condition_id)}`}>
                        {getConditionLabel(asset.condition_id)}
                      </span>
                    </td>
                    <td>{asset.remarks || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div style={{textAlign:'center', padding:'40px', color:'#999'}}>
              <i className="fas fa-inbox" style={{fontSize:'32px', marginBottom:'10px', display:'block'}}></i>
              <p>{assetSearch ? 'No matching records found.' : 'No assets issued yet.'}</p>
            </div>
          )}
          </div>
        </div>
      )}

      {activeTab === 'alerts' && (
        <Alerts userType={userInfo?.user_type} />
      )}

      {activeTab === 'messages' && (
        <Messages />
      )}

      {activeTab === 'maintenance' && (
        <Maintenance userType={userInfo?.user_type} />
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
