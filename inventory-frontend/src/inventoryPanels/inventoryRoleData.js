import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { invalidateApiCache, LARAVEL_API_URLS } from '../api';

const FALLBACK_CONDITION_OPTIONS = [
  { value: '1', label: 'New' },
  { value: '2', label: 'Good' },
  { value: '3', label: 'Fair' },
  { value: '4', label: 'Poor' },
  { value: '5', label: 'Unserviceable' }
];

const INVENTORY_ALLOWED_ROLES = new Set(['Property Custodian', 'Clerk Inventory', 'Inspector']);

const sortSessions = (sessions) =>
  [...sessions].sort((left, right) => {
    const leftActive = Number(left.status_id) === 13 ? 1 : 0;
    const rightActive = Number(right.status_id) === 13 ? 1 : 0;
    if (leftActive !== rightActive) return rightActive - leftActive;
    return Number(right.inventory_count_session_id || 0) - Number(left.inventory_count_session_id || 0);
  });

const isUnauthorizedError = (error) => Number(error?.response?.status || 0) === 401;

export const canUseInventoryWorkflow = (userInfo) =>
  Boolean(userInfo?.user_id) && INVENTORY_ALLOWED_ROLES.has(String(userInfo?.user_type || ''));

const getInventoryErrorMessage = (error, fallback) =>
  isUnauthorizedError(error)
    ? 'Your session has expired. Please log in again.'
    : (error?.response?.data?.message || fallback);

export const getConditionTone = (label = '') => {
  const normalized = String(label).trim().toLowerCase();
  if (['new', 'good', 'matched'].includes(normalized)) return 'green';
  if (['fair', 'pending', 'needs review'].includes(normalized)) return 'yellow';
  if (['poor', 'unserviceable', 'condemned', 'rejected', 'mismatch'].some((keyword) => normalized.includes(keyword))) return 'red';
  return 'blue';
};

export const getConditionLabel = (record = {}) =>
  record.observed_condition_label
  || record.recorded_condition_label
  || '-';

export const normalizeInventoryText = (value) => String(value || '').trim().toLowerCase();

export const getSessionScopeParts = (session = {}) => {
  const fallbackLabel = session.scope_label || '-';
  const scopeType = String(session.scope_type || '').trim();
  const prefix = scopeType
    ? `${scopeType.charAt(0).toUpperCase()}${scopeType.slice(1).toLowerCase()}`
    : 'Scope';

  if (normalizeInventoryText(scopeType) !== 'office') {
    return {
      prefix,
      names: [String(session.scope_value || fallbackLabel).replace(/^Department:\s*/i, '').replace(/^Office:\s*/i, '')],
      fallbackLabel
    };
  }

  let scopeMeta = null;
  try {
    scopeMeta = JSON.parse(String(session.scope_meta || ''));
  } catch {
    scopeMeta = null;
  }

  const names = Array.isArray(scopeMeta?.offices)
    ? scopeMeta.offices.map((office) => office.office_name).filter(Boolean)
    : [];

  return {
    prefix,
    names: names.length > 0
      ? names
      : [String(session.scope_value || fallbackLabel).replace(/^Office:\s*/i, '')],
    fallbackLabel
  };
};

export const formatSessionScopePreview = (session = {}, visibleCount = 2) => {
  const scope = getSessionScopeParts(session);
  const visible = scope.names.slice(0, visibleCount);
  const hiddenCount = Math.max(0, scope.names.length - visible.length);

  if (scope.names.length <= 1) {
    return scope.fallbackLabel;
  }

  return `${scope.prefix}: ${visible.join(', ')}${hiddenCount > 0 ? `, +${hiddenCount} more` : ''}`;
};

export const getSessionClerkNames = (session = {}) => {
  const groupedNames = String(session.assigned_clerk_names || '')
    .split('||')
    .map((name) => name.trim())
    .filter(Boolean);

  if (groupedNames.length > 0) return groupedNames;
  return session.assigned_clerk_name ? [session.assigned_clerk_name] : [];
};

