import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import Login from './Login';
import { InventorySessions } from './InventorySessions';
import { addAuthExpiredListener, installUnauthorizedInterceptor, LARAVEL_API_URLS, getCachedApi, prefetchApi } from './api';
import { canAccessStaffPage, canManageDataManagement, canManageUsers, canViewAuditLogs, getStaffNavItems } from './access';
import { buildInventoryNotifications } from './inventoryPanels/inventoryRoleData';
import './App.css';

const Dashboard = lazy(() => import('./Dashboard'));
const Issuance = lazy(() => import('./Issuance'));
const Assets = lazy(() => import('./Assets'));
const DataManagement = lazy(() => import('./DataManagement'));
const Settings = lazy(() => import('./Settings'));
const EndUsers = lazy(() => import('./EndUsers'));
const EndUserDashboard = lazy(() => import('./EndUserDashboard'));
const Admin = lazy(() => import('./Admin'));
const Reports = lazy(() => import('./Reports'));
const AuditLogs = lazy(() => import('./AuditLogs'));
const Messages = lazy(() => import('./Messages'));
const Alerts = lazy(() => import('./Alerts'));
const Maintenance = lazy(() => import('./Maintenance'));
const TechnicianDashboard = lazy(() => import('./TechnicianDashboard'));
const PropertyTags = lazy(() => import('./PropertyTags'));
const ClerkDashboard = lazy(() => import('./ClerkDashboard'));
const ClerkInventorySessions = lazy(() => import('./ClerkInventorySessions'));
const PhysicalCount = lazy(() => import('./PhysicalCount'));
const ScannedAssets = lazy(() => import('./ScannedAssets'));
const DiscrepancyPreview = lazy(() => import('./DiscrepancyPreview'));
const PhysicalCountReview = lazy(() => import('./PhysicalCountReview'));
const DiscrepancyValidation = lazy(() => import('./DiscrepancyValidation'));
const ConditionVerification = lazy(() => import('./ConditionVerification'));
const DisposalVerification = lazy(() => import('./DisposalVerification'));
const InventoryRoleNotifications = lazy(() => import('./InventoryRoleNotifications'));
const InspectorModule = lazy(() => import('./InspectorModule'));

const KEEP_MOUNTED_PAGES = new Set([
  'dashboard',
  'issuance',
  'assets',
  'endusers',
  'datamanagement',
  'users',
  'reports',
  'auditlogs',
  'settings',
  'propertytags',
  'technicianDashboard',
  'inventorySessions',
  'clerkInventorySessions',
  'physicalCount',
  'scannedAssets',
  'discrepancyPreview',
  'physicalCountReview',
  'discrepancyValidation',
  'conditionVerification',
  'disposalVerification',
  'notifications',
  'inspections',
  'inspectorAssigned',
  'inspectorHistory'
]);

const MAINTENANCE_TAB_BY_PAGE = {
  maintenance: '',
  maintenanceWork: 'work',
  maintenanceRequests: 'requests',
  maintenanceCalendar: 'calendar',
  maintenanceAssigned: 'scheduledWork',
  maintenanceWorkload: 'workload'
};

const isTechnicianLikeRole = (role = '') => String(role || '').toLowerCase().includes('technician');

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
  if (normalized.includes('check') || normalized.includes('inspect')) return 'Checkup';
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

const PageLoadingFallback = ({ minHeight = '240px' }) => (
  <div
    className="panel"
    style={{
      minHeight,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#5b6b82'
    }}
  >
    <div style={{ textAlign: 'center' }}>
      <i className="fas fa-spinner fa-spin" style={{ fontSize: '24px', marginBottom: '10px' }}></i>
      <p style={{ margin: 0 }}>Loading page...</p>
    </div>
  </div>
);

const DeferredPage = ({ children, minHeight }) => (
  <Suspense fallback={<PageLoadingFallback minHeight={minHeight} />}>
    {children}
  </Suspense>
);

