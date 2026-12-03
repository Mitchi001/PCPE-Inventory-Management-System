import { PageAccountContext } from './pageAccountContext';
import AccountPage from './AccountPage';
import './AccountShell.css';
import { requestNotification } from './endUserRequestPresentation';
import { transferNotification } from './transferRequests';
import PageErrorBoundary from './PageErrorBoundary';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import Login from './Login';
import { InventorySessions } from './InventorySessions';
import { addAuthExpiredListener, installUnauthorizedInterceptor, LARAVEL_API_URLS, getCachedApi, prefetchApi, invalidateApiCache } from './api';
import { canAccessStaffPage, canManageDataManagement, canManageUsers, canViewAuditLogs, getStaffNavItems } from './access';
import { buildInventoryNotifications } from './inventoryNotifications';
import useNotificationReadState from './useNotificationReadState';
import './App.css';
import './InspectorPanel.css';
import { selectReviewSession } from './inspectorUi';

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
const Alerts = lazy(() => import('./Alerts'));
const Maintenance = lazy(() => import('./Maintenance'));
const TechnicianDashboard = lazy(() => import('./TechnicianDashboard'));
const PropertyTags = lazy(() => import('./PropertyTags'));
const ClerkDashboard = lazy(() => import('./ClerkDashboard'));
const PhysicalCount = lazy(() => import('./PhysicalCount'));
const ScannedAssets = lazy(() => import('./ScannedAssets'));
const DiscrepancyPreview = lazy(() => import('./DiscrepancyPreview'));
const DiscrepancyValidation = lazy(() => import('./DiscrepancyValidation'));
const DisposalVerification = lazy(() => import('./UnserviceableProperty'));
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
  'inspectorAssigned',
  'inspectorHistory'
]);

