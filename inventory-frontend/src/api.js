import axios from 'axios';

const defaultApiHost =
  typeof window !== 'undefined' && window.location.hostname
    ? window.location.hostname
    : 'localhost';

export const LARAVEL_API_BASE_URL = (
  import.meta.env.VITE_LARAVEL_API_BASE_URL || `http://${defaultApiHost}:8000/api`
).replace(/\/+$/, '');

export const LARAVEL_API_URLS = {
  unserviceableAssets: `${LARAVEL_API_BASE_URL}/unserviceable-assets`,
  auth: `${LARAVEL_API_BASE_URL}/auth`,
  settings: `${LARAVEL_API_BASE_URL}/settings`,
  assets: `${LARAVEL_API_BASE_URL}/assets`,
  dashboard: `${LARAVEL_API_BASE_URL}/dashboard`,
  users: `${LARAVEL_API_BASE_URL}/users`,
  endUsers: `${LARAVEL_API_BASE_URL}/end-users`,
  issuance: `${LARAVEL_API_BASE_URL}/issuance`,
  transferRequests: `${LARAVEL_API_BASE_URL}/transfer-requests`,
  dataManagement: `${LARAVEL_API_BASE_URL}/data-management`,
  reports: `${LARAVEL_API_BASE_URL}/reports`,
  returnReceipts: `${LARAVEL_API_BASE_URL}/return-receipts`,
  alerts: `${LARAVEL_API_BASE_URL}/alerts`,
  lifecycleRules: `${LARAVEL_API_BASE_URL}/lifecycle-rules`,
  lifecycleNotifications: `${LARAVEL_API_BASE_URL}/lifecycle-notifications`,
  notificationReadState: `${LARAVEL_API_BASE_URL}/notification-read-state`,
  lifecycleReviews: `${LARAVEL_API_BASE_URL}/lifecycle-reviews`,
  inventorySessions: `${LARAVEL_API_BASE_URL}/inventory-sessions`,
  inventoryCounts: `${LARAVEL_API_BASE_URL}/inventory-counts`,
  inventoryRescans: `${LARAVEL_API_BASE_URL}/inventory-rescans`,
  physicalVerifications: `${LARAVEL_API_BASE_URL}/physical-verifications`,
  inspections: `${LARAVEL_API_BASE_URL}/inspections`,
};

const AUTH_EXPIRED_EVENT = 'pcpe-auth-expired';
let unauthorizedInterceptorInstalled = false;
let cacheGeneration = 0;

const emitAuthExpired = () => {
  if (typeof window === 'undefined') return;
  invalidateApiCache();
  window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
};

export const installUnauthorizedInterceptor = () => {
  if (unauthorizedInterceptorInstalled) {
    return;
  }

  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      if (Number(error?.response?.status || 0) === 401) {
        emitAuthExpired();
      }

      return Promise.reject(error);
    }
  );

  unauthorizedInterceptorInstalled = true;
};

export const addAuthExpiredListener = (listener) => {
  if (typeof window === 'undefined') {
    return () => {};
  }

  window.addEventListener(AUTH_EXPIRED_EVENT, listener);
  return () => window.removeEventListener(AUTH_EXPIRED_EVENT, listener);
};

const DEFAULT_CACHE_TTL_MS = 30000;
const responseCache = new Map();
const inflightRequests = new Map();

const normalizeValue = (value) => {
  if (Array.isArray(value)) {
    return value.map(normalizeValue);
  }

  if (value && typeof value === 'object') {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        acc[key] = normalizeValue(value[key]);
        return acc;
      }, {});
  }

  return value;
};

const buildCacheKey = (url, config = {}) =>
  JSON.stringify({
    url,
    params: normalizeValue(config.params || {}),
    withCredentials: Boolean(config.withCredentials),
  });

export const getCachedApi = async (url, config = {}, options = {}) => {
  const { ttlMs = DEFAULT_CACHE_TTL_MS, forceRefresh = false } = options;
  const key = buildCacheKey(url, config);
  const now = Date.now();
  const cached = responseCache.get(key);

  if (!forceRefresh && cached && now - cached.timestamp < ttlMs) {
    return cached.response;
  }

  if (!forceRefresh && inflightRequests.has(key)) {
    return inflightRequests.get(key);
  }

  const generation = cacheGeneration;
  const request = axios
    .get(url, config)
    .then((response) => {
      if (generation === cacheGeneration) {
        responseCache.set(key, { response, timestamp: Date.now() });
        inflightRequests.delete(key);
      }
      return response;
    })
    .catch((error) => {
      if (generation === cacheGeneration) inflightRequests.delete(key);
      throw error;
    });

  inflightRequests.set(key, request);
  return request;
};

export const prefetchApi = (url, config = {}, options = {}) =>
  getCachedApi(url, config, options).catch(() => null);

export const invalidateApiCache = (urlPrefix = '') => {
  cacheGeneration += 1;
  inflightRequests.clear();
  for (const key of responseCache.keys()) {
    if (key.includes(`"url":"${urlPrefix}`)) {
      responseCache.delete(key);
    }
  }

  for (const key of inflightRequests.keys()) {
    if (key.includes(`"url":"${urlPrefix}`)) {
      inflightRequests.delete(key);
    }
  }
};
