export const STAFF_NAV_ITEMS = {
  Admin: [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'inventorySessions', label: 'Inventory Sessions', icon: 'fas fa-clipboard-check' },
    { page: 'reports', label: 'Reports', icon: 'fas fa-chart-line' },
    { page: 'auditlogs', label: 'Audit Logs', icon: 'fas fa-clipboard-list' },
    { page: 'alerts', label: 'Near End-of-Life', icon: 'fas fa-exclamation-triangle' },
    { page: 'maintenance', label: 'Maintenance', icon: 'fas fa-tools' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' },
    { page: 'propertytags', label: 'Property Tags', icon: 'fas fa-tags' },
    { page: 'users', label: 'Users Management', icon: 'fas fa-users-cog' }
  ],
  'Property Custodian': [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'assets', label: 'Assets', icon: 'fas fa-cube' },
    { page: 'issuance', label: 'Issuance', icon: 'fas fa-exchange-alt' },
    { page: 'inventorySessions', label: 'Inventory Sessions', icon: 'fas fa-clipboard-check' },
    { page: 'reports', label: 'Reports', icon: 'fas fa-file-alt' },
    { page: 'alerts', label: 'Near End-of-Life', icon: 'fas fa-exclamation-triangle' },
    { page: 'maintenance', label: 'Maintenance', icon: 'fas fa-tools' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' },
    { page: 'propertytags', label: 'Property Tags', icon: 'fas fa-tags' },
    { page: 'endusers', label: 'End Users', icon: 'fas fa-user-graduate' },
    { page: 'datamanagement', label: 'Data Management', icon: 'fas fa-database' },
    { page: 'users', label: 'Users Management', icon: 'fas fa-users-cog' }
  ],
  'Clerk Inventory': [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    {
      page: 'physicalCountGroup',
      label: 'Physical Count',
      icon: 'fas fa-qrcode',
      children: [
        { page: 'clerkInventorySessions', label: 'Join Session', icon: 'fas fa-link' },
        { page: 'physicalCount', label: 'Scan Assets', icon: 'fas fa-camera-retro' },
        { page: 'scannedAssets', label: 'Scanned Assets', icon: 'fas fa-list-check' },
        { page: 'discrepancyPreview', label: 'Discrepancy Preview', icon: 'fas fa-search' }
      ]
    },
    { page: 'notifications', label: 'Notifications', icon: 'fas fa-bell' },
    { page: 'settings', label: 'My Profile', icon: 'fas fa-user-circle' }
  ],
  Inspector: [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'physicalCountReview', label: 'Physical Count Review', icon: 'fas fa-clipboard-check' },
    { page: 'discrepancyValidation', label: 'Discrepancy Validation', icon: 'fas fa-check-double' },
    { page: 'conditionVerification', label: 'Condition Verification', icon: 'fas fa-stethoscope' },
    { page: 'disposalVerification', label: 'Disposal Verification', icon: 'fas fa-recycle' },
    { page: 'reports', label: 'Reports', icon: 'fas fa-file-alt' },
    { page: 'notifications', label: 'Notifications', icon: 'fas fa-bell' },
    { page: 'settings', label: 'My Profile', icon: 'fas fa-user-circle' }
  ],
  default: [
    { page: 'dashboard', label: 'Dashboard', icon: 'fas fa-th-large' },
    { page: 'messages', label: 'Messages', icon: 'fas fa-comments' }
  ]
};

const MANAGER_ROLES = new Set(['Admin', 'Property Custodian']);
const AUDIT_LOG_ROLES = new Set(['Admin']);

const itemContainsPage = (item, page) => {
  if (item.page === page) return true;
  if (!Array.isArray(item.children)) return false;
  return item.children.some((child) => itemContainsPage(child, page));
};

export const getStaffNavItems = (role) => STAFF_NAV_ITEMS[role] || STAFF_NAV_ITEMS.default;

export const canManageUsers = (role) => MANAGER_ROLES.has(role);

export const canManageDataManagement = (role) => MANAGER_ROLES.has(role);

export const canManageSystemSettings = (role) => MANAGER_ROLES.has(role);

export const canViewAuditLogs = (role) => AUDIT_LOG_ROLES.has(role);

export const canAccessStaffPage = (role, page) => {
  if (['settings', 'messages'].includes(page)) {
    return true;
  }

  return getStaffNavItems(role).some((item) => itemContainsPage(item, page));
};
