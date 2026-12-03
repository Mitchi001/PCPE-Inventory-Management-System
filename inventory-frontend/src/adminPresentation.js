import { accountPasswordStatus } from './accountPasswordStatus.js';
import { notificationDate } from './notificationPresentation.js';
import { STAFF_NAV_ITEMS } from './access.js';

export const permissionSignature = pages => JSON.stringify([...new Set(pages || [])].sort());
export const accountCounts = users => ({
  active: users.filter(user => Number(user.status_id) === 16).length,
  inactive: users.filter(user => Number(user.status_id) === 17).length,
  temporary: users.filter(user => accountPasswordStatus(user.password_status).state === 'temporary').length,
});
export const matchesAccount = (user, { search = '', role = '', status = '', password = '' }) => {
  const text = [user.first_name, user.middle_name, user.last_name, user.username, user.email].filter(Boolean).join(' ').toLowerCase();
  return (!search.trim() || text.includes(search.trim().toLowerCase())) && (!role || String(user.user_type_id) === role)
    && (!status || String(user.status_id) === status) && (!password || accountPasswordStatus(user.password_status).state === password);
};

const groupForPage = page => {
  if (page.startsWith('maintenance')) return 'Maintenance';
  if (['inventorySessions', 'clerkInventorySessions', 'scannedAssets', 'discrepancyPreview', 'discrepancyValidation', 'physicalCount'].includes(page)) return 'Inventory';
  if (['assets', 'issuance', 'propertytags', 'alerts', 'disposalVerification', 'documents'].includes(page)) return 'Assets and accountability';
  if (['inspectorAssigned', 'inspectorHistory'].includes(page)) return 'Inspections';
  if (page === 'reports') return 'Reports';
  return 'Workspace and account';
};
export const groupPermissions = items => {
  const groups = new Map();
  const add = item => {
    if (item.children) { item.children.forEach(add); return; }
    const label = groupForPage(item.page);
    groups.set(label, [...(groups.get(label) || []), item]);
  };
  items.forEach(add);
  return [...groups].map(([label, pages]) => ({ label, pages }));
};

export const REFERENCE_GROUPS = [
  { label: 'Organization', types: ['department', 'office', 'location'] },
  { label: 'Asset Setup', types: ['category', 'article', 'unit_of_measure'] },
  { label: 'Funds & Suppliers', types: ['fund', 'supplier'] },
];

const pageLabels = {};
const visit = items => items.forEach(item => { if (item.children) visit(item.children); else if (!pageLabels[item.page]) pageLabels[item.page] = item.label; });
Object.values(STAFF_NAV_ITEMS).forEach(visit);
export const adminFieldLabel = key => ({ user_type_id: 'Role', target_user_type_id: 'Role', status_id: 'Account status', technician_specialization: 'Technician specialization', target_user_id: 'Affected user ID', changed_fields: 'Updated fields', changed_settings: 'Updated settings', disabled_pages_before: 'Restricted pages before', disabled_pages_after: 'Restricted pages after', access_changes: 'Access changes' }[key] || pageLabels[key] || key.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' '));
export const auditValue = (field, value, roles = {}) => {
  if (value == null || value === '') return 'Not recorded';
  if (['user_type_id', 'target_user_type_id'].includes(field)) return roles[value] || `Unknown role (ID ${value})`;
  if (field === 'status_id') return ({ 16: 'Active', 17: 'Inactive' }[value] || `Unknown status (ID ${value})`);
  if (field === 'technician_specialization') return ({ it: 'IT Equipment', non_it: 'Furniture / Non-IT Equipment' }[value] || String(value));
  if (Array.isArray(value)) return value.map(item => typeof item === 'string' ? adminFieldLabel(item) : JSON.stringify(item)).join(', ') || 'None';
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
};
export const auditDetails = record => {
  try { const parsed = typeof record.details === 'string' ? JSON.parse(record.details) : record.details; return parsed && typeof parsed === 'object' ? parsed : { details: parsed }; }
  catch { return { details: record.details }; }
};
export const auditSummary = (record, roles = {}) => {
  const changes = auditDetails(record).access_changes;
  if (!changes || typeof changes !== 'object') return '';
  return Object.entries(changes).map(([field, change]) => `${adminFieldLabel(field)} changed: ${auditValue(field, change?.before, roles)} → ${auditValue(field, change?.after, roles)}`).join(' · ');
};
export const formatAuditTime = value => {
  const date = notificationDate(value);
  return date ? new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date) + ' PHT' : 'Not recorded';
};
