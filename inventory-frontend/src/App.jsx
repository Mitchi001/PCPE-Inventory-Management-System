import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import Dashboard from './Dashboard';
import Issuance from './Issuance';
import Assets from './/Assets';
import DataManagement from './DataManagement';
import Settings from './Settings';
import EndUsers from './EndUsers';
import EndUserDashboard from './EndUserDashboard';
import Admin from './Admin';
import Reports from './Reports';
import AuditLogs from './AuditLogs';
import Messages from './Messages';
import Alerts from './Alerts';
import Maintenance from './Maintenance';
import PropertyTags from './PropertyTags';
import Login from './Login';
import { LARAVEL_API_URLS, getCachedApi, prefetchApi } from './api';
import './App.css';

const KEEP_MOUNTED_PAGES = new Set([
  'dashboard',
  'issuance',
  'assets',
  'endusers',
  'datamanagement',
  'admin',
  'reports',
  'auditlogs',
  'settings',
  'propertytags'
]);

const safeDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
};

const formatNotificationDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-CA');
};

const getEndUserRequestType = (maintenanceType = '') => {
  const normalized = String(maintenanceType || '').trim().toLowerCase();
  if (normalized.includes('transfer')) return 'Transfer';
  if (normalized.includes('return')) return 'Return';
  return 'Repair';
};

const getEndUserRequestStatus = (status = '') => {
  const normalized = String(status || '').trim().toLowerCase();
  if (['scheduled', 'ongoing', 'resolved', 'declined'].includes(normalized)) return normalized;
  return 'requested';
};

const getNotificationSeenStorageKey = (userId) => `seenNotifications:${userId}`;