export const formatSessionClerkPreview = (session = {}, visibleCount = 1) => {
  const names = getSessionClerkNames(session);
  if (names.length === 0) return '-';

  const visible = names.slice(0, visibleCount);
  const hiddenCount = Math.max(0, names.length - visible.length);
  return `${visible.join(', ')}${hiddenCount > 0 ? `, +${hiddenCount} more` : ''}`;
};

export const getDiscrepancyType = (record = {}) => {
  if (!record || record.asset_id === null || String(record.scan_status_label || '').toLowerCase().includes('unregistered')) {
    return 'Missing / Unregistered';
  }

  if (Number(record.is_duplicate) === 1) return 'Duplicate Scan';
  if (Number(record.is_location_match) === 0) return 'Location Mismatch';
  if (Number(record.is_condition_match) === 0) return 'Condition Mismatch';
  return 'For Review';
};

export const getExpectedValue = (record = {}) => {
  const type = getDiscrepancyType(record);
  if (type === 'Location Mismatch') return record.expected_location_name || '-';
  if (type === 'Condition Mismatch') return record.recorded_condition_label || '-';
  if (type === 'Duplicate Scan') return 'Single scan record';
  if (type === 'Missing / Unregistered') return record.property_number || 'Registered asset';
  return record.scan_status_label || '-';
};

export const getObservedValue = (record = {}) => {
  const type = getDiscrepancyType(record);
  if (type === 'Location Mismatch') return record.scanned_location_name || '-';
  if (type === 'Condition Mismatch') return record.observed_condition_label || '-';
  if (type === 'Duplicate Scan') return 'Repeated scan';
  if (type === 'Missing / Unregistered') return record.qr_code_string || 'Unregistered QR';
  return record.scan_status_label || '-';
};

export const useInventoryConditionRates = (enabled = true) => {
  const [conditionOptions, setConditionOptions] = useState(FALLBACK_CONDITION_OPTIONS);

  useEffect(() => {
    if (!enabled) return undefined;

    let isMounted = true;

    const fetchConditions = async () => {
      try {
        const response = await axios.get(LARAVEL_API_URLS.issuance, { withCredentials: true });
        const nextOptions = Array.isArray(response.data?.condition_rates)
          ? response.data.condition_rates.map((item) => ({
            value: String(item.condition_rate_id),
            label: item.condition_label
          }))
          : FALLBACK_CONDITION_OPTIONS;

        if (isMounted && nextOptions.length > 0) {
          setConditionOptions(nextOptions);
        }
      } catch {
        if (isMounted) {
          setConditionOptions(FALLBACK_CONDITION_OPTIONS);
        }
      }
    };

    fetchConditions();

    return () => {
      isMounted = false;
    };
  }, [enabled]);

  return conditionOptions;
};

