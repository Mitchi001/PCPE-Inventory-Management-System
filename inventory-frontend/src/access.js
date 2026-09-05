export const STAFF_NAV_ITEMS = {
  Admin: [
    { page: 'users', label: 'Users Management', icon: 'fas fa-users-cog' },
    { page: 'datamanagement', label: 'Reference Data', icon: 'fas fa-database' },
    { page: 'settings', label: 'System Settings', icon: 'fas fa-cog' },
    { page: 'auditlogs', label: 'Audit Trail', icon: 'fas fa-history' },
  ],
  'Property Custodian': [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'assets', label: 'Assets', icon: 'fas fa-cube' },
    { page: 'propertytags', label: 'Property Tags', icon: 'fas fa-tags' },
    { page: 'issuance', label: 'Issuance', icon: 'fas fa-exchange-alt' },
    { page: 'maintenanceRequests', label: 'Return Requests', icon: 'fas fa-clipboard-list' },
    { page: 'inspections', label: 'Inspections', icon: 'fas fa-user-check' },
    { page: 'disposalVerification', label: 'Asset Disposal', icon: 'fas fa-recycle' },
    { page: 'alerts', label: 'Asset Life Cycle', icon: 'fas fa-exclamation-triangle' },
    { page: 'reports', label: 'Reports', icon: 'fas fa-file-alt' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' },
  ],
  'Clerk Inventory': [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'inventorySessions', label: 'Inventory Sessions', icon: 'fas fa-clipboard-check' },
    {
      page: 'physicalCountGroup',
      label: 'Physical Inventory',
      icon: 'fas fa-qrcode',
      children: [
        { page: 'clerkInventorySessions', label: 'Start Inventory', icon: 'fas fa-play-circle' },
        { page: 'scannedAssets', label: 'Scanned Assets', icon: 'fas fa-list-check' },
        { page: 'discrepancyPreview', label: 'Discrepancy Preview', icon: 'fas fa-search' }
      ]
    },
    { page: 'reports', label: 'Reports', icon: 'fas fa-file-alt' },
    { page: 'notifications', label: 'Notifications', icon: 'fas fa-bell' }
  ],
  Technician: [
    { page: 'technicianDashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    {
      page: 'maintenance',
      label: 'Maintenance',
      icon: 'fas fa-tools',
      children: [
        { page: 'maintenanceWork', label: "Today's Work", icon: 'fas fa-list-check' },
        { page: 'maintenanceRequests', label: 'Requests', icon: 'fas fa-clipboard-list' },
        { page: 'maintenanceCalendar', label: 'Calendar', icon: 'far fa-calendar-alt' },
        { page: 'maintenanceAssigned', label: 'Assigned Work', icon: 'fas fa-calendar-check' }
      ]
    },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' }
  ],
  'Head Technician - IT': [
    { page: 'technicianDashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'users', label: 'Technicians', icon: 'fas fa-users-cog' },
    {
      page: 'maintenance',
      label: 'Maintenance',
      icon: 'fas fa-tools',
      children: [
        { page: 'maintenanceWorkload', label: 'Technician Workload', icon: 'fas fa-chart-bar' },
        { page: 'maintenanceRequests', label: 'Requests', icon: 'fas fa-clipboard-list' },
        { page: 'maintenanceCalendar', label: 'Calendar', icon: 'far fa-calendar-alt' },
        { page: 'maintenanceAssigned', label: 'Assigned Work', icon: 'fas fa-calendar-check' }
      ]
    },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' }
  ],
  'Head Technician - Non-IT': [
    { page: 'technicianDashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'users', label: 'Technicians', icon: 'fas fa-users-cog' },
    {
      page: 'maintenance',
      label: 'Maintenance',
      icon: 'fas fa-tools',
      children: [
        { page: 'maintenanceWorkload', label: 'Technician Workload', icon: 'fas fa-chart-bar' },
        { page: 'maintenanceRequests', label: 'Requests', icon: 'fas fa-clipboard-list' },
        { page: 'maintenanceCalendar', label: 'Calendar', icon: 'far fa-calendar-alt' },
        { page: 'maintenanceAssigned', label: 'Assigned Work', icon: 'fas fa-calendar-check' }
      ]
    },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' }
  ],
  Inspector: [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'physicalCountReview', label: 'Review Sessions', icon: 'fas fa-clipboard-check' },
    { page: 'discrepancyValidation', label: 'Discrepancies', icon: 'fas fa-check-double' },
    { page: 'conditionVerification', label: 'Condition Review', icon: 'fas fa-stethoscope' },
    { page: 'disposalVerification', label: 'Asset Disposal', icon: 'fas fa-recycle' },
    { page: 'inspectorAssigned', label: 'Assigned Inspections', icon: 'fas fa-clipboard-list' },
    { page: 'inspectorHistory', label: 'Inspection History', icon: 'fas fa-history' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' }
  ],
  'End User': [
    { page: 'overview', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'assets', label: 'My Assets', icon: 'fas fa-boxes' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' },
    { page: 'requests', label: 'Requests & Alerts', icon: 'far fa-bell' },
    { page: 'profile', label: 'Profile & Settings', icon: 'fas fa-cog' }
  ],
  default: [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' }
  ]
};

const HEAD_TECHNICIAN_ROLES = new Set(['Head Technician - IT', 'Head Technician - Non-IT']);
const MANAGER_ROLES = new Set(['Admin']);
const USER_MANAGER_ROLES = new Set(['Admin', ...HEAD_TECHNICIAN_ROLES]);
const DATA_MANAGEMENT_ROLES = new Set(['Admin']);
const AUDIT_LOG_ROLES = new Set(['Admin']);
const HIDDEN_ROLE_PAGES = {
  'Property Custodian': new Set(['physicalCountReview', 'discrepancyValidation', 'conditionVerification']),
};

const itemContainsPage = (item, page) => {
  if (item.page === page) return true;
  if (!Array.isArray(item.children)) return false;
  return item.children.some((child) => itemContainsPage(child, page));
};

const normalizeDisabledPages = (disabledPages = []) => new Set(
  Array.isArray(disabledPages) ? disabledPages.map((page) => String(page)) : []
);

const filterDisabledItems = (items, disabledSet) => items
  .map((item) => {
    if (disabledSet.has(item.page)) return null;
    if (!Array.isArray(item.children)) return item;

    const children = filterDisabledItems(item.children, disabledSet);
    return children.length > 0 ? { ...item, children } : null;
  })
  .filter(Boolean);

export const getStaffNavItems = (role, disabledPages = []) => {
  const items = STAFF_NAV_ITEMS[role] || STAFF_NAV_ITEMS.default;
  return filterDisabledItems(items, normalizeDisabledPages(disabledPages));
};

export const canManageUsers = (role) => USER_MANAGER_ROLES.has(role);

export const canManageDataManagement = (role) => DATA_MANAGEMENT_ROLES.has(role);

export const canManageSystemSettings = (role) => MANAGER_ROLES.has(role);

export const canViewAuditLogs = (role) => AUDIT_LOG_ROLES.has(role);

export const canAccessStaffPage = (role, page, disabledPages = []) => {
  if (normalizeDisabledPages(disabledPages).has(page)) {
    return false;
  }

  if (role === 'Admin') {
    return getStaffNavItems(role).some((item) => itemContainsPage(item, page));
  }

  if (['settings', 'messages'].includes(page)) {
    return true;
  }

  if (HIDDEN_ROLE_PAGES[role]?.has(page)) {
    return true;
  }

  return getStaffNavItems(role).some((item) => itemContainsPage(item, page));
};