const MAINTENANCE_TAB_BY_PAGE = {
  maintenance: '',
  maintenanceWork: 'work',
  maintenanceHistory: 'history',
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

const getEndUserRequestType = (maintenanceType = '') => {
  const normalized = String(maintenanceType || '').trim().toLowerCase();
  if (normalized.includes('check') || normalized.includes('inspect')) return 'Checkup';
  if (normalized.includes('transfer')) return 'Transfer';
  if (normalized.includes('return')) return 'Return';
  return 'Repair';
};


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
  <PageErrorBoundary><Suspense fallback={<PageLoadingFallback minHeight={minHeight} />}>
    {children}
  </Suspense></PageErrorBoundary>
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
  const staffNavigationRef = useRef(null);
  const staffMenuButtonRef = useRef(null);
  const [userInfo, setUserInfo] = useState({
    first_name: 'User',
    last_name: '',
    username: '',
    user_type: '',
    disabled_pages: [],
    profile_picture: null
  });
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationRefresh, setNotificationRefresh] = useState(0);
  const [notificationItems, setNotificationItems] = useState([]);
  const [notificationError, setNotificationError] = useState('');
  const [issuanceTabTarget, setIssuanceTabTarget] = useState({ tab: 'issued', key: 0 });
  const [propertyTagTarget, setPropertyTagTarget] = useState({ assetId: '', key: 0 });
  const [helperSessionTarget, setHelperSessionTarget] = useState({ sessionId: null, key: 0 });
  const [maintenanceTarget, setMaintenanceTarget] = useState({ stage: 'active', maintenanceLogId: null, key: 0 });
  const [custodianRequestTarget, setCustodianRequestTarget] = useState({ tab: 'returns', requestId: null, key: 0 });
  const [issuanceRefreshKey, setIssuanceRefreshKey] = useState(0);
  const [inspectorTarget, setInspectorTarget] = useState({ status: 'active', key: 0 });
  const [disposalNavigationTarget, setDisposalNavigationTarget] = useState({ tab: 'list', key: 0 });
  const [reportNavigationTarget, setReportNavigationTarget] = useState(null);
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
  const notificationRead = useNotificationReadState(userInfo?.user_id, authenticated);
  const seenNotificationIds = notificationRead.seenIds;
  const markNotificationsSeen = notificationRead.markRead;
  const retryNotifications = () => { notificationRead.retry(); setNotificationRefresh(value => value + 1); };
  const currentMaintenanceTab = MAINTENANCE_TAB_BY_PAGE[currentPage] || '';
  const isNavItemActive = (item) => item.page === currentPage || (Array.isArray(item.children) && item.children.some((child) => isNavItemActive(child)));
  const handleNavSelection = (page) => {
    if (page === 'maintenanceRequests' && canManageAssets) {
      setCustodianRequestTarget(current => ({ tab: 'returns', requestId: null, key: current.key + 1 }));
      setMaintenanceTarget(current => ({ ...current, maintenanceLogId: null }));
    }
    if (page === 'discrepancyValidation') selectReviewSession(0);
    if (page === 'disposalVerification') setDisposalNavigationTarget(current => ({ tab: 'list', key: current.key + 1 }));
    if (page === 'inspectorAssigned') setInspectorTarget(current => ({ status: 'active', key: current.key + 1 }));
    setCurrentPage(page);
  };
  const handleDashboardNavigate = (page, options = {}) => {
    if (page === 'maintenanceRequests' && canManageAssets) {
      setCustodianRequestTarget(current => ({ tab: options.tab === 'transfers' ? 'transfers' : 'returns', requestId: options.transferRequestId || null, key: current.key + 1 }));
    }
    if (page === 'reports' && options.report) {
      setReportNavigationTarget(current => ({ ...options.report, returnTo: options.returnTo, key: (current?.key || 0) + 1 }));
    }
    if (page === 'disposalVerification') {
      setDisposalNavigationTarget(current => ({ ...options, tab: options.tab || 'list', key: current.key + 1 }));
    }
    if (Object.prototype.hasOwnProperty.call(MAINTENANCE_TAB_BY_PAGE, page)) {
      setMaintenanceTarget(current => ({ ...options, stage: options.stage || 'active', maintenanceLogId: options.maintenanceLogId || null, key: current.key + 1 }));
    }
    if (page === 'inspectorAssigned') {
      setInspectorTarget(current => ({ ...options, status: options.status ?? (options.reportId ? '' : 'active'), key: current.key + 1 }));
    }
    if (page === 'clerkInventorySessions' || page === 'inventorySessions') {
      setHelperSessionTarget({ sessionId: options.sessionId || null, key: Date.now() });
      page = 'inventorySessions';
    }
    if (page === 'issuance' && options.tab) {
      setIssuanceTabTarget({ tab: options.tab, overdue: Boolean(options.overdue), key: Date.now() });
    }
    if (page === 'scannedAssets' && options.view) {
      setScannedAssetsTarget({ view: options.view, year: options.year, key: Date.now() });
    }
    if (page === 'discrepancyPreview' && options.issue) {
      setDiscrepancyPreviewTarget({ issue: options.issue, status: options.status || 'all', sessionId: options.sessionId, recordId: options.recordId, key: Date.now() });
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
      setNotificationItems([]);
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
    if (!isMobileViewport || !mobileSidebarOpen) return;
    const nav = staffNavigationRef.current;
    const trigger = staffMenuButtonRef.current;
    if (!nav) return;
    const frame = requestAnimationFrame(() => nav.querySelector('button')?.focus());
    const keydown = event => {
      if (event.key === 'Escape') { event.preventDefault(); setMobileSidebarOpen(false); }
      if (event.key !== 'Tab') return;
      const buttons = [...nav.querySelectorAll('button:not(:disabled)')].filter(button => button.getClientRects().length);
      const first = buttons[0]; const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    nav.addEventListener('keydown', keydown);
    return () => { cancelAnimationFrame(frame); nav.removeEventListener('keydown', keydown); trigger?.focus(); };
  }, [isMobileViewport, mobileSidebarOpen]);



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
    } else if (userInfo.user_type === 'Property Custodian') {
      requests.push([LARAVEL_API_URLS.dashboard, { withCredentials: true }]);
    }

    const timer = window.setTimeout(() => {
      requests.forEach(([url, config]) => {
        prefetchApi(url, config);
      });
    }, 150);

    return () => window.clearTimeout(timer);
  }, [authenticated, canGenerateInventoryReports, canManageAssets, canManageData, canManageUserRecords, canUseInventoryRoutes, canViewMaintenanceLogs, isAdmin, userInfo.user_type]);

  useEffect(() => {
    if (!authenticated) {
      setNotificationItems([]);
      return undefined;
    }

    let isMounted = true;

    const fetchNotifications = async () => {
      setNotificationLoading(true);
      try {
        if (userInfo.user_type === 'End User') {
          const currentUserId = Number(userInfo?.user_id || 0);
          const [alertsResponse, issuanceResponse, transferResponse, lifecycleResponse] = await Promise.all([
            axios.get(LARAVEL_API_URLS.alerts, {
              withCredentials: true,
              params: { action: 'maintenance_logs', limit: 200 }
            }),
            axios.get(LARAVEL_API_URLS.issuance, {
              withCredentials: true,
              params: { end_user_id: userInfo?.end_user_id || currentUserId }
            }),
            axios.get(LARAVEL_API_URLS.transferRequests, { withCredentials: true }),
            axios.get(LARAVEL_API_URLS.lifecycleNotifications, { withCredentials: true })
          ]);

          const maintenanceLogs = Array.isArray(alertsResponse.data?.maintenance_logs) ? alertsResponse.data.maintenance_logs : [];
          const issuedAssets = Array.isArray(issuanceResponse.data) ? issuanceResponse.data : [];

          const requestNotifications = maintenanceLogs
            .filter((log) => Number(log.requested_by_user_id || 0) === currentUserId)
            .map(requestNotification);

          const assignmentNotifications = issuedAssets
            .filter((asset) => Number(asset.status_id || 0) === 2)
            .map((asset) => ({
              id: `asset-${asset.issuance_id || asset.asset_id}`,
              title: 'Asset Assigned to You',
              asset_summary: `${asset.asset_name || 'Asset'} · ${asset.property_number || '-'}`,
              body: `${asset.asset_name || 'Asset'} (${asset.property_number || '-'}) is under your accountability${asset.accountability_reference_number ? ` via ${asset.accountability_reference_number}` : ''}.`,
              date: asset.date_issued,
              tone: 'success',
              target: { type: 'endUserAssets' }
            }));

          const nextItems = [...(lifecycleResponse.data?.notifications || []), ...requestNotifications, ...assignmentNotifications, ...(transferResponse.data?.transfer_requests || []).map(record => transferNotification(record, currentUserId))]
            .sort((left, right) => String(safeDate(right.date)).localeCompare(String(safeDate(left.date))));

          if (isMounted) {
            setNotificationItems(nextItems);
            setNotificationError('');
          }
          return;
        }

        const [alertsResponse, maintenanceResponse, assetsResponse, inventoryMonitorResponse, inventorySessionsResponse, transferResponse, lifecycleResponse] = await Promise.all([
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
          canManageAssets
            ? getCachedApi(LARAVEL_API_URLS.assets, { withCredentials: true })
            : Promise.resolve({ data: { assets: [], registration_assets: [] } }),
          canUseInventoryRoutes && !isClerkInventory
            ? getCachedApi(LARAVEL_API_URLS.inventorySessions, {
              withCredentials: true,
              params: { mode: 'monitor' }
            })
            : Promise.resolve({ data: {} }),
          canUseInventoryRoutes
            ? getCachedApi(LARAVEL_API_URLS.inventorySessions, { withCredentials: true })
            : Promise.resolve({ data: { sessions: [] } }),
          userInfo.user_type === 'Property Custodian' ? axios.get(LARAVEL_API_URLS.transferRequests, { withCredentials: true }) : Promise.resolve({ data: { transfer_requests: [] } }),
          userInfo.user_type === 'Property Custodian' && !disabledPages.includes('alerts') ? axios.get(LARAVEL_API_URLS.lifecycleNotifications, { withCredentials: true }) : Promise.resolve({ data: { notifications: [] } })
        ]);

        const riskAssets = Array.isArray(alertsResponse.data?.risk_assets) ? alertsResponse.data.risk_assets : [];
        const maintenanceLogs = Array.isArray(maintenanceResponse.data?.maintenance_logs) ? maintenanceResponse.data.maintenance_logs : [];
        const registrationAssets = Array.isArray(assetsResponse.data?.registration_assets) ? assetsResponse.data.registration_assets : [];
        const inventoryMonitor = inventoryMonitorResponse.data || {};
        const inventorySessions = Array.isArray(inventorySessionsResponse.data?.sessions) ? inventorySessionsResponse.data.sessions : [];

        const pendingRequestItems = maintenanceLogs
          .filter((log) => ['requested', 'scheduled', 'ongoing'].includes(String(log.maintenance_status || '').trim().toLowerCase()))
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
              target: { page: userInfo.user_type === 'Technician' ? 'maintenanceWork' : 'maintenanceRequests' }
            };
          });

        const criticalAssetItems = riskAssets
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
        const currentInventorySession = inventorySessionsResponse.data?.current_session || inventoryMonitor.joined_session || inventoryMonitor.current_session || null;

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
                target: { page: 'assets', options: { action: 'pending-inspection' } }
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

        const mainInventory = inventorySessions.find(session => session.scope_type === 'all' && !session.parent_inventory_session_id && Number(session.inventory_year) === Number(inventorySessionsResponse.data?.inventory_year))
          || (currentInventorySession?.scope_type === 'all' ? currentInventorySession : null);
        const findingsResponse = isClerkInventory && mainInventory
          ? await axios.get(LARAVEL_API_URLS.inventoryCounts, { withCredentials: true, params: { session_id: mainInventory.inventory_count_session_id, view: 'discrepancies' } })
          : { data: { records: [] } };
        const clerkInventoryItems = isClerkInventory ? buildInventoryNotifications({
          joinedSession: mainInventory,
          discrepancies: findingsResponse.data?.records || [],
          sessions: mainInventory ? [mainInventory] : [],
        }) : [];

        const nextItems = [
          ...(lifecycleResponse.data?.notifications || []),
          ...(transferResponse.data?.transfer_requests || []).filter(record => ['pending', 'approved'].includes(record.status)).map(record => ({ ...transferNotification(record, userInfo.user_id), target: { page: 'maintenanceRequests', options: { tab: 'transfers', transferRequestId: record.transfer_request_id } } })),
          ...custodianAssetItems,
          ...clerkInventoryItems,
          ...(isClerkInventory ? [] : pendingRequestItems),
          ...(isClerkInventory || userInfo.user_type === 'Property Custodian' ? [] : criticalAssetItems)
        ]
          .sort((left, right) => String(safeDate(right.date)).localeCompare(String(safeDate(left.date))));

        if (isMounted) {
          setNotificationItems(nextItems);
          setNotificationError('');
        }
      } catch {
        if (isMounted) {
          setNotificationError('Notifications could not refresh. Please retry.');
        }
      } finally {
        if (isMounted) {
          setNotificationLoading(false);
        }
      }
    };

    fetchNotifications();
    const notificationTimer = window.setInterval(fetchNotifications, 60000);

    return () => {
      window.clearInterval(notificationTimer);
      isMounted = false;
    };
  }, [authenticated, canManageAssets, canUseInventoryRoutes, canViewMaintenanceLogs, isClerkInventory, userInfo?.user_id, userInfo?.end_user_id, userInfo?.user_type, notificationRefresh, disabledPages]);

  const openNotificationTarget = (notification = null, markAsSeen = false) => {
    const notificationId = typeof notification === 'object' ? notification?.id : notification;
    const target = typeof notification === 'object' ? notification?.target : null;

    if (markAsSeen && notificationId) {
      markNotificationsSeen([notificationId]);
    }

    if (target?.type === 'endUserRequests') {
      endUserDashboardRef.current?.openRequestsTab(target.requestId);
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
      endUserDashboardRef.current?.openNotificationsTab();
      return;
    }
    if (isClerkInventory) {
      setCurrentPage(notificationId ? 'discrepancyPreview' : 'notifications');
      return;
    }
    setCurrentPage('alerts');
  };

  const handleLoginSuccess = (userData) => {
    invalidateApiCache();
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
    invalidateApiCache();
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
    return (
      <div className="app-wrapper enduser-app-shell">
        {/* END USER DASHBOARD */}
          <div className="main-layout">
          <DeferredPage minHeight="480px">
            <EndUserDashboard onRefreshNotifications={retryNotifications} notificationItems={notificationItems} notificationLoading={notificationLoading} notificationError={notificationError} notificationReadError={notificationRead.error} notificationMarkingRead={notificationRead.saving} seenNotificationIds={seenNotificationIds} onMarkNotificationsRead={markNotificationsSeen} onOpenNotification={item => openNotificationTarget(item, true)} ref={endUserDashboardRef} userInfo={userInfo} onLogout={handleLogout} onProfileUpdate={handleProfileUpdate} />
          </DeferredPage>
        </div>
      </div>
    );
  }

  // Shared title-card controls for every staff page.
  const accountContext = {
    page: currentPage, userInfo, items: notificationItems, seenIds: seenNotificationIds, loading: notificationLoading,
    notificationError, readError: notificationRead.error, markingRead: notificationRead.saving,
    onMarkNotificationsRead: markNotificationsSeen, onRetryNotifications: retryNotifications,
    notificationsEnabled: showStaffCommunication && !disabledPages.includes('notifications'),
    profileEnabled: canAccessStaffPage(userInfo.user_type, 'settings', disabledPages),
    onProfile: () => setCurrentPage('settings'),
    onOpenNotification: item => openNotificationTarget(item, true),
    onViewAllNotifications: () => openNotificationTarget(),
  };
  return (
    <PageAccountContext.Provider value={accountContext}>
    <div className={`app-wrapper account-app-shell ${userInfo?.user_type === 'Inspector' ? 'inspector-shell' : ''} ${isMobileViewport ? 'mobile-shell' : ''}`}>
      <div
        className={`mobile-sidebar-backdrop ${isMobileViewport && mobileSidebarOpen ? 'visible' : ''}`}
        onClick={() => setMobileSidebarOpen(false)}
        aria-hidden="true"
      ></div>

      <div className="main-layout">
        {/* SIDEBAR */}
        <div id="staff-navigation" ref={staffNavigationRef} inert={isMobileViewport && !mobileSidebarOpen} className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${isMobileViewport && mobileSidebarOpen ? 'mobile-open' : ''}`}>
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={() => isMobileViewport ? setMobileSidebarOpen(false) : setSidebarCollapsed((prev) => !prev)}
            title={isMobileViewport ? 'Close menu' : sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isMobileViewport ? 'Close menu' : sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <span aria-hidden="true">{isMobileViewport ? '\u00d7' : sidebarCollapsed ? '\u203a' : '\u2039'}</span>
          </button>

          <div className="sidebar-brand account-school-brand"><img src="/logo.png" alt="BISU logo" /><div className="brand-text"><h3>Bohol Island State University</h3><p>Candijay Campus</p></div></div>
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
                    className={(currentPage === item.page || (['physicalCountReview', 'conditionVerification'].includes(currentPage) && item.page === 'discrepancyValidation')) ? 'active' : ''}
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
        <div className="content-area" inert={isMobileViewport && mobileSidebarOpen}>
          <div className="account-mobile-menu-bar"><button ref={staffMenuButtonRef} type="button" aria-label="Open menu" aria-expanded={mobileSidebarOpen} aria-controls="staff-navigation" onClick={() => setMobileSidebarOpen(true)}><span aria-hidden="true">&#9776;</span> Menu</button></div>
          {visitedPages.has('dashboard') && (
            <AccountPage active={currentPage === 'dashboard'}>
              <DeferredPage minHeight="420px">
                {isClerkInventory ? (
                  <ClerkDashboard onNavigate={handleDashboardNavigate} userInfo={userInfo} isActive={currentPage === 'dashboard'} />
                ) : isInspector ? (
                  <InspectorModule onNavigate={handleDashboardNavigate} userInfo={userInfo} mode="dashboard" isActive={currentPage === 'dashboard'} />
                ) : (
                  <Dashboard userType={userInfo.user_type} onNavigate={handleDashboardNavigate} />
                )}
              </DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('technicianDashboard') && isTechnicianLikeRole(userInfo.user_type) && (
            <AccountPage active={currentPage === 'technicianDashboard'}>
              <DeferredPage minHeight="420px">
                <TechnicianDashboard onNavigate={handleDashboardNavigate} userInfo={userInfo} />
              </DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('issuance') && (
            <AccountPage active={currentPage === 'issuance'}>
              <DeferredPage><Issuance initialTab={issuanceTabTarget.tab} initialTabKey={issuanceTabTarget.key} initialOverdue={issuanceTabTarget.overdue} refreshKey={issuanceRefreshKey} onOpenTransferRequest={requestId => handleDashboardNavigate('maintenanceRequests', { tab: 'transfers', transferRequestId: requestId })} /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('assets') && (
            <AccountPage active={currentPage === 'assets'}>
              <DeferredPage><Assets onOpenPropertyTag={handleOpenPropertyTag} initialAction={assetActionTarget.action} initialActionKey={assetActionTarget.key} /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('endusers') && (
            <AccountPage active={currentPage === 'endusers'}>
              <DeferredPage><EndUsers /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('datamanagement') && canManageData && (
            <AccountPage active={currentPage === 'datamanagement'}>
              <DeferredPage><DataManagement isActive={currentPage === 'datamanagement'} /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('users') && canManageUserRecords && (
            <AccountPage active={currentPage === 'users'}>
              <DeferredPage><Admin userInfo={userInfo} /></DeferredPage>
            </AccountPage>
          )}
          {(visitedPages.has('inventorySessions') || visitedPages.has('clerkInventorySessions')) && canUseInventoryRoutes && (
            <AccountPage active={['inventorySessions', 'clerkInventorySessions'].includes(currentPage)}>
              <DeferredPage><InventorySessions sessionTarget={helperSessionTarget} userInfo={userInfo} onNavigate={handleDashboardNavigate} isActive={['inventorySessions', 'clerkInventorySessions'].includes(currentPage)} /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('physicalCount') && (
            <AccountPage active={currentPage === 'physicalCount'}>
              <DeferredPage><PhysicalCount userInfo={userInfo} isActive={currentPage === 'physicalCount'} /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('scannedAssets') && (
            <AccountPage active={currentPage === 'scannedAssets'}>
              <DeferredPage><ScannedAssets onNavigate={handleDashboardNavigate} userInfo={userInfo} isActive={currentPage === 'scannedAssets'} initialYear={scannedAssetsTarget.year} initialView={scannedAssetsTarget.view} initialViewKey={scannedAssetsTarget.key} /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('discrepancyPreview') && (
            <AccountPage active={currentPage === 'discrepancyPreview'}>
              <DeferredPage><DiscrepancyPreview userInfo={userInfo} isActive={currentPage === 'discrepancyPreview'} initialSessionId={discrepancyPreviewTarget.sessionId} initialIssue={discrepancyPreviewTarget.issue} initialRecordId={discrepancyPreviewTarget.recordId} initialStatus={discrepancyPreviewTarget.status} initialIssueKey={discrepancyPreviewTarget.key} /></DeferredPage>
            </AccountPage>
          )}
          {(visitedPages.has('physicalCountReview') || visitedPages.has('discrepancyValidation') || visitedPages.has('conditionVerification')) && (
            <AccountPage active={['physicalCountReview', 'discrepancyValidation', 'conditionVerification'].includes(currentPage)}>
              <DeferredPage><DiscrepancyValidation initialTab={currentPage === 'physicalCountReview' ? 'sessions' : undefined} onNavigate={setCurrentPage} userInfo={userInfo} isActive={['physicalCountReview', 'discrepancyValidation', 'conditionVerification'].includes(currentPage)} /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('disposalVerification') && (
            <AccountPage active={currentPage === 'disposalVerification'}>
              <DeferredPage><DisposalVerification navigationTarget={disposalNavigationTarget} userInfo={userInfo} onNavigate={handleDashboardNavigate} isActive={currentPage === 'disposalVerification'} /></DeferredPage>
            </AccountPage>
          )}
          {Object.prototype.hasOwnProperty.call(MAINTENANCE_TAB_BY_PAGE, currentPage) && (
            <DeferredPage><Maintenance userType={userInfo.user_type} initialTab={currentMaintenanceTab} initialWorkTarget={maintenanceTarget} initialRequestTarget={custodianRequestTarget} onTransferCompleted={() => setIssuanceRefreshKey(current => current + 1)} onWorkTargetHandled={() => setMaintenanceTarget(current => ({ ...current, maintenanceLogId: null, action: undefined }))} onTabChange={tab => setCurrentPage(Object.keys(MAINTENANCE_TAB_BY_PAGE).find(page => MAINTENANCE_TAB_BY_PAGE[page] === tab) || 'maintenanceWork')} /></DeferredPage>
          )}
          {visitedPages.has('inspectorAssigned') && (
            <AccountPage active={currentPage === 'inspectorAssigned'}>
              <DeferredPage><InspectorModule key={inspectorTarget.key} initialStatus={inspectorTarget.status} reportTarget={inspectorTarget.reportId ? inspectorTarget : null} assignmentTarget={inspectorTarget.assignmentId ? inspectorTarget : null} onNavigate={handleDashboardNavigate} userInfo={userInfo} mode="assigned" isActive={currentPage === 'inspectorAssigned'} /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('inspectorHistory') && (
            <AccountPage active={currentPage === 'inspectorHistory'}>
              <DeferredPage><InspectorModule onNavigate={handleDashboardNavigate} userInfo={userInfo} mode="history" isActive={currentPage === 'inspectorHistory'} /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('reports') && canGenerateInventoryReports && (
            <AccountPage active={currentPage === 'reports'}>
              <DeferredPage>
                <Reports userType={userInfo.user_type} userInfo={userInfo} isActive={currentPage === 'reports'} navigationTarget={reportNavigationTarget} onNavigate={handleDashboardNavigate} />
              </DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('auditlogs') && canOpenAuditLogs && (
            <AccountPage active={currentPage === 'auditlogs'}>
              <DeferredPage><AuditLogs /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('notifications') && (
            <AccountPage active={currentPage === 'notifications'}>
              <DeferredPage><InventoryRoleNotifications items={notificationItems} loading={notificationLoading} error={notificationError} readError={notificationRead.error} markingRead={notificationRead.saving} seenIds={seenNotificationIds} onRetry={retryNotifications} onMarkRead={markNotificationsSeen} onOpen={item => openNotificationTarget(item, true)} /></DeferredPage>
            </AccountPage>
          )}
          {currentPage === 'alerts' && <DeferredPage><Alerts userType={userInfo.user_type} /></DeferredPage>}
          {visitedPages.has('propertytags') && (
            <AccountPage active={currentPage === 'propertytags'}>
              <DeferredPage><PropertyTags targetAssetId={propertyTagTarget.assetId} targetKey={propertyTagTarget.key} /></DeferredPage>
            </AccountPage>
          )}
          {visitedPages.has('settings') && (
            <AccountPage active={currentPage === 'settings'}>
              <DeferredPage><Settings onProfileUpdate={handleProfileUpdate} userInfo={userInfo} /></DeferredPage>
            </AccountPage>
          )}
        </div>
      </div>
    </div>
    </PageAccountContext.Provider>
  );
}

export default App;