export const useInventorySessionsData = (userInfo, options = {}) => {
  const { refreshMs = 0, enabled = true } = options;
  const [inventoryYear, setInventoryYear] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [currentSession, setCurrentSession] = useState(null);
  const [joinedSessionId, setJoinedSessionId] = useState(0);
  const [joinedSession, setJoinedSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);
  const authBlockedRef = useRef(false);
  const shouldLoad = enabled && canUseInventoryWorkflow(userInfo);

  const loadSessions = useCallback(async ({ silent = false } = {}) => {
    if (!shouldLoad || authBlockedRef.current) {
      setLoading(false);
      return;
    }

    if (!silent) setLoading(true);
    try {
      const response = await axios.get(LARAVEL_API_URLS.inventorySessions, {
        withCredentials: true
      });

      const rawSessions = Array.isArray(response.data?.sessions) ? response.data.sessions : [];
      const nextSessions = sortSessions(rawSessions);
      const nextCurrentSession = response.data?.current_session || null;
      const nextCurrentSessionId = Number(nextCurrentSession?.inventory_count_session_id || 0);
      const nextCurrentStatusId = Number(nextCurrentSession?.status_id || 0);
      const nextJoinedSessionId = nextCurrentStatusId === 13
        ? nextCurrentSessionId
        : Number(response.data?.joined_session_id || 0);
      const nextJoinedSession = nextCurrentStatusId === 13
        ? nextCurrentSession
        : (
            response.data?.joined_session
            || nextSessions.find((item) => Number(item.inventory_count_session_id) === nextJoinedSessionId)
            || null
          );

      setInventoryYear(Number(response.data?.inventory_year) || null);
      setSessions(nextSessions);
      setCurrentSession(nextCurrentSession);
      setJoinedSessionId(nextJoinedSessionId);
      setJoinedSession(nextJoinedSession);
      setError('');
    } catch (fetchError) {
      setError(getInventoryErrorMessage(fetchError, 'Unable to load inventory sessions.'));
      setSessions([]);
      setCurrentSession(null);
      setJoinedSessionId(0);
      setJoinedSession(null);
      if (isUnauthorizedError(fetchError)) {
        authBlockedRef.current = true;
      }
    } finally {
      setLoading(false);
    }
  }, [shouldLoad]);

  useEffect(() => {
    if (!shouldLoad) {
      setLoading(false);
      return;
    }

    authBlockedRef.current = false;
    loadSessions();
  }, [shouldLoad, userInfo?.user_id, loadSessions]);

  useEffect(() => {
    if (!refreshMs || !shouldLoad || authBlockedRef.current) return undefined;

    const timer = window.setInterval(() => {
      loadSessions({ silent: true });
    }, refreshMs);

    return () => window.clearInterval(timer);
  }, [loadSessions, refreshMs, shouldLoad]);

  const joinSession = useCallback(async (sessionId) => {
    if (!shouldLoad) {
      return { success: false, message: 'Your session is not ready yet.' };
    }

    setJoining(true);
    try {
      const response = await axios.post(
        LARAVEL_API_URLS.inventorySessions,
        {
          action: 'join',
          session_id: Number(sessionId)
        },
        { withCredentials: true }
      );

      invalidateApiCache(LARAVEL_API_URLS.inventorySessions);
      invalidateApiCache(LARAVEL_API_URLS.inventoryCounts);
      setJoinedSessionId(Number(response.data?.joined_session_id || 0));
      setJoinedSession(response.data?.joined_session || null);
      await loadSessions();
      return { success: true, message: response.data?.message || 'Session joined successfully.' };
    } catch (joinError) {
      return {
        success: false,
        message: getInventoryErrorMessage(joinError, 'Unable to join session.')
      };
    } finally {
      setJoining(false);
    }
  }, [loadSessions, shouldLoad]);

  const updateSessionStatus = useCallback(async (sessionId, action) => {
    if (!shouldLoad) {
      return { success: false, message: 'Your session is not ready yet.' };
    }

    setJoining(true);
    try {
      const response = await axios.post(
        LARAVEL_API_URLS.inventorySessions,
        {
          action,
          session_id: Number(sessionId)
        },
        { withCredentials: true }
      );

      invalidateApiCache(LARAVEL_API_URLS.inventorySessions);
      invalidateApiCache(LARAVEL_API_URLS.inventoryCounts);
      await loadSessions();
      return { success: true, message: response.data?.message || 'Count updated successfully.' };
    } catch (statusError) {
      return {
        success: false,
        message: getInventoryErrorMessage(statusError, 'Unable to update count.')
      };
    } finally {
      setJoining(false);
    }
  }, [loadSessions, shouldLoad]);

  return {
    sessions,
    inventoryYear,
    currentSession,
    joinedSessionId,
    joinedSession,
    loading,
    joining,
    error,
    refresh: loadSessions,
    joinSession,
    updateSessionStatus
  };
};

