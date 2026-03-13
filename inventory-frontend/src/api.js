export const LEGACY_API_BASE_URL = 'http://localhost/PCPE-Inventory-Management-System/api';
export const LARAVEL_API_BASE_URL = 'http://localhost:8000/api';

export const LEGACY_API_URLS = {
  settings: `${LEGACY_API_BASE_URL}/settings.php`,
};

export const LARAVEL_API_URLS = {
  auth: `${LARAVEL_API_BASE_URL}/auth`,
  settings: `${LARAVEL_API_BASE_URL}/settings`,
  assets: `${LARAVEL_API_BASE_URL}/assets`,
  dashboard: `${LARAVEL_API_BASE_URL}/dashboard`,
  users: `${LARAVEL_API_BASE_URL}/users`,
  endUsers: `${LARAVEL_API_BASE_URL}/end-users`,
  issuance: `${LARAVEL_API_BASE_URL}/issuance`,
  dataManagement: `${LARAVEL_API_BASE_URL}/data-management`,
  messages: `${LARAVEL_API_BASE_URL}/messages`,
  reports: `${LARAVEL_API_BASE_URL}/reports`,
};