function App() {
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 900 : false
  );
  const [navGroupState, setNavGroupState] = useState({});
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
    disabled_pages: [],
    profile_picture: null
  });
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationItems, setNotificationItems] = useState([]);
  const [seenNotificationIds, setSeenNotificationIds] = useState([]);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);
  const [issuanceTabTarget, setIssuanceTabTarget] = useState({ tab: 'issued', key: 0 });
  const [propertyTagTarget, setPropertyTagTarget] = useState({ assetId: '', key: 0 });
  const [scannedAssetsTarget, setScannedAssetsTarget] = useState({ view: '', key: 0 });
  const [discrepancyPreviewTarget, setDiscrepancyPreviewTarget] = useState({ issue: '', key: 0 });
  const [assetActionTarget, setAssetActionTarget] = useState({ action: '', key: 0 });

  const API_URL = LARAVEL_API_URLS.settings;
  const AUTH_API_URL = LARAVEL_API_URLS.auth;
  const isAdmin = userInfo.user_type === 'Admin';
  const isClerkInventory = userInfo.user_type === 'Clerk Inventory';
  const isInspector = userInfo.user_type === 'Inspector';
  const canViewMaintenanceLogs = userInfo.user_type === 'End User' || userInfo.user_type === 'Property Custodian' || isTechnicianLikeRole(userInfo.user_type);
  const canManageData = canManageDataManagement(userInfo.user_type);
  const canManageUserRecords = canManageUsers(userInfo.user_type);
  const canOpenAuditLogs = canViewAuditLogs(userInfo.user_type);
  const canManageAssets = userInfo.user_type === 'Property Custodian';
  const canUseInventoryRoutes = ['Property Custodian', 'Clerk Inventory', 'Inspector'].includes(userInfo.user_type);
  const canGenerateInventoryReports = userInfo.user_type === 'Property Custodian' || userInfo.user_type === 'Clerk Inventory';
  const disabledPages = useMemo(
    () => (Array.isArray(userInfo.disabled_pages) ? userInfo.disabled_pages : []),
    [userInfo.disabled_pages]
  );
  const staffNavItems = useMemo(
    () => getStaffNavItems(userInfo.user_type, disabledPages),
    [userInfo.user_type, disabledPages]
  );
  const showSettingsInSidebar = !isAdmin;
  const showStaffCommunication = !isAdmin;
  const fullName = `${userInfo.first_name || ''} ${userInfo.last_name || ''}`.trim() || userInfo.username || 'User';
  const roleLabel = userInfo.user_type || 'User';
  const notificationStorageKey = userInfo?.user_id ? getNotificationSeenStorageKey(userInfo.user_id) : '';
  const unreadNotificationCount = notificationItems.filter((item) => !seenNotificationIds.includes(item.id)).length;
  const currentMaintenanceTab = MAINTENANCE_TAB_BY_PAGE[currentPage] || '';
  const isNavItemActive = (item) => item.page === currentPage || (Array.isArray(item.children) && item.children.some((child) => isNavItemActive(child)));
  const handleNavSelection = (page) => {
    setCurrentPage(page);
  };
  const handleDashboardNavigate = (page, options = {}) => {
    if (page === 'issuance' && options.tab) {
      setIssuanceTabTarget({ tab: options.tab, key: Date.now() });
    }
    if (page === 'scannedAssets' && options.view) {
      setScannedAssetsTarget({ view: options.view, key: Date.now() });
    }
    if (page === 'discrepancyPreview' && options.issue) {
      setDiscrepancyPreviewTarget({ issue: options.issue, key: Date.now() });
    }
    if (page === 'assets' && options.action) {
      setAssetActionTarget({ action: options.action, key: Date.now() });
    }
    setCurrentPage(page);
  };
  const handleOpenPropertyTag = (assetId) => {
    setPropertyTagTarget({ assetId: String(assetId || ''), key: Date.now() });
    setCurrentPage('propertytags');
  };
  const isNavGroupOpen = (item) => {
    if (!Array.isArray(item.children)) return false;
    if (typeof navGroupState[item.page] === 'boolean') {
      return navGroupState[item.page];
    }
    return isNavItemActive(item);
  };
  const toggleNavGroup = (item) => {
    if (!Array.isArray(item.children)) return;
    if (item.page === 'maintenance' && item.children[0]?.page) {
      setCurrentPage(item.children[0].page);
    }
    if (sidebarCollapsed) {
      setCurrentPage(item.children[0]?.page || 'dashboard');
      return;
    }
    setNavGroupState((prev) => ({
      ...prev,
      [item.page]: !isNavGroupOpen(item)
    }));
  };

  useEffect(() => {
    installUnauthorizedInterceptor();
  }, []);

  useEffect(() => {
    const resetAuthState = () => {
      setAuthenticated(false);
      setCurrentPage('dashboard');
      setVisitedPages(new Set(['dashboard']));
      setNotificationOpen(false);
      setNotificationItems([]);
      setUnreadMessageCount(0);
      setUserInfo({
        first_name: 'User',
        last_name: '',
        username: '',
        user_type: '',
        disabled_pages: [],
        profile_picture: null
      });
      localStorage.removeItem('authToken');
      localStorage.removeItem('userData');
    };

    return addAuthExpiredListener(resetAuthState);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const mediaQuery = window.matchMedia('(max-width: 900px)');
    const handleViewportChange = (event) => {
      const nextIsMobile = event.matches;
      setIsMobileViewport(nextIsMobile);
      if (nextIsMobile) {
        setSidebarCollapsed(false);
      } else {
        setMobileSidebarOpen(false);
      }
    };

    handleViewportChange(mediaQuery);

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleViewportChange);
      return () => mediaQuery.removeEventListener('change', handleViewportChange);
    }

    mediaQuery.addListener(handleViewportChange);
    return () => mediaQuery.removeListener(handleViewportChange);
  }, []);

  useEffect(() => {
    if (!isMobileViewport) return;
    setMobileSidebarOpen(false);
  }, [currentPage, isMobileViewport]);

  useEffect(() => {
    document.body.classList.toggle('mobile-sidebar-open', isMobileViewport && mobileSidebarOpen);
    return () => document.body.classList.remove('mobile-sidebar-open');
  }, [isMobileViewport, mobileSidebarOpen]);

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
    } catch {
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
  }, [AUTH_API_URL]);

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
              disabled_pages: [],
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
  }, [API_URL, authenticated]);

  useEffect(() => {
    if (!authenticated) return;
    if ((!canManageData && currentPage === 'datamanagement')
      || (!canManageUserRecords && currentPage === 'users')
      || (!canOpenAuditLogs && currentPage === 'auditlogs')
      || !canAccessStaffPage(userInfo.user_type, currentPage, disabledPages)) {
      setCurrentPage(staffNavItems[0]?.page || 'dashboard');
    }
  }, [authenticated, canManageData, canManageUserRecords, canOpenAuditLogs, currentPage, disabledPages, staffNavItems, userInfo.user_type]);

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
      [LARAVEL_API_URLS.issuance, { withCredentials: true }],
      [LARAVEL_API_URLS.messages, { withCredentials: true }],
      [LARAVEL_API_URLS.alerts, { withCredentials: true, params: { auto_run: 1 } }],
    ];

    if (canManageAssets) {
      requests.push([LARAVEL_API_URLS.assets, { withCredentials: true }]);
    }

    if (canGenerateInventoryReports) {
      requests.push([LARAVEL_API_URLS.reports, { withCredentials: true, params: { mode: 'summary' } }]);
    }

    if (canViewMaintenanceLogs) {
      requests.push([LARAVEL_API_URLS.alerts, { withCredentials: true, params: { action: 'maintenance_logs', limit: 200 } }]);
    }

    if (canManageData) {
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

    if (canUseInventoryRoutes) {
      requests.push(
        [LARAVEL_API_URLS.inventorySessions, { withCredentials: true }],
        [LARAVEL_API_URLS.inventorySessions, { withCredentials: true, params: { mode: 'monitor' } }],
        [LARAVEL_API_URLS.inventoryCounts, { withCredentials: true, params: { view: 'scans' } }],
      );
    }

    if (canManageUserRecords) {
      requests.push([LARAVEL_API_URLS.users, { withCredentials: true }]);
      if (isAdmin) {
        requests.push([LARAVEL_API_URLS.endUsers, { withCredentials: true }]);
      }
    } else {
      requests.push([LARAVEL_API_URLS.dashboard, { withCredentials: true }]);
    }

    const timer = window.setTimeout(() => {
      requests.forEach(([url, config]) => {
        prefetchApi(url, config);
      });
    }, 150);

    return () => window.clearTimeout(timer);
  }, [authenticated, canGenerateInventoryReports, canManageAssets, canManageData, canManageUserRecords, canUseInventoryRoutes, canViewMaintenanceLogs, isAdmin]);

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
            getCachedApi(LARAVEL_API_URLS.issuance, {
              withCredentials: true,
              params: { end_user_id: currentUserId }
            })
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
                ongoing: `${assetLabel} is currently being processed by the Head Technician.`,
                resolved: `${assetLabel} request has been approved or completed.`,
                declined: `${assetLabel} request was declined.`
              };

              return {
                id: `request-${log.maintenance_log_id}`,
                title,
                body: bodyByStatus[status] || `${assetLabel} has a new update.`,
                date: log.created_at || log.maintenance_date,
                tone: status === 'declined' ? 'danger' : status === 'resolved' || status === 'ongoing' ? 'info' : 'warning',
                target: { type: 'endUserRequests' }
              };
            });

          const messageNotifications = messageContacts
            .filter((contact) => Number(contact.unread_count || 0) > 0)
            .map((contact) => ({
              id: `message-${contact.user_id}`,
              title: 'Unread Message',
              body: `${contact.unread_count} unread message(s) from ${(contact.full_name || '').trim() || 'a contact'}.`,
              date: contact.last_message_at || '',
              tone: 'info',
              target: { page: 'messages' }
            }));

          const assignmentNotifications = issuedAssets
            .filter((asset) => Number(asset.status_id || 0) === 2)
            .slice(0, 5)
            .map((asset) => ({
              id: `asset-${asset.issuance_id || asset.asset_id}`,
              title: 'Asset Assigned to You',
              body: `${asset.asset_name || 'Asset'} (${asset.property_number || '-'}) is under your accountability${asset.accountability_reference_number ? ` via ${asset.accountability_reference_number}` : ''}.`,
              date: asset.date_issued,
              tone: 'success',
              target: { type: 'endUserAssets' }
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

        const [alertsResponse, maintenanceResponse, messagesResponse, assetsResponse, inventoryMonitorResponse, inventorySessionsResponse] = await Promise.all([
          isClerkInventory
            ? Promise.resolve({ data: { risk_assets: [] } })
            : getCachedApi(LARAVEL_API_URLS.alerts, {
              withCredentials: true,
              params: { auto_run: 1 }
            }),
          canViewMaintenanceLogs
            ? getCachedApi(LARAVEL_API_URLS.alerts, {
              withCredentials: true,
              params: { action: 'maintenance_logs', limit: 200 }
            })
            : Promise.resolve({ data: { maintenance_logs: [] } }),
          getCachedApi(LARAVEL_API_URLS.messages, { withCredentials: true }),
          canManageAssets
            ? getCachedApi(LARAVEL_API_URLS.assets, { withCredentials: true })
            : Promise.resolve({ data: { assets: [], registration_assets: [] } }),
          canUseInventoryRoutes
            ? getCachedApi(LARAVEL_API_URLS.inventorySessions, {
              withCredentials: true,
              params: { mode: 'monitor' }
            })
            : Promise.resolve({ data: {} }),
          canUseInventoryRoutes
            ? getCachedApi(LARAVEL_API_URLS.inventorySessions, { withCredentials: true })
            : Promise.resolve({ data: { sessions: [] } })
        ]);

        const riskAssets = Array.isArray(alertsResponse.data?.risk_assets) ? alertsResponse.data.risk_assets : [];
        const maintenanceLogs = Array.isArray(maintenanceResponse.data?.maintenance_logs) ? maintenanceResponse.data.maintenance_logs : [];
        const messageContacts = Array.isArray(messagesResponse.data?.users) ? messagesResponse.data.users : [];
        const registrationAssets = Array.isArray(assetsResponse.data?.registration_assets) ? assetsResponse.data.registration_assets : [];
        const inventoryMonitor = inventoryMonitorResponse.data || {};
        const inventorySessions = Array.isArray(inventorySessionsResponse.data?.sessions) ? inventorySessionsResponse.data.sessions : [];
        const unreadMessagesTotal = messageContacts.reduce((sum, contact) => sum + Number(contact.unread_count || 0), 0);

        const unreadMessageItems = messageContacts
          .filter((contact) => Number(contact.unread_count || 0) > 0)
          .map((contact) => ({
            id: `staff-message-${contact.user_id}`,
            title: 'Unread Message',
            body: `${contact.unread_count} unread message(s) from ${(contact.full_name || '').trim() || 'a contact'}.`,
            date: contact.last_message_at || '',
            tone: 'info',
            target: { page: 'messages' }
          }));

        const pendingRequestItems = maintenanceLogs
          .filter((log) => ['requested', 'scheduled', 'ongoing'].includes(String(log.maintenance_status || '').trim().toLowerCase()))
          .slice(0, 5)
          .map((log) => {
            const requestType = getEndUserRequestType(log.maintenance_type);
            const statusText = String(log.maintenance_status || 'pending').trim().toLowerCase();
            const assetLabel = log.asset_name || `Asset #${log.asset_id}`;

            return {
              id: `staff-request-${log.maintenance_log_id}`,
              title: `${requestType} Request Update`,
              body: `${assetLabel} currently has ${statusText} ${requestType.toLowerCase()} maintenance.`,
              date: log.created_at || log.maintenance_date,
              tone: 'warning',
              target: { page: 'maintenanceRequests' }
            };
          });

        const criticalAssetItems = riskAssets
          .slice(0, 5)
          .map((asset) => ({
            id: `risk-${asset.asset_id}`,
            title: 'Asset Needs Attention',
            body: `${asset.asset_name || 'Asset'} (${asset.property_number || '-'}) is flagged as ${String(asset.risk_level || 'at risk').replace(/_/g, ' ')}.`,
            date: asset.last_maintenance_date || asset.acquisition_date || '',
            tone: asset.risk_level === 'critical_condition' || Number(asset.life_percent || 0) >= 100 ? 'danger' : 'info',
            target: { page: 'alerts' }
          }));

        const readyForTagging = registrationAssets.filter((asset) => String(asset.registration_status || '').toLowerCase() === 'ready for tagging');
        const pendingInspection = registrationAssets.filter((asset) => String(asset.registration_status || '').toLowerCase() === 'pending inspection');
        const returnedForCorrection = registrationAssets.filter((asset) => String(asset.registration_status || '').toLowerCase() === 'returned for correction');
        const pendingValidationCount = Number(inventoryMonitor.stats?.pending_validation || 0);
        const discrepancyCount = Number(inventoryMonitor.stats?.discrepancies || 0);
        const currentInventorySession = inventoryMonitor.joined_session || inventoryMonitor.current_session || null;
        const currentInventoryStatusId = Number(currentInventorySession?.status_id || 0);

        const custodianAssetItems = userInfo.user_type === 'Property Custodian'
          ? [
              readyForTagging.length > 0 ? {
                id: 'custodian-ready-tags',
                title: 'Assets Ready for Tagging',
                body: `${readyForTagging.length} approved asset${readyForTagging.length === 1 ? '' : 's'} can be printed as property tags.`,
                date: readyForTagging[0]?.updated_at || readyForTagging[0]?.created_at || '',
                tone: 'success',
                target: { page: 'propertytags' }
              } : null,
              pendingInspection.length > 0 ? {
                id: 'custodian-pending-inspections',
                title: 'Pending Inspection',
                body: `${pendingInspection.length} asset${pendingInspection.length === 1 ? '' : 's'} waiting for inspection assignment or completion.`,
                date: pendingInspection[0]?.updated_at || pendingInspection[0]?.created_at || '',
                tone: 'warning',
                target: { page: 'inspections' }
              } : null,
              returnedForCorrection.length > 0 ? {
                id: 'custodian-returned-assets',
                title: 'Returned for Correction',
                body: `${returnedForCorrection.length} asset record${returnedForCorrection.length === 1 ? '' : 's'} need correction before tagging.`,
                date: returnedForCorrection[0]?.updated_at || returnedForCorrection[0]?.created_at || '',
                tone: 'danger',
                target: { page: 'assets' }
              } : null,
              pendingValidationCount > 0 ? {
                id: 'custodian-discrepancy-review',
                title: 'Discrepancy Review Needed',
                body: `${pendingValidationCount} inventory discrepancy item${pendingValidationCount === 1 ? '' : 's'} pending validation.`,
                date: currentInventorySession?.updated_at || currentInventorySession?.started_at || '',
                tone: 'warning',
                target: { page: 'discrepancyValidation' }
              } : null
            ].filter(Boolean)
          : [];

        const clerkInventoryItems = isClerkInventory
          ? buildInventoryNotifications({
              role: 'clerk',
              joinedSession: currentInventorySession,
              records: Array.isArray(inventoryMonitor.latest_scans) ? inventoryMonitor.latest_scans : [],
              discrepancies: Array.isArray(inventoryMonitor.discrepancies) ? inventoryMonitor.discrepancies : [],
              sessions: inventorySessions
            }).map((item) => ({
              ...item,
              target: item.id?.startsWith('discrepancy-')
                ? { page: 'discrepancyPreview', options: { issue: 'all' } }
                : item.id?.startsWith('record-')
                  ? { page: 'scannedAssets', options: { view: 'scanLog' } }
                  : { page: currentInventoryStatusId === 16 ? 'clerkInventorySessions' : 'scannedAssets', options: { view: 'scanLog' } }
            }))
          : [];

        const nextItems = [
          ...unreadMessageItems,
          ...custodianAssetItems,
          ...clerkInventoryItems,
          ...(isClerkInventory ? [] : pendingRequestItems),
          ...(isClerkInventory ? [] : criticalAssetItems)
        ]
          .sort((left, right) => String(safeDate(right.date)).localeCompare(String(safeDate(left.date))))
          .slice(0, 5);

        if (isMounted) {
          setUnreadMessageCount(unreadMessagesTotal);
          setNotificationItems(nextItems);
        }
      } catch {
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
  }, [authenticated, canManageAssets, canUseInventoryRoutes, canViewMaintenanceLogs, isClerkInventory, userInfo?.user_id, userInfo?.user_type]);

  const markNotificationsSeen = (ids = []) => {
    if (!notificationStorageKey || ids.length === 0) return;
    const nextSeenIds = Array.from(new Set([...seenNotificationIds, ...ids]));
    if (nextSeenIds.length === seenNotificationIds.length) return;
    setSeenNotificationIds(nextSeenIds);
    localStorage.setItem(notificationStorageKey, JSON.stringify(nextSeenIds));
  };

  const openNotificationTarget = (notification = null, markAsSeen = false) => {
    const notificationId = typeof notification === 'object' ? notification?.id : notification;
    const target = typeof notification === 'object' ? notification?.target : null;

    if (markAsSeen && notificationId) {
      markNotificationsSeen([notificationId]);
    }

    setNotificationOpen(false);
    if (target?.type === 'endUserRequests') {
      endUserDashboardRef.current?.openRequestsTab();
      return;
    }
    if (target?.type === 'endUserAssets') {
      endUserDashboardRef.current?.openAssetsTab?.();
      return;
    }
    if (target?.page) {
      handleDashboardNavigate(target.page, target.options || {});
      return;
    }
    if (userInfo.user_type === 'End User') {
      endUserDashboardRef.current?.openRequestsTab();
      return;
    }
    if (isClerkInventory) {
      setCurrentPage(notificationId ? 'discrepancyPreview' : 'notifications');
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
      disabled_pages: [],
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
    const showEndUserRequests = !disabledPages.includes('requests');
    const showEndUserMessages = !disabledPages.includes('messages');
    const showEndUserProfile = !disabledPages.includes('profile');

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
              {showEndUserRequests && (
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
                            onClick={() => openNotificationTarget(item, true)}
                          >
                            <span className={`notification-popover-icon ${item.tone}`}>
                              <i className={item.tone === 'warning' || item.tone === 'yellow' ? 'fas fa-clipboard-list' : item.tone === 'danger' ? 'fas fa-exclamation-triangle' : item.tone === 'success' ? 'fas fa-box-open' : 'fas fa-comment-alt'}></i>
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
              )}
              {showEndUserMessages && (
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
              )}
            </div>
            <div className="user-profile">
              <div className="text-right">
                <span className="user-name">{userInfo.first_name} {userInfo.last_name}</span>
                <span className="user-role">{userInfo.user_type}</span>
              </div>
              <button
                className="avatar-circle"
                title={showEndUserProfile ? 'User Profile' : 'Profile'}
                onClick={showEndUserProfile ? () => endUserDashboardRef.current?.openProfileTab() : undefined}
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
          <DeferredPage minHeight="480px">
            <EndUserDashboard ref={endUserDashboardRef} userInfo={userInfo} onLogout={handleLogout} onProfileUpdate={handleProfileUpdate} onUnreadMessagesChange={setUnreadMessageCount} />
          </DeferredPage>
        </div>
      </div>
    );
  }

  // Show Staff/Admin Dashboard (Property Custodian)
  return (
    <div className={`app-wrapper ${isMobileViewport ? 'mobile-shell' : ''}`}>
      {/* TOP HEADER */}
      <header className="top-header end-user-header">
        <button
          type="button"
          className={`mobile-nav-toggle ${mobileSidebarOpen ? 'active' : ''}`}
          onClick={() => setMobileSidebarOpen((prev) => !prev)}
          aria-label={mobileSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileSidebarOpen}
        >
          <i className={`fas ${mobileSidebarOpen ? 'fa-times' : 'fa-bars'}`}></i>
        </button>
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
            {showStaffCommunication && (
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
                            onClick={() => openNotificationTarget(item, true)}
                          >
                            <span className={`notification-popover-icon ${item.tone}`}>
                              <i className={item.tone === 'warning' || item.tone === 'yellow' ? 'fas fa-clipboard-list' : item.tone === 'danger' ? 'fas fa-exclamation-triangle' : item.tone === 'success' ? 'fas fa-box-open' : 'fas fa-comment-alt'}></i>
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
            )}
            {showStaffCommunication && (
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
            )}
          </div>
          <div className="user-profile">
            <div className="text-right">
              <span className="user-name">{userInfo.first_name} {userInfo.last_name}</span>
              <span className="user-role">{userInfo.user_type}</span>
            </div>
            <button
              className="avatar-circle"
              onClick={showSettingsInSidebar ? () => setCurrentPage('settings') : undefined}
              title={showSettingsInSidebar ? 'Click to view profile' : 'Profile'}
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

      <div
        className={`mobile-sidebar-backdrop ${isMobileViewport && mobileSidebarOpen ? 'visible' : ''}`}
        onClick={() => setMobileSidebarOpen(false)}
        aria-hidden="true"
      ></div>

      <div className="main-layout">
        {/* SIDEBAR */}
        <div className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${isMobileViewport && mobileSidebarOpen ? 'mobile-open' : ''}`}>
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
            {staffNavItems.map((item) => (
              Array.isArray(item.children) ? (
                <li key={item.page} className={`nav-group ${isNavGroupOpen(item) ? 'open' : ''}`}>
                  <button
                    className={isNavItemActive(item) ? 'active' : ''}
                    onClick={() => toggleNavGroup(item)}
                    title={item.label}
                  >
                    <i className={item.icon}></i>
                    <span className="nav-text">{item.label}</span>
                    {!sidebarCollapsed && <span className="nav-group-chevron"><i className={`fas ${isNavGroupOpen(item) ? 'fa-chevron-down' : 'fa-chevron-right'}`}></i></span>}
                  </button>
                  {!sidebarCollapsed && isNavGroupOpen(item) && (
                    <ul className="nav-submenu">
                      {item.children.map((child) => (
                        <li key={child.page}>
                          <button
                            className={currentPage === child.page ? 'active' : ''}
                            onClick={() => handleNavSelection(child.page)}
                            title={child.label}
                          >
                            <i className={child.icon}></i>
                            <span className="nav-text">{child.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ) : (
                <li key={item.page}>
                  <button
                    className={currentPage === item.page ? 'active' : ''}
                    onClick={() => handleNavSelection(item.page)}
                    title={item.label}
                  >
                    <i className={item.icon}></i>
                    <span className="nav-text">{item.label}</span>
                  </button>
                </li>
              )
            ))}
          </ul>

          <div className="sidebar-footer-menu">
            {showSettingsInSidebar && (
              <button className={currentPage === 'settings' ? 'active' : ''} onClick={() => setCurrentPage('settings')} title="Settings">
                <i className="fas fa-cog"></i> <span className="nav-text">Settings</span>
              </button>
            )}
            <button className="logout-btn" onClick={handleLogout} title="Logout">
              <i className="fas fa-sign-out-alt"></i> <span className="nav-text">Logout</span>
            </button>
          </div>
        </div>

        {/* CONTENT AREA */}
        <div className="content-area">
          {visitedPages.has('dashboard') && (
            <div style={{ display: currentPage === 'dashboard' ? 'block' : 'none' }}>
              <DeferredPage minHeight="420px">
                {isClerkInventory ? (
                  <ClerkDashboard onNavigate={handleDashboardNavigate} userInfo={userInfo} isActive={currentPage === 'dashboard'} />
                ) : isInspector ? (
                  <InspectorModule userInfo={userInfo} mode="dashboard" isActive={currentPage === 'dashboard'} />
                ) : (
                  <Dashboard userType={userInfo.user_type} onNavigate={handleDashboardNavigate} />
                )}
              </DeferredPage>
            </div>
          )}
          {visitedPages.has('technicianDashboard') && isTechnicianLikeRole(userInfo.user_type) && (
            <div style={{ display: currentPage === 'technicianDashboard' ? 'block' : 'none' }}>
              <DeferredPage minHeight="420px">
                <TechnicianDashboard onNavigate={setCurrentPage} />
              </DeferredPage>
            </div>
          )}
          {visitedPages.has('issuance') && (
            <div style={{ display: currentPage === 'issuance' ? 'block' : 'none' }}>
              <DeferredPage><Issuance initialTab={issuanceTabTarget.tab} initialTabKey={issuanceTabTarget.key} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('assets') && (
            <div style={{ display: currentPage === 'assets' ? 'block' : 'none' }}>
              <DeferredPage><Assets onOpenPropertyTag={handleOpenPropertyTag} initialAction={assetActionTarget.action} initialActionKey={assetActionTarget.key} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('endusers') && (
            <div style={{ display: currentPage === 'endusers' ? 'block' : 'none' }}>
              <DeferredPage><EndUsers /></DeferredPage>
            </div>
          )}
          {visitedPages.has('datamanagement') && canManageData && (
            <div style={{ display: currentPage === 'datamanagement' ? 'block' : 'none' }}>
              <DeferredPage><DataManagement isActive={currentPage === 'datamanagement'} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('users') && canManageUserRecords && (
            <div style={{ display: currentPage === 'users' ? 'block' : 'none' }}>
              <DeferredPage><Admin /></DeferredPage>
            </div>
          )}
          {visitedPages.has('inventorySessions') && canUseInventoryRoutes && (
            <div style={{ display: currentPage === 'inventorySessions' ? 'block' : 'none' }}>
              <DeferredPage><InventorySessions /></DeferredPage>
            </div>
          )}
          {visitedPages.has('clerkInventorySessions') && (
            <div style={{ display: currentPage === 'clerkInventorySessions' ? 'block' : 'none' }}>
              <DeferredPage><ClerkInventorySessions onNavigate={setCurrentPage} userInfo={userInfo} isActive={currentPage === 'clerkInventorySessions'} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('physicalCount') && (
            <div style={{ display: currentPage === 'physicalCount' ? 'block' : 'none' }}>
              <DeferredPage><PhysicalCount userInfo={userInfo} isActive={currentPage === 'physicalCount'} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('scannedAssets') && (
            <div style={{ display: currentPage === 'scannedAssets' ? 'block' : 'none' }}>
              <DeferredPage><ScannedAssets onNavigate={handleDashboardNavigate} userInfo={userInfo} isActive={currentPage === 'scannedAssets'} initialView={scannedAssetsTarget.view} initialViewKey={scannedAssetsTarget.key} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('discrepancyPreview') && (
            <div style={{ display: currentPage === 'discrepancyPreview' ? 'block' : 'none' }}>
              <DeferredPage><DiscrepancyPreview userInfo={userInfo} isActive={currentPage === 'discrepancyPreview'} initialIssue={discrepancyPreviewTarget.issue} initialIssueKey={discrepancyPreviewTarget.key} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('physicalCountReview') && (
            <div style={{ display: currentPage === 'physicalCountReview' ? 'block' : 'none' }}>
              <DeferredPage><PhysicalCountReview userInfo={userInfo} isActive={currentPage === 'physicalCountReview'} onNavigate={setCurrentPage} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('discrepancyValidation') && (
            <div style={{ display: currentPage === 'discrepancyValidation' ? 'block' : 'none' }}>
              <DeferredPage><DiscrepancyValidation userInfo={userInfo} isActive={currentPage === 'discrepancyValidation'} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('conditionVerification') && (
            <div style={{ display: currentPage === 'conditionVerification' ? 'block' : 'none' }}>
              <DeferredPage><ConditionVerification userInfo={userInfo} isActive={currentPage === 'conditionVerification'} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('disposalVerification') && (
            <div style={{ display: currentPage === 'disposalVerification' ? 'block' : 'none' }}>
              <DeferredPage><DisposalVerification userInfo={userInfo} isActive={currentPage === 'disposalVerification'} /></DeferredPage>
            </div>
          )}
          {Object.prototype.hasOwnProperty.call(MAINTENANCE_TAB_BY_PAGE, currentPage) && (
            <DeferredPage><Maintenance userType={userInfo.user_type} initialTab={currentMaintenanceTab} /></DeferredPage>
          )}
          {visitedPages.has('inspections') && (
            <div style={{ display: currentPage === 'inspections' ? 'block' : 'none' }}>
              <DeferredPage><InspectorModule userInfo={userInfo} mode="manage" isActive={currentPage === 'inspections'} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('inspectorAssigned') && (
            <div style={{ display: currentPage === 'inspectorAssigned' ? 'block' : 'none' }}>
              <DeferredPage><InspectorModule userInfo={userInfo} mode="assigned" isActive={currentPage === 'inspectorAssigned'} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('inspectorHistory') && (
            <div style={{ display: currentPage === 'inspectorHistory' ? 'block' : 'none' }}>
              <DeferredPage><InspectorModule userInfo={userInfo} mode="history" isActive={currentPage === 'inspectorHistory'} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('reports') && canGenerateInventoryReports && (
            <div style={{ display: currentPage === 'reports' ? 'block' : 'none' }}>
              <DeferredPage>
                <Reports userType={userInfo.user_type} userInfo={userInfo} isActive={currentPage === 'reports'} />
              </DeferredPage>
            </div>
          )}
          {visitedPages.has('auditlogs') && canOpenAuditLogs && (
            <div style={{ display: currentPage === 'auditlogs' ? 'block' : 'none' }}>
              <DeferredPage><AuditLogs /></DeferredPage>
            </div>
          )}
          {currentPage === 'messages' && <DeferredPage><Messages onUnreadChange={setUnreadMessageCount} /></DeferredPage>}
          {visitedPages.has('notifications') && (
            <div style={{ display: currentPage === 'notifications' ? 'block' : 'none' }}>
              <DeferredPage><InventoryRoleNotifications role="clerk" userInfo={userInfo} isActive={currentPage === 'notifications'} /></DeferredPage>
            </div>
          )}
          {currentPage === 'alerts' && <DeferredPage><Alerts userType={userInfo.user_type} /></DeferredPage>}
          {visitedPages.has('propertytags') && (
            <div style={{ display: currentPage === 'propertytags' ? 'block' : 'none' }}>
              <DeferredPage><PropertyTags targetAssetId={propertyTagTarget.assetId} targetKey={propertyTagTarget.key} /></DeferredPage>
            </div>
          )}
          {visitedPages.has('settings') && (
            <div style={{ display: currentPage === 'settings' ? 'block' : 'none' }}>
              <DeferredPage><Settings onProfileUpdate={handleProfileUpdate} userInfo={userInfo} /></DeferredPage>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