export const useInventoryCountRecords = ({ sessionId, view = 'scans', enabled = true, refreshMs = 0 }) => {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState('');
  const authBlockedRef = useRef(false);
  const hasLoadedRef = useRef(false);

  const loadRecords = useCallback(async ({ silent = false } = {}) => {
    if (!enabled || (!sessionId && view !== 'review') || authBlockedRef.current) {
      setRecords([]);
      setLoading(false);
      hasLoadedRef.current = false;
      return;
    }

    if (!silent && !hasLoadedRef.current) {
      setLoading(true);
    }
    try {
      const response = await axios.get(LARAVEL_API_URLS.inventoryCounts, {
        withCredentials: true,
        params: {
          session_id: Number(sessionId),
          view
        }
      });

      setRecords(Array.isArray(response.data?.records) ? response.data.records : []);
      setError('');
      hasLoadedRef.current = true;
    } catch (fetchError) {
      setError(getInventoryErrorMessage(fetchError, 'Unable to load inventory records.'));
      if (!hasLoadedRef.current) {
        setRecords([]);
      }
      if (isUnauthorizedError(fetchError)) {
        authBlockedRef.current = true;
      }
    } finally {
      setLoading(false);
    }
  }, [enabled, sessionId, view]);

  useEffect(() => {
    if (!enabled || (!sessionId && view !== 'review')) {
      setLoading(false);
      authBlockedRef.current = false;
      hasLoadedRef.current = false;
      return;
    }

    authBlockedRef.current = false;
    loadRecords();
  }, [enabled, loadRecords, sessionId, view]);

  useEffect(() => {
    if (!refreshMs || !enabled || (!sessionId && view !== 'review') || authBlockedRef.current) return undefined;

    const timer = window.setInterval(() => {
      loadRecords({ silent: true });
    }, refreshMs);

    return () => window.clearInterval(timer);
  }, [enabled, loadRecords, refreshMs, sessionId, view]);

  return {
    records,
    loading,
    error,
    refresh: loadRecords
  };
};