function App() {
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [visitedPages, setVisitedPages] = useState(() => new Set(['dashboard']));
  const endUserDashboardRef = useRef(null);
  const notificationWrapRef = useRef(null);
  const [userInfo, setUserInfo] = useState({
    first_name: 'User',
    last_name: '',
    username: '',
    user_type: '',
    profile_picture: null
  });
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationItems, setNotificationItems] = useState([]);
  const [seenNotificationIds, setSeenNotificationIds] = useState([]);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);

  const API_URL = LARAVEL_API_URLS.settings;
  const AUTH_API_URL = LARAVEL_API_URLS.auth;
  const isAdmin = userInfo.user_type === 'Admin';
  const isPropertyCustodian = userInfo.user_type === 'Property Custodian';
  const canManageDataManagement = isAdmin || isPropertyCustodian;
  const fullName = `${userInfo.first_name || ''} ${userInfo.last_name || ''}`.trim() || userInfo.username || 'User';
  const roleLabel = userInfo.user_type || 'User';
  const notificationStorageKey = userInfo?.user_id ? getNotificationSeenStorageKey(userInfo.user_id) : '';
  const unreadNotificationCount = notificationItems.filter((item) => !seenNotificationIds.includes(item.id)).length;

  useEffect(() => {
    if (!notificationOpen) return undefined;

    const handlePointerDown = (event) => {
      if (notificationWrapRef.current && !notificationWrapRef.current.contains(event.target)) {
        setNotificationOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setNotificationOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [notificationOpen]);

  useEffect(() => {
    if (!authenticated || !notificationStorageKey) {
      setSeenNotificationIds([]);
      return;
    }

    try {
      const storedIds = JSON.parse(localStorage.getItem(notificationStorageKey) || '[]');
      setSeenNotificationIds(Array.isArray(storedIds) ? storedIds : []);
    } catch (error) {
      setSeenNotificationIds([]);
    }
  }, [authenticated, notificationStorageKey]);

  // Check if user is already logged in on app load
  useEffect(() => {
    const checkAuthStatus = async () => {
      try {
        const response = await axios.get(AUTH_API_URL, {
          withCredentials: true
        });
        if (response.data.authenticated) {
          setAuthenticated(true);
          setUserInfo(prev => ({
            ...prev,
            ...response.data.user,
            profile_picture: response.data.user.profile_picture
          }));
        } else {
          setAuthenticated(false);
          localStorage.removeItem('userData');
        }
      } catch (error) {
        console.error('Auth check error:', error);
        setAuthenticated(false);
        localStorage.removeItem('userData');
      } finally {
        setLoading(false);
      }
    };

    checkAuthStatus();
  }, []);

  // Fetch user profile information when authenticated
  useEffect(() => {
    if (!authenticated) return;

    const fetchUserData = () => {
      axios.get(API_URL, {
        withCredentials: true
      })
        .then(res => {
          if (res.data) {
            setUserInfo(prev => ({
              ...prev,
              ...res.data,
              profile_picture: res.data.profile_picture
            }));
          }
        })
        .catch(err => {
          if (err?.response?.status === 401) {
            setAuthenticated(false);
            setUserInfo({
              first_name: 'User',
              last_name: '',
              username: '',
              user_type: '',
              profile_picture: null
            });
            localStorage.removeItem('authToken');
            localStorage.removeItem('userData');
          }
          console.error('Error fetching profile:', err);
        });
    };

    // Initial fetch
    fetchUserData();

    // Listen for profile picture updates from Settings component
    const handleStorageChange = (e) => {
      if (e.key === 'profilePictureUpdated') {
        fetchUserData();
        localStorage.removeItem('profilePictureUpdated');
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [authenticated]);

  useEffect(() => {
    if (!authenticated) return;
    if ((!canManageDataManagement && currentPage === 'datamanagement') || (!isAdmin && (currentPage === 'admin' || currentPage === 'auditlogs'))) {
      setCurrentPage('dashboard');
    }
  }, [authenticated, canManageDataManagement, currentPage, isAdmin]);

  useEffect(() => {
    if (!authenticated) {
      return;
    }

    if (!KEEP_MOUNTED_PAGES.has(currentPage)) {
      return;
    }

    setVisitedPages((prev) => {
      if (prev.has(currentPage)) {
        return prev;
      }

      const next = new Set(prev);
      next.add(currentPage);
      return next;
    });
  }, [authenticated, currentPage]);

  useEffect(() => {
    if (!authenticated) {
      return undefined;
    }

    const requests = [
      [LARAVEL_API_URLS.settings, { withCredentials: true }],
      [LARAVEL_API_URLS.assets, { withCredentials: true }],
      [LARAVEL_API_URLS.issuance, { withCredentials: true }],
      [LARAVEL_API_URLS.reports, { withCredentials: true, params: { mode: 'summary' } }],
      [LARAVEL_API_URLS.messages, { withCredentials: true }],
      [LARAVEL_API_URLS.alerts, { withCredentials: true, params: { auto_run: 1 } }],
      [LARAVEL_API_URLS.alerts, { withCredentials: true, params: { action: 'maintenance_logs', limit: 200 } }],
    ];

    if (canManageDataManagement) {
      [
        'department',
        'office',
        'category',
        'supplier',
        'technician',
        'user',
      ].forEach((type) => {
        requests.push([LARAVEL_API_URLS.dataManagement, { withCredentials: true, params: { type } }]);
      });
    }

    if (isAdmin) {
      requests.push(
        [LARAVEL_API_URLS.users, { withCredentials: true }],
        [LARAVEL_API_URLS.endUsers, { withCredentials: true }],
      );
    } else {
      requests.push([LARAVEL_API_URLS.dashboard, { withCredentials: true }]);
    }

    const timer = window.setTimeout(() => {
      requests.forEach(([url, config]) => {
        prefetchApi(url, config);
      });
    }, 150);

    return () => window.clearTimeout(timer);
  }, [authenticated, canManageDataManagement, isAdmin]);

  useEffect(() => {
    if (!authenticated) {
      setNotificationItems([]);
      setUnreadMessageCount(0);
      return undefined;
    }

    let isMounted = true;

    const fetchNotifications = async () => {
      setNotificationLoading(true);
      try {
        if (userInfo.user_type === 'End User') {
          const currentUserId = Number(userInfo?.user_id || 0);
          const [alertsResponse, messagesResponse, issuanceResponse] = await Promise.all([
            getCachedApi(LARAVEL_API_URLS.alerts, {
              withCredentials: true,
              params: { action: 'maintenance_logs', limit: 200 }
            }),
            getCachedApi(LARAVEL_API_URLS.messages, { withCredentials: true }),
            getCachedApi(LARAVEL_API_URLS.issuance, { withCredentials: true })
          ]);

          const maintenanceLogs = Array.isArray(alertsResponse.data?.maintenance_logs) ? alertsResponse.data.maintenance_logs : [];
          const messageContacts = Array.isArray(messagesResponse.data?.users) ? messagesResponse.data.users : [];
          const issuedAssets = Array.isArray(issuanceResponse.data) ? issuanceResponse.data : [];
          const unreadMessagesTotal = messageContacts.reduce((sum, contact) => sum + Number(contact.unread_count || 0), 0);

          const requestNotifications = maintenanceLogs
            .filter((log) => Number(log.requested_by_user_id || 0) === currentUserId)
            .map((log) => {
              const requestType = getEndUserRequestType(log.maintenance_type);
              const status = getEndUserRequestStatus(log.maintenance_status);
              const assetLabel = log.asset_name || `Asset #${log.asset_id}`;
              const title = `${requestType} Request ${status === 'declined' ? 'Declined' : status === 'resolved' ? 'Approved' : 'Received'}`;
              const bodyByStatus = {
                requested: `Your ${requestType.toLowerCase()} request for ${assetLabel} has been submitted and is pending review.`,
                scheduled: `${assetLabel} has been scheduled for staff review.`,
                ongoing: `${assetLabel} is currently being processed by the Property Custodian.`,
                resolved: `${assetLabel} request has been approved or completed.`,
                declined: `${assetLabel} request was declined.`
              };

              return {
                id: `request-${log.maintenance_log_id}`,
                title,
                body: bodyByStatus[status] || `${assetLabel} has a new update.`,
                date: log.created_at || log.maintenance_date,
                tone: status === 'declined' ? 'danger' : status === 'resolved' || status === 'ongoing' ? 'info' : 'warning'
              };
            });

          const messageNotifications = messageContacts
            .filter((contact) => Number(contact.unread_count || 0) > 0)
            .map((contact) => ({
              id: `message-${contact.user_id}`,
              title: 'Unread Message',
              body: `${contact.unread_count} unread message(s) from ${(contact.full_name || '').trim() || 'a contact'}.`,
              date: contact.last_message_at || '',
              tone: 'info'
            }));

          const assignmentNotifications = issuedAssets
            .filter((asset) => Number(asset.status_id || 0) === 2)
            .slice(0, 5)
            .map((asset) => ({
              id: `asset-${asset.issuance_id || asset.asset_id}`,
              title: 'Asset Assigned to You',
              body: `${asset.asset_name || 'Asset'} (${asset.property_number || '-'}) is under your accountability${asset.accountability_reference_number ? ` via ${asset.accountability_reference_number}` : ''}.`,
              date: asset.date_issued,
              tone: 'success'
            }));

          const nextItems = [...requestNotifications, ...messageNotifications, ...assignmentNotifications]
            .sort((left, right) => String(safeDate(right.date)).localeCompare(String(safeDate(left.date))))
            .slice(0, 5);

          if (isMounted) {
            setUnreadMessageCount(unreadMessagesTotal);
            setNotificationItems(nextItems);
          }
          return;
        }

        const [alertsResponse, maintenanceResponse, messagesResponse] = await Promise.all([
          getCachedApi(LARAVEL_API_URLS.alerts, {
            withCredentials: true,
            params: { auto_run: 1 }
          }),
          getCachedApi(LARAVEL_API_URLS.alerts, {
            withCredentials: true,
            params: { action: 'maintenance_logs', limit: 200 }
          }),
          getCachedApi(LARAVEL_API_URLS.messages, { withCredentials: true })
        ]);

        const riskAssets = Array.isArray(alertsResponse.data?.risk_assets) ? alertsResponse.data.risk_assets : [];
        const maintenanceLogs = Array.isArray(maintenanceResponse.data?.maintenance_logs) ? maintenanceResponse.data.maintenance_logs : [];
        const messageContacts = Array.isArray(messagesResponse.data?.users) ? messagesResponse.data.users : [];
        const unreadMessagesTotal = messageContacts.reduce((sum, contact) => sum + Number(contact.unread_count || 0), 0);

        const unreadMessageItems = messageContacts
          .filter((contact) => Number(contact.unread_count || 0) > 0)
          .map((contact) => ({
            id: `staff-message-${contact.user_id}`,
            title: 'Unread Message',
            body: `${contact.unread_count} unread message(s) from ${(contact.full_name || '').trim() || 'a contact'}.`,
            date: contact.last_message_at || '',
            tone: 'info'
          }));

        const pendingRequestItems = maintenanceLogs
          .filter((log) => ['requested', 'scheduled', 'ongoing'].includes(String(log.maintenance_status || '').trim().toLowerCase()))
          .slice(0, 5)
          .map((log) => ({
            id: `staff-request-${log.maintenance_log_id}`,
            title: `${getEndUserRequestType(log.maintenance_type)} Request Update`,
            body: `${log.asset_name || `Asset #${log.asset_id}`} currently has a ${String(log.maintenance_status || 'pending').toLowerCase()} maintenance request.`,
            date: log.created_at || log.maintenance_date,
            tone: 'warning'
          }));

        const criticalAssetItems = riskAssets
          .slice(0, 5)
          .map((asset) => ({
            id: `risk-${asset.asset_id}`,
            title: 'Asset Needs Attention',
            body: `${asset.asset_name || 'Asset'} (${asset.property_number || '-'}) is flagged as ${String(asset.risk_level || 'at risk').replace(/_/g, ' ')}.`,
            date: asset.last_maintenance_date || asset.acquisition_date || '',
            tone: asset.risk_level === 'critical_condition' || Number(asset.life_percent || 0) >= 100 ? 'danger' : 'info'
          }));

        const nextItems = [...unreadMessageItems, ...pendingRequestItems, ...criticalAssetItems]
          .sort((left, right) => String(safeDate(right.date)).localeCompare(String(safeDate(left.date))))
          .slice(0, 5);

        if (isMounted) {
          setUnreadMessageCount(unreadMessagesTotal);
          setNotificationItems(nextItems);
        }
      } catch (error) {
        if (isMounted) {
          setUnreadMessageCount(0);
          setNotificationItems([]);
        }
      } finally {
        if (isMounted) {
          setNotificationLoading(false);
        }
      }
    };

    fetchNotifications();

    return () => {
      isMounted = false;
    };
  }, [authenticated, userInfo?.user_id, userInfo?.user_type]);

  const markNotificationsSeen = (ids = []) => {
    if (!notificationStorageKey || ids.length === 0) return;
    const nextSeenIds = Array.from(new Set([...seenNotificationIds, ...ids]));
    if (nextSeenIds.length === seenNotificationIds.length) return;
    setSeenNotificationIds(nextSeenIds);
    localStorage.setItem(notificationStorageKey, JSON.stringify(nextSeenIds));
  };

  const openNotificationTarget = (notificationId, markAsSeen = false) => {
    if (markAsSeen && notificationId) {
      markNotificationsSeen([notificationId]);
    }
    setNotificationOpen(false);
    if (userInfo.user_type === 'End User') {
      endUserDashboardRef.current?.openRequestsTab();
      return;
    }
    setCurrentPage('alerts');
  };

  const toggleNotifications = () => {
    setNotificationOpen((prev) => !prev);
  };

  const handleLoginSuccess = (userData) => {
    setUserInfo(prev => ({
      ...prev,
      ...userData,
      profile_picture: userData.profile_picture
    }));
    setAuthenticated(true);
    setVisitedPages(new Set(['dashboard']));
    setCurrentPage('dashboard');
  };

  // Handle profile updates from Settings, EndUserDashboard, and ProfileModal components
  const handleProfileUpdate = (updatedUserInfo) => {
    if (updatedUserInfo) {
      setUserInfo(prev => ({
        ...prev,
        ...(updatedUserInfo.first_name !== undefined ? { first_name: updatedUserInfo.first_name } : {}),
        ...(updatedUserInfo.last_name !== undefined ? { last_name: updatedUserInfo.last_name } : {}),
        ...(updatedUserInfo.username !== undefined ? { username: updatedUserInfo.username } : {}),
        ...(updatedUserInfo.user_type !== undefined ? { user_type: updatedUserInfo.user_type } : {}),
        ...(updatedUserInfo.profile_picture !== undefined ? { profile_picture: updatedUserInfo.profile_picture } : {}),
        profile_picture: updatedUserInfo.profile_picture || prev.profile_picture
      }));
    }
  };

  const handleLogout = () => {
    // Call logout API
    axios.post(AUTH_API_URL, { action: 'logout' }, {
      withCredentials: true
    }).catch(err => console.error('Logout error:', err));
    
    setAuthenticated(false);
    setUserInfo({
      first_name: 'User',
      last_name: '',
      username: '',
      user_type: '',
      profile_picture: null
    });
    localStorage.removeItem('authToken');
    localStorage.removeItem('userData');
    setVisitedPages(new Set(['dashboard']));
    setCurrentPage('dashboard');
  };

  // Show loading state
  if (loading) {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        background: 'linear-gradient(135deg, #4b3291 0%, #2c1b66 100%)'
      }}>
        <div style={{ textAlign: 'center', color: 'white' }}>
          <div style={{ fontSize: '48px', marginBottom: '20px' }}>
            <i className="fas fa-spinner fa-spin"></i>
          </div>
          <p style={{ fontSize: '18px' }}>Loading...</p>
        </div>
      </div>
    );
  }

  // Show login page if not authenticated
  if (!authenticated) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  // Show End User Dashboard for faculty/end users (user_type_id = 3)
  if (userInfo.user_type === 'End User') {
    return (
      <div className="app-wrapper">
        {/* TOP HEADER */}
        <header className="top-header end-user-header">
          <div className="header-spacer"></div>
          <div className="branding-section">
            <img src="/logo.png" alt="BISU Logo" className="bisu-logo" />
            <div className="school-name">
              <h1>BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS</h1>
              <p>Physical Count of Property & Equipment Inventory Management System</p>
            </div>
          </div>
          <div className="header-user-controls">
            <div className="user-profile-actions">
              <div className="notification-popover-wrap" ref={notificationWrapRef}>
                <button
                  type="button"
                  className={`header-icon-button ${notificationOpen ? 'active' : ''}`}
                  title="Notifications"
                  aria-label="Open notifications"
                  aria-expanded={notificationOpen}
                  onClick={toggleNotifications}
                >
                  <i className="fas fa-bell"></i>
                  {unreadNotificationCount > 0 && <span className="header-icon-badge">{Math.min(unreadNotificationCount, 9)}</span>}
                </button>
                {notificationOpen && (
                  <div className="notification-popover" role="dialog" aria-label="Notifications">
                    <div className="notification-popover-header">
                      <h3>Notifications</h3>
                    </div>
                    <div className="notification-popover-list">
                      {notificationLoading ? (
                        <div className="notification-popover-empty">Loading notifications...</div>
                      ) : notificationItems.length > 0 ? (
                        notificationItems.map((item) => (
                          (() => {
                            const isUnread = !seenNotificationIds.includes(item.id);
                            return (
                          <button
                            key={item.id}
                            type="button"
                            className={`notification-popover-item ${isUnread ? 'unread' : ''}`}
                            onClick={() => openNotificationTarget(item.id, true)}
                          >
                            <span className={`notification-popover-icon ${item.tone}`}>
                              <i className={item.tone === 'warning' ? 'fas fa-clipboard-list' : item.tone === 'danger' ? 'fas fa-exclamation-triangle' : item.tone === 'success' ? 'fas fa-box-open' : 'fas fa-comment-alt'}></i>
                            </span>
                            <span className="notification-popover-copy">
                              <strong>
                                {item.title}
                                {isUnread && <span className="notification-item-unread-dot"></span>}
                              </strong>
                              <span>{item.body}</span>
                              <small>{formatNotificationDate(item.date)}</small>
                            </span>
                          </button>
                            );
                          })()
                        ))
                      ) : (
                        <div className="notification-popover-empty">No notifications yet.</div>
                      )}
                    </div>
                    <button type="button" className="notification-popover-footer" onClick={() => openNotificationTarget()}>
                      View all notifications
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                className="header-icon-button"
                title="Messages"
                aria-label="Open messages"
                onClick={() => endUserDashboardRef.current?.openMessagesTab()}
              >
                <i className="fas fa-comments"></i>
                {unreadMessageCount > 0 && <span className="header-icon-badge">{Math.min(unreadMessageCount, 99)}</span>}
              </button>
            </div>
            <div className="user-profile">
              <div className="text-right">
                <span className="user-name">{userInfo.first_name} {userInfo.last_name}</span>
                <span className="user-role">{userInfo.user_type}</span>
              </div>
              <button 
                className="avatar-circle"
                title="User Profile"
                onClick={() => endUserDashboardRef.current?.openProfileTab()}
                style={{
                  backgroundImage: userInfo.profile_picture ? `url('${userInfo.profile_picture}')` : 'none',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center'
                }}
              >
                {!userInfo.profile_picture && <i className="fas fa-user"></i>}
              </button>
            </div>
          </div>
        </header>

        {/* END USER DASHBOARD */}
        <div className="main-layout">
          <EndUserDashboard ref={endUserDashboardRef} userInfo={userInfo} onLogout={handleLogout} onProfileUpdate={handleProfileUpdate} onUnreadMessagesChange={setUnreadMessageCount} />
        </div>
      </div>
    );
  }

  // Show Staff/Admin Dashboard (Property Custodian)
  return (
    <div className="app-wrapper">
      {/* TOP HEADER */}
      <header className="top-header end-user-header">
        <div className="header-spacer"></div>
        <div className="branding-section">
          <img src="/logo.png" alt="BISU Logo" className="bisu-logo" />
          <div className="school-name">
            <h1>BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS</h1>
            <p>Physical Count of Property & Equipment Inventory Management System</p>
          </div>
        </div>
        <div className="header-user-controls">
          <div className="user-profile-actions">
            <div className="notification-popover-wrap" ref={notificationWrapRef}>
              <button
                type="button"
                className={`header-icon-button ${notificationOpen ? 'active' : ''}`}
                title="Notifications"
                aria-label="Open notifications"
                aria-expanded={notificationOpen}
                onClick={toggleNotifications}
              >
                <i className="fas fa-bell"></i>
                {unreadNotificationCount > 0 && <span className="header-icon-badge">{Math.min(unreadNotificationCount, 9)}</span>}
              </button>
              {notificationOpen && (
                <div className="notification-popover" role="dialog" aria-label="Notifications">
                  <div className="notification-popover-header">
                    <h3>Notifications</h3>
                  </div>
                  <div className="notification-popover-list">
                    {notificationLoading ? (
                      <div className="notification-popover-empty">Loading notifications...</div>
                    ) : notificationItems.length > 0 ? (
                      notificationItems.map((item) => (
                        (() => {
                          const isUnread = !seenNotificationIds.includes(item.id);
                          return (
                        <button
                          key={item.id}
                          type="button"
                          className={`notification-popover-item ${isUnread ? 'unread' : ''}`}
                          onClick={() => openNotificationTarget(item.id, true)}
                        >
                          <span className={`notification-popover-icon ${item.tone}`}>
                            <i className={item.tone === 'warning' ? 'fas fa-clipboard-list' : item.tone === 'danger' ? 'fas fa-exclamation-triangle' : item.tone === 'success' ? 'fas fa-box-open' : 'fas fa-comment-alt'}></i>
                          </span>
                          <span className="notification-popover-copy">
                            <strong>
                              {item.title}
                              {isUnread && <span className="notification-item-unread-dot"></span>}
                            </strong>
                            <span>{item.body}</span>
                            <small>{formatNotificationDate(item.date)}</small>
                          </span>
                        </button>
                          );
                        })()
                      ))
                    ) : (
                      <div className="notification-popover-empty">No notifications yet.</div>
                    )}
                  </div>
                  <button type="button" className="notification-popover-footer" onClick={() => openNotificationTarget()}>
                    View all notifications
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="header-icon-button"
              title="Messages"
              aria-label="Open messages"
              onClick={() => setCurrentPage('messages')}
            >
              <i className="fas fa-comments"></i>
              {unreadMessageCount > 0 && <span className="header-icon-badge">{Math.min(unreadMessageCount, 99)}</span>}
            </button>
          </div>
          <div className="user-profile">
            <div className="text-right">
              <span className="user-name">{userInfo.first_name} {userInfo.last_name}</span>
              <span className="user-role">{userInfo.user_type}</span>
            </div>
            <button 
              className="avatar-circle"
              onClick={() => setCurrentPage('settings')}
              title="Click to view profile"
              style={{
                backgroundImage: userInfo.profile_picture ? `url('${userInfo.profile_picture}')` : 'none',
                backgroundSize: 'cover',
                backgroundPosition: 'center'
              }}
            >
              {!userInfo.profile_picture && <i className="fas fa-user"></i>}
            </button>
          </div>
        </div>
      </header>

      <div className="main-layout">
        {/* SIDEBAR */}
        <div className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <i className={`fas ${sidebarCollapsed ? 'fa-chevron-right' : 'fa-chevron-left'}`}></i>
          </button>

          {!sidebarCollapsed && (
            <div className="signed-in-card">
              <span className="signed-in-label">SIGNED IN AS</span>
              <h4>{fullName}</h4>
              <span className="signed-in-role">{roleLabel}</span>
            </div>
          )}

                    <ul className="nav-menu">
            <li><button className={currentPage === 'dashboard' ? 'active' : ''} onClick={() => setCurrentPage('dashboard')} title="Dashboard"><i className="fas fa-th-large"></i><span className="nav-text">Dashboard</span></button></li>
            {userInfo.user_type === 'Admin' ? (
              <>
                <li>
                  <button className={currentPage === 'reports' ? 'active' : ''} onClick={() => setCurrentPage('reports')} title="Reports">
                    <i className="fas fa-chart-line"></i> <span className="nav-text">Reports</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'auditlogs' ? 'active' : ''} onClick={() => setCurrentPage('auditlogs')} title="Audit Logs">
                    <i className="fas fa-clipboard-list"></i> <span className="nav-text">Audit Logs</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'alerts' ? 'active' : ''} onClick={() => setCurrentPage('alerts')} title="Near End-of-Life">
                    <i className="fas fa-exclamation-triangle"></i> <span className="nav-text">Near End-of-Life</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'maintenance' ? 'active' : ''} onClick={() => setCurrentPage('maintenance')} title="Maintenance">
                    <i className="fas fa-tools"></i> <span className="nav-text">Maintenance</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'messages' ? 'active' : ''} onClick={() => setCurrentPage('messages')} title="Messages">
                    <i className="fas fa-comments"></i> <span className="nav-text">Messages</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'propertytags' ? 'active' : ''} onClick={() => setCurrentPage('propertytags')} title="Property Tags">
                    <i className="fas fa-tags"></i> <span className="nav-text">Property Tags</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'admin' ? 'active' : ''} onClick={() => setCurrentPage('admin')} title="Users Management">
                    <i className="fas fa-users-cog"></i> <span className="nav-text">Users Management</span>
                  </button>
                </li>
              </>
            ) : (
              <>
                <li><button className={currentPage === 'assets' ? 'active' : ''} onClick={() => setCurrentPage('assets')} title="Assets"><i className="fas fa-cube"></i><span className="nav-text">Assets</span></button></li>
                <li><button className={currentPage === 'issuance' ? 'active' : ''} onClick={() => setCurrentPage('issuance')} title="Issuance"><i className="fas fa-exchange-alt"></i><span className="nav-text">Issuance</span></button></li>
                <li>
                  <button className={currentPage === 'reports' ? 'active' : ''} onClick={() => setCurrentPage('reports')} title="Reports">
                    <i className="fas fa-file-alt"></i> <span className="nav-text">Reports</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'alerts' ? 'active' : ''} onClick={() => setCurrentPage('alerts')} title="Near End-of-Life">
                    <i className="fas fa-exclamation-triangle"></i> <span className="nav-text">Near End-of-Life</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'maintenance' ? 'active' : ''} onClick={() => setCurrentPage('maintenance')} title="Maintenance">
                    <i className="fas fa-tools"></i> <span className="nav-text">Maintenance</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'messages' ? 'active' : ''} onClick={() => setCurrentPage('messages')} title="Messages">
                    <i className="fas fa-comments"></i> <span className="nav-text">Messages</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'propertytags' ? 'active' : ''} onClick={() => setCurrentPage('propertytags')} title="Property Tags">
                    <i className="fas fa-tags"></i> <span className="nav-text">Property Tags</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'endusers' ? 'active' : ''} onClick={() => setCurrentPage('endusers')} title="End Users">
                    <i className="fas fa-user-graduate"></i> <span className="nav-text">End Users</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'datamanagement' ? 'active' : ''} onClick={() => setCurrentPage('datamanagement')} title="Data Management">
                    <i className="fas fa-database"></i> <span className="nav-text">Data Management</span>
                  </button>
                </li>
              </>
            )}
          </ul>

          <div className="sidebar-footer-menu">
            <button className={currentPage === 'settings' ? 'active' : ''} onClick={() => setCurrentPage('settings')} title="Settings">
              <i className="fas fa-cog"></i> <span className="nav-text">Settings</span>
            </button>
            <button className="logout-btn" onClick={handleLogout} title="Logout">
              <i className="fas fa-sign-out-alt"></i> <span className="nav-text">Logout</span>
            </button>
          </div>
        </div>

        {/* CONTENT AREA */}
        <div className="content-area">
          {visitedPages.has('dashboard') && (
            <div style={{ display: currentPage === 'dashboard' ? 'block' : 'none' }}>
              <Dashboard userType={userInfo.user_type} onNavigate={setCurrentPage} />
            </div>
          )}
          {visitedPages.has('issuance') && (
            <div style={{ display: currentPage === 'issuance' ? 'block' : 'none' }}>
              <Issuance />
            </div>
          )}
          {visitedPages.has('assets') && (
            <div style={{ display: currentPage === 'assets' ? 'block' : 'none' }}>
              <Assets />
            </div>
          )}
          {visitedPages.has('endusers') && (
            <div style={{ display: currentPage === 'endusers' ? 'block' : 'none' }}>
              <EndUsers />
            </div>
          )}
          {visitedPages.has('datamanagement') && canManageDataManagement && (
            <div style={{ display: currentPage === 'datamanagement' ? 'block' : 'none' }}>
              <DataManagement />
            </div>
          )} 
          {visitedPages.has('admin') && userInfo.user_type === 'Admin' && (
            <div style={{ display: currentPage === 'admin' ? 'block' : 'none' }}>
              <Admin />
            </div>
          )} 
          {currentPage === 'maintenance' && <Maintenance userType={userInfo.user_type} />}
          {visitedPages.has('reports') && (
            <div style={{ display: currentPage === 'reports' ? 'block' : 'none' }}>
              <Reports userType={userInfo.user_type} />
            </div>
          )}
          {visitedPages.has('auditlogs') && userInfo.user_type === 'Admin' && (
            <div style={{ display: currentPage === 'auditlogs' ? 'block' : 'none' }}>
              <AuditLogs />
            </div>
          )}
          {currentPage === 'messages' && <Messages onUnreadChange={setUnreadMessageCount} />}
          {currentPage === 'alerts' && <Alerts userType={userInfo.user_type} />}
          {visitedPages.has('propertytags') && (
            <div style={{ display: currentPage === 'propertytags' ? 'block' : 'none' }}>
              <PropertyTags />
            </div>
          )}
          {visitedPages.has('settings') && (
            <div style={{ display: currentPage === 'settings' ? 'block' : 'none' }}>
              <Settings onProfileUpdate={handleProfileUpdate} userInfo={userInfo} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
