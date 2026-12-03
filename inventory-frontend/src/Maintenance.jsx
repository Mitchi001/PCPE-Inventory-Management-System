import PageTitleCard from './PageTitleCard';
import MaintenanceCompletionDialog from './MaintenanceCompletionDialog.jsx';
import MaintenanceJobList from './MaintenanceJobList.jsx';
import HeadMaintenanceWorkspace from './HeadMaintenanceWorkspace.jsx';
import MaintenanceAssignmentDialog from './MaintenanceAssignmentDialog.jsx';
import { assignmentErrors, assignmentTechnicians, headTeamName, headTeamRecords, headToday, headWorkloads } from './headMaintenancePresentation.js';
import { maintenanceCompletedThisMonth, filterMaintenanceQueue, selectTechnicianQueue, validateMaintenanceCompletion } from './maintenancePresentation.js';
import './MaintenanceImprovements.css';
import ReturnActionConfirmation from './ReturnActionConfirmation.jsx';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import ReturnReceiptDialog from './ReturnReceiptDialog';
import ReturnRequestsPanel from './ReturnRequestsPanel';
import TransferRequestsPanel from './TransferRequestsPanel';
import IssuanceFormPreview from './IssuanceFormPreview';
import './CustodianRequests.css';
import ReturnInspectionPreview from './ReturnInspectionPreview';
import ReturnRequestDetails from './ReturnRequestDetails.jsx';
import RrspReceiptDialog from './RrspReceiptDialog.jsx';
import DisposalVerification from './DisposalVerification';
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
  if (value.includes('return') || value.includes('disposal')) return 'return';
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

const inferReturnStage = (log, normalizedStatus = inferStatus(log)) => {
  if (inferType(log?.maintenance_type || '') !== 'return') return normalizedStatus;
  if (normalizedStatus === 'requested') return 'requested';
  if (normalizedStatus === 'declined') return 'declined';
  if (log?.return_workflow_status === 'for_approval') return 'for_approval';
  if (log?.return_workflow_status === 'approved') return 'awaiting_receipt';
  if (log?.return_workflow_status === 'awaiting_assignment') return 'awaiting_assignment';

  const inspectionStatus = String(log?.return_inspection_status || '').trim().toLowerCase();
  const disposalStatus = String(log?.return_disposal_status || '').trim().toLowerCase();

  if (disposalStatus === 'disposed') return 'disposed';
  if (disposalStatus === 'candidate') return 'for_disposal';
  if (disposalStatus === 'not_candidate') return 'inspected';
  if (disposalStatus === 'inspector_reviewed') return 'disposal_review';
  if (inspectionStatus === 'returned for clarification') return 'needs_clarification';
  if (inspectionStatus === 'completed') return 'inspected';
  if (inspectionStatus === 'in progress') return 'inspection_in_progress';
  if (inspectionStatus === 'assigned' || inspectionStatus === 'pending' || Number(log?.return_inspection_assignment_id || 0) > 0) {
    return 'for_inspection';
  }

  return normalizedStatus === 'resolved' ? 'accepted' : normalizedStatus;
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
  beyond_repair: 'Beyond Repair',
  declined: 'Declined',
  accepted: 'Accepted - For Inspection',
  awaiting_receipt: 'Approved - Awaiting Receipt',
  awaiting_assignment: 'Awaiting Inspection',
  for_approval: 'For Return Approval',
  needs_clarification: 'Needs Clarification',
  for_inspection: 'For Inspection',
  inspection_in_progress: 'Inspection Ongoing',
  inspected: 'Inspection Completed',
  disposal_review: 'For Disposal Review',
  for_disposal: 'For Disposal',
  disposed: 'Disposed'
};

const technicianSpecializationLabel = (value) => {
  if (value === 'it') return 'IT Equipment';
  if (value === 'non_it') return 'Furniture / Non-IT Equipment';
  return 'Unassigned';
};

const returnActionLabel = (log) => log?.return_workflow_status === 'approved' ? 'Receive Asset' : log?.return_workflow_status === 'awaiting_assignment' ? 'Retry Inspection' : log?.return_workflow_status === 'for_approval' ? 'Approve Return' : 'Send for Inspection';
const canAdvanceReturn = (log) => inferStatus(log) === 'requested' || ['approved', 'awaiting_assignment', 'for_approval'].includes(log?.return_workflow_status);

