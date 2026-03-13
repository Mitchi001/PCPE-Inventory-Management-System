import { useState, useEffect } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';

const ProfileModal = ({ isOpen, onClose, userInfo, onProfileUpdate }) => {
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    username: '',
    user_type: ''
  });
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: ''
  });
  const [profilePicture, setProfilePicture] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('/default-avatar.png');
  const [activeTab, setActiveTab] = useState('profile');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');

  const API_URL = LARAVEL_API_URLS.settings;

  useEffect(() => {
    if (userInfo) {
      setFormData({
        first_name: userInfo.first_name || '',
        last_name: userInfo.last_name || '',
        username: userInfo.username || '',
        user_type: userInfo.user_type || ''
      });
      if (userInfo.profile_picture) {
        setPreviewUrl(userInfo.profile_picture);
      }
    }
  }, [userInfo, isOpen]);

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
    setLoading(true);
    setMessage('');

    try {
      const data = new FormData();
      data.append('action', 'update_profile');
      data.append('first_name', formData.first_name);
      data.append('last_name', formData.last_name);
      data.append('username', formData.username);
      if (profilePicture) {
        data.append('profile_picture', profilePicture);
      }

      const response = await axios.post(API_URL, data, {
        headers: { 'Content-Type': 'multipart/form-data' },
        withCredentials: true
      });

      setMessageType('success');
      setMessage(response.data.message || 'Profile updated successfully!');
      
      // Call parent callback to update user info with new profile picture
      if (onProfileUpdate) {
        onProfileUpdate({
          ...formData,
          profile_picture: response.data.profile_picture || previewUrl
        });
      }

      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (error) {
      setMessageType('error');
      setMessage(error.response?.data?.message || 'Error updating profile');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setMessageType('error');
      setMessage('Passwords do not match!');
      setLoading(false);
      return;
    }

    if (passwordForm.new_password.length < 6) {
      setMessageType('error');
      setMessage('Password must be at least 6 characters long!');
      setLoading(false);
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
        onClose();
      }, 1500);
    } catch (error) {
      setMessageType('error');
      setMessage(error.response?.data?.message || 'Error changing password');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="profile-modal-overlay" onClick={onClose}>
      <div className="profile-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="profile-modal-header">
          <h2>My Profile</h2>
          <button className="close-btn" onClick={onClose}>&times;</button>
        </div>

        <div className="profile-tabs">
          <button
            className={`tab-btn ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            <i className="fas fa-user"></i> Profile
          </button>
          <button
            className={`tab-btn ${activeTab === 'password' ? 'active' : ''}`}
            onClick={() => setActiveTab('password')}
          >
            <i className="fas fa-key"></i> Change Password
          </button>
        </div>

        {message && (
          <div className={`message ${messageType}`}>
            {messageType === 'success' ? <i className="fas fa-check-circle"></i> : <i className="fas fa-exclamation-circle"></i>}
            {message}
          </div>
        )}

        {activeTab === 'profile' && (
          <form onSubmit={handleProfileSubmit} className="profile-form">
            <div className="profile-picture-section">
              <div className="profile-pic-container">
                <img src={previewUrl} alt="Profile" className="profile-pic" />
                <label htmlFor="profile-pic-input" className="pic-upload-btn">
                  <i className="fas fa-camera"></i> Change Picture
                </label>
                <input
                  id="profile-pic-input"
                  type="file"
                  accept="image/*"
                  onChange={handleProfilePictureChange}
                  style={{ display: 'none' }}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="first_name">First Name</label>
              <input
                type="text"
                id="first_name"
                value={formData.first_name}
                onChange={(e) =>
                  setFormData({ ...formData, first_name: e.target.value })
                }
                placeholder="Enter first name"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="last_name">Last Name</label>
              <input
                type="text"
                id="last_name"
                value={formData.last_name}
                onChange={(e) =>
                  setFormData({ ...formData, last_name: e.target.value })
                }
                placeholder="Enter last name"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="username">Username</label>
              <input
                type="text"
                id="username"
                value={formData.username}
                onChange={(e) =>
                  setFormData({ ...formData, username: e.target.value })
                }
                placeholder="Enter username"
                required
              />
            </div>

            {formData.user_type && (
              <div className="form-group">
                <label htmlFor="user_type">Designated Role</label>
                <input
                  type="text"
                  id="user_type"
                  value={formData.user_type}
                  disabled
                  className="disabled-input"
                />
              </div>
            )}

            <button type="submit" className="btn-submit" disabled={loading}>
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        )}

        {activeTab === 'password' && (
          <form onSubmit={handlePasswordSubmit} className="profile-form">
            <div className="form-group">
              <label htmlFor="current_password">Current Password</label>
              <input
                type="password"
                id="current_password"
                value={passwordForm.current_password}
                onChange={(e) =>
                  setPasswordForm({
                    ...passwordForm,
                    current_password: e.target.value
                  })
                }
                placeholder="Enter current password"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="new_password">New Password</label>
              <input
                type="password"
                id="new_password"
                value={passwordForm.new_password}
                onChange={(e) =>
                  setPasswordForm({
                    ...passwordForm,
                    new_password: e.target.value
                  })
                }
                placeholder="Enter new password"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="confirm_password">Confirm Password</label>
              <input
                type="password"
                id="confirm_password"
                value={passwordForm.confirm_password}
                onChange={(e) =>
                  setPasswordForm({
                    ...passwordForm,
                    confirm_password: e.target.value
                  })
                }
                placeholder="Confirm new password"
                required
              />
            </div>

            <button type="submit" className="btn-submit" disabled={loading}>
              {loading ? 'Updating...' : 'Change Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ProfileModal;
