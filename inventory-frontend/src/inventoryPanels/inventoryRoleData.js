import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { invalidateApiCache, LARAVEL_API_URLS } from '../api';

const FALLBACK_CONDITION_OPTIONS = [
  { value: '1', label: 'New' },
  { value: '2', label: 'Good' },
  { value: '3', label: 'Fair' },
  { value: '4', label: 'Poor' },
  { value: '5', label: 'Condemned' }
];

const INVENTORY_ALLOWED_ROLES = new Set(['Admin', 'Property Custodian', 'Clerk Inventory', 'Inspector']);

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
  if (['poor', 'condemned', 'rejected', 'mismatch'].some((keyword) => normalized.includes(keyword))) return 'red';
  return 'blue';
};

export const getConditionLabel = (record = {}) =>
  record.observed_condition_label
  || record.recorded_condition_label
  || '-';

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
  const [sessions, setSessions] = useState([]);
  const [currentSession, setCurrentSession] = useState(null);
  const [joinedSessionId, setJoinedSessionId] = useState(0);
  const [joinedSession, setJoinedSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);
  const authBlockedRef = useRef(false);
  const shouldLoad = enabled && canUseInventoryWorkflow(userInfo);

  const loadSessions = useCallback(async () => {
    if (!shouldLoad || authBlockedRef.current) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const response = await axios.get(LARAVEL_API_URLS.inventorySessions, {
        withCredentials: true
      });

      const rawSessions = Array.isArray(response.data?.sessions) ? response.data.sessions : [];
      const nextJoinedSessionId = Number(response.data?.joined_session_id || 0);
      const nextSessions = sortSessions(rawSessions);

      setSessions(nextSessions);
      setCurrentSession(response.data?.current_session || null);
      setJoinedSessionId(nextJoinedSessionId);
      setJoinedSession(
        response.data?.joined_session
        || nextSessions.find((item) => Number(item.inventory_count_session_id) === nextJoinedSessionId)
        || null
      );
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
      loadSessions();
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

  return {
    sessions,
    currentSession,
    joinedSessionId,
    joinedSession,
    loading,
    joining,
    error,
    refresh: loadSessions,
    joinSession
  };
};

export const useInventoryCountRecords = ({ sessionId, view = 'scans', enabled = true, refreshMs = 0 }) => {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState('');
  const authBlockedRef = useRef(false);

  const loadRecords = useCallback(async () => {
    if (!enabled || !sessionId || authBlockedRef.current) {
      setRecords([]);
      setLoading(false);
      return;
    }

    setLoading(true);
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
    } catch (fetchError) {
      setError(getInventoryErrorMessage(fetchError, 'Unable to load inventory records.'));
      setRecords([]);
      if (isUnauthorizedError(fetchError)) {
        authBlockedRef.current = true;
      }
    } finally {
      setLoading(false);
    }
  }, [enabled, sessionId, view]);

  useEffect(() => {
    if (!enabled || !sessionId) {
      setLoading(false);
      authBlockedRef.current = false;
      return;
    }

    authBlockedRef.current = false;
    loadRecords();
  }, [enabled, loadRecords, sessionId, view]);

  useEffect(() => {
    if (!refreshMs || !enabled || !sessionId || authBlockedRef.current) return undefined;

    const timer = window.setInterval(() => {
      loadRecords();
    }, refreshMs);

    return () => window.clearInterval(timer);
  }, [enabled, loadRecords, refreshMs, sessionId]);

  return {
    records,
    loading,
    error,
    refresh: loadRecords
  };
};

export const useInventoryMonitor = ({ userInfo = null, enabled = true, refreshMs = 30000 } = {}) => {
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
    latest_scans: [],
    discrepancies: []
  });
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState('');
  const authBlockedRef = useRef(false);
  const shouldLoad = enabled && canUseInventoryWorkflow(userInfo);

  const loadMonitor = useCallback(async () => {
    if (!shouldLoad || authBlockedRef.current) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const response = await axios.get(LARAVEL_API_URLS.inventorySessions, {
        withCredentials: true,
        params: { mode: 'monitor' }
      });
      setMonitor({
        current_session: response.data?.current_session || null,
        joined_session: response.data?.joined_session || null,
        joined_session_id: Number(response.data?.joined_session_id || 0),
        stats: response.data?.stats || {
          total_scanned: 0,
          duplicates: 0,
          discrepancies: 0,
          verified: 0,
          pending_validation: 0,
          disposal_candidates: 0
        },
        latest_scans: Array.isArray(response.data?.latest_scans) ? response.data.latest_scans : [],
        discrepancies: Array.isArray(response.data?.discrepancies) ? response.data.discrepancies : []
      });
      setError('');
    } catch (fetchError) {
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
        latest_scans: [],
        discrepancies: []
      });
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
      authBlockedRef.current = false;
      return;
    }

    authBlockedRef.current = false;
    loadMonitor();
  }, [loadMonitor, shouldLoad]);

  useEffect(() => {
    if (!refreshMs || !shouldLoad || authBlockedRef.current) return undefined;

    const timer = window.setInterval(() => {
      loadMonitor();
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

export const buildInventoryNotifications = ({ role, joinedSession, records = [], discrepancies = [], sessions = [] }) => {
  const items = [];

  if (joinedSession) {
    items.push({
      id: `joined-${joinedSession.inventory_count_session_id}`,
      title: 'Joined Session',
      body: `${joinedSession.session_name} is ready for ${role === 'inspector' ? 'review' : 'scanning'}.`,
      date: joinedSession.started_at || joinedSession.created_at || '',
      tone: 'blue'
    });
  }

  discrepancies.slice(0, 2).forEach((record) => {
    items.push({
      id: `discrepancy-${record.inventory_count_id}`,
      title: role === 'inspector' ? 'Validation Needed' : 'Discrepancy Found',
      body: `${record.asset_name || 'Asset'} flagged as ${getDiscrepancyType(record).toLowerCase()}.`,
      date: record.scanned_at || record.updated_at || '',
      tone: role === 'inspector' ? 'yellow' : 'red'
    });
  });

  records.slice(0, 2).forEach((record) => {
    items.push({
      id: `record-${record.inventory_count_id}`,
      title: role === 'inspector' ? 'Review Activity' : 'Recent Scan Recorded',
      body: `${record.asset_name || 'Asset'} was processed with status ${record.scan_status_label || 'updated'}.`,
      date: record.scanned_at || record.updated_at || '',
      tone: Number(record.is_duplicate || 0) === 1 || Number(record.is_condition_match || 1) === 0 ? 'yellow' : 'green'
    });
  });

  sessions
    .filter((session) => Number(session.status_id) === 13)
    .slice(0, 1)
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
    .slice(0, 5);
};

export const useFilteredRecords = (records, predicate) => useMemo(() => records.filter(predicate), [records, predicate]);