const Maintenance = ({ userType, initialTab = '', scanLaunchKey = 0, scannerOnly = false, onScannerClose, onTabChange, initialWorkTarget, onWorkTargetHandled, initialRequestTarget, onTransferCompleted }) => {
  const [receiptTarget, setReceiptTarget] = useState(null);
  const [rrspTarget, setRrspTarget] = useState(null);
  const [returnConfirmation, setReturnConfirmation] = useState(null);
  const [returnConfirmationError, setReturnConfirmationError] = useState('');
  const [returnDisposalTarget, setReturnDisposalTarget] = useState(null);
  const [returnInspectionTarget, setReturnInspectionTarget] = useState(null);
  const [returnInspectionBackTarget, setReturnInspectionBackTarget] = useState(null);
  const isTechnicianLikeRole = String(userType || '').toLowerCase().includes('technician');
  const isHeadTechnician = String(userType || '').toLowerCase().includes('head technician');
  const canAcceptReturnRequests = userType === 'Property Custodian';
  const canCoordinateMaintenance = isHeadTechnician;
  const canManage = canAcceptReturnRequests || canCoordinateMaintenance;
  const isReturnRequestPanel = canAcceptReturnRequests;
  const [custodianRequestTab, setCustodianRequestTab] = useState(() => initialRequestTarget?.tab === 'transfers' ? 'transfers' : 'returns');
  const [transferRequestTarget, setTransferRequestTarget] = useState(initialRequestTarget?.requestId || null);
  const [transferDocumentIds, setTransferDocumentIds] = useState(null);
  const canRequest = userType === 'End User';
  const canLogTechnicianMaintenance = isTechnicianLikeRole && !isHeadTechnician;
  const canCreateMaintenance = canRequest || canLogTechnicianMaintenance;
  const canWorkAssignedMaintenance = isTechnicianLikeRole && !isHeadTechnician;
  const canViewScheduledWork = canManage || canWorkAssignedMaintenance;
  const canUseCalendarChecklist = canWorkAssignedMaintenance;

  const [loading, setLoading] = useState(true);
  const [maintenanceLoaded, setMaintenanceLoaded] = useState(false);
  const [maintenanceLoadError, setMaintenanceLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [logs, setLogs] = useState([]);
  const [conditions, setConditions] = useState([]);
  const [assets, setAssets] = useState([]);
  const [technicians, setTechnicians] = useState([]);

  const [typeFilter, setTypeFilter] = useState(() => (userType === 'Property Custodian' ? 'return' : 'all'));
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState(() => initialTab || (canManage ? 'workload' : (canWorkAssignedMaintenance ? 'work' : 'calendar')));
  const [technicianWorkStage, setTechnicianWorkStage] = useState('active');
  const [technicianUrgency, setTechnicianUrgency] = useState('all');
  const [technicianHistoryPeriod, setTechnicianHistoryPeriod] = useState('all');
  const [technicianHistoryType, setTechnicianHistoryType] = useState('all');
  const [technicianHistoryOutcome, setTechnicianHistoryOutcome] = useState('all');
  const [technicianSearch, setTechnicianSearch] = useState('');
  const [technicianSort, setTechnicianSort] = useState('priority');
  const technicianHasFilters = Boolean(technicianSearch.trim()) || (activeTab === 'history'
    ? technicianHistoryPeriod !== 'all' || technicianHistoryType !== 'all' || technicianHistoryOutcome !== 'all'
    : technicianUrgency !== 'all' || technicianWorkStage !== 'active' || technicianSort !== 'priority');
  const resolveSubmitting = useRef(false);
  const startSubmitting = useRef(false);
  const maintenanceRequestSequence = useRef(0);
  const handledWorkTarget = useRef(null);
  const selectTechnicianStage = stage => {
    setTechnicianWorkStage(stage);
    setActiveTab('work');
    onTabChange?.('work');
  };
  const [selectedCalendarLocation, setSelectedCalendarLocation] = useState('all');
  const [selectedCalendarClassification, setSelectedCalendarClassification] = useState('all');
  const [scheduledWorkLocation, setScheduledWorkLocation] = useState('all');
  const [scheduledWorkStatus, setScheduledWorkStatus] = useState('all');
  const [scheduledWorkTechnician, setScheduledWorkTechnician] = useState('all');
  const [queueFocus, setQueueFocus] = useState('all');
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
  const [scheduleSaveError, setScheduleSaveError] = useState('');
  const scheduleSubmitting = useRef(false);
  const [scheduleForm, setScheduleForm] = useState({
    technician_user_id: '',
    technician_name: '',
    technician_contact: '',
    scheduled_date: getLocalDateInputValue(),
    remarks: ''
  });

  const [resolveTarget, setResolveTarget] = useState(null);
  const [resolveErrors, setResolveErrors] = useState({});
  const [resolveValidationMessage, setResolveValidationMessage] = useState('');
  const [resolveForm, setResolveForm] = useState({
    maintenance_status: 'resolved',
    work_done: '',
    date_resolved: getLocalDateInputValue(),
    repair_cost: '',
    follow_up_maintenance_date: '',
    remarks: ''
  });
  const [assetDetailTarget, setAssetDetailTarget] = useState(null);
  const [maintenanceDetailTarget, setMaintenanceDetailTarget] = useState(null);
  const [maintenanceHistoryTarget, setMaintenanceHistoryTarget] = useState(null);

  const clearMessage = () => {
    setMessage('');
    setMessageType('');
  };

  const fetchMaintenance = async ({ silent = false, useCache = false } = {}) => {
    const request = ++maintenanceRequestSequence.current;
    if (!silent) setLoading(true);
    try {
      const requester = useCache ? getCachedApi : axios.get;
      const res = await requester(API_URL, {
        withCredentials: true,
        params: { action: 'maintenance_logs', limit: 200 }
      });
      if (request !== maintenanceRequestSequence.current) return;
      setMaintenanceLoaded(true);
      setMaintenanceLoadError('');
      setConditions(res.data?.conditions || []);
      setLogs(Array.isArray(res.data?.maintenance_logs) ? res.data.maintenance_logs : []);
      setAssets(Array.isArray(res.data?.maintenance_assets) ? res.data.maintenance_assets : []);
      setTechnicians(Array.isArray(res.data?.maintenance_technicians) ? res.data.maintenance_technicians : []);
    } catch (err) {
      if (request !== maintenanceRequestSequence.current) return;
      setMaintenanceLoadError(err?.response?.data?.message || (isReturnRequestPanel ? 'Unable to load return requests. Please try again.' : 'Unable to refresh maintenance. Please retry.'));
      if (!isReturnRequestPanel) {
        setMessageType('error');
        setMessage(err?.response?.data?.message || 'Failed to load maintenance logs.');
      }
    } finally {
      if (request === maintenanceRequestSequence.current) setLoading(false);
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
    if (!message) return undefined;

    const timer = setTimeout(() => {
      setMessage('');
      setMessageType('');
    }, 3000);

    return () => clearTimeout(timer);
  }, [message, messageType]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (!isReturnRequestPanel || !initialRequestTarget) return;
    setCustodianRequestTab(initialRequestTarget.tab === 'transfers' ? 'transfers' : 'returns');
    setTransferRequestTarget(initialRequestTarget.requestId || null);
  }, [initialRequestTarget, isReturnRequestPanel]);

  const normalized = useMemo(
    () =>
      logs.map((log) => {
        const inferredType = inferType(log?.maintenance_type || '');
        const status = inferStatus(log);
        const normalizedStatus = status === 'reported' ? 'requested' : status;
        return { ...log, _type: inferredType, _status: normalizedStatus, _returnStage: inferReturnStage(log, normalizedStatus) };
      }),
    [logs]
  );

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalized.filter((log) => {
      const typeMatch = typeFilter === 'all' || log._type === typeFilter;
      const statusValue = isReturnRequestPanel && log._type === 'return' ? log._returnStage : log._status;
      const statusMatch = statusFilter === 'all' || statusValue === statusFilter;
      const text = `${log.asset_name || ''} ${log.property_number || ''} ${log.fault_type || ''} ${log.maintenance_type || ''}`.toLowerCase();
      const searchMatch = q.length === 0 || text.includes(q);
      return typeMatch && statusMatch && searchMatch;
    });
  }, [normalized, typeFilter, statusFilter, search, isReturnRequestPanel]);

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
    const resolved = normalized.filter((l) => ['resolved', 'beyond_repair'].includes(l._status)).length;
    const totalCost = normalized.reduce((sum, l) => sum + Number(l.repair_cost || 0), 0);
    return { totalLogs, ongoing, scheduled, resolved, totalCost };
  }, [normalized]);

  const [todayKey, setTodayKey] = useState(() => canCoordinateMaintenance ? headToday() : toDateKey(new Date()));

  useEffect(() => {
    const timer = setInterval(() => {
      const nextTodayKey = canCoordinateMaintenance ? headToday() : toDateKey(new Date());
      setTodayKey((current) => (current === nextTodayKey ? current : nextTodayKey));
    }, 60000);
    return () => clearInterval(timer);
  }, [canCoordinateMaintenance]);

  const calendarLabel = calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const technicianWorkLogs = useMemo(
    () => normalized.filter((log) => ['requested', 'scheduled', 'ongoing', 'resolved', 'beyond_repair', 'declined'].includes(log._status)),
    [normalized]
  );
  const technicianStageOptions = [
    { key: 'active', label: 'All active' },
    { key: 'requested', label: 'Requested' },
    { key: 'scheduled', label: 'Scheduled' },
    { key: 'ongoing', label: 'Ongoing' }
  ].map(stage => ({ ...stage, count: filterMaintenanceQueue(selectTechnicianQueue(
    technicianUrgency !== 'all' ? selectTechnicianQueue(technicianWorkLogs, technicianUrgency, todayKey) : technicianWorkLogs,
    stage.key, todayKey
  ), technicianSearch).length }));
  const technicianStageLogs = useMemo(() => {
    let source = activeTab === 'history'
      ? technicianWorkLogs.filter(log => ['resolved', 'beyond_repair'].includes(log._status))
      : selectTechnicianQueue(technicianWorkLogs, technicianWorkStage, todayKey);
    if (activeTab === 'history') {
      if (technicianHistoryPeriod === 'this_month') source = source.filter(log => maintenanceCompletedThisMonth(log, todayKey));
      if (technicianHistoryType !== 'all') source = source.filter(log => log._type === technicianHistoryType);
      if (technicianHistoryOutcome !== 'all') source = source.filter(log => log._status === technicianHistoryOutcome);
    } else if (technicianUrgency !== 'all') source = selectTechnicianQueue(source, technicianUrgency, todayKey);
    return filterMaintenanceQueue(source, technicianSearch, activeTab === 'history' ? 'completed' : technicianSort, todayKey);
  }, [activeTab, technicianSearch, technicianSort, technicianWorkLogs, technicianWorkStage, technicianHistoryPeriod, technicianHistoryType, technicianHistoryOutcome, technicianUrgency, todayKey]);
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
        : (['resolved', 'beyond_repair'].includes(log._status) ? (toDateKey(log.resolved_at) || toDateKey(log.maintenance_date)) : toDateKey(log.maintenance_date));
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
      .filter((log) => ['requested', 'scheduled', 'ongoing'].includes(log._status))
      .filter((log) => scheduledWorkStatus === 'all' || log._status === scheduledWorkStatus)
      .filter((log) => {
        if (scheduledWorkTechnician === 'all') return true;
        if (scheduledWorkTechnician === 'unassigned') return !Number(log.technician_user_id || 0);
        return String(log.technician_user_id || '') === scheduledWorkTechnician;
      })
      .filter((log) => {
        if (queueFocus === 'all') return true;
        if (queueFocus === 'unassigned') return !Number(log.technician_user_id || 0);
        if (queueFocus === 'overdue') {
          const dateKey = toDateKey(log.maintenance_date);
          return ['requested', 'scheduled', 'ongoing'].includes(log._status) && dateKey && dateKey < todayKey;
        }
        if (queueFocus === 'today') return toDateKey(log.maintenance_date) === todayKey;
        return true;
      })
      .filter((log) => {
        if (scheduledWorkLocation === 'all') return true;
        const asset = assetLookup[Number(log.asset_id || 0)];
        return asset && getAssetLocationKey(asset) === scheduledWorkLocation;
      })
      .sort((a, b) => String(a.maintenance_date || '').localeCompare(String(b.maintenance_date || ''))),
    [assetLookup, normalized, queueFocus, scheduledWorkLocation, scheduledWorkStatus, scheduledWorkTechnician, todayKey]
  );

  const workloadRows = useMemo(() => {
    const technicianMap = new Map();
    technicians.forEach((tech) => {
      technicianMap.set(String(tech.user_id), {
        user_id: tech.user_id,
        name: tech.full_name || `User #${tech.user_id}`,
        specialization: tech.technician_specialization || '',
        requested: 0,
        scheduled: 0,
        ongoing: 0,
        overdue: 0,
        completedMonth: 0,
        active: 0
      });
    });

    normalized.forEach((log) => {
      const technicianId = String(log.technician_user_id || '');
      if (!technicianId || !technicianMap.has(technicianId)) return;

      const row = technicianMap.get(technicianId);
      if (log._status === 'requested') row.requested += 1;
      if (log._status === 'scheduled') row.scheduled += 1;
      if (log._status === 'ongoing') row.ongoing += 1;
      if (['requested', 'scheduled', 'ongoing'].includes(log._status)) row.active += 1;

      const dateKey = toDateKey(log.maintenance_date);
      if (['requested', 'scheduled', 'ongoing'].includes(log._status) && dateKey && dateKey < todayKey) {
        row.overdue += 1;
      }

      if (['resolved', 'beyond_repair'].includes(log._status)) {
        const completedKey = toDateKey(log.resolved_at) || toDateKey(log.maintenance_date);
        if (completedKey) {
          const completedDate = new Date(`${completedKey}T00:00:00`);
          if (completedDate.getFullYear() === calendarMonth.getFullYear() && completedDate.getMonth() === calendarMonth.getMonth()) {
            row.completedMonth += 1;
          }
        }
      }
    });

    return Array.from(technicianMap.values()).sort((a, b) => b.active - a.active || a.name.localeCompare(b.name));
  }, [calendarMonth, normalized, technicians, todayKey]);

  const headQueueStats = useMemo(() => ({
    unassigned: normalized.filter((log) => ['requested', 'scheduled'].includes(log._status) && !Number(log.technician_user_id || 0)).length,
    overdue: normalized.filter((log) => {
      const dateKey = toDateKey(log.maintenance_date);
      return ['requested', 'scheduled', 'ongoing'].includes(log._status) && dateKey && dateKey < todayKey;
    }).length,
    today: normalized.filter((log) => ['requested', 'scheduled', 'ongoing'].includes(log._status) && toDateKey(log.maintenance_date) === todayKey).length,
    active: normalized.filter((log) => ['requested', 'scheduled', 'ongoing'].includes(log._status)).length,
    activeTechnicians: workloadRows.filter((row) => row.active > 0).length,
  }), [normalized, todayKey, workloadRows]);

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
      if (apiErrors && typeof apiErrors === 'object') {
        setRequestErrors(apiErrors);
      } else {
        setMessageType('error');
        setMessage(err?.response?.data?.message || 'Failed to submit maintenance request.');
      }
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
    setScheduleSaveError('');
    setScheduleForm({
      technician_user_id: log?.technician_user_id ? String(log.technician_user_id) : '',
      technician_name: log?.technician_name || '',
      technician_contact: log?.technician_contact || '',
      scheduled_date: currentStatus === 'requested' ? (canCoordinateMaintenance ? headToday() : getLocalDateInputValue()) : (log?.maintenance_date || getLocalDateInputValue()).slice(0, 10),
      remarks: log?.remarks || ''
    });
  };

  const saveSchedule = async () => {
    if ((!canManage && !canWorkAssignedMaintenance) || !scheduleTarget || scheduleSubmitting.current) return;
    setScheduleErrors({});
    setScheduleSaveError('');
    if (canCoordinateMaintenance) {
      const errors = assignmentErrors(scheduleForm, scheduleTarget, assignmentTechnicians(technicians, userType, scheduleTarget));
      if (Object.keys(errors).length) { setScheduleErrors(errors); return; }
    }
    scheduleSubmitting.current = true;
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
      if (canCoordinateMaintenance) {
        const updated = { ...scheduleTarget, technician_user_id: Number(scheduleForm.technician_user_id), technician_name: scheduleForm.technician_name, technician_contact: scheduleForm.technician_contact, maintenance_date: scheduleForm.scheduled_date, remarks: scheduleForm.remarks, maintenance_status: scheduleTarget._status === 'ongoing' ? 'ongoing' : 'scheduled' };
        setLogs(current => current.map(log => Number(log.maintenance_log_id) === Number(updated.maintenance_log_id) ? updated : log));
        notifyMaintenanceChanged(updated);
      }
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance request scheduled.');
      setScheduleTarget(null);
      setMaintenanceDetailTarget(null);
      await fetchMaintenance({ silent: true });
    } catch (err) {
      if (canCoordinateMaintenance) setScheduleSaveError(err?.response?.data?.message || 'Assignment could not be saved. Review the fields and retry.');
      const apiErrors = err?.response?.data?.errors;
      if (apiErrors && typeof apiErrors === 'object') {
        setScheduleErrors(apiErrors);
      } else {
        setMessageType('error');
        setMessage(err?.response?.data?.message || 'Failed to schedule request.');
      }
    } finally {
      scheduleSubmitting.current = false;
      setSaving(false);
    }
  };

  const startScheduled = async (log) => {
    if (!canWorkAssignedMaintenance || startSubmitting.current) return false;
    startSubmitting.current = true;
    setSaving(true);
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
    } finally {
      startSubmitting.current = false;
      setSaving(false);
    }
  };

  const declineRequested = async (log) => {
    if (!canManage) return;
    const isReturnRequest = inferType(log?.maintenance_type) === 'return';
    if (isReturnRequest && !canAcceptReturnRequests) return;
    const declineReason = window.prompt('Why is this request being declined? Explain what the requester should correct.');
    if (declineReason === null) return;
    if (!declineReason.trim()) {
      setMessageType('error');
      setMessage('A decline reason is required.');
      return;
    }
    try {
      const res = await axios.post(
        API_URL,
        {
          action: isReturnRequest ? 'decline_return_request' : 'update_maintenance_status',
          maintenance_log_id: Number(log.maintenance_log_id),
          maintenance_status: 'declined',
          decline_reason: declineReason.trim()
        },
        { withCredentials: true }
      );
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance request declined.');
      if (isReturnRequest) setMaintenanceDetailTarget(null);
      await fetchMaintenance({ silent: true });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to decline request.');
    }
  };

  const acceptReturnRequest = async (log) => {
    if (!canAcceptReturnRequests || inferType(log?.maintenance_type) !== 'return') return;
    if (['approved', 'awaiting_assignment'].includes(log.return_workflow_status)) {
      setReceiptTarget(log);
      return;
    }
    setReturnConfirmationError('');
    setReturnConfirmation(log);
  };

  const confirmReturnAction = async () => {
    if (saving || !returnConfirmation) return;
    const log = returnConfirmation;
    const sendForInspection = log.return_workflow_status !== 'for_approval';
    setReturnConfirmationError('');

    setSaving(true);
    try {
      const res = await axios.post(
        API_URL,
        {
          action: sendForInspection ? 'send_return_for_inspection' : 'accept_return_request',
          maintenance_log_id: Number(log.maintenance_log_id)
        },
        { withCredentials: true }
      );
      invalidateApiCache(API_URL);
      setMessageType('success');
      setMessage(res.data?.message || 'Return request accepted.');
      setReturnConfirmation(null);
      setMaintenanceDetailTarget(null);
      await fetchMaintenance({ silent: true });
    } catch (err) {
      setMessageType('error');
      setReturnConfirmationError(err?.response?.data?.message || 'Unable to update this request. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const openResolveModal = (log) => {
    clearMessage();
    setResolveValidationMessage('');
    setResolveTarget(log);
    setResolveErrors({});
    setResolveForm({
      maintenance_status: 'resolved',
      resulting_condition_rate_id: '',
      work_done: '',
      date_resolved: getLocalDateInputValue(),
      repair_cost: Number(log?.repair_cost || 0) > 0 ? String(log.repair_cost) : '',
      follow_up_maintenance_date: '',
      remarks: log?.remarks || ''
    });
  };

  const saveResolve = async () => {
    if (!canWorkAssignedMaintenance || !resolveTarget || saving || resolveSubmitting.current) return false;
    const validation = validateMaintenanceCompletion(resolveForm, resolveTarget, conditions, getLocalDateInputValue());
    if (Object.keys(validation).length) {
      setResolveErrors(validation);
      setResolveValidationMessage('Please correct the highlighted fields.');
      return false;
    }
    resolveSubmitting.current = true;
    clearMessage();
    setResolveErrors({});
    setSaving(true);
    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'resolve_maintenance_log',
          maintenance_log_id: Number(resolveTarget.maintenance_log_id),
          maintenance_status: resolveForm.maintenance_status,
          resulting_condition_rate_id: resolveForm.resulting_condition_rate_id,
          work_done: resolveForm.work_done,
          date_resolved: resolveForm.date_resolved,
          repair_cost: Number(resolveForm.repair_cost || 0),
          follow_up_maintenance_date: resolveForm.follow_up_maintenance_date,
          remarks: resolveForm.remarks
        },
        { withCredentials: true }
      );
      setMessageType('success');
      setMessage(res.data?.message || 'Maintenance outcome saved.');
      invalidateApiCache(API_URL);
      notifyMaintenanceChanged({
        ...resolveTarget,
        maintenance_status: resolveForm.maintenance_status,
          resulting_condition_rate_id: resolveForm.resulting_condition_rate_id,
        resulting_condition_label: conditions.find(item => Number(item.condition_rate_id) === Number(resolveForm.resulting_condition_rate_id))?.condition_label,
        resolved_at: resolveForm.date_resolved || getLocalDateInputValue(),
        repair_cost: Number(resolveForm.repair_cost || 0),
        work_done: resolveForm.work_done,
        follow_up_maintenance_date: resolveForm.follow_up_maintenance_date,
        remarks: resolveForm.remarks,
      });
      setResolveTarget(null);
      setTechnicianSearch('');
      setTechnicianHistoryPeriod('all');
      setTechnicianHistoryType('all');
      setTechnicianHistoryOutcome('all');
      await fetchMaintenance({ silent: true });
      finishScannerShortcut();
      if (!scannerOnly) { setActiveTab('history'); onTabChange?.('history'); }
      return true;
    } catch (err) {
      const apiErrors = err?.response?.data?.errors;
      if (apiErrors && typeof apiErrors === 'object') {
        setResolveErrors(apiErrors);
        setResolveValidationMessage(err?.response?.data?.message || 'Please correct the highlighted fields.');
      } else {
        setResolveValidationMessage(err?.response?.data?.message || 'Unable to save. Your entries are still here; please retry.');
      }
      return false;
    } finally {
      resolveSubmitting.current = false;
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


  useEffect(() => {
    if (canCoordinateMaintenance || !initialWorkTarget || handledWorkTarget.current === initialWorkTarget.key || !maintenanceLoaded) return;
    handledWorkTarget.current = initialWorkTarget.key;
    setTechnicianWorkStage(['requested', 'scheduled', 'ongoing'].includes(initialWorkTarget.stage) ? initialWorkTarget.stage : 'active');
    setTechnicianUrgency(['due_today', 'overdue'].includes(initialWorkTarget.stage) ? initialWorkTarget.stage : 'all');
    setTechnicianHistoryPeriod(initialWorkTarget.stage === 'resolved' ? 'this_month' : 'all');
    setTechnicianHistoryType('all');
    setTechnicianHistoryOutcome('all');
    setTechnicianSort('priority');
    setTechnicianSearch('');
    if (canCoordinateMaintenance) {
      setScheduledWorkStatus(['ongoing', 'scheduled', 'requested'].includes(initialWorkTarget.stage) ? initialWorkTarget.stage : 'all');
      setQueueFocus(initialWorkTarget.stage === 'overdue' ? 'overdue' : initialWorkTarget.stage === 'due_today' ? 'today' : 'all');
    }
    if (initialWorkTarget.maintenanceLogId) {
      const log = normalized.find(item => Number(item.maintenance_log_id) === Number(initialWorkTarget.maintenanceLogId));
      if (log) setMaintenanceDetailTarget(log);
      else {
        setMessageType('error');
        setMessage('This job is no longer in your loaded maintenance records. Refresh the queue to check its assignment.');
      }
      onWorkTargetHandled?.();
    }
  }, [initialWorkTarget, maintenanceLoaded, normalized, onWorkTargetHandled, canCoordinateMaintenance]);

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
    : canAcceptReturnRequests
      ? ['return']
    : ['all', 'repair', 'checkup', 'return', 'transfer'];

  return (
    <div className={`app-container maint-track-page ${canLogTechnicianMaintenance && ['work', 'history'].includes(activeTab) ? 'maint-technician-queue' : ''} ${isReturnRequestPanel ? 'return-request-page' : ''} ${scannerOnly ? 'maint-shortcut-host' : ''}`}>
      {returnConfirmation && <ReturnActionConfirmation log={returnConfirmation} asset={assetLookup[Number(returnConfirmation.asset_id)] || {}} saving={saving} error={returnConfirmationError} onCancel={() => setReturnConfirmation(null)} onConfirm={confirmReturnAction} />}
      {rrspTarget && <RrspReceiptDialog key={rrspTarget} receiptId={rrspTarget} onClose={() => setRrspTarget(null)} />}
      {receiptTarget && <ReturnReceiptDialog log={receiptTarget} onClose={() => setReceiptTarget(null)} onComplete={async (message, receiptId) => {
        setReceiptTarget(null);
        setMaintenanceDetailTarget(null);
        setMessageType('success');
        setMessage(message);
        if (receiptId) setRrspTarget(receiptId);
        await fetchMaintenance({ silent: true });
      }} />}
      <PageTitleCard className="maint-track-head">
        <div>
          <h1><i className={isReturnRequestPanel ? 'fas fa-clipboard-list' : 'fas fa-tools'}></i> {canCoordinateMaintenance ? `${headTeamName(userType)} Maintenance` : isReturnRequestPanel ? 'Requests' : 'Maintenance Tracking'}</h1>
          <p>{isReturnRequestPanel ? 'Review end-user return and transfer requests, inspections, and asset handovers' : (canLogTechnicianMaintenance ? 'Review assigned work, update request status, and plan maintenance visits' : (canManage ? 'Manage requests, scheduling, and repair resolution workflow' : 'Submit maintenance requests for your assigned assets'))}</p>
        </div>
      </PageTitleCard>

      {message && (
        <div className={`alert-message ${messageType}`} style={{ marginBottom: '12px' }}>
          <span>{message}</span>
        </div>
      )}

      {isReturnRequestPanel && activeTab === 'requests' && <>
        <nav className="custodian-request-tabs" aria-label="Request types">
          <button type="button" aria-pressed={custodianRequestTab === 'returns'} onClick={() => setCustodianRequestTab('returns')}>
            <i className="fas fa-clipboard-check" aria-hidden="true" /> Return Requests
          </button>
          <button type="button" aria-pressed={custodianRequestTab === 'transfers'} onClick={() => { setTransferRequestTarget(null); setCustodianRequestTab('transfers'); }}>
            <i className="fas fa-exchange-alt" aria-hidden="true" /> Transfer Requests
          </button>
        </nav>
        {custodianRequestTab === 'returns' ? <ReturnRequestsPanel
        records={normalized.filter((log) => log._type === 'return' && Number(log.requested_by_user_id) > 0)}
        loading={loading} loaded={maintenanceLoaded} error={maintenanceLoadError} saving={saving}
        onView={showCalendarMaintenanceDetails} onAdvance={acceptReturnRequest}
        onDisposal={setReturnDisposalTarget} onInspection={setReturnInspectionTarget} onRefresh={() => fetchMaintenance({ silent: false })}
        /> : <TransferRequestsPanel key={initialRequestTarget?.key || 0} initialRequestId={transferRequestTarget} onCompleted={documentIds => { setTransferDocumentIds(documentIds); void fetchMaintenance({ silent: true }); onTransferCompleted?.(); }} />}
      </>}
      {transferDocumentIds && <IssuanceFormPreview documentIds={transferDocumentIds} onClose={() => setTransferDocumentIds(null)} />}
      {returnInspectionTarget && <ReturnInspectionPreview request={returnInspectionTarget}
        onClose={() => { setReturnInspectionTarget(null); setReturnInspectionBackTarget(null); }}
        onBack={returnInspectionBackTarget ? () => { setMaintenanceDetailTarget(returnInspectionBackTarget); setReturnInspectionTarget(null); setReturnInspectionBackTarget(null); } : undefined} />}
      {returnDisposalTarget && <DisposalVerification
        key={returnDisposalTarget.return_disposal_case_id}
        userInfo={{ user_type: userType }}
        initialRecordKey={`disposal_case:${returnDisposalTarget.return_disposal_case_id}`}
        detailOnly
        onClose={() => setReturnDisposalTarget(null)}
      />}

      {canCoordinateMaintenance && <HeadMaintenanceWorkspace role={userType} logs={normalized} technicians={technicians} assets={assetLookup} today={todayKey} tab={activeTab} onTabChange={tab => { setActiveTab(tab); onTabChange?.(tab); }} loading={loading} loaded={maintenanceLoaded} error={maintenanceLoadError} onRefresh={() => fetchMaintenance()} onAssign={openScheduleModal} onView={showCalendarMaintenanceDetails} saving={saving} target={initialWorkTarget} onTargetHandled={onWorkTargetHandled} />}

      {canManage && !canCoordinateMaintenance && !isReturnRequestPanel && activeTab !== 'workload' && (
        <div className="maint-track-kpi-grid maint-head-kpi-grid">
          <article className="maint-kpi navy"><span>Total Logs</span><strong>{kpi.totalLogs}</strong></article>
          <article className="maint-kpi danger"><span>Unassigned</span><strong>{headQueueStats.unassigned}</strong></article>
          <article className="maint-kpi amber"><span>Ongoing</span><strong>{kpi.ongoing}</strong></article>
          <article className="maint-kpi blue"><span>Due Today</span><strong>{headQueueStats.today}</strong></article>
          <article className="maint-kpi slate"><span>Overdue</span><strong>{headQueueStats.overdue}</strong></article>
          <article className="maint-kpi green"><span>Resolved</span><strong>{kpi.resolved}</strong></article>
        </div>
      )}

      {canManage && !canCoordinateMaintenance && activeTab === 'workload' && (
        <section className="maint-head-workload-panel">
          <div className="maint-calendar-work-head">
            <div>
              <h4>Technician Workload</h4>
              <p>Monitor active assignments and balance repair work across available technicians.</p>
            </div>
            <span>{headQueueStats.activeTechnicians} active technician(s)</span>
          </div>
          {workloadRows.length > 0 ? (
            <div className="maint-workload-grid">
              {workloadRows.map((tech) => (
                <article className="maint-workload-card" key={tech.user_id}>
                  <div>
                    <strong>{tech.name}</strong>
                    <span>{technicianSpecializationLabel(tech.specialization)}</span>
                  </div>
                  <dl>
                    <div><dt>Active</dt><dd>{tech.active}</dd></div>
                    <div><dt>Scheduled</dt><dd>{tech.scheduled}</dd></div>
                    <div><dt>Ongoing</dt><dd>{tech.ongoing}</dd></div>
                    <div><dt>Overdue</dt><dd>{tech.overdue}</dd></div>
                    <div><dt>Done</dt><dd>{tech.completedMonth}</dd></div>
                  </dl>
                </article>
              ))}
            </div>
          ) : (
            <p className="faculty-empty">No technicians available for this role yet.</p>
          )}
        </section>
      )}

      {canRequest && (
      <section className="maint-view-tabs">
        <button type="button" className={activeTab === 'requests' ? 'active' : ''} onClick={() => setActiveTab('requests')}>
          <i className="fas fa-clipboard-list"></i> Requests
        </button>
        <button type="button" className={activeTab === 'calendar' ? 'active' : ''} onClick={() => setActiveTab('calendar')}>
          <i className="far fa-calendar-alt"></i> Calendar
        </button>
        {canViewScheduledWork && (
          <button type="button" className={activeTab === 'scheduledWork' ? 'active' : ''} onClick={() => setActiveTab('scheduledWork')}>
            <i className="fas fa-calendar-check"></i> Assigned Work
          </button>
        )}
      </section>
      )}

      {['work', 'history'].includes(activeTab) && canLogTechnicianMaintenance && (
        <section className="maint-list-panel maint-tech-work-panel">
          <div className="maint-calendar-work-head">
            <div>
              <h4>{activeTab === 'history' ? 'Maintenance history' : 'Work queue'}</h4>
              <p>{activeTab === 'history' ? 'Review completed work, outcomes, and technician notes.' : 'Schedule requests, start assigned work, and record outcomes. Overdue days use the scheduled date.'}</p>
            </div>
            {activeTab !== 'history' && <button type="button" className="btn btn-navy maint-log-btn" onClick={() => setShowRequestModal(true)}>
              <i className="far fa-calendar-plus"></i> Schedule Maintenance
            </button>}
          </div>
          <div className="maint-queue-controls">
            <label>Search jobs<input id="technician-job-search" type="search" placeholder="Asset name or property number" value={technicianSearch} onChange={event => setTechnicianSearch(event.target.value)} /></label>
            {activeTab !== 'history' ? <>
              <label>Status<select id="technician-status" value={technicianWorkStage} onChange={event => selectTechnicianStage(event.target.value)}>{technicianStageOptions.map(stage => <option key={stage.key} value={stage.key}>{stage.label} ({maintenanceLoaded ? stage.count : '--'})</option>)}</select></label>
              <label>Urgency<select id="technician-urgency" value={technicianUrgency} onChange={event => setTechnicianUrgency(event.target.value)}><option value="all">Any urgency</option><option value="overdue">Overdue</option><option value="due_today">Due today</option></select></label>
              <label>Sort by<select id="technician-sort" value={technicianSort} onChange={event => setTechnicianSort(event.target.value)}><option value="priority">Priority: overdue first</option><option value="schedule">Scheduled date: oldest first</option><option value="asset">Asset name</option></select></label>
            </> : <>
              <label>Completed<select id="technician-history-period" value={technicianHistoryPeriod} onChange={event => setTechnicianHistoryPeriod(event.target.value)}><option value="all">All time</option><option value="this_month">This month</option></select></label>
              <label>Type<select id="technician-history-type" value={technicianHistoryType} onChange={event => setTechnicianHistoryType(event.target.value)}><option value="all">All types</option>{Object.entries(prettyType).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label>Outcome<select id="technician-history-outcome" value={technicianHistoryOutcome} onChange={event => setTechnicianHistoryOutcome(event.target.value)}><option value="all">All outcomes</option><option value="resolved">Resolved</option><option value="beyond_repair">Beyond Repair</option></select></label>
            </>}
            <button type="button" className="btn-reset-light" disabled={loading} onClick={() => fetchMaintenance()}>Refresh</button>
          </div>
          {maintenanceLoaded && <div className="maint-queue-summary">
            <p role="status">{technicianStageLogs.length} {activeTab === 'history' ? 'completed' : 'active'} {technicianStageLogs.length === 1 ? 'job' : 'jobs'}{technicianHasFilters ? ' matching your filters' : ''}</p>
            {technicianHasFilters && <button type="button" className="maint-text-button" onClick={() => { setTechnicianSearch(''); setTechnicianUrgency('all'); setTechnicianWorkStage('active'); setTechnicianHistoryPeriod('all'); setTechnicianHistoryType('all'); setTechnicianHistoryOutcome('all'); setTechnicianSort('priority'); }}>Reset filters</button>}
          </div>}
          {maintenanceLoadError && <p role="alert" className="completion-error">{maintenanceLoadError}</p>}
          {logs.length >= 200 && <p>Showing the latest 200 records. Counts and search cover these loaded records.</p>}
          {loading ? (
            <p className="faculty-empty">Loading assigned work...</p>
          ) : technicianStageLogs.length > 0 ? (
            <MaintenanceJobList logs={technicianStageLogs} assets={assetLookup} history={activeTab === 'history'} today={todayKey} saving={saving}
              typeLabels={prettyType} statusLabels={prettyStatus} onView={showCalendarMaintenanceDetails} onHistory={setMaintenanceHistoryTarget}
              onSchedule={openScheduleModal} onStart={startScheduled} onUpdate={openResolveModal} />
          ) : (
            <p className="faculty-empty">{maintenanceLoaded ? 'No matching jobs. Try another filter or search term.' : 'Use Refresh to load your maintenance work.'}</p>
          )}
        </section>
      )}

      {activeTab === 'calendar' && !canCoordinateMaintenance && (
        <section className="maint-calendar-panel">
          <div className="maint-calendar-head">
            <div>
              <h3>Maintenance Calendar</h3>
              <p>{canUseCalendarChecklist ? 'Select a location, then check off assigned ongoing work for each asset.' : 'Select a location to review maintained and pending assets by date.'}</p>
            </div>
            <div className="maint-calendar-head-actions">
              {canLogTechnicianMaintenance && (
                <button type="button" className="btn btn-navy maint-log-btn" onClick={() => setShowRequestModal(true)}>
                  <i className="far fa-calendar-plus"></i> Schedule Maintenance
                </button>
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
                const ongoingWork = ongoingByAssetId[Number(asset.asset_id || 0)] || null;
                const pendingRequest = pendingRequestByAssetId[Number(asset.asset_id || 0)] || null;
                const assetActiveLog = ongoingWork || pendingRequest;

                return (
                <Fragment key={asset.asset_id}>
                  <div key={`asset-${asset.asset_id}`} className="maint-asset-calendar-asset">
                    <button type="button" className="maint-asset-name-button" onClick={() => setAssetDetailTarget(asset)}>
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
        if (detailType === 'return') {
          if (maintenanceHistoryTarget) return null;
          return <ReturnRequestDetails request={maintenanceDetailTarget} asset={detailAsset} location={getAssetLocationLabel(detailAsset)}
            stage={inferReturnStage(maintenanceDetailTarget, detailStatus)} saving={saving} error={messageType === 'error' ? message : ''}
            actionLabel={returnActionLabel(maintenanceDetailTarget)} onClose={() => setMaintenanceDetailTarget(null)}
              onHistory={() => setMaintenanceHistoryTarget(maintenanceDetailTarget)}
              onReceipt={canAcceptReturnRequests && maintenanceDetailTarget.return_rrsp_id ? () => { setRrspTarget(maintenanceDetailTarget.return_rrsp_id); setMaintenanceDetailTarget(null); } : undefined}
            onInspection={() => { setReturnInspectionBackTarget(maintenanceDetailTarget); setReturnInspectionTarget(maintenanceDetailTarget); setMaintenanceDetailTarget(null); }}
            onAdvance={canAdvanceReturn(maintenanceDetailTarget) && canAcceptReturnRequests ? () => acceptReturnRequest(maintenanceDetailTarget) : undefined}
            onDecline={(detailStatus === 'requested' || maintenanceDetailTarget.return_workflow_status === 'for_approval') && canAcceptReturnRequests ? () => declineRequested(maintenanceDetailTarget) : undefined}
          />;
        }
        const assetName = maintenanceDetailTarget.asset_name || detailAsset.asset_name || 'Unnamed Asset';
        const propertyNumber = maintenanceDetailTarget.property_number || detailAsset.property_number || `Asset #${maintenanceDetailTarget.asset_id}`;
        const requestedDate = formatDateSafe(maintenanceDetailTarget.created_at);
        const scheduledDate = detailStatus === 'requested'
          ? 'Not scheduled yet'
          : formatDateSafe(maintenanceDetailTarget.maintenance_date);
        const detailDisplayStatus = detailStatus;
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
                  <span className={`maint-chip status ${detailDisplayStatus}`}>{prettyStatus[detailDisplayStatus] || detailDisplayStatus}</span>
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
                    <div className="wide"><span>Resulting condition</span><strong>{maintenanceDetailTarget.resulting_condition_label || 'Not recorded (legacy)'}</strong></div><div className="wide"><span>Completed by / at</span><strong>{maintenanceDetailTarget.completed_by_user_id || '?'} / {maintenanceDetailTarget.completed_at || '?'}</strong></div><div className="wide"><span>Work Done</span><strong>{maintenanceDetailTarget.work_done || '-'}</strong></div>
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
                {detailStatus === 'requested' && canWorkAssignedMaintenance && detailType !== 'return' && (
                  <button type="button" className="btn-mini btn-mini-amber" onClick={() => openScheduleModal(maintenanceDetailTarget)}>
                    Schedule
                  </button>
                )}
                {['requested', 'scheduled', 'ongoing'].includes(detailStatus) && canCoordinateMaintenance && detailType !== 'return' && (
                  <button type="button" className="btn-mini btn-mini-amber" onClick={() => openScheduleModal(maintenanceDetailTarget)}>
                    {Number(maintenanceDetailTarget.technician_user_id || 0) ? 'Reassign' : 'Assign'}
                  </button>
                )}
                {(detailStatus === 'requested' || maintenanceDetailTarget.return_workflow_status === 'for_approval') && ((detailType === 'return' && canAcceptReturnRequests) || (detailType !== 'return' && canCoordinateMaintenance)) && (
                  <button type="button" className="btn-mini btn-mini-danger" onClick={() => declineRequested(maintenanceDetailTarget)}>
                    Decline
                  </button>
                )}
                {['requested', 'scheduled'].includes(detailStatus) && canWorkAssignedMaintenance && detailType !== 'return' && (
                  <button type="button" className="btn btn-navy maint-save-btn" onClick={() => startFromDetails(maintenanceDetailTarget)}>
                    Start Work
                  </button>
                )}
                {detailStatus === 'ongoing' && canUseCalendarChecklist && detailType !== 'return' && (
                  <button type="button" className="btn btn-navy maint-save-btn" onClick={() => resolveFromDetails(maintenanceDetailTarget)}>
                    Complete work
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
            && ['resolved', 'beyond_repair'].includes(log._status)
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
                            <span className={`maint-chip status ${row._status}`}>{prettyStatus[row._status] || 'Resolved'}</span>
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
                          <div className="wide"><span>Resulting condition</span><strong>{row.resulting_condition_label || 'Not recorded (legacy)'}</strong></div><div className="wide"><span>Work Done</span><strong>{row.work_done || '-'}</strong></div>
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

      {activeTab === 'scheduledWork' && canViewScheduledWork && !canCoordinateMaintenance && (
        <section className="maint-list-panel">
          <div className="maint-calendar-work-head">
            <h4>Assigned Work</h4>
            <span>{scheduledWorkLogs.length} active</span>
          </div>
          <div className="maint-scheduled-work-controls">
            <div className="maint-focus-tabs">
              {[
                { key: 'all', label: 'All', count: headQueueStats.active },
                { key: 'unassigned', label: 'Unassigned', count: headQueueStats.unassigned },
                { key: 'today', label: 'Today', count: headQueueStats.today },
                { key: 'overdue', label: 'Overdue', count: headQueueStats.overdue }
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={queueFocus === item.key ? 'active' : ''}
                  onClick={() => setQueueFocus(item.key)}
                >
                  <span>{item.label}</span>
                  <strong>{item.count}</strong>
                </button>
              ))}
            </div>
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
            {canManage && (
              <label>
                <span>Technician</span>
                <select
                  value={scheduledWorkTechnician}
                  onChange={(e) => setScheduledWorkTechnician(e.target.value)}
                >
                  <option value="all">All Technicians</option>
                  <option value="unassigned">Unassigned</option>
                  {technicians.map((tech) => (
                    <option key={tech.user_id} value={tech.user_id}>
                      {tech.full_name || `User #${tech.user_id}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {scheduledWorkLogs.length > 0 ? (
            <div className="maint-calendar-work-list">
              {scheduledWorkLogs.map((log) => {
                const isExpanded = !!expandedLogs[log.maintenance_log_id];
                const rowType = log._type || inferType(log.maintenance_type);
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
                      {canAdvanceReturn(log) && rowType === 'return' && canAcceptReturnRequests && (
                        <button type="button" className="btn-mini btn-mini-green" onClick={() => acceptReturnRequest(log)} disabled={saving}>
                          {returnActionLabel(log)}
                        </button>
                      )}
                      {canCoordinateMaintenance && ['requested', 'scheduled', 'ongoing'].includes(log._status) && rowType !== 'return' && (
                        <button type="button" className="btn-mini btn-mini-amber" onClick={() => openScheduleModal(log)}>
                          {Number(log.technician_user_id || 0) ? 'Reassign' : 'Assign'}
                        </button>
                      )}
                      {log._status === 'requested' && ((rowType === 'return' && canAcceptReturnRequests) || (rowType !== 'return' && canCoordinateMaintenance)) && (
                        <button type="button" className="btn-mini btn-mini-danger" onClick={() => declineRequested(log)}>
                          Decline
                        </button>
                      )}
                      {['requested', 'scheduled'].includes(log._status) && canWorkAssignedMaintenance && rowType !== 'return' && (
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
                      {log._status === 'ongoing' && canWorkAssignedMaintenance && rowType !== 'return' && (
                        <button type="button" className="btn-mini btn-mini-green" onClick={() => openResolveModal(log)}>
                          Complete work
                        </button>
                      )}
                      <button type="button" className="btn-mini" onClick={() => showCalendarMaintenanceDetails(log)}>
                        View
                      </button>
                      <button type="button" className="btn-mini" onClick={() => toggleExpanded(log.maintenance_log_id)}>
                        {isExpanded ? 'Hide' : 'Details'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="faculty-empty">No assigned work for this calendar view.</p>
          )}
        </section>
      )}

      {(activeTab === 'requests' || showRequestModal || scheduleTarget || resolveTarget) && (
        <>
          {activeTab === 'requests' && !isReturnRequestPanel && !canCoordinateMaintenance && (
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
                {isReturnRequestPanel ? (
                  <>
                    <option value="requested">Requested</option>
                    <option value="accepted">Accepted</option>
                    <option value="for_inspection">For Inspection</option>
                    <option value="inspection_in_progress">Inspection Ongoing</option>
                    <option value="inspected">Inspection Completed</option>
                    <option value="awaiting_receipt">Awaiting Receipt</option>
                    <option value="awaiting_assignment">Awaiting Inspector</option>
                    <option value="needs_clarification">Needs Clarification</option>
                    <option value="disposal_review">For Disposal Review</option>
                    <option value="for_disposal">For Disposal</option>
                    <option value="disposed">Disposed</option>
                    <option value="declined">Declined</option>
                  </>
                ) : (
                  <>
                    <option value="requested">Requested</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="ongoing">Ongoing</option>
                    <option value="resolved">Resolved</option>
                    <option value="beyond_repair">Beyond Repair</option>
                    <option value="declined">Declined</option>
                  </>
                )}
              </select>
              {canRequest && (
                <button type="button" className="btn btn-navy maint-log-btn" onClick={() => setShowRequestModal(true)}>
                  <i className="fas fa-plus"></i> Request Maintenance
                </button>
              )}
            </section>
          )}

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
                      .filter((log) => Number(log.asset_id || 0) === Number(selectedRequestAsset.asset_id || 0) && ['resolved', 'beyond_repair'].includes(log._status))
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
                        Complete work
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

      {scheduleTarget && canCoordinateMaintenance && <MaintenanceAssignmentDialog log={scheduleTarget} asset={assetLookup[Number(scheduleTarget.asset_id)]} technicians={assignmentTechnicians(technicians, userType, scheduleTarget)} workloads={headWorkloads(headTeamRecords(normalized, userType), technicians, todayKey.slice(0, 7), todayKey)} form={scheduleForm} onChange={setScheduleForm} onTechnician={handleTechnicianSelect} onSubmit={saveSchedule} onClose={() => setScheduleTarget(null)} saving={saving} errors={scheduleErrors} message={scheduleSaveError} loaded={maintenanceLoaded} />}

      {scheduleTarget && !canCoordinateMaintenance && (
        <div className="maint-modal-overlay" onClick={() => !saving && setScheduleTarget(null)}>
          <section className="maint-form-panel maint-form-modal" onClick={(e) => e.stopPropagation()}>
            <div className="maint-form-head">
              <h3>{canManage && Number(scheduleTarget.technician_user_id || 0) ? 'Reassign Maintenance' : 'Schedule Maintenance'}</h3>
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
              <button type="button" className="btn btn-navy maint-save-btn" onClick={saveSchedule} disabled={saving}>
                {saving ? 'Saving...' : (canManage && Number(scheduleTarget.technician_user_id || 0) ? 'Reassign' : 'Schedule')}
              </button>
            </div>
          </section>
        </div>
      )}

      {resolveTarget && <MaintenanceCompletionDialog
        log={resolveTarget} asset={assetLookup[Number(resolveTarget.asset_id)] || {}}
        location={getAssetLocationLabel(assetLookup[Number(resolveTarget.asset_id)] || {})}
        conditions={conditions} form={resolveForm} onChange={setResolveForm}
        errors={resolveErrors} setErrors={setResolveErrors}
        message={resolveValidationMessage} setMessage={setResolveValidationMessage}
        saving={saving} today={getLocalDateInputValue()} onSubmit={saveResolve}
        onClose={() => { if (saving || resolveSubmitting.current) return; setResolveTarget(null); setResolveErrors({}); setResolveValidationMessage(''); finishScannerShortcut(); }}
      />}

      {activeTab === 'requests' && !isReturnRequestPanel && !canCoordinateMaintenance && (
      <section className="maint-list-panel">
        {loading ? (
          <p className="faculty-empty">{isReturnRequestPanel ? 'Loading return requests...' : 'Loading maintenance logs...'}</p>
        ) : requestLogs.length > 0 ? (
          <div className="maint-log-list">
            {requestLogs.map((log) => {
              const status = log._status;
              const type = log._type;
              const asset = assetLookup[Number(log.asset_id || 0)] || {};
              const displayStatus = type === 'return' ? log._returnStage : status;
              const scheduledDisplay = (status === 'scheduled' || status === 'ongoing' || ['resolved', 'beyond_repair'].includes(status)) ? formatDateSafe(log.maintenance_date) : '-';
              const secondaryDateLabel = type === 'return' && status === 'resolved' ? 'Accepted' : 'Scheduled';
              const secondaryDateValue = type === 'return' && status === 'resolved' ? formatDateSafe(log.resolved_at) : scheduledDisplay;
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
                    <i className={type === 'return' ? 'fas fa-undo-alt' : 'fas fa-wrench'}></i>
                  </div>
                  <div className="maint-log-main">
                    <div className="maint-log-tags">
                      <span className={`maint-chip type ${type}`}>{prettyType[type]}</span>
                      <span className={`maint-chip status ${displayStatus}`}>{prettyStatus[displayStatus] || displayStatus}</span>
                    </div>
                    <h4 className="maint-log-title">
                      {log.asset_name || 'Unnamed Asset'} <small>{log.property_number || `Asset #${log.asset_id}`}</small>
                    </h4>
                    <p className="maint-log-meta">
                      Requested: {formatDateSafe(log.created_at)}
                      {' - '}{secondaryDateLabel}: {secondaryDateValue}
                    </p>
                    {type === 'return' && (
                      <div className="return-request-card-meta">
                        <span><i className="far fa-user"></i> {log.requested_by_name || asset.current_holder_name || '-'}</span>
                        <span><i className="fas fa-map-marker-alt"></i> {getAssetLocationLabel(asset)}</span>
                        <span><i className="far fa-file-alt"></i> {log.fault_type || 'No return reason provided.'}</span>
                      </div>
                    )}
                    {isExpanded && (
                      <div className="maint-log-details">
                        <div className="maint-detail-item">
                          <p className="maint-detail-label"><i className="far fa-file-alt"></i> Description / Issue</p>
                          <p className="maint-detail-value">{log.fault_type || '-'}</p>
                        </div>
                        <div className="maint-detail-item">
                          <p className="maint-detail-label"><i className={type === 'return' ? 'fas fa-clipboard-check' : 'far fa-user'}></i> {type === 'return' ? 'Custodian Action' : 'Technician'}</p>
                          <p className="maint-detail-value">
                            {type === 'return'
                              ? (log.work_done || '-')
                              : [log.technician_name || '-', log.technician_contact].filter(Boolean).join(' - ')}
                          </p>
                        </div>
                        <div className="maint-detail-item">
                          <p className="maint-detail-label">Remarks</p>
                          <p className="maint-detail-value"><em>"{log.remarks || '-'}"</em></p>
                        </div>
                        <div className="maint-detail-foot">
                          {log.requested_by_name ? `Requested by: ${log.requested_by_name}` : ''}
                          {' - '}{type === 'return' ? 'Accepted' : 'Resolved'}: {formatDateSafe(log.resolved_at)}
                          {status === 'resolved' && type !== 'return' ? [' - Work Done: ', log.work_done || '-'].join('') : ''}
                          {status === 'resolved' && type !== 'return' ? [' - Follow Up: ', formatDateSafe(log.follow_up_maintenance_date)].join('') : ''}
                          {Number(log.downtime_hours || 0) > 0 && type !== 'return' ? [' - Downtime: ', Number(log.downtime_hours).toFixed(1), 'h'].join('') : ''}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="maint-log-actions" onClick={(e) => e.stopPropagation()}>
                    {canAdvanceReturn(log) && type === 'return' && canAcceptReturnRequests && (
                      <button
                        type="button"
                        className="btn-mini btn-mini-green"
                        onClick={() => acceptReturnRequest(log)}
                        disabled={saving}
                      >
                        {returnActionLabel(log)}
                      </button>
                    )}
                    {canCoordinateMaintenance && ['requested', 'scheduled', 'ongoing'].includes(status) && type !== 'return' && (
                      <button
                        type="button"
                        className="btn-mini btn-mini-amber"
                        onClick={() => openScheduleModal(log)}
                      >
                        {Number(log.technician_user_id || 0) ? 'Reassign' : 'Assign'}
                      </button>
                    )}
                    {status === 'requested' && ((type === 'return' && canAcceptReturnRequests) || (type !== 'return' && canCoordinateMaintenance)) && (
                      <button
                        type="button"
                        className="btn-mini btn-mini-danger"
                        onClick={() => declineRequested(log)}
                      >
                        Decline
                      </button>
                    )}
                    {['requested', 'scheduled'].includes(status) && canWorkAssignedMaintenance && type !== 'return' && (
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
                    {status === 'ongoing' && canWorkAssignedMaintenance && type !== 'return' && (
                      <button type="button" className="btn-mini btn-mini-green" onClick={() => openResolveModal(log)}>
                        Complete work
                      </button>
                    )}
                    {type !== 'return' && ['resolved', 'beyond_repair'].includes(status) && <span className="maint-cost-pill">{formatMoney(log.repair_cost)}</span>}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
                <p className="faculty-empty">{isReturnRequestPanel ? 'No return requests match your filters.' : 'No maintenance logs match your filters.'}</p>
        )}
      </section>
      )}
        </>
      )}
    </div>
  );
};

export default Maintenance;
