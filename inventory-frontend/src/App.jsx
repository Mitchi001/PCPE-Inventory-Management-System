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
import Login from './Login';
import './App.css';

function App() {
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const endUserDashboardRef = useRef(null);
  const [userInfo, setUserInfo] = useState({
    first_name: 'User',
    last_name: '',
    username: '',
    user_type: '',
    profile_picture: null
  });

  const API_URL = 'http://localhost/PCPE-Inventory-Management-System/api/settings.php';
  const AUTH_API_URL = 'http://localhost/PCPE-Inventory-Management-System/api/auth.php';
  const isAdmin = userInfo.user_type === 'Admin';
  const fullName = `${userInfo.first_name || ''} ${userInfo.last_name || ''}`.trim() || userInfo.username || 'User';
  const roleLabel = userInfo.user_type || 'User';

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
    if (userInfo.user_type !== 'Admin' && (currentPage === 'datamanagement' || currentPage === 'admin' || currentPage === 'auditlogs')) {
      setCurrentPage('dashboard');
    }
  }, [authenticated, userInfo.user_type, currentPage]);

  const handleLoginSuccess = (userData) => {
    setUserInfo(prev => ({
      ...prev,
      ...userData,
      profile_picture: userData.profile_picture
    }));
    setAuthenticated(true);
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
        </header>

        {/* END USER DASHBOARD */}
        <div className="main-layout">
          <EndUserDashboard ref={endUserDashboardRef} userInfo={userInfo} onLogout={handleLogout} onProfileUpdate={handleProfileUpdate} />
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
                  <button className={currentPage === 'admin' ? 'active' : ''} onClick={() => setCurrentPage('admin')} title="Users Management">
                    <i className="fas fa-users-cog"></i> <span className="nav-text">Users Management</span>
                  </button>
                </li>
                <li>
                  <button className={currentPage === 'datamanagement' ? 'active' : ''} onClick={() => setCurrentPage('datamanagement')} title="Data Management">
                    <i className="fas fa-database"></i> <span className="nav-text">Data Management</span>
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
                  <button className={currentPage === 'endusers' ? 'active' : ''} onClick={() => setCurrentPage('endusers')} title="End Users">
                    <i className="fas fa-user-graduate"></i> <span className="nav-text">End Users</span>
                  </button>
                </li>
              </>
            )}
          </ul>

          <div className="sidebar-footer-menu">
            <button className={currentPage === 'settings' ? 'active' : ''} onClick={() => setCurrentPage('settings')} title="Profile & Settings">
              <i className="fas fa-cog"></i> <span className="nav-text">Profile & Settings</span>
            </button>
            <button className="logout-btn" onClick={handleLogout} title="Logout">
              <i className="fas fa-sign-out-alt"></i> <span className="nav-text">Logout</span>
            </button>
          </div>
        </div>

        {/* CONTENT AREA */}
        <div className="content-area">
          {currentPage === 'dashboard' && <Dashboard userType={userInfo.user_type} onNavigate={setCurrentPage} />}
          {currentPage === 'issuance' && <Issuance />}
          {currentPage === 'assets' && <Assets />}
          {currentPage === 'endusers' && <EndUsers />}
          {currentPage === 'datamanagement' && isAdmin && <DataManagement />} 
          {currentPage === 'admin' && userInfo.user_type === 'Admin' && <Admin />} 
          {currentPage === 'maintenance' && <Maintenance userType={userInfo.user_type} />}
          {currentPage === 'reports' && <Reports userType={userInfo.user_type} />}
          {currentPage === 'auditlogs' && userInfo.user_type === 'Admin' && <AuditLogs />}
          {currentPage === 'messages' && <Messages />}
          {currentPage === 'alerts' && <Alerts userType={userInfo.user_type} />}
          {currentPage === 'settings' && <Settings onProfileUpdate={handleProfileUpdate} />}
        </div>
      </div>
    </div>
  );
}

export default App;
