export const STAFF_NAV_ITEMS = {
  Admin: [
    { page: 'users', label: 'Users Management', icon: 'fas fa-users-cog' },
    { page: 'maintenance', label: 'Maintenance', icon: 'fas fa-tools' },
  ],
  'Property Custodian': [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'assets', label: 'Assets', icon: 'fas fa-cube' },
    { page: 'issuance', label: 'Issuance', icon: 'fas fa-exchange-alt' },
    { page: 'inventorySessions', label: 'Inventory Sessions', icon: 'fas fa-clipboard-check' },
    { page: 'inspections', label: 'Inspections', icon: 'fas fa-user-check' },
    { page: 'disposalVerification', label: 'Disposal Verification', icon: 'fas fa-recycle' },
    { page: 'reports', label: 'Reports', icon: 'fas fa-file-alt' },
    { page: 'alerts', label: 'Asset Life Cycle', icon: 'fas fa-exclamation-triangle' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' },
    { page: 'propertytags', label: 'Property Tags', icon: 'fas fa-tags' },
    { page: 'endusers', label: 'End Users', icon: 'fas fa-user-graduate' },
    { page: 'datamanagement', label: 'Data Management', icon: 'fas fa-database' }
  ],
  'Clerk Inventory': [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    {
      page: 'physicalCountGroup',
      label: 'Physical Count',
      icon: 'fas fa-qrcode',
      children: [
        { page: 'clerkInventorySessions', label: 'Start Count', icon: 'fas fa-play-circle' },
        { page: 'scannedAssets', label: 'Scanned Assets', icon: 'fas fa-list-check' },
        { page: 'discrepancyPreview', label: 'Discrepancy Preview', icon: 'fas fa-search' }
      ]
    },
    { page: 'notifications', label: 'Notifications', icon: 'fas fa-bell' },
    { page: 'settings', label: 'My Profile', icon: 'fas fa-user-circle' }
  ],
  Technician: [
    { page: 'technicianDashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'maintenance', label: 'Maintenance', icon: 'fas fa-tools' },
    { page: 'maintenanceScan', label: 'Scan Asset', icon: 'fas fa-qrcode' },
    { page: 'reports', label: 'Reports', icon: 'fas fa-chart-line' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' },
    { page: 'settings', label: 'My Profile', icon: 'fas fa-user-circle' }
  ],
  Inspector: [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'inspectorAssigned', label: 'Assigned Inspections', icon: 'fas fa-clipboard-list' },
    { page: 'inspectorHistory', label: 'Inspection History', icon: 'fas fa-history' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' },
    { page: 'settings', label: 'My Profile', icon: 'fas fa-user-circle' }
  ],
  'End User': [
    { page: 'overview', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'assets', label: 'My Assets', icon: 'fas fa-boxes' },
    { page: 'documents', label: 'My Documents', icon: 'fas fa-folder-open' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' },
    { page: 'requests', label: 'Requests & Alerts', icon: 'far fa-bell' },
    { page: 'profile', label: 'Profile & Settings', icon: 'fas fa-cog' }
  ],
  default: [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' }
  ]
};

const MANAGER_ROLES = new Set(['Admin']);
const DATA_MANAGEMENT_ROLES = new Set(['Admin', 'Property Custodian']);
const AUDIT_LOG_ROLES = new Set(['Admin']);
const HIDDEN_ROLE_PAGES = {
  Admin: new Set(['physicalCountReview']),
  'Property Custodian': new Set(['physicalCountReview']),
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

export const canManageUsers = (role) => MANAGER_ROLES.has(role);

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
