import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';
import { canManageSystemSettings } from './access';

const defaultSystemSettings = {
  default_useful_life_years: 5,
  aging_threshold_percent: 70,
  critical_risk_threshold_percent: 90,
  enable_predictive_alerts: true,
  physical_count_frequency: 'Annual',
  allow_multiple_scans: false,
  auto_close_session_days: 30,
  allow_reopen_completed_session: false,
  enable_email_notifications: false,
  enable_in_app_notifications: true,
  notify_asset_critical: true,
  notify_issuance_submitted: true,
  notify_count_session_completed: true,
  minimum_password_length: 8,
  force_password_change_days: 90,
  maximum_login_attempts: 5,
  session_timeout_minutes: 30,
  enable_2fa: false,
  system_name: 'Physical Count of Property & Equipment Inventory Management System',
  campus_name: 'BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS',
  contact_email: 'admin@bisu.local',
  version_number: '1.0.0',
  logo_url: '/logo.png'
};

const toBool = (v) => String(v) === '1' || v === true || String(v).toLowerCase() === 'true';

const Settings = ({ onProfileUpdate, userInfo }) => {
  const [activeTab, setActiveTab] = useState('account');
  const [userData, setUserData] = useState({
    first_name: userInfo?.first_name || '',
    middle_name: userInfo?.middle_name || '',
    last_name: userInfo?.last_name || '',
    username: userInfo?.username || '',
    position: userInfo?.position || '',
    contact_number: userInfo?.contact_number || '',
    email: userInfo?.email || '',
    user_type: userInfo?.user_type || '',
    user_type_id: userInfo?.user_type_id ?? null,
    profile_image: userInfo?.profile_image || 'default_profile.png',
    profile_picture: userInfo?.profile_picture || null
  });
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: ''
  });
  const [systemSettings, setSystemSettings] = useState(defaultSystemSettings);
  const [profilePicture, setProfilePicture] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const API_URL = LARAVEL_API_URLS.settings;

  const isAdmin = useMemo(() => {
    const immediateRoleMatch = canManageSystemSettings(userInfo?.user_type || '');
    const loadedRoleMatch = canManageSystemSettings(userData.user_type || '');

    return immediateRoleMatch || loadedRoleMatch;
  }, [userInfo, userData]);

  useEffect(() => {
    if (!userInfo) {
      return;
    }

    setUserData((prev) => ({
      ...prev,
      first_name: userInfo.first_name ?? prev.first_name,
      middle_name: userInfo.middle_name ?? prev.middle_name,
      last_name: userInfo.last_name ?? prev.last_name,
      username: userInfo.username ?? prev.username,
      position: userInfo.position ?? prev.position,
      contact_number: userInfo.contact_number ?? prev.contact_number,
      email: userInfo.email ?? prev.email,
      user_type: userInfo.user_type ?? prev.user_type,
      user_type_id: userInfo.user_type_id ?? prev.user_type_id,
      profile_image: userInfo.profile_image ?? prev.profile_image,
      profile_picture: userInfo.profile_picture ?? prev.profile_picture,
    }));

    if (userInfo.profile_picture) {
      setPreviewUrl(userInfo.profile_picture);
    }
  }, [userInfo]);

  useEffect(() => {
    getCachedApi(API_URL, { withCredentials: true })
      .then((res) => {
        if (!res.data) return;
        setUserData(res.data);
        if (res.data.profile_picture) setPreviewUrl(res.data.profile_picture);

        if (res.data.system_settings) {
          const s = res.data.system_settings;
          setSystemSettings({
            default_useful_life_years: Number(s.default_useful_life_years ?? 5),
            aging_threshold_percent: Number(s.aging_threshold_percent ?? 70),
            critical_risk_threshold_percent: Number(s.critical_risk_threshold_percent ?? 90),
            enable_predictive_alerts: toBool(s.enable_predictive_alerts),
            physical_count_frequency: s.physical_count_frequency || 'Annual',
            allow_multiple_scans: toBool(s.allow_multiple_scans),
            auto_close_session_days: Number(s.auto_close_session_days ?? 30),
            allow_reopen_completed_session: toBool(s.allow_reopen_completed_session),
            enable_email_notifications: toBool(s.enable_email_notifications),
            enable_in_app_notifications: toBool(s.enable_in_app_notifications),
            notify_asset_critical: toBool(s.notify_asset_critical),
            notify_issuance_submitted: toBool(s.notify_issuance_submitted),
            notify_count_session_completed: toBool(s.notify_count_session_completed),
            minimum_password_length: Number(s.minimum_password_length ?? 8),
            force_password_change_days: Number(s.force_password_change_days ?? 90),
            maximum_login_attempts: Number(s.maximum_login_attempts ?? 5),
            session_timeout_minutes: Number(s.session_timeout_minutes ?? 30),
            enable_2fa: toBool(s.enable_2fa),
            system_name: s.system_name || defaultSystemSettings.system_name,
            campus_name: s.campus_name || defaultSystemSettings.campus_name,
            contact_email: s.contact_email || defaultSystemSettings.contact_email,
            version_number: s.version_number || defaultSystemSettings.version_number,
            logo_url: s.logo_url || defaultSystemSettings.logo_url
          });
        }
      })
      .catch(() => showMessage('Error loading settings', 'error'));
  }, [API_URL]);

  const showMessage = (msg, type) => {
    setMessage(msg);
    setMessageType(type);
    setTimeout(() => setMessage(''), 3000);
  };

  const handleProfilePictureChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setProfilePicture(file);
    const reader = new FileReader();
    reader.onloadend = () => setPreviewUrl(reader.result);
    reader.readAsDataURL(file);
  };

  const handleProfileUpdate = async (e) => {
    e.preventDefault();
    if (!profilePicture) return;
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('action', 'update_profile_picture');
      formData.append('profile_picture', profilePicture);
      const res = await axios.post(API_URL, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        withCredentials: true
      });
      invalidateApiCache(API_URL);
      showMessage(res.data.message || 'Profile picture updated successfully!', 'success');
      setProfilePicture(null);
      if (res.data.profile_picture) {
        setUserData((prev) => ({ ...prev, profile_picture: res.data.profile_picture, profile_image: res.data.profile_image }));
        setPreviewUrl(res.data.profile_picture);
        if (onProfileUpdate) onProfileUpdate({ profile_picture: res.data.profile_picture });
      }
    } catch (error) {
      showMessage(error.response?.data?.message || 'Failed to update profile picture.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setLoading(true);
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      showMessage('Passwords do not match!', 'error');
      setLoading(false);
      return;
    }
    if (passwordForm.new_password.length < 6) {
      showMessage('Password must be at least 6 characters long!', 'error');
      setLoading(false);
      return;
    }
    try {
      const res = await axios.post(API_URL, {
        action: 'change_password',
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password
      }, { withCredentials: true });
      invalidateApiCache(API_URL);
      showMessage(res.data.message || 'Password changed successfully!', 'success');
      setPasswordForm({ current_password: '', new_password: '', confirm_password: '' });
    } catch (error) {
      showMessage(error.response?.data?.message || 'Failed to change password.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSystemSettingsSave = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await axios.post(API_URL, {
        action: 'update_system_settings',
        settings: systemSettings
      }, { withCredentials: true });
      invalidateApiCache(API_URL);
      if (res.data?.system_settings) {
        showMessage(res.data.message || 'System settings updated', 'success');
      } else {
        showMessage('System settings updated', 'success');
      }
    } catch (error) {
      showMessage(error.response?.data?.message || 'Failed to update system settings.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container settings-layout-container">
      <div className="page-header-row" style={{ marginBottom: '10px' }}>
        <h2 className="page-title">
          <i className="fas fa-cogs"></i> Settings
        </h2>
      </div>

      <div className="settings-wrapper">
        <div className="settings-tabs" role="tablist" aria-label="Settings Sections">
          <button type="button" role="tab" aria-selected={activeTab === 'account'} className={`settings-tab ${activeTab === 'account' ? 'active' : ''}`} onClick={() => setActiveTab('account')}>
            <i className="fas fa-user-circle"></i> Profile
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'security'} className={`settings-tab ${activeTab === 'security' ? 'active' : ''}`} onClick={() => setActiveTab('security')}>
            <i className="fas fa-lock"></i> Change Password
          </button>
          {isAdmin && (
            <button type="button" role="tab" aria-selected={activeTab === 'system'} className={`settings-tab ${activeTab === 'system' ? 'active' : ''}`} onClick={() => setActiveTab('system')}>
              <i className="fas fa-sliders-h"></i> System
            </button>
          )}
        </div>

        <div className="settings-content">
          {message && (
            <div className={`alert-message ${messageType}`}>
              {messageType === 'success' ? <i className="fas fa-check-circle"></i> : <i className="fas fa-exclamation-circle"></i>}
              <span>{message}</span>
            </div>
          )}

          {isAdmin && activeTab === 'system' && (
            <div className="settings-panel fade-in">
              <div className="panel-header">
                <h3>Purpose of System Settings</h3>
                <p>Configure system-wide rules, thresholds, security, global defaults, and feature toggles.</p>
              </div>

              <form onSubmit={handleSystemSettingsSave}>
                <div className="admin-settings-section">
                  <h4>1. Asset & Life Span Settings</h4>
                  <div className="form-row-split">
                    <div className="form-group">
                      <label>Default Useful Life (Years)</label>
                      <input className="form-control" type="number" min="1" value={systemSettings.default_useful_life_years} onChange={(e) => setSystemSettings({ ...systemSettings, default_useful_life_years: Number(e.target.value) })} />
                    </div>
                    <div className="form-group">
                      <label>Aging Threshold (%)</label>
                      <input className="form-control" type="number" min="1" max="100" value={systemSettings.aging_threshold_percent} onChange={(e) => setSystemSettings({ ...systemSettings, aging_threshold_percent: Number(e.target.value) })} />
                    </div>
                  </div>
                  <div className="form-row-split">
                    <div className="form-group">
                      <label>Critical Risk Threshold (%)</label>
                      <input className="form-control" type="number" min="1" max="100" value={systemSettings.critical_risk_threshold_percent} onChange={(e) => setSystemSettings({ ...systemSettings, critical_risk_threshold_percent: Number(e.target.value) })} />
                    </div>
                    <div className="form-group">
                      <label>Enable Predictive Alerts</label>
                      <select className="form-control" value={systemSettings.enable_predictive_alerts ? '1' : '0'} onChange={(e) => setSystemSettings({ ...systemSettings, enable_predictive_alerts: e.target.value === '1' })}>
                        <option value="1">Yes</option>
                        <option value="0">No</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="admin-settings-section">
                  <h4>2. Physical Count Settings</h4>
                  <div className="form-row-split">
                    <div className="form-group">
                      <label>Default Frequency</label>
                      <select className="form-control" value={systemSettings.physical_count_frequency} onChange={(e) => setSystemSettings({ ...systemSettings, physical_count_frequency: e.target.value })}>
                        <option value="Annual">Annual</option>
                        <option value="Semi-Annual">Semi-Annual</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Allow Multiple Scans</label>
                      <select className="form-control" value={systemSettings.allow_multiple_scans ? '1' : '0'} onChange={(e) => setSystemSettings({ ...systemSettings, allow_multiple_scans: e.target.value === '1' })}>
                        <option value="1">Yes</option>
                        <option value="0">No</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-row-split">
                    <div className="form-group">
                      <label>Auto-close Session After Days</label>
                      <input className="form-control" type="number" min="1" value={systemSettings.auto_close_session_days} onChange={(e) => setSystemSettings({ ...systemSettings, auto_close_session_days: Number(e.target.value) })} />
                    </div>
                    <div className="form-group">
                      <label>Allow Re-open Completed Session</label>
                      <select className="form-control" value={systemSettings.allow_reopen_completed_session ? '1' : '0'} onChange={(e) => setSystemSettings({ ...systemSettings, allow_reopen_completed_session: e.target.value === '1' })}>
                        <option value="1">Yes</option>
                        <option value="0">No</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="admin-settings-section">
                  <h4>3. Notification Settings</h4>
                  <div className="form-row-split">
                    <div className="form-group">
                      <label>Email Notifications</label>
                      <select className="form-control" value={systemSettings.enable_email_notifications ? '1' : '0'} onChange={(e) => setSystemSettings({ ...systemSettings, enable_email_notifications: e.target.value === '1' })}>
                        <option value="1">Yes</option>
                        <option value="0">No</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>In-app Notifications</label>
                      <select className="form-control" value={systemSettings.enable_in_app_notifications ? '1' : '0'} onChange={(e) => setSystemSettings({ ...systemSettings, enable_in_app_notifications: e.target.value === '1' })}>
                        <option value="1">Yes</option>
                        <option value="0">No</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-row-split">
                    <div className="form-group">
                      <label>Notify: Asset Becomes Critical</label>
                      <select className="form-control" value={systemSettings.notify_asset_critical ? '1' : '0'} onChange={(e) => setSystemSettings({ ...systemSettings, notify_asset_critical: e.target.value === '1' })}>
                        <option value="1">Yes</option>
                        <option value="0">No</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Notify: Issuance Submitted</label>
                      <select className="form-control" value={systemSettings.notify_issuance_submitted ? '1' : '0'} onChange={(e) => setSystemSettings({ ...systemSettings, notify_issuance_submitted: e.target.value === '1' })}>
                        <option value="1">Yes</option>
                        <option value="0">No</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-group" style={{ maxWidth: '50%' }}>
                    <label>Notify: Physical Count Session Completed</label>
                    <select className="form-control" value={systemSettings.notify_count_session_completed ? '1' : '0'} onChange={(e) => setSystemSettings({ ...systemSettings, notify_count_session_completed: e.target.value === '1' })}>
                      <option value="1">Yes</option>
                      <option value="0">No</option>
                    </select>
                  </div>
                </div>

                <div className="admin-settings-section">
                  <h4>4. Security Settings</h4>
                  <div className="form-row-split">
                    <div className="form-group">
                      <label>Minimum Password Length</label>
                      <input className="form-control" type="number" min="6" value={systemSettings.minimum_password_length} onChange={(e) => setSystemSettings({ ...systemSettings, minimum_password_length: Number(e.target.value) })} />
                    </div>
                    <div className="form-group">
                      <label>Force Password Change (Days)</label>
                      <input className="form-control" type="number" min="0" value={systemSettings.force_password_change_days} onChange={(e) => setSystemSettings({ ...systemSettings, force_password_change_days: Number(e.target.value) })} />
                    </div>
                  </div>
                  <div className="form-row-split">
                    <div className="form-group">
                      <label>Maximum Login Attempts</label>
                      <input className="form-control" type="number" min="1" value={systemSettings.maximum_login_attempts} onChange={(e) => setSystemSettings({ ...systemSettings, maximum_login_attempts: Number(e.target.value) })} />
                    </div>
                    <div className="form-group">
                      <label>Session Timeout (Minutes)</label>
                      <input className="form-control" type="number" min="5" value={systemSettings.session_timeout_minutes} onChange={(e) => setSystemSettings({ ...systemSettings, session_timeout_minutes: Number(e.target.value) })} />
                    </div>
                  </div>
                  <div className="form-group" style={{ maxWidth: '50%' }}>
                    <label>Enable 2FA</label>
                    <select className="form-control" value={systemSettings.enable_2fa ? '1' : '0'} onChange={(e) => setSystemSettings({ ...systemSettings, enable_2fa: e.target.value === '1' })}>
                      <option value="1">Yes</option>
                      <option value="0">No</option>
                    </select>
                  </div>
                </div>

                <div className="admin-settings-section">
                  <h4>5. System Information</h4>
                  <div className="form-row-split">
                    <div className="form-group">
                      <label>System Name</label>
                      <input className="form-control" value={systemSettings.system_name} onChange={(e) => setSystemSettings({ ...systemSettings, system_name: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label>Campus Name</label>
                      <input className="form-control" value={systemSettings.campus_name} onChange={(e) => setSystemSettings({ ...systemSettings, campus_name: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-row-split">
                    <div className="form-group">
                      <label>Contact Email</label>
                      <input type="email" className="form-control" value={systemSettings.contact_email} onChange={(e) => setSystemSettings({ ...systemSettings, contact_email: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label>Version Number</label>
                      <input className="form-control" value={systemSettings.version_number} onChange={(e) => setSystemSettings({ ...systemSettings, version_number: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-group" style={{ maxWidth: '50%' }}>
                    <label>Logo URL</label>
                    <input className="form-control" value={systemSettings.logo_url} onChange={(e) => setSystemSettings({ ...systemSettings, logo_url: e.target.value })} />
                  </div>
                </div>

                <div className="form-footer-plain">
                  <button type="submit" className="btn btn-blue" disabled={loading}>
                    {loading ? <><i className="fas fa-spinner fa-spin"></i> Saving...</> : <>Save System Settings</>}
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'account' && (
            <div className="settings-panel fade-in">
              <div className="panel-header">
                <h3>Profile Information</h3>
                <p>Update your profile picture and view your account details.</p>
              </div>

              <form onSubmit={handleProfileUpdate}>
                <div className="profile-picture-section">
                  <div className="profile-pic-wrapper">
                    {previewUrl ? (
                      <img src={previewUrl} alt="Profile" className="profile-pic-large" />
                    ) : (
                      <div className="profile-pic-placeholder"><i className="fas fa-user"></i></div>
                    )}
                    <label htmlFor="profile-pic-input" className="pic-upload-overlay">
                      <i className="fas fa-camera"></i>
                      <span>Change Photo</span>
                    </label>
                    <input id="profile-pic-input" type="file" accept="image/*" onChange={handleProfilePictureChange} style={{ display: 'none' }} />
                  </div>
                  <p className="pic-hint">JPG, PNG, or GIF. Max 2MB.</p>
                  {profilePicture && (
                    <div className="pic-save-section">
                      <button type="submit" className="btn btn-blue btn-save-picture" disabled={loading}>
                        {loading ? <><i className="fas fa-spinner fa-spin"></i> Saving...</> : <>Save Profile Picture</>}
                      </button>
                    </div>
                  )}
                </div>

                <div className="info-section">
                  <h4>Personal Information</h4>
                  <div className="form-row-split">
                    <div className="form-group"><label>First Name</label><input type="text" className="form-control" value={userData.first_name} disabled /></div>
                    <div className="form-group"><label>Middle Name</label><input type="text" className="form-control" value={userData.middle_name || ''} disabled /></div>
                  </div>
                  <div className="form-row-split">
                    <div className="form-group"><label>Last Name</label><input type="text" className="form-control" value={userData.last_name} disabled /></div>
                    <div className="form-group"><label>Username</label><input type="text" className="form-control" value={userData.username} disabled /></div>
                  </div>
                  <div className="form-row-split">
                    <div className="form-group"><label>Position</label><input type="text" className="form-control" value={userData.position || 'N/A'} disabled /></div>
                    <div className="form-group"><label>Designated Role</label><input type="text" className="form-control" value={userData.user_type || ''} disabled /></div>
                  </div>
                  <div className="form-row-split">
                    <div className="form-group"><label>Contact Number</label><input type="text" className="form-control" value={userData.contact_number || 'N/A'} disabled /></div>
                    <div className="form-group"><label>Email</label><input type="text" className="form-control" value={userData.email || 'N/A'} disabled /></div>
                  </div>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="settings-panel fade-in">
              <div className="panel-header">
                <h3>Change Password</h3>
                <p>Update your password to keep your account secure.</p>
              </div>
              <form onSubmit={handlePasswordChange}>
                <div className="form-group" style={{ maxWidth: '50%' }}>
                  <label>Current Password</label>
                  <input type="password" className="form-control" value={passwordForm.current_password} onChange={(e) => setPasswordForm({ ...passwordForm, current_password: e.target.value })} required />
                </div>
                <div className="form-group" style={{ maxWidth: '50%' }}>
                  <label>New Password</label>
                  <input type="password" className="form-control" value={passwordForm.new_password} onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })} required />
                </div>
                <div className="form-group" style={{ maxWidth: '50%' }}>
                  <label>Confirm Password</label>
                  <input type="password" className="form-control" value={passwordForm.confirm_password} onChange={(e) => setPasswordForm({ ...passwordForm, confirm_password: e.target.value })} required />
                </div>
                <div className="form-footer-plain">
                  <button type="submit" className="btn btn-blue" disabled={loading}>
                    {loading ? <><i className="fas fa-spinner fa-spin"></i> Updating...</> : <>Update Password</>}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Settings;
