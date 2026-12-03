export const STAFF_NAV_ITEMS = {
  Admin: [
    { page: 'users', label: 'User Management', icon: 'fas fa-users-cog' },
    { page: 'datamanagement', label: 'Reference Data', icon: 'fas fa-database' },
    { page: 'settings', label: 'System Settings', icon: 'fas fa-cog' },
    { page: 'auditlogs', label: 'Audit Trail', icon: 'fas fa-history' },
  ],
  'Property Custodian': [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'assets', label: 'Assets', icon: 'fas fa-cube' },
    { page: 'propertytags', label: 'Property Tags', icon: 'fas fa-tags' },
    { page: 'issuance', label: 'Issuance', icon: 'fas fa-exchange-alt' },
    { page: 'alerts', label: 'Asset Life Cycle', icon: 'fas fa-exclamation-triangle' },
    { page: 'maintenanceRequests', label: 'Requests', icon: 'fas fa-clipboard-list' },
    { page: 'disposalVerification', label: 'Unserviceable Property', icon: 'fas fa-recycle' },
    { page: 'reports', label: 'Reports', icon: 'fas fa-file-alt' },
  ],
  'Clerk Inventory': [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    {
      page: 'physicalCountGroup',
      label: 'Inventory',
      icon: 'fas fa-qrcode',
      children: [
        { page: 'inventorySessions', label: 'Physical Inventory', icon: 'fas fa-clipboard-check' },
        { page: 'scannedAssets', label: 'Scanned Assets', icon: 'fas fa-list-check' },
        { page: 'discrepancyPreview', label: 'Discrepancy Preview', icon: 'fas fa-search' }
      ]
    },
    { page: 'disposalVerification', label: 'Unserviceable Property', icon: 'fas fa-recycle' },
    { page: 'reports', label: 'Reports', icon: 'fas fa-file-alt' },
  ],
  Technician: [
    { page: 'technicianDashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    {
      page: 'maintenance',
      label: 'Maintenance',
      icon: 'fas fa-tools',
      children: [
        { page: 'maintenanceWork', label: 'Work', icon: 'fas fa-list-check' },
        { page: 'maintenanceCalendar', label: 'Calendar', icon: 'far fa-calendar-alt' },
        { page: 'maintenanceHistory', label: 'History', icon: 'fas fa-history' }
      ]
    },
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
  ],
  Inspector: [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'inspectorAssigned', label: 'My Inspections', icon: 'fas fa-clipboard-list' },
    { page: 'discrepancyValidation', label: 'Inventory Review', icon: 'fas fa-clipboard-check' },
    { page: 'disposalVerification', label: 'Unserviceable Property', icon: 'fas fa-recycle' },
    { page: 'inspectorHistory', label: 'Inspection History', icon: 'fas fa-history' },
  ],
  'End User': [
    { page: 'overview', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'assets', label: 'My Assets', icon: 'fas fa-boxes' },
    { page: 'requests', label: 'My Requests', icon: 'fas fa-clipboard-list' },
  { page: 'notifications', label: 'Notifications', icon: 'far fa-bell' },
    { page: 'profile', label: 'Profile & Settings', icon: 'fas fa-cog' }
  ],
  default: [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
  ]
};

const HEAD_TECHNICIAN_ROLES = new Set(['Head Technician - IT', 'Head Technician - Non-IT']);
const MANAGER_ROLES = new Set(['Admin']);
const USER_MANAGER_ROLES = new Set(['Admin', ...HEAD_TECHNICIAN_ROLES]);
const DATA_MANAGEMENT_ROLES = new Set(['Admin']);
const AUDIT_LOG_ROLES = new Set(['Admin']);
const HIDDEN_ROLE_PAGES = {
  'Clerk Inventory': new Set(['notifications']),
  'Property Custodian': new Set(['physicalCountReview', 'discrepancyValidation', 'conditionVerification']),
};

const itemContainsPage = (item, page) => {
  if (item.page === page) return true;
  if (!Array.isArray(item.children)) return false;
  return item.children.some((child) => itemContainsPage(child, page));
};

const normalizeDisabledPages = (disabledPages = []) => new Set(
  Array.isArray(disabledPages) ? disabledPages.flatMap(page => ['physicalCountReview', 'conditionVerification'].includes(String(page)) ? [String(page), 'discrepancyValidation'] : ['inventorySessions', 'clerkInventorySessions'].includes(String(page)) ? ['inventorySessions', 'clerkInventorySessions'] : [String(page)]) : []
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
  if (page === 'clerkInventorySessions') page = 'inventorySessions';
  if (['physicalCountReview', 'conditionVerification'].includes(page)) page = 'discrepancyValidation';
  if (normalizeDisabledPages(disabledPages).has(page)) {
    return false;
  }

  if (role === 'Admin') {
    return getStaffNavItems(role).some((item) => itemContainsPage(item, page));
  }

  if (['settings'].includes(page)) {
    return true;
  }

  if (HIDDEN_ROLE_PAGES[role]?.has(page)) {
    return true;
  }

  return getStaffNavItems(role).some((item) => itemContainsPage(item, page));
};
