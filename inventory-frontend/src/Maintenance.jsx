import { Fragment, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Scanner, useDevices } from '@yudiel/react-qr-scanner';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const API_URL = LARAVEL_API_URLS.alerts;

const formatMoney = (value) => {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return 'PHP 0';
  return `PHP ${amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
};

const formatDateSafe = (value) => {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString();
};

const toDateKey = (value) => {
  if (!value) return '';
  const raw = String(value).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const notifyMaintenanceChanged = (updatedLog = null) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('maintenance:changed', { detail: updatedLog }));
  }
};

const getLocalDateInputValue = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const inferType = (rawType = '') => {
  const value = String(rawType || '').trim().toLowerCase();
  if (value.includes('transfer')) return 'transfer';
  if (value.includes('return')) return 'return';
  if (value.includes('prevent')) return 'preventive';
  if (value.includes('check')) return 'checkup';
  if (value.includes('inspect')) return 'inspection';
  if (value.includes('upgrade')) return 'upgrade';
  return 'repair';
};

const inferStatus = (log) => {
  const dbStatus = String(log?.maintenance_status || '').trim().toLowerCase();
  if (dbStatus) return dbStatus;
  const text = `${log?.remarks || ''} ${log?.maintenance_type || ''}`.toLowerCase();
  if (/resolve|resolved|complete|completed|done/.test(text)) return 'resolved';
  if (/ongoing|progress|started|in-progress/.test(text)) return 'ongoing';
  if (/scheduled|pending/.test(text)) return 'scheduled';
  return 'requested';
};

const prettyType = {
  repair: 'Repair',
  return: 'Return',
  transfer: 'Transfer',
  checkup: 'Checkup',
  preventive: 'Preventive',
  inspection: 'Inspection',
  upgrade: 'Upgrade'
};

const prettyStatus = {
  requested: 'Requested',
  reported: 'Requested',
  ongoing: 'Ongoing',
  scheduled: 'Scheduled',
  resolved: 'Resolved',
  declined: 'Declined'
};

const technicianSpecializationLabel = (value) => {
  if (value === 'it') return 'IT Equipment';
  if (value === 'non_it') return 'Furniture / Non-IT Equipment';
  return 'Unassigned';
};

const Maintenance = ({ userType, scanLaunchKey = 0, scannerOnly = false, onScannerClose }) => {
  const canManage = userType === 'Admin' || userType === 'Property Custodian';
  const canRequest = userType === 'End User';
  const canLogTechnicianMaintenance = userType === 'Technician';
  const canCreateMaintenance = canRequest || canLogTechnicianMaintenance;
  const canWorkAssignedMaintenance = userType === 'Technician';
  const canViewScheduledWork = canManage || canWorkAssignedMaintenance;
  const canUseCalendarChecklist = userType === 'Technician';
  const devices = useDevices();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [logs, setLogs] = useState([]);
  const [assets, setAssets] = useState([]);
  const [technicians, setTechnicians] = useState([]);

  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('calendar');
  const [selectedCalendarLocation, setSelectedCalendarLocation] = useState('all');
  const [selectedCalendarClassification, setSelectedCalendarClassification] = useState('all');
  const [scheduledWorkLocation, setScheduledWorkLocation] = useState('all');
  const [scheduledWorkStatus, setScheduledWorkStatus] = useState('all');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [showRequestModal, setShowRequestModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scannerReady, setScannerReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [scanValue, setScanValue] = useState('');
  const [scanMessage, setScanMessage] = useState('');
  const [lastScannedValue, setLastScannedValue] = useState('');
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [requestStartedFromScan, setRequestStartedFromScan] = useState(false);
  const [requestModalSource, setRequestModalSource] = useState('manual');
  const [scannedAssetTab, setScannedAssetTab] = useState('details');
  const [scannedRequestLog, setScannedRequestLog] = useState(null);
  const [requestErrors, setRequestErrors] = useState({});
  const [expandedLogs, setExpandedLogs] = useState({});
  const [requestForm, setRequestForm] = useState({
    asset_id: '',
    maintenance_type: 'Repair',
    maintenance_date: getLocalDateInputValue(),
    issue_description: '',
    remarks: ''
  });

  const isSecureCameraContext = typeof window === 'undefined'
    ? true
    : window.isSecureContext || ['localhost', '127.0.0.1'].includes(window.location.hostname);

  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [scheduleErrors, setScheduleErrors] = useState({});
  const [scheduleForm, setScheduleForm] = useState({
    technician_user_id: '',
    technician_name: '',
    technician_contact: '',
    scheduled_date: getLocalDateInputValue(),
    remarks: ''
  });

  const [resolveTarget, setResolveTarget] = useState(null);
  const [resolveErrors, setResolveErrors] = useState({});
  const [resolveForm, setResolveForm] = useState({
    work_done: '',
    date_resolved: getLocalDateInputValue(),
    repair_cost: '',
    follow_up_maintenance_date: '',
    remarks: ''
  });
  const [assetDetailTarget, setAssetDetailTarget] = useState(null);
  const [maintenanceDetailTarget, setMaintenanceDetailTarget] = useState(null);
  const [maintenanceHistoryTarget, setMaintenanceHistoryTarget] = useState(null);

  const fetchMaintenance = async ({ silent = false, useCache = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const requester = useCache ? getCachedApi : axios.get;
      const res = await requester(API_URL, {
        withCredentials: true,
        params: { action: 'maintenance_logs', limit: 200 }
      });
      setLogs(Array.isArray(res.data?.maintenance_logs) ? res.data.maintenance_logs : []);
      setAssets(Array.isArray(res.data?.maintenance_assets) ? res.data.maintenance_assets : []);
      setTechnicians(Array.isArray(res.data?.maintenance_technicians) ? res.data.maintenance_technicians : []);
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to load maintenance logs.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchMaintenance({ useCache: true });
    const timer = setInterval(() => fetchMaintenance({ silent: true }), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleMaintenanceChanged = (event) => {
      const updatedLog = event?.detail;
      if (updatedLog?.maintenance_log_id) {
        setLogs((current) => {
          const exists = current.some((log) => Number(log.maintenance_log_id || 0) === Number(updatedLog.maintenance_log_id || 0));
          if (!exists) return [updatedLog, ...current];
          return current.map((log) => (
            Number(log.maintenance_log_id || 0) === Number(updatedLog.maintenance_log_id || 0)
              ? { ...log, ...updatedLog }
              : log
          ));
        });
      }
      fetchMaintenance({ silent: true });
    };
    window.addEventListener('maintenance:changed', handleMaintenanceChanged);
    return () => window.removeEventListener('maintenance:changed', handleMaintenanceChanged);
  }, []);

  useEffect(() => {
    if (!message || messageType !== 'success') return undefined;

    const timer = setTimeout(() => {
      setMessage('');
      setMessageType('');
    }, 4000);

    return () => clearTimeout(timer);
  }, [message, messageType]);

  useEffect(() => {
    if (!devices.length || selectedDeviceId) return;

    const rearCamera = devices.find((device) => /back|rear|environment/i.test(device.label || ''));
    if (rearCamera?.deviceId) {
      setSelectedDeviceId(rearCamera.deviceId);
    }
  }, [devices, selectedDeviceId]);

  const normalized = useMemo(
    () =>
      logs.map((log) => {
        const inferredType = inferType(log?.maintenance_type || '');
        const status = inferStatus(log);
        const normalizedStatus = status === 'reported' ? 'requested' : status;
        return { ...log, _type: inferredType, _status: normalizedStatus };
      }),
    [logs]
  );

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalized.filter((log) => {
      const typeMatch = typeFilter === 'all' || log._type === typeFilter;
      const statusMatch = statusFilter === 'all' || log._status === statusFilter;
      const text = `${log.asset_name || ''} ${log.property_number || ''} ${log.fault_type || ''} ${log.maintenance_type || ''}`.toLowerCase();
      const searchMatch = q.length === 0 || text.includes(q);
      return typeMatch && statusMatch && searchMatch;
    });
  }, [normalized, typeFilter, statusFilter, search]);

  const isUserRequestedLog = (log) => Number(log?.requested_by_user_id || 0) > 0;
  const requestLogs = useMemo(
    () => filteredLogs.filter((log) => isUserRequestedLog(log)),
    [filteredLogs]
  );

  const blockedScheduleAssetIds = useMemo(() => {
    return normalized.reduce((acc, log) => {
      if (!['ongoing', 'scheduled'].includes(log._status)) return acc;
      const assetId = Number(log.asset_id || 0);
      if (assetId) acc.add(assetId);
      return acc;
    }, new Set());
  }, [normalized]);

  const schedulableAssets = useMemo(
    () => assets.filter((asset) => !blockedScheduleAssetIds.has(Number(asset.asset_id || 0))),
    [assets, blockedScheduleAssetIds]
  );

  useEffect(() => {
    if (requestStartedFromScan || !requestForm.asset_id) return;
    if (!blockedScheduleAssetIds.has(Number(requestForm.asset_id || 0))) return;
    setRequestForm((prev) => ({ ...prev, asset_id: '' }));
  }, [blockedScheduleAssetIds, requestForm.asset_id, requestStartedFromScan]);

  const selectedRequestAsset = useMemo(
    () => assets.find((asset) => String(asset.asset_id) === String(requestForm.asset_id)) || null,
    [assets, requestForm.asset_id]
  );
  const hideScannedStartFields = canLogTechnicianMaintenance && requestStartedFromScan && !!selectedRequestAsset;

  const kpi = useMemo(() => {
    const totalLogs = normalized.length;
    const ongoing = normalized.filter((l) => l._status === 'ongoing').length;
    const scheduled = normalized.filter((l) => l._status === 'scheduled' || l._status === 'requested').length;
    const resolved = normalized.filter((l) => l._status === 'resolved').length;
    const totalCost = normalized.reduce((sum, l) => sum + Number(l.repair_cost || 0), 0);
    return { totalLogs, ongoing, scheduled, resolved, totalCost };
  }, [normalized]);

  const [todayKey, setTodayKey] = useState(() => toDateKey(new Date()));

  useEffect(() => {
    const timer = setInterval(() => {
      const nextTodayKey = toDateKey(new Date());
      setTodayKey((current) => (current === nextTodayKey ? current : nextTodayKey));
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const calendarLabel = calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const calendarDates = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const lastDay = new Date(year, month + 1, 0);
    const days = [];

    for (let day = 1; day <= lastDay.getDate(); day += 1) {
      const date = new Date(year, month, day);
      const key = toDateKey(date);
      days.push({ key, day, weekday: date.toLocaleDateString(undefined, { weekday: 'short' }) });
    }

    return days;
  }, [calendarMonth]);

  const getAssetLocationKey = (asset) => {
    const locationId = asset?.location_id || asset?.asset_location_id;
    if (locationId) return `location:${locationId}`;
    const locationName = String(asset?.location_name || asset?.office_name || '').trim();
    return locationName ? `name:${locationName.toLowerCase()}` : 'unassigned';
  };

  const getAssetLocationLabel = (asset) => (
    asset?.location_name || asset?.office_name || 'Unassigned Location'
  );

  const getAssetClassificationKey = (asset) => {
    const classificationId = asset?.classification_id || asset?.category_id;
    if (classificationId) return `classification:${classificationId}`;
    const classificationName = String(asset?.classification_name || asset?.category_name || '').trim();
    return classificationName ? `name:${classificationName.toLowerCase()}` : 'unclassified';
  };

  const getAssetClassificationLabel = (asset) => (
    asset?.classification_name || asset?.category_name || 'Unclassified'
  );

  const calendarLocationOptions = useMemo(() => {
    const map = new Map();
    assets.forEach((asset) => {
      const key = getAssetLocationKey(asset);
      if (!map.has(key)) {
        map.set(key, {
          key,
          label: getAssetLocationLabel(asset),
          count: 0
        });
      }
      map.get(key).count += 1;
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [assets]);

  useEffect(() => {
    if (selectedCalendarLocation === 'all') return;
    const stillExists = calendarLocationOptions.some((location) => location.key === selectedCalendarLocation);
    if (!stillExists) setSelectedCalendarLocation('all');
  }, [calendarLocationOptions, selectedCalendarLocation]);

  const locationFilteredCalendarAssets = useMemo(() => {
    return assets.filter((asset) => (
      selectedCalendarLocation === 'all' || getAssetLocationKey(asset) === selectedCalendarLocation
    ));
  }, [assets, selectedCalendarLocation]);

  const calendarClassificationOptions = useMemo(() => {
    const map = new Map();
    locationFilteredCalendarAssets.forEach((asset) => {
      const key = getAssetClassificationKey(asset);
      if (!map.has(key)) {
        map.set(key, {
          key,
          label: getAssetClassificationLabel(asset),
          count: 0
        });
      }
      map.get(key).count += 1;
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [locationFilteredCalendarAssets]);

  useEffect(() => {
    if (selectedCalendarClassification === 'all') return;
    const stillExists = calendarClassificationOptions.some((classification) => classification.key === selectedCalendarClassification);
    if (!stillExists) setSelectedCalendarClassification('all');
  }, [calendarClassificationOptions, selectedCalendarClassification]);

  const calendarAssets = useMemo(() => {
    return locationFilteredCalendarAssets.filter((asset) => (
      selectedCalendarClassification === 'all' || getAssetClassificationKey(asset) === selectedCalendarClassification
    ));
  }, [locationFilteredCalendarAssets, selectedCalendarClassification]);

  const assetLookup = useMemo(() => {
    return assets.reduce((acc, asset) => {
      acc[Number(asset.asset_id)] = asset;
      return acc;
    }, {});
  }, [assets]);

  const pendingRequestByAssetId = useMemo(() => {
    return normalized.reduce((acc, log) => {
      const assetId = Number(log.asset_id || 0);
      if (!assetId || log._status !== 'requested') return acc;
      if (!isUserRequestedLog(log)) return acc;
      if (!acc[assetId]) acc[assetId] = log;
      return acc;
    }, {});
  }, [normalized]);

  const maintenanceByAssetDate = useMemo(() => {
    return normalized.reduce((acc, log) => {
      const assetId = Number(log.asset_id || 0);
      const dateKey = log._status === 'ongoing'
        ? todayKey
        : (log._status === 'resolved' ? (toDateKey(log.resolved_at) || toDateKey(log.maintenance_date)) : toDateKey(log.maintenance_date));
      if (!assetId || !dateKey) return acc;
      const key = `${assetId}:${dateKey}`;
      if (!acc[key]) acc[key] = [];
      acc[key].push(log);
      return acc;
    }, {});
  }, [normalized, todayKey]);

  const ongoingByAssetId = useMemo(() => {
    return normalized.reduce((acc, log) => {
      const assetId = Number(log.asset_id || 0);
      if (!assetId || log._status !== 'ongoing') return acc;
      if (!acc[assetId]) acc[assetId] = log;
      return acc;
    }, {});
  }, [normalized]);

  const ongoingTodayByAssetId = useMemo(() => {
    return normalized.reduce((acc, log) => {
      const assetId = Number(log.asset_id || 0);
      if (!assetId || log._status !== 'ongoing') return acc;
      if (toDateKey(log.maintenance_date) !== todayKey && toDateKey(log.downtime_started_at) !== todayKey) return acc;
      if (!acc[assetId]) acc[assetId] = log;
      return acc;
    }, {});
  }, [normalized, todayKey]);

  const calendarWorkLogs = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();

    return normalized
      .filter((log) => ['scheduled', 'ongoing'].includes(log._status))
      .filter((log) => {
        const dateKey = toDateKey(log.maintenance_date);
        if (!dateKey) return false;
        const date = new Date(`${dateKey}T00:00:00`);
        if (date.getFullYear() !== year || date.getMonth() !== month) return false;
        if (selectedCalendarLocation === 'all') return true;
        const asset = assetLookup[Number(log.asset_id || 0)];
        return asset && getAssetLocationKey(asset) === selectedCalendarLocation;
      })
      .sort((a, b) => String(a.maintenance_date || '').localeCompare(String(b.maintenance_date || '')));
  }, [assetLookup, calendarMonth, normalized, selectedCalendarLocation]);

  const scheduledWorkLogs = useMemo(
    () => normalized
      .filter((log) => ['scheduled', 'ongoing'].includes(log._status))
      .filter((log) => scheduledWorkStatus === 'all' || log._status === scheduledWorkStatus)
      .filter((log) => {
        if (scheduledWorkLocation === 'all') return true;
        const asset = assetLookup[Number(log.asset_id || 0)];
        return asset && getAssetLocationKey(asset) === scheduledWorkLocation;
      })
      .sort((a, b) => String(a.maintenance_date || '').localeCompare(String(b.maintenance_date || ''))),
    [assetLookup, normalized, scheduledWorkLocation, scheduledWorkStatus]
  );

  const submitRequest = async (typeOverride = '') => {
    if (!canCreateMaintenance) return;
    setRequestErrors({});
    setSaving(true);
    try {
      const maintenanceType = typeOverride || requestForm.maintenance_type;
      const payload = {
        action: 'add_maintenance_log',
        asset_id: Number(requestForm.asset_id),
        maintenance_type: maintenanceType,
        maintenance_date: requestForm.maintenance_date,
        fault_type: hideScannedStartFields
          ? `${maintenanceType} started from asset QR scan`
          : requestForm.issue_description,
        maintenance_status: canLogTechnicianMaintenance
          ? (requestStartedFromScan ? 'ongoing' : 'scheduled')
          : 'requested',
        repair_cost: 0,
        remarks: requestForm.remarks
      };
      const res = await axios.post(API_URL, payload, { withCredentials: true });
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || (canLogTechnicianMaintenance ? (requestStartedFromScan ? 'Maintenance work started.' : 'Maintenance scheduled.') : 'Maintenance request submitted.'));
      setShowRequestModal(false);
      setRequestStartedFromScan(false);
      setRequestModalSource('manual');
      setScannedRequestLog(null);
      setRequestForm({
        asset_id: '',
        maintenance_type: 'Repair',
        maintenance_date: getLocalDateInputValue(),
        issue_description: '',
        remarks: ''
      });
      await fetchMaintenance({ silent: true });
      finishScannerShortcut();
    } catch (err) {
      const apiErrors = err?.response?.data?.errors;
      if (apiErrors && typeof apiErrors === 'object') setRequestErrors(apiErrors);
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to submit maintenance request.');
    } finally {
      setSaving(false);
    }
  };

  const matchScannedAsset = (rawValue) => {
    const value = String(rawValue || '').trim().toLowerCase();
    if (!value) return null;

    return assets.find((asset) => {
      const assetId = String(asset.asset_id || '').trim().toLowerCase();
      const propertyNumber = String(asset.property_number || '').trim().toLowerCase();
      const qrCode = String(asset.qr_code_string || '').trim().toLowerCase();
      const bisuPropertyNumber = propertyNumber ? `bisu-${propertyNumber}` : '';

      return [assetId, propertyNumber, qrCode, bisuPropertyNumber].filter(Boolean).includes(value);
    }) || null;
  };

  const openLogForScannedAsset = (asset, detectedValue, activeRequestLog = null, source = 'scan') => {
    setRequestErrors({});
    setRequestForm((prev) => ({
      ...prev,
      asset_id: String(asset.asset_id),
      maintenance_type: activeRequestLog?.maintenance_type || 'Checkup',
      maintenance_date: getLocalDateInputValue(),
      issue_description: '',
      remarks: ''
    }));
    setRequestStartedFromScan(true);
    setRequestModalSource(source);
    setScannedAssetTab('work');
    setScannedRequestLog(activeRequestLog);
    setScannerReady(false);
    setShowScannerModal(false);
    setScanValue(detectedValue || '');
    setScanMessage('');
    setShowRequestModal(true);
  };

  const handleScanValue = async (rawValue) => {
    const normalizedValue = String(rawValue || '').trim();
    if (!normalizedValue) {
      setScanMessage('Enter or scan an asset QR code first.');
      return false;
    }

    setScanMessage('');
    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'preview_maintenance_asset_scan',
          qr_code_string: normalizedValue
        },
        { withCredentials: true }
      );

      const scannedAssetId = Number(res.data?.asset?.asset_id || 0);
      const asset = assets.find((item) => Number(item.asset_id) === scannedAssetId)
        || matchScannedAsset(normalizedValue)
        || res.data?.asset;

      if (!asset) {
        setScanMessage('No matching asset found for this QR code or property number.');
        return false;
      }

      const ongoingLog = normalized.find((log) => (
        Number(log.asset_id || 0) === Number(asset.asset_id || 0)
        && log._status === 'ongoing'
      ));

      if (ongoingLog) {
        setScannerReady(false);
        setShowScannerModal(false);
        setScanValue(normalizedValue);
        setScanMessage('');
        openResolveModal(ongoingLog);
        return true;
      }

      const openRequestLog = normalized.find((log) => (
        Number(log.asset_id || 0) === Number(asset.asset_id || 0)
        && ['requested', 'scheduled'].includes(log._status)
      ));

      if (openRequestLog) {
        openLogForScannedAsset(asset, normalizedValue, openRequestLog);
        return true;
      }

      openLogForScannedAsset(asset, normalizedValue);
      return true;
    } catch (err) {
      setScanMessage(err?.response?.data?.message || 'Unable to verify this asset scan.');
      return false;
    }
  };

  const handleDetectedScan = async (detectedCodes) => {
    if (!Array.isArray(detectedCodes) || detectedCodes.length === 0) return;

    const detectedValue = String(detectedCodes[0]?.rawValue || '').trim();
    if (!detectedValue || detectedValue === lastScannedValue) return;

    setLastScannedValue(detectedValue);
    setScanValue(detectedValue);
    await handleScanValue(detectedValue);
  };

  const handleManualScanValue = async () => {
    await handleScanValue(scanValue);
  };

  const finishScannerShortcut = () => {
    if (scannerOnly) onScannerClose?.();
  };

  const closeScanner = () => {
    setScannerReady(false);
    setShowScannerModal(false);
    finishScannerShortcut();
  };

  const openScanner = () => {
    setScanMessage('');
    setCameraError('');
    setLastScannedValue('');
    setShowScannerModal(true);

    if (!isSecureCameraContext) {
      setScannerReady(false);
      setCameraError('Camera access requires HTTPS or localhost. You can still enter the QR value manually.');
      return;
    }

    setScannerReady(true);
  };

  useEffect(() => {
    if (!scanLaunchKey || !canLogTechnicianMaintenance) return;
    setActiveTab('calendar');
    openScanner();
  }, [scanLaunchKey, canLogTechnicianMaintenance]);

  const closeRequestModal = () => {
    if (saving) return;
    setShowRequestModal(false);
    setRequestStartedFromScan(false);
    setRequestModalSource('manual');
    setScannedRequestLog(null);
    finishScannerShortcut();
  };

  const openScheduleModal = (log) => {
    const currentStatus = inferStatus(log) === 'reported' ? 'requested' : inferStatus(log);
    setScheduleTarget(log);
    setScheduleErrors({});
    setScheduleForm({
      technician_user_id: log?.technician_user_id ? String(log.technician_user_id) : '',
      technician_name: log?.technician_name || '',
      technician_contact: log?.technician_contact || '',
      scheduled_date: currentStatus === 'requested' ? getLocalDateInputValue() : (log?.maintenance_date || getLocalDateInputValue()).slice(0, 10),
      remarks: log?.remarks || ''
    });
  };

  const saveSchedule = async () => {
    if ((!canManage && !canWorkAssignedMaintenance) || !scheduleTarget) return;
    setScheduleErrors({});
    setSaving(true);
    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'schedule_maintenance_request',
          maintenance_log_id: Number(scheduleTarget.maintenance_log_id),
          technician_user_id: canManage ? Number(scheduleForm.technician_user_id) : null,
          technician_name: scheduleForm.technician_name,
          technician_contact: scheduleForm.technician_contact,
          scheduled_date: scheduleForm.scheduled_date,
          remarks: scheduleForm.remarks
        },
        { withCredentials: true }
      );
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance request scheduled.');
      setScheduleTarget(null);
      setMaintenanceDetailTarget(null);
      await fetchMaintenance({ silent: true });
    } catch (err) {
      const apiErrors = err?.response?.data?.errors;
      if (apiErrors && typeof apiErrors === 'object') setScheduleErrors(apiErrors);
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to schedule request.');
    } finally {
      setSaving(false);
    }
  };

  const startScheduled = async (log) => {
    if (!canWorkAssignedMaintenance) return false;
    const startedDate = getLocalDateInputValue();
    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'update_maintenance_status',
          maintenance_log_id: Number(log.maintenance_log_id),
          maintenance_status: 'ongoing'
        },
        { withCredentials: true }
      );
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance started.');
      const updatedLog = {
        ...log,
        maintenance_status: 'ongoing',
        maintenance_date: startedDate,
        resolved_at: null,
      };
      setLogs((current) => current.map((item) => (
        Number(item.maintenance_log_id || 0) === Number(log.maintenance_log_id || 0)
          ? { ...item, ...updatedLog }
          : item
      )));
      notifyMaintenanceChanged(updatedLog);
      await fetchMaintenance({ silent: true });
      return true;
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to start maintenance.');
      return false;
    }
  };

  const declineRequested = async (log) => {
    if (!canManage) return;
    if (!window.confirm('Decline this maintenance request?')) return;
    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'update_maintenance_status',
          maintenance_log_id: Number(log.maintenance_log_id),
          maintenance_status: 'declined'
        },
        { withCredentials: true }
      );
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance request declined.');
      await fetchMaintenance({ silent: true });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to decline request.');
    }
  };

  const openResolveModal = (log) => {
    setResolveTarget(log);
    setResolveErrors({});
    setResolveForm({
      work_done: '',
      date_resolved: getLocalDateInputValue(),
      repair_cost: Number(log?.repair_cost || 0) > 0 ? String(log.repair_cost) : '',
      follow_up_maintenance_date: '',
      remarks: log?.remarks || ''
    });
  };

  const saveResolve = async () => {
    if (!canWorkAssignedMaintenance || !resolveTarget) return;
    setResolveErrors({});
    setSaving(true);
    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'resolve_maintenance_log',
          maintenance_log_id: Number(resolveTarget.maintenance_log_id),
          work_done: resolveForm.work_done,
          date_resolved: resolveForm.date_resolved,
          repair_cost: Number(resolveForm.repair_cost || 0),
          follow_up_maintenance_date: resolveForm.follow_up_maintenance_date,
          remarks: resolveForm.remarks
        },
        { withCredentials: true }
      );
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance marked as resolved.');
      notifyMaintenanceChanged({
        ...resolveTarget,
        maintenance_status: 'resolved',
        resolved_at: resolveForm.date_resolved || getLocalDateInputValue(),
        repair_cost: Number(resolveForm.repair_cost || 0),
        work_done: resolveForm.work_done,
        follow_up_maintenance_date: resolveForm.follow_up_maintenance_date,
        remarks: resolveForm.remarks,
      });
      setResolveTarget(null);
      await fetchMaintenance({ silent: true });
      finishScannerShortcut();
    } catch (err) {
      const apiErrors = err?.response?.data?.errors;
      if (apiErrors && typeof apiErrors === 'object') setResolveErrors(apiErrors);
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to resolve maintenance.');
    } finally {
      setSaving(false);
    }
  };

  const deleteLog = async (maintenanceLogId) => {
    if (!canManage) return;
    if (!window.confirm('Delete this maintenance log?')) return;

    try {
      const res = await axios.post(
        API_URL,
        { action: 'delete_maintenance_log', maintenance_log_id: Number(maintenanceLogId) },
        { withCredentials: true }
      );
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance log deleted.');
      await fetchMaintenance({ silent: true });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to delete maintenance log.');
    }
  };

  const handleTechnicianSelect = (userId) => {
    const selected = technicians.find((t) => String(t.user_id) === String(userId));
    setScheduleForm((prev) => ({
      ...prev,
      technician_user_id: userId,
      technician_name: selected?.full_name || '',
      technician_contact: selected?.contact_number || ''
    }));
  };

  const completeFromCalendar = (log) => {
    if (!canUseCalendarChecklist || log?._status !== 'ongoing') return;
    openResolveModal(log);
  };

  const showCalendarMaintenanceDetails = (log) => {
    if (!log) return;
    setMaintenanceDetailTarget(log);
  };

  const resolveFromDetails = (log) => {
    setMaintenanceDetailTarget(null);
    completeFromCalendar(log);
  };

  const startFromDetails = async (log) => {
    setMaintenanceDetailTarget(null);
    await startScheduled(log);
  };

  const scheduleScannedRequest = (log) => {
    if (!log) return;
    setShowRequestModal(false);
    setRequestStartedFromScan(false);
    setRequestModalSource('manual');
    setScannedRequestLog(null);
    openScheduleModal(log);
  };

  const startScannedRequest = async (log) => {
    if (!log) return;
    const started = await startScheduled(log);
    if (started) {
      setShowRequestModal(false);
      setRequestStartedFromScan(false);
      setRequestModalSource('manual');
      setScannedRequestLog(null);
      finishScannerShortcut();
    }
  };

  const resolveScannedWork = (log) => {
    if (!log) return;
    setShowRequestModal(false);
    setRequestStartedFromScan(false);
    setRequestModalSource('manual');
    setScannedRequestLog(null);
    openResolveModal(log);
  };

  const toggleExpanded = (logId) => {
    setExpandedLogs((prev) => ({
      ...prev,
      [logId]: !prev[logId]
    }));
  };

  const moveCalendarMonth = (delta) => {
    setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  };

  const requiredTechnicianSpecialization = scheduleTarget?.required_technician_specialization || '';
  const matchingTechnicians = technicians.filter((tech) => {
    const specialization = tech.technician_specialization || '';
    return !requiredTechnicianSpecialization || specialization === '' || specialization === requiredTechnicianSpecialization;
  });
  const technicianOptions = matchingTechnicians.length > 0 ? matchingTechnicians : technicians;
  const maintenanceFilterTypes = canLogTechnicianMaintenance
    ? ['all', 'repair', 'checkup']
    : ['all', 'repair', 'checkup', 'return', 'transfer'];

  return (
    <div className={`app-container maint-track-page ${scannerOnly ? 'maint-shortcut-host' : ''}`}>
      <div className="maint-track-head">
        <div>
          <h1><i className="fas fa-tools"></i> Maintenance Tracking</h1>
          <p>{canManage ? 'Manage requests, scheduling, and repair resolution workflow' : 'Submit maintenance requests for your assigned assets'}</p>
        </div>
      </div>

      {message && (
        <div className={`alert-message ${messageType}`} style={{ marginBottom: '12px' }}>
          <span>{message}</span>
        </div>
      )}

      {canManage && (
        <div className="maint-track-kpi-grid">
          <article className="maint-kpi navy"><span>Total Logs</span><strong>{kpi.totalLogs}</strong></article>
          <article className="maint-kpi amber"><span>Ongoing</span><strong>{kpi.ongoing}</strong></article>
          <article className="maint-kpi blue"><span>Requested / Scheduled</span><strong>{kpi.scheduled}</strong></article>
          <article className="maint-kpi green"><span>Resolved</span><strong>{kpi.resolved}</strong></article>
          <article className="maint-kpi slate"><span>Total Repair Cost</span><strong>{formatMoney(kpi.totalCost)}</strong></article>
        </div>
      )}

      <section className="maint-view-tabs">
        <button type="button" className={activeTab === 'calendar' ? 'active' : ''} onClick={() => setActiveTab('calendar')}>
          <i className="far fa-calendar-alt"></i> Calendar
        </button>
        <button type="button" className={activeTab === 'requests' ? 'active' : ''} onClick={() => setActiveTab('requests')}>
          <i className="fas fa-clipboard-list"></i> Requests
        </button>
        {canViewScheduledWork && (
          <button type="button" className={activeTab === 'scheduledWork' ? 'active' : ''} onClick={() => setActiveTab('scheduledWork')}>
            <i className="fas fa-calendar-check"></i> Scheduled Work
          </button>
        )}
      </section>

      {activeTab === 'calendar' && (
        <section className="maint-calendar-panel">
          <div className="maint-calendar-head">
            <div>
              <h3>Maintenance Calendar</h3>
              <p>{canUseCalendarChecklist ? 'Select a location, then check off assigned ongoing work for each asset.' : 'Select a location to review maintained and pending assets by date.'}</p>
            </div>
            <div className="maint-calendar-head-actions">
              {canLogTechnicianMaintenance && (
                <>
                  <button type="button" className="btn btn-blue maint-log-btn" onClick={openScanner}>
                    <i className="fas fa-qrcode"></i> Scan Asset QR
                  </button>
                  <button type="button" className="btn btn-navy maint-log-btn" onClick={() => setShowRequestModal(true)}>
                    <i className="far fa-calendar-plus"></i> Schedule Maintenance
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="maint-calendar-controls">
            <label>
              <span>Location</span>
              <select
                value={selectedCalendarLocation}
                onChange={(e) => setSelectedCalendarLocation(e.target.value)}
              >
                <option value="all">All Locations</option>
                {calendarLocationOptions.map((location) => (
                  <option key={location.key} value={location.key}>
                    {location.label} ({location.count})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Classification</span>
              <select
                value={selectedCalendarClassification}
                onChange={(e) => setSelectedCalendarClassification(e.target.value)}
              >
                <option value="all">All Classifications</option>
                {calendarClassificationOptions.map((classification) => (
                  <option key={classification.key} value={classification.key}>
                    {classification.label} ({classification.count})
                  </option>
                ))}
              </select>
            </label>
            <div className="maint-calendar-month-filter">
              <span>Month</span>
              <div className="maint-calendar-nav">
                <button type="button" onClick={() => moveCalendarMonth(-1)} aria-label="Previous month">
                  <i className="fas fa-chevron-left"></i>
                </button>
                <strong>{calendarLabel}</strong>
                <button type="button" onClick={() => moveCalendarMonth(1)} aria-label="Next month">
                  <i className="fas fa-chevron-right"></i>
                </button>
              </div>
            </div>
            <div className="maint-calendar-legend">
              <span><i className="resolved"></i> Maintained</span>
              <span><i className="ongoing"></i> Ongoing</span>
              <span><i className="scheduled"></i> Scheduled</span>
              <span><i className="empty"></i> No maintenance</span>
            </div>
          </div>
          <div className="maint-asset-calendar-wrap">
            <div
              className="maint-asset-calendar-grid"
              style={{ gridTemplateColumns: `minmax(230px, 1.35fr) repeat(${calendarDates.length}, minmax(28px, 1fr))` }}
            >
              <div className="maint-asset-calendar-corner">Asset</div>
              {calendarDates.map((day) => (
                <div key={day.key} className={`maint-asset-calendar-date ${day.key === todayKey ? 'today' : ''}`}>
                  <strong>{day.day}</strong>
                  <small>{day.weekday}</small>
                </div>
              ))}
              {calendarAssets.map((asset) => {
                const ongoingWork = ongoingTodayByAssetId[Number(asset.asset_id || 0)] || null;
                const pendingRequest = pendingRequestByAssetId[Number(asset.asset_id || 0)] || null;
                const assetActiveLog = ongoingWork || pendingRequest;

                return (
                <Fragment key={asset.asset_id}>
                  <div key={`asset-${asset.asset_id}`} className="maint-asset-calendar-asset">
                    <button type="button" className="maint-asset-name-button" onClick={() => openLogForScannedAsset(asset, '', assetActiveLog, 'calendar')}>
                      <strong>{asset.asset_name || 'Unnamed Asset'}</strong>
                      <small>{asset.property_number || `Asset #${asset.asset_id}`} - {getAssetLocationLabel(asset)}</small>
                    </button>
                    {ongoingWork && (
                      <span
                        className="maint-asset-ongoing-dot"
                        title={`Ongoing maintenance: ${ongoingWork.fault_type || 'Work in progress.'}`}
                        aria-hidden="true"
                      ></span>
                    )}
                    {pendingRequest && (
                      <span
                        className="maint-asset-request-dot"
                        title={`Requested maintenance: ${pendingRequest.fault_type || 'No issue description provided.'}`}
                        aria-hidden="true"
                      ></span>
                    )}
                  </div>
                  {calendarDates.map((day) => {
                    const dayLogs = maintenanceByAssetDate[`${Number(asset.asset_id)}:${day.key}`] || [];
                    const fallbackOngoingLog = day.key === todayKey ? ongoingByAssetId[Number(asset.asset_id || 0)] : null;
                    const log = dayLogs.find((item) => item._status === 'ongoing')
                      || fallbackOngoingLog
                      || dayLogs.find((item) => item._status === 'resolved')
                      || dayLogs.find((item) => item._status === 'scheduled')
                      || dayLogs.find((item) => item._status === 'requested')
                      || dayLogs[0];
                    const status = log?._status || 'empty';
                    const isToday = day.key === todayKey;
                    const hasDetails = !!log && status !== 'empty';
                    const title = log
                      ? `${asset.asset_name || 'Asset'} - ${prettyStatus[status] || status}`
                      : `${asset.asset_name || 'Asset'} - no maintenance`;
                    return (
                      <div
                        key={`${asset.asset_id}-${day.key}`}
                        className={`maint-asset-calendar-check ${status} ${hasDetails ? 'clickable' : ''} ${isToday ? 'today' : ''}`}
                        title={title}
                        onClick={() => {
                          if (hasDetails && !saving) showCalendarMaintenanceDetails(log);
                        }}
                        role={hasDetails ? 'button' : undefined}
                        tabIndex={hasDetails ? 0 : undefined}
                        onKeyDown={(event) => {
                          if (!hasDetails || saving) return;
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            showCalendarMaintenanceDetails(log);
                          }
                        }}
                      >
                        <input
                          type="checkbox"
                          className={`maint-calendar-status-marker ${status}`}
                          checked={status === 'resolved'}
                          disabled
                          readOnly
                        />
                      </div>
                    );
                  })}
                </Fragment>
                );
              })}
            </div>
            {calendarAssets.length === 0 && (
              <p className="faculty-empty">No assets found for this location and classification.</p>
            )}
          </div>
        </section>
      )}

      {assetDetailTarget && (
        <div className="maint-modal-overlay" onClick={() => setAssetDetailTarget(null)}>
          <section className="maint-form-panel maint-form-modal maint-detail-modal" onClick={(e) => e.stopPropagation()}>
            <div className="maint-form-head">
              <h3>Asset Details</h3>
              <button type="button" className="maint-form-close" onClick={() => setAssetDetailTarget(null)}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="maint-detail-summary">
              <h4>{assetDetailTarget.asset_name || 'Unnamed Asset'}</h4>
              <p>{assetDetailTarget.property_number || `Asset #${assetDetailTarget.asset_id}`}</p>
            </div>
            <div className="maint-detail-grid">
              <div><span>Location</span><strong>{getAssetLocationLabel(assetDetailTarget)}</strong></div>
              <div><span>Office</span><strong>{assetDetailTarget.office_name || '-'}</strong></div>
              <div><span>End User</span><strong>{assetDetailTarget.current_holder_name || '-'}</strong></div>
              <div><span>Serial Number</span><strong>{assetDetailTarget.serial_number || assetDetailTarget.serial_no || '-'}</strong></div>
              <div><span>QR Code</span><strong>{assetDetailTarget.qr_code_string || '-'}</strong></div>
              <div><span>Accountability Ref.</span><strong>{assetDetailTarget.current_reference_number || '-'}</strong></div>
              <div><span>Asset ID</span><strong>{assetDetailTarget.asset_id || '-'}</strong></div>
            </div>
            <div className="maint-form-actions">
              <button type="button" className="btn btn-navy maint-save-btn" onClick={() => setAssetDetailTarget(null)}>Done</button>
            </div>
          </section>
        </div>
      )}

      {maintenanceDetailTarget && (() => {
        const detailAsset = assetLookup[Number(maintenanceDetailTarget.asset_id || 0)] || {};
        const detailStatus = maintenanceDetailTarget._status || inferStatus(maintenanceDetailTarget);
        const detailType = maintenanceDetailTarget._type || inferType(maintenanceDetailTarget.maintenance_type);
        const assetName = maintenanceDetailTarget.asset_name || detailAsset.asset_name || 'Unnamed Asset';
        const propertyNumber = maintenanceDetailTarget.property_number || detailAsset.property_number || `Asset #${maintenanceDetailTarget.asset_id}`;
        const requestedDate = formatDateSafe(maintenanceDetailTarget.created_at);
        const scheduledDate = detailStatus === 'requested'
          ? 'Not scheduled yet'
          : formatDateSafe(maintenanceDetailTarget.maintenance_date);
        const isRequestDetails = detailStatus === 'requested';
        const detailTitle = detailStatus === 'requested' ? 'Request Details' : 'Maintenance Details';
        const notesLabel = detailStatus === 'requested' ? 'Issue / Request Notes' : 'Issue / Schedule Notes';
        const serialNumber = detailAsset.serial_number || detailAsset.serial_no || '';
        return (
          <div className="maint-modal-overlay" onClick={() => setMaintenanceDetailTarget(null)}>
            <section className="maint-form-panel maint-form-modal maint-detail-modal" onClick={(e) => e.stopPropagation()}>
              <div className="maint-form-head">
                <h3>{detailTitle}</h3>
                <button type="button" className="maint-form-close" onClick={() => setMaintenanceDetailTarget(null)}>
                  <i className="fas fa-times"></i>
                </button>
              </div>
              <div className="maint-detail-summary">
                <div className="maint-log-tags">
                  <span className={`maint-chip type ${detailType}`}>{prettyType[detailType] || maintenanceDetailTarget.maintenance_type || 'Maintenance'}</span>
                  <span className={`maint-chip status ${detailStatus}`}>{prettyStatus[detailStatus] || detailStatus}</span>
                </div>
                <h4>{assetName}</h4>
                <p>{propertyNumber} - {getAssetLocationLabel(detailAsset)}</p>
              </div>
              <div className="maint-detail-grid">
                <div><span>Requested Date</span><strong>{requestedDate}</strong></div>
                <div><span>End User</span><strong>{detailAsset.current_holder_name || '-'}</strong></div>
                {serialNumber && <div><span>Serial Number</span><strong>{serialNumber}</strong></div>}
                <div className="wide"><span>{notesLabel}</span><strong>{maintenanceDetailTarget.fault_type || '-'}</strong></div>
                <div><span>Requested By</span><strong>{maintenanceDetailTarget.requested_by_name || '-'}</strong></div>
                {!isRequestDetails && (
                  <>
                    <div><span>Scheduled Date</span><strong>{scheduledDate}</strong></div>
                    <div><span>Resolved Date</span><strong>{formatDateSafe(maintenanceDetailTarget.resolved_at)}</strong></div>
                    <div><span>Cost</span><strong>{formatMoney(maintenanceDetailTarget.repair_cost)}</strong></div>
                    <div className="wide"><span>Work Done</span><strong>{maintenanceDetailTarget.work_done || '-'}</strong></div>
                    <div><span>Technician</span><strong>{maintenanceDetailTarget.technician_name || '-'}</strong></div>
                    <div><span>Contact</span><strong>{maintenanceDetailTarget.technician_contact || '-'}</strong></div>
                    <div><span>Follow Up</span><strong>{formatDateSafe(maintenanceDetailTarget.follow_up_maintenance_date)}</strong></div>
                    <div className="wide"><span>Remarks</span><strong>{maintenanceDetailTarget.remarks || '-'}</strong></div>
                  </>
                )}
              </div>
              <div className="maint-form-actions">
                <button type="button" className="btn-reset-light" onClick={() => setMaintenanceDetailTarget(null)}>Back</button>
                <button type="button" className="btn-reset-light" onClick={() => setMaintenanceHistoryTarget(maintenanceDetailTarget)}>
                  <i className="fas fa-history"></i> History
                </button>
                {detailStatus === 'requested' && canWorkAssignedMaintenance && (
                  <button type="button" className="btn-mini btn-mini-amber" onClick={() => openScheduleModal(maintenanceDetailTarget)}>
                    Schedule
                  </button>
                )}
                {['requested', 'scheduled'].includes(detailStatus) && canWorkAssignedMaintenance && (
                  <button type="button" className="btn btn-navy maint-save-btn" onClick={() => startFromDetails(maintenanceDetailTarget)}>
                    Start Work
                  </button>
                )}
                {detailStatus === 'ongoing' && canUseCalendarChecklist && (
                  <button type="button" className="btn btn-navy maint-save-btn" onClick={() => resolveFromDetails(maintenanceDetailTarget)}>
                    Resolve
                  </button>
                )}
              </div>
            </section>
          </div>
        );
      })()}

      {maintenanceHistoryTarget && (() => {
        const historyAsset = assetLookup[Number(maintenanceHistoryTarget.asset_id || 0)] || {};
        const assetName = maintenanceHistoryTarget.asset_name || historyAsset.asset_name || 'Unnamed Asset';
        const propertyNumber = maintenanceHistoryTarget.property_number || historyAsset.property_number || `Asset #${maintenanceHistoryTarget.asset_id}`;
        const historyRows = normalized
          .filter((log) => (
            Number(log.asset_id || 0) === Number(maintenanceHistoryTarget.asset_id || 0)
            && Number(log.maintenance_log_id || 0) !== Number(maintenanceHistoryTarget.maintenance_log_id || 0)
            && log._status === 'resolved'
          ))
          .sort((a, b) => String(b.resolved_at || b.maintenance_date || '').localeCompare(String(a.resolved_at || a.maintenance_date || '')));

        return (
          <div className="maint-modal-overlay" onClick={() => setMaintenanceHistoryTarget(null)}>
            <section className="maint-form-panel maint-form-modal maint-history-modal" onClick={(e) => e.stopPropagation()}>
              <div className="maint-form-head">
                <h3>Previous Maintenance Details</h3>
                <button type="button" className="maint-form-close" onClick={() => setMaintenanceHistoryTarget(null)}>
                  <i className="fas fa-times"></i>
                </button>
              </div>
              <div className="maint-detail-summary">
                <h4>{assetName}</h4>
                <p>{propertyNumber} - {getAssetLocationLabel(historyAsset)}</p>
              </div>
              {historyRows.length > 0 ? (
                <div className="maint-history-list">
                  {historyRows.map((row) => {
                    const rowType = row._type || inferType(row.maintenance_type);
                    return (
                      <article className="maint-history-item" key={row.maintenance_log_id}>
                        <div className="maint-history-item-head">
                          <div className="maint-log-tags">
                            <span className={`maint-chip type ${rowType}`}>{prettyType[rowType] || row.maintenance_type || 'Maintenance'}</span>
                            <span className="maint-chip status resolved">Resolved</span>
                          </div>
                          <strong>{formatMoney(row.repair_cost)}</strong>
                        </div>
                        <div className="maint-history-grid">
                          <div><span>Requested Date</span><strong>{formatDateSafe(row.created_at)}</strong></div>
                          <div><span>Maintenance Date</span><strong>{formatDateSafe(row.maintenance_date)}</strong></div>
                          <div><span>Resolved Date</span><strong>{formatDateSafe(row.resolved_at)}</strong></div>
                          <div><span>Technician</span><strong>{row.technician_name || '-'}</strong></div>
                          <div><span>Requested By</span><strong>{row.requested_by_name || '-'}</strong></div>
                          <div><span>Contact</span><strong>{row.technician_contact || '-'}</strong></div>
                          <div className="wide"><span>Work Done</span><strong>{row.work_done || '-'}</strong></div>
                          <div className="wide"><span>Remarks</span><strong>{row.remarks || '-'}</strong></div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="faculty-empty maint-history-empty">No previous maintenance history for this asset.</p>
              )}
              <div className="maint-form-actions">
                <button type="button" className="btn btn-navy maint-save-btn" onClick={() => setMaintenanceHistoryTarget(null)}>Back</button>
              </div>
            </section>
          </div>
        );
      })()}

      {activeTab === 'scheduledWork' && canViewScheduledWork && (
        <section className="maint-list-panel">
          <div className="maint-calendar-work-head">
            <h4>Scheduled Work</h4>
            <span>{scheduledWorkLogs.length} active</span>
          </div>
          <div className="maint-scheduled-work-controls">
            <label>
              <span>Location</span>
              <select
                value={scheduledWorkLocation}
                onChange={(e) => setScheduledWorkLocation(e.target.value)}
              >
                <option value="all">All Locations</option>
                {calendarLocationOptions.map((location) => (
                  <option key={location.key} value={location.key}>
                    {location.label} ({location.count})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Status</span>
              <select
                value={scheduledWorkStatus}
                onChange={(e) => setScheduledWorkStatus(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="requested">Requested</option>
                <option value="scheduled">Scheduled</option>
                <option value="ongoing">Ongoing</option>
              </select>
            </label>
          </div>
          {scheduledWorkLogs.length > 0 ? (
            <div className="maint-calendar-work-list">
              {scheduledWorkLogs.map((log) => {
                const isExpanded = !!expandedLogs[log.maintenance_log_id];
                return (
                  <article key={log.maintenance_log_id} className="maint-calendar-work-item">
                    <div>
                      <span className={`maint-chip status ${log._status}`}>{prettyStatus[log._status] || log._status}</span>
                      <h5>{log.asset_name || 'Unnamed Asset'}</h5>
                      <p>{log.property_number || `Asset #${log.asset_id}`} - {formatDateSafe(log.maintenance_date)}</p>
                      <small>{log.fault_type || 'No issue description provided.'}</small>
                      {isExpanded && (
                        <div className="maint-log-details">
                          <div className="maint-detail-item">
                            <p className="maint-detail-label"><i className="far fa-file-alt"></i> Description / Issue</p>
                            <p className="maint-detail-value">{log.fault_type || '-'}</p>
                          </div>
                          <div className="maint-detail-item">
                            <p className="maint-detail-label">Remarks</p>
                            <p className="maint-detail-value"><em>"{log.remarks || '-'}"</em></p>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="maint-calendar-work-actions">
                      {['requested', 'scheduled'].includes(log._status) && canWorkAssignedMaintenance && (
                        <>
                          {log._status === 'requested' && (
                            <button type="button" className="btn-mini" onClick={() => openScheduleModal(log)}>
                              Schedule
                            </button>
                          )}
                          <button type="button" className="btn-mini btn-mini-amber" onClick={() => startScheduled(log)}>
                            Start
                          </button>
                        </>
                      )}
                      {log._status === 'ongoing' && canWorkAssignedMaintenance && (
                        <button type="button" className="btn-mini btn-mini-green" onClick={() => openResolveModal(log)}>
                          Resolve
                        </button>
                      )}
                      <button type="button" className="btn-mini" onClick={() => toggleExpanded(log.maintenance_log_id)}>
                        {isExpanded ? 'Hide' : 'Details'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="faculty-empty">No technician-scheduled or ongoing work for this calendar view.</p>
          )}
        </section>
      )}

      {showScannerModal && (
        <div className="maint-modal-overlay" onClick={closeScanner}>
          <section className="maint-form-panel maint-form-modal maint-scanner-modal" onClick={(e) => e.stopPropagation()}>
            <div className="maint-form-head">
              <h3>Scan Asset QR</h3>
              <button type="button" className="maint-form-close" onClick={closeScanner}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="maint-scanner-body">
              <div className="maint-scanner-camera">
                {scannerReady ? (
                  <Scanner
                    onScan={handleDetectedScan}
                    onError={(error) => setCameraError(error?.message || 'Unable to open camera scanner.')}
                    constraints={selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : { facingMode: 'environment' }}
                    paused={!scannerReady || saving}
                  />
                ) : (
                  <div className="maint-scanner-placeholder">
                    <i className="fas fa-qrcode"></i>
                    <strong>Camera scanner is idle</strong>
                    <span>Open the camera or enter the QR value manually.</span>
                  </div>
                )}
              </div>
              {cameraError ? (
                <div className="maint-scan-message error">
                  <i className="fas fa-exclamation-triangle"></i>
                  <span>{cameraError}</span>
                </div>
              ) : null}
              {scanMessage ? (
                <div className="maint-scan-message error">
                  <i className="fas fa-info-circle"></i>
                  <span>{scanMessage}</span>
                </div>
              ) : null}
              <div className="maint-manual-scan-row">
                <input
                  type="text"
                  value={scanValue}
                  onChange={(e) => setScanValue(e.target.value)}
                  placeholder="QR code or property number"
                />
                <button type="button" className="btn btn-gray" onClick={handleManualScanValue}>
                  <i className="fas fa-search"></i> Use Code
                </button>
              </div>
            </div>
            <div className="maint-form-actions">
              <button type="button" className="btn-reset-light" onClick={closeScanner}>Cancel</button>
              <button type="button" className="btn btn-navy maint-save-btn" onClick={() => setScannerReady((current) => !current)} disabled={!isSecureCameraContext}>
                <i className={`fas ${scannerReady ? 'fa-stop' : 'fa-camera'}`}></i> {scannerReady ? 'Stop Camera' : 'Open Camera'}
              </button>
            </div>
          </section>
        </div>
      )}

      {(activeTab === 'requests' || showRequestModal || scheduleTarget || resolveTarget) && (
        <>
          <section className="maint-track-toolbar">
            <div className="maint-type-tabs">
              {maintenanceFilterTypes.map((type) => (
                <button
                  key={type}
                  type="button"
                  className={typeFilter === type ? 'active' : ''}
                  onClick={() => setTypeFilter(type)}
                >
                  {type === 'all' ? 'All' : prettyType[type]}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="maint-search"
              placeholder="Search asset..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="maint-status-filter">
              <option value="all">All Statuses</option>
              <option value="requested">Requested</option>
              <option value="scheduled">Scheduled</option>
              <option value="ongoing">Ongoing</option>
              <option value="resolved">Resolved</option>
              <option value="declined">Declined</option>
            </select>
            {canRequest && (
              <button type="button" className="btn btn-navy maint-log-btn" onClick={() => setShowRequestModal(true)}>
                <i className="fas fa-plus"></i> Request Maintenance
              </button>
            )}
          </section>

      {showRequestModal && (
        <div className="maint-modal-overlay" onClick={closeRequestModal}>
          <section className={`maint-form-panel maint-form-modal ${hideScannedStartFields ? 'maint-scan-work-modal' : ''}`} onClick={(e) => e.stopPropagation()}>
            <div className="maint-form-head">
              {!hideScannedStartFields && (
                <div>
                  <h3>{canLogTechnicianMaintenance ? 'Schedule Maintenance' : 'Request Maintenance'}</h3>
                </div>
              )}
              <button type="button" className="maint-form-close" onClick={closeRequestModal} disabled={saving}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="maint-form-grid maint-form-style2">
              {!hideScannedStartFields && (
                <label className="maint-full">
                  <span>Maintenance Type <em>*</em></span>
                  <div className="maint-modal-type-tabs">
                    {['Repair', 'Checkup'].map((type) => (
                      <button
                        key={type}
                        type="button"
                        className={requestForm.maintenance_type === type ? 'active' : ''}
                        onClick={() => setRequestForm((prev) => ({ ...prev, maintenance_type: type }))}
                        disabled={saving}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </label>
              )}
              {!hideScannedStartFields && (
                <label className="maint-full">
                  <span>Asset <em>*</em></span>
                  <select
                    value={requestForm.asset_id}
                    onChange={(e) => setRequestForm((prev) => ({ ...prev, asset_id: e.target.value }))}
                    disabled={saving}
                  >
                    <option value="">-- Select asset --</option>
                    {schedulableAssets.length === 0 && (
                      <option value="" disabled>No available assets to schedule</option>
                    )}
                    {schedulableAssets.map((asset) => (
                      <option key={asset.asset_id} value={asset.asset_id}>
                        {(asset.property_number || `Asset #${asset.asset_id}`)} - {asset.asset_name || 'Unnamed Asset'}
                      </option>
                    ))}
                  </select>
                  {requestErrors.asset_id ? <small className="maint-field-error">{requestErrors.asset_id}</small> : null}
                </label>
              )}
              {canLogTechnicianMaintenance && !hideScannedStartFields && (
                <label className="maint-full">
                  <span>Scheduled Date <em>*</em></span>
                  <input
                    type="date"
                    value={requestForm.maintenance_date}
                    onChange={(e) => setRequestForm((prev) => ({ ...prev, maintenance_date: e.target.value }))}
                    disabled={saving}
                  />
                  {requestErrors.maintenance_date ? <small className="maint-field-error">{requestErrors.maintenance_date}</small> : null}
                </label>
              )}
              {selectedRequestAsset && (
                <div className="maint-full maint-scanned-asset-preview">
                  <div className="maint-scanned-asset-head">
                    <span>Selected Asset</span>
                    <strong className={`maint-scanned-status-pill ${scannedRequestLog?._status || 'none'}`}>
                      {scannedRequestLog ? (prettyStatus[scannedRequestLog._status] || scannedRequestLog._status) : 'No active request'}
                    </strong>
                  </div>
                  <strong>{selectedRequestAsset.asset_name || 'Unnamed Asset'}</strong>
                  <small>
                    {selectedRequestAsset.description || selectedRequestAsset.property_number || `Asset #${selectedRequestAsset.asset_id}`}
                  </small>
                  {hideScannedStartFields && (() => {
                    const scannedHistoryRows = normalized
                      .filter((log) => Number(log.asset_id || 0) === Number(selectedRequestAsset.asset_id || 0) && log._status === 'resolved')
                      .sort((a, b) => String(b.resolved_at || b.maintenance_date || '').localeCompare(String(a.resolved_at || a.maintenance_date || '')));
                    const requestStatus = scannedRequestLog?._status || inferStatus(scannedRequestLog);
                    const requestType = scannedRequestLog?._type || inferType(scannedRequestLog?.maintenance_type);
                    return (
                      <>
                        {scannedRequestLog && (
                          <div className={`maint-scanned-request-status ${requestStatus}`}>
                            <div className="maint-scanned-request-status-head">
                              <span>{requestStatus === 'ongoing' ? 'Ongoing Work' : 'Request Status'}</span>
                              <strong>{prettyStatus[requestStatus] || requestStatus}</strong>
                            </div>
                            <div className="maint-scanned-request-grid">
                              <div><span>Type</span><strong>{prettyType[requestType] || scannedRequestLog.maintenance_type || 'Maintenance'}</strong></div>
                              <div><span>Requested Date</span><strong>{formatDateSafe(scannedRequestLog.created_at)}</strong></div>
                              <div><span>Requested By</span><strong>{scannedRequestLog.requested_by_name || '-'}</strong></div>
                              <div><span>{requestStatus === 'ongoing' ? 'Started Date' : 'Scheduled Date'}</span><strong>{requestStatus === 'requested' ? 'Not scheduled yet' : formatDateSafe(scannedRequestLog.maintenance_date)}</strong></div>
                              <div><span>Technician</span><strong>{scannedRequestLog.technician_name || '-'}</strong></div>
                              <div className="wide"><span>Issue / Request Notes</span><strong>{scannedRequestLog.fault_type || '-'}</strong></div>
                            </div>
                          </div>
                        )}
                        <div className="maint-scanned-detail-grid">
                          <div><span>Location</span><strong>{getAssetLocationLabel(selectedRequestAsset)}</strong></div>
                          <div><span>Office</span><strong>{selectedRequestAsset.office_name || '-'}</strong></div>
                          <div><span>End User</span><strong>{selectedRequestAsset.current_holder_name || '-'}</strong></div>
                          <div><span>Serial Number</span><strong>{selectedRequestAsset.serial_number || selectedRequestAsset.serial_no || '-'}</strong></div>
                          <div><span>QR Code</span><strong>{selectedRequestAsset.qr_code_string || '-'}</strong></div>
                          <div><span>Accountability Ref.</span><strong>{selectedRequestAsset.current_reference_number || '-'}</strong></div>
                        </div>
                        <div className="maint-scanned-history">
                          <div className="maint-scanned-history-head">
                            <span>Maintenance Records</span>
                            <small>{scannedHistoryRows.length} record(s)</small>
                          </div>
                          {scannedHistoryRows.slice(0, 3).map((log) => (
                            <div className="maint-scanned-history-row" key={log.maintenance_log_id}>
                              <div>
                                <strong>{formatDateSafe(log.resolved_at || log.maintenance_date)}</strong>
                                <small>Requested {formatDateSafe(log.created_at)} by {log.requested_by_name || '-'}</small>
                              </div>
                              <div>
                                <strong>{log.technician_name || '-'}</strong>
                                <small>{log.work_done || log.fault_type || '-'}</small>
                              </div>
                            </div>
                          ))}
                          {scannedHistoryRows.length === 0 && (
                            <p>No previous maintenance records for this asset.</p>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
              {!hideScannedStartFields && (
                <label className="maint-full">
                  <span>{canLogTechnicianMaintenance && !requestStartedFromScan ? 'Schedule Notes / Issue' : (canLogTechnicianMaintenance ? 'Work / Issue Description' : 'Description / Issue')} <em>*</em></span>
                  <textarea
                    rows="4"
                    placeholder={canLogTechnicianMaintenance && !requestStartedFromScan ? 'Describe why this maintenance is being scheduled...' : (canLogTechnicianMaintenance ? 'Describe the maintenance work or issue...' : 'Describe the issue...')}
                    value={requestForm.issue_description}
                    onChange={(e) => setRequestForm((prev) => ({ ...prev, issue_description: e.target.value }))}
                    disabled={saving}
                  />
                  {requestErrors.fault_type ? <small className="maint-field-error">{requestErrors.fault_type}</small> : null}
                </label>
              )}
              {!hideScannedStartFields && (
                <label className="maint-full">
                  <span>Remarks</span>
                  <textarea
                    rows="3"
                    placeholder="Add optional remarks..."
                    value={requestForm.remarks}
                    onChange={(e) => setRequestForm((prev) => ({ ...prev, remarks: e.target.value }))}
                    disabled={saving}
                  />
                  {requestErrors.remarks ? <small className="maint-field-error">{requestErrors.remarks}</small> : null}
                </label>
              )}
            </div>
            <div className="maint-form-actions">
              <button type="button" className="btn-reset-light" onClick={closeRequestModal} disabled={saving}>Cancel</button>
              {canLogTechnicianMaintenance && requestStartedFromScan ? (
                scannedRequestLog ? (
                  <>
                    {scannedRequestLog._status === 'ongoing' && (
                      <button type="button" className="btn btn-navy maint-save-btn" onClick={() => resolveScannedWork(scannedRequestLog)} disabled={saving}>
                        Resolve
                      </button>
                    )}
                    {scannedRequestLog._status === 'requested' && (
                      <button type="button" className="btn-mini btn-mini-amber" onClick={() => scheduleScannedRequest(scannedRequestLog)} disabled={saving}>
                        Schedule
                      </button>
                    )}
                    {['requested', 'scheduled'].includes(scannedRequestLog._status) && (
                      <button type="button" className="btn btn-navy maint-save-btn" onClick={() => startScannedRequest(scannedRequestLog)} disabled={saving}>
                        Start Work
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <button type="button" className="btn-mini btn-mini-amber" onClick={() => submitRequest('Repair')} disabled={saving}>
                      {saving ? 'Saving...' : 'Repair'}
                    </button>
                    <button type="button" className="btn btn-navy maint-save-btn" onClick={() => submitRequest('Checkup')} disabled={saving}>
                      {saving ? 'Saving...' : 'Checkup'}
                    </button>
                  </>
                )
              ) : (
                <button type="button" className="btn btn-navy maint-save-btn" onClick={() => submitRequest()} disabled={saving}>{saving ? 'Saving...' : (canLogTechnicianMaintenance ? 'Schedule Maintenance' : 'Save Request')}</button>
              )}
            </div>
          </section>
        </div>
      )}

      {scheduleTarget && (
        <div className="maint-modal-overlay" onClick={() => !saving && setScheduleTarget(null)}>
          <section className="maint-form-panel maint-form-modal" onClick={(e) => e.stopPropagation()}>
            <div className="maint-form-head">
              <h3>Schedule Maintenance</h3>
              <button type="button" className="maint-form-close" onClick={() => setScheduleTarget(null)} disabled={saving}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="maint-form-grid maint-form-style2">
              {canManage && (
                <>
                  <label className="maint-full">
                    <span>Technician Name <em>*</em></span>
                    <select
                      value={scheduleForm.technician_user_id}
                      onChange={(e) => handleTechnicianSelect(e.target.value)}
                      disabled={saving}
                    >
                      <option value="">-- Select technician --</option>
                      {technicianOptions.map((tech) => (
                        <option key={tech.user_id} value={tech.user_id}>
                          {(tech.full_name || `User #${tech.user_id}`)} - {technicianSpecializationLabel(tech.technician_specialization)}
                        </option>
                      ))}
                    </select>
                    {requiredTechnicianSpecialization ? (
                      <small>
                        Required: {technicianSpecializationLabel(requiredTechnicianSpecialization)}
                      </small>
                    ) : null}
                    {scheduleErrors.technician_user_id ? <small className="maint-field-error">{scheduleErrors.technician_user_id}</small> : null}
                    {scheduleErrors.technician_name ? <small className="maint-field-error">{scheduleErrors.technician_name}</small> : null}
                  </label>
                  <label>
                    <span>Contact Number</span>
                    <input
                      type="text"
                      value={scheduleForm.technician_contact}
                      onChange={(e) => setScheduleForm((prev) => ({ ...prev, technician_contact: e.target.value }))}
                      disabled={saving}
                    />
                    {scheduleErrors.technician_contact ? <small className="maint-field-error">{scheduleErrors.technician_contact}</small> : null}
                  </label>
                </>
              )}
              <label>
                <span>Scheduled Date <em>*</em></span>
                <input
                  type="date"
                  value={scheduleForm.scheduled_date}
                  onChange={(e) => setScheduleForm((prev) => ({ ...prev, scheduled_date: e.target.value }))}
                  disabled={saving}
                />
                {scheduleErrors.scheduled_date ? <small className="maint-field-error">{scheduleErrors.scheduled_date}</small> : null}
              </label>
              <label className="maint-full">
                <span>Additional Notes (Remarks)</span>
                <textarea
                  rows="3"
                  value={scheduleForm.remarks}
                  onChange={(e) => setScheduleForm((prev) => ({ ...prev, remarks: e.target.value }))}
                  disabled={saving}
                />
                {scheduleErrors.remarks ? <small className="maint-field-error">{scheduleErrors.remarks}</small> : null}
              </label>
            </div>
            <div className="maint-form-actions">
              <button type="button" className="btn-reset-light" onClick={() => setScheduleTarget(null)} disabled={saving}>Cancel</button>
              <button type="button" className="btn btn-navy maint-save-btn" onClick={saveSchedule} disabled={saving}>{saving ? 'Saving...' : 'Schedule'}</button>
            </div>
          </section>
        </div>
      )}

      {resolveTarget && (
        <div className="maint-modal-overlay" onClick={() => !saving && setResolveTarget(null)}>
          <section className="maint-form-panel maint-form-modal" onClick={(e) => e.stopPropagation()}>
            <div className="maint-form-head">
              <h3>Complete Work</h3>
              <button type="button" className="maint-form-close" onClick={() => setResolveTarget(null)} disabled={saving}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="maint-form-grid maint-form-style2">
              <label className="maint-full">
                <span>Work Done <em>*</em></span>
                <textarea
                  rows="4"
                  placeholder="Describe what was done..."
                  value={resolveForm.work_done}
                  onChange={(e) => setResolveForm((prev) => ({ ...prev, work_done: e.target.value }))}
                  disabled={saving}
                />
                {resolveErrors.work_done ? <small className="maint-field-error">{resolveErrors.work_done}</small> : null}
              </label>
              <label>
                <span>Date Resolved</span>
                <input
                  type="date"
                  value={resolveForm.date_resolved}
                  disabled
                />
                {resolveErrors.date_resolved ? <small className="maint-field-error">{resolveErrors.date_resolved}</small> : null}
              </label>
              <label>
                <span>Cost (PHP)</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={resolveForm.repair_cost}
                  onChange={(e) => setResolveForm((prev) => ({ ...prev, repair_cost: e.target.value }))}
                  disabled={saving}
                />
                {resolveErrors.repair_cost ? <small className="maint-field-error">{resolveErrors.repair_cost}</small> : null}
              </label>
              <label className="maint-full">
                <span>Follow Up Maintenance Schedule (Optional)</span>
                <input
                  type="date"
                  value={resolveForm.follow_up_maintenance_date}
                  onChange={(e) => setResolveForm((prev) => ({ ...prev, follow_up_maintenance_date: e.target.value }))}
                  disabled={saving}
                />
                {resolveErrors.follow_up_maintenance_date ? <small className="maint-field-error">{resolveErrors.follow_up_maintenance_date}</small> : null}
              </label>
            </div>
            <div className="maint-form-actions">
              <button type="button" className="btn-reset-light" onClick={() => {
                setResolveTarget(null);
                finishScannerShortcut();
              }} disabled={saving}>Back</button>
              <button type="button" className="btn btn-navy maint-save-btn" onClick={saveResolve} disabled={saving}>{saving ? 'Saving...' : 'Done'}</button>
            </div>
          </section>
        </div>
      )}

      <section className="maint-list-panel">
        {loading ? (
          <p className="faculty-empty">Loading maintenance logs...</p>
        ) : requestLogs.length > 0 ? (
          <div className="maint-log-list">
            {requestLogs.map((log) => {
              const status = log._status;
              const type = log._type;
              const scheduledDisplay = (status === 'scheduled' || status === 'ongoing' || status === 'resolved') ? formatDateSafe(log.maintenance_date) : '-';
              const isExpanded = false;
              return (
                <article
                  key={log.maintenance_log_id}
                  className="maint-log-item clickable"
                  role="button"
                  tabIndex={0}
                  onClick={() => showCalendarMaintenanceDetails(log)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      showCalendarMaintenanceDetails(log);
                    }
                  }}
                >
                  <div className={`maint-log-icon ${type}`}>
                    <i className="fas fa-wrench"></i>
                  </div>
                  <div className="maint-log-main">
                    <div className="maint-log-tags">
                      <span className={`maint-chip type ${type}`}>{prettyType[type]}</span>
                      <span className={`maint-chip status ${status}`}>{prettyStatus[status] || status}</span>
                    </div>
                    <h4 className="maint-log-title">
                      {log.asset_name || 'Unnamed Asset'} <small>{log.property_number || `Asset #${log.asset_id}`}</small>
                    </h4>
                    <p className="maint-log-meta">
                      Requested: {formatDateSafe(log.created_at)}
                      {' · '}Scheduled: {scheduledDisplay}
                    </p>
                    {isExpanded && (
                      <div className="maint-log-details">
                        <div className="maint-detail-item">
                          <p className="maint-detail-label"><i className="far fa-file-alt"></i> Description / Issue</p>
                          <p className="maint-detail-value">{log.fault_type || '-'}</p>
                        </div>
                        <div className="maint-detail-item">
                          <p className="maint-detail-label"><i className="far fa-user"></i> Technician</p>
                          <p className="maint-detail-value">
                            {log.technician_name || '-'}
                            {log.technician_contact ? ` · ${log.technician_contact}` : ''}
                          </p>
                        </div>
                        <div className="maint-detail-item">
                          <p className="maint-detail-label">Remarks</p>
                          <p className="maint-detail-value"><em>"{log.remarks || '-'}"</em></p>
                        </div>
                        <div className="maint-detail-foot">
                          {log.requested_by_name ? `Requested by: ${log.requested_by_name}` : ''}
                          {' · '}Resolved: {formatDateSafe(log.resolved_at)}
                          {status === 'resolved' ? ` · Work Done: ${log.work_done || '-'}` : ''}
                          {status === 'resolved' ? ` · Follow Up: ${formatDateSafe(log.follow_up_maintenance_date)}` : ''}
                          {Number(log.downtime_hours || 0) > 0 ? ` · Downtime: ${Number(log.downtime_hours).toFixed(1)}h` : ''}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="maint-log-actions" onClick={(e) => e.stopPropagation()}>
                    {['requested', 'scheduled'].includes(status) && canWorkAssignedMaintenance && (
                      <>
                        {status === 'requested' && (
                          <button
                            type="button"
                            className="btn-mini btn-mini-amber"
                            onClick={() => openScheduleModal(log)}
                          >
                            Schedule
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-mini btn-mini-navy"
                          onClick={() => startScheduled(log)}
                        >
                          Start
                        </button>
                      </>
                    )}
                    {status === 'ongoing' && canWorkAssignedMaintenance && (
                      <button type="button" className="btn-mini btn-mini-green" onClick={() => openResolveModal(log)}>
                        Resolve
                      </button>
                    )}
                    {status === 'resolved' && <span className="maint-cost-pill">{formatMoney(log.repair_cost)}</span>}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="faculty-empty">No maintenance logs match your filters.</p>
        )}
      </section>
        </>
      )}
    </div>
  );
};

export default Maintenance;