export const useInventoryMonitor = ({ userInfo = null, enabled = true, refreshMs = 30000, sessionId = 0 } = {}) => {
  const [monitor, setMonitor] = useState({
    current_session: null,
    joined_session: null,
    joined_session_id: 0,
    stats: {
      total_scanned: 0,
      duplicates: 0,
      discrepancies: 0,
      verified: 0,
      pending_validation: 0,
      disposal_candidates: 0
    },
    scan_contributors: [],
    latest_scans: [],
    discrepancies: []
  });
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState('');
  const authBlockedRef = useRef(false);
  const requestRef = useRef(0);
  const shouldLoad = enabled && canUseInventoryWorkflow(userInfo);

  const loadMonitor = useCallback(async ({ silent = false } = {}) => {
    if (!shouldLoad || authBlockedRef.current) {
      setLoading(false);
      return;
    }

    const requestId = ++requestRef.current;
    if (!silent) setLoading(true);
    try {
      const response = await axios.get(LARAVEL_API_URLS.inventorySessions, {
        withCredentials: true,
        params: { mode: 'monitor', ...(sessionId ? { session_id: sessionId } : {}) }
      });
      if (requestId !== requestRef.current) return;
      setMonitor({
        selected_session: response.data?.selected_session || null,
        verification_summary: response.data?.verification_summary || null,
        current_session: response.data?.current_session || null,
        joined_session: response.data?.joined_session || null,
        joined_session_id: Number(response.data?.joined_session_id || 0),
        review_summary: response.data?.review_summary || null,
        helper_activity: response.data?.helper_activity || [],
        stats: response.data?.stats || {
          total_scanned: 0,
          duplicates: 0,
          discrepancies: 0,
          verified: 0,
          pending_validation: 0,
          disposal_candidates: 0
        },
        scan_contributors: Array.isArray(response.data?.scan_contributors) ? response.data.scan_contributors : [],
        latest_scans: Array.isArray(response.data?.latest_scans) ? response.data.latest_scans : [],
        discrepancies: Array.isArray(response.data?.discrepancies) ? response.data.discrepancies : []
      });
      setError('');
    } catch (fetchError) {
      if (requestId !== requestRef.current) return;
      setError(getInventoryErrorMessage(fetchError, 'Unable to load inventory monitor.'));
      setMonitor({
        current_session: null,
        joined_session: null,
        joined_session_id: 0,
        stats: {
          total_scanned: 0,
          duplicates: 0,
          discrepancies: 0,
          verified: 0,
          pending_validation: 0,
          disposal_candidates: 0
        },
        scan_contributors: [],
        latest_scans: [],
        discrepancies: []
      });
      if (isUnauthorizedError(fetchError)) {
        authBlockedRef.current = true;
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [shouldLoad, sessionId]);

  useEffect(() => {
    if (!shouldLoad) {
      setLoading(false);
      authBlockedRef.current = false;
      return;
    }

    authBlockedRef.current = false;
    loadMonitor();
    return () => { requestRef.current += 1; };
  }, [loadMonitor, shouldLoad]);

  useEffect(() => {
    if (!refreshMs || !shouldLoad || authBlockedRef.current) return undefined;

    const timer = window.setInterval(() => {
      loadMonitor({ silent: true });
    }, refreshMs);

    return () => window.clearInterval(timer);
  }, [loadMonitor, refreshMs, shouldLoad]);

  return {
    monitor,
    loading,
    error,
    refresh: loadMonitor
  };
};

export const buildInventoryNotifications = ({ role, joinedSession, records = [], discrepancies = [], sessions = [], preview = true }) => {
  const items = [];
  const isReviewRole = role === 'review';

  if (joinedSession) {
    items.push({
      id: `joined-${joinedSession.inventory_count_session_id}`,
      title: 'Started Session',
      body: `${joinedSession.session_name} is ready for ${isReviewRole ? 'review' : 'scanning'}.`,
      date: joinedSession.started_at || joinedSession.created_at || '',
      tone: 'blue'
    });
  }

  (preview ? discrepancies.slice(0, 2) : discrepancies).forEach((record) => {
    items.push({
      id: `discrepancy-${record.inventory_count_id}`,
      title: isReviewRole ? 'Validation Needed' : 'Discrepancy Found',
      body: `${record.asset_name || 'Asset'} flagged as ${getDiscrepancyType(record).toLowerCase()}.`,
      date: record.scanned_at || record.updated_at || '',
      tone: isReviewRole ? 'yellow' : 'red'
    });
  });

  (preview ? records.slice(0, 2) : records).forEach((record) => {
    items.push({
      id: `record-${record.inventory_count_id}`,
      title: isReviewRole ? 'Review Activity' : 'Recent Scan Recorded',
      body: `${record.asset_name || 'Asset'} was processed with status ${record.scan_status_label || 'updated'}.`,
      date: record.scanned_at || record.updated_at || '',
      tone: Number(record.is_duplicate || 0) === 1 || Number(record.is_condition_match || 1) === 0 ? 'yellow' : 'green'
    });
  });

  sessions
    .filter((session) => Number(session.status_id) === 13)
    .slice(0, preview ? 1 : sessions.length)
    .forEach((session) => {
      items.push({
        id: `session-${session.inventory_count_session_id}`,
        title: 'Active Inventory Session',
        body: `${session.session_name} is currently ongoing.`,
        date: session.started_at || '',
        tone: 'blue'
      });
    });

  return items
    .sort((left, right) => String(right.date || '').localeCompare(String(left.date || '')))
    .slice(0, preview ? 5 : items.length);
};

export const useFilteredRecords = (records, predicate) => useMemo(() => records.filter(predicate), [records, predicate]);
