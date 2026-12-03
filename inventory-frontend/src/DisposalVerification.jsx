import PageTitleCard from './PageTitleCard';
import SharedUnserviceableReports from './SharedUnserviceableReports';
import DisposalSummary from './DisposalSummary';
import DisposalDecisionDialog, { DisposalDecisionConfirmation } from './DisposalDecisionDialog';
import UnserviceableDialog from './UnserviceableDialog';
import { printUnserviceableReport } from './unserviceableReport';
import PaginatedTable from './PaginatedTable';
import { formatInspectorDateTime as formatDateTime } from './inspectorUi';
import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { createPortal } from 'react-dom';
import './DisposalVerification.css';
import { LARAVEL_API_URLS, invalidateApiCache, LARAVEL_API_BASE_URL } from './api';
import {
  InventoryConfirmModal,
  InventoryToast,
  usePanelToast
} from './inventoryPanels/InventoryPanelShared';
import { useInventorySessionsData } from './inventoryPanels/inventoryRoleData';
import { completionChecklist, disposalCompletionReadiness, disposalNextStep, isCommitteeDisposalRecord, matchesDisposalReportScope, normalizeDisposalAssetIds } from './disposalWorkflow';

const ACTION_LABELS = {
  candidate: 'Save Disposal Approval',
  not_candidate: 'Reject Disposal - Repair Assessment'
};

const STATUS_LABELS = {
  pending: 'Pending Inspector Review',
  inspector_reviewed: 'Ready for Custodian Decision',
  candidate: 'Approved for Disposal',
  not_candidate: 'Rejected - Repair Assessment',
  disposed: 'Disposed'
};

const todayDate = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

const emptyFinalizationForm = () => ({
  dateDisposed: todayDate(),
  modeOfDisposal: 'Destruction',
  referenceNumber: '',
  orNumber: '', saleAmount: '',
  remarks: ''
});

const DisposalVerification = ({ userInfo, isActive = true, initialRecordKey = null, detailOnly = false, listTask = false, assetRecord, onClose, onChanged, onNavigate, summaryNavigationKey = 0, navigationTarget = null }) => {
  const [workspaceTab, setWorkspaceTab] = useState(navigationTarget?.tab || (initialRecordKey ? 'assets' : 'reports'));
  const [reportTarget, setReportTarget] = useState(navigationTarget);
  const [batchContext, setBatchContext] = useState(navigationTarget?.tab === 'assets' && (Array.isArray(navigationTarget.assetIds) || Array.isArray(navigationTarget.recordKeys)) ? navigationTarget : null);
  const [lastSummaryKey, setLastSummaryKey] = useState(0);
  if (summaryNavigationKey !== lastSummaryKey) {
    setLastSummaryKey(summaryNavigationKey);
    if (summaryNavigationKey) setWorkspaceTab('summary');
  }
  const canDecide = !detailOnly && String(userInfo?.user_type || userInfo?.role || '').toLowerCase() === 'property custodian';
  const isInspector = String(userInfo?.user_type || userInfo?.role || '').toLowerCase() === 'inspector';
  const showWorkspace = !detailOnly && !listTask && (canDecide || isInspector);
  const [records, setRecords] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [plan, setPlan] = useState({ method: 'Sale', details: '', reportKey: '' });
  const [linkedReports, setLinkedReports] = useState([]);
  const [linksLoading, setLinksLoading] = useState(false);
  const [linksError, setLinksError] = useState('');
  const [approval, setApproval] = useState({ recordKey: '', reports: [], loading: true, error: '' });
  const [approvalRefresh, setApprovalRefresh] = useState(0);
  const [actionError, setActionError] = useState('');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedKey, setSelectedKey] = useState(initialRecordKey);
  const detailRef = useRef(null);
  const finalizationRef = useRef(null);
  const triggerRef = useRef(listTask ? document.activeElement : null);
  const requestSequence = useRef(0);
  const linksRequestSequence = useRef(0);
  const [savingId, setSavingId] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [pendingFinalization, setPendingFinalization] = useState(null);
  const [actionRemarks, setActionRemarks] = useState('');
  const [finalizationForm, setFinalizationForm] = useState(emptyFinalizationForm);
  const [completionConfirmed, setCompletionConfirmed] = useState(false);
  const { currentSession, joinedSessionId } = useInventorySessionsData(userInfo, { enabled: isActive, refreshMs: isInspector ? 20000 : 0 });
  const { toast, showToast } = usePanelToast();
  const activeSessionId = joinedSessionId || Number(currentSession?.inventory_count_session_id || 0);

  useEffect(() => {
    if (!navigationTarget || detailOnly) return undefined;
    const timer = window.setTimeout(() => {
      setWorkspaceTab(['assets', 'reports', 'summary'].includes(navigationTarget.tab) ? navigationTarget.tab : 'reports');
      setReportTarget(navigationTarget);
      setBatchContext(navigationTarget.tab === 'assets' && (Array.isArray(navigationTarget.assetIds) || Array.isArray(navigationTarget.recordKeys)) ? navigationTarget : null);
      setSelectedKey(null);
      linksRequestSequence.current += 1;
      setPendingAction(null);
      setPendingFinalization(null);
      setSearch(''); setStatusFilter(''); setSourceFilter(''); setDateFrom(''); setDateTo('');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [navigationTarget, detailOnly]);

  const getRecordKey = (item) => (
    item.record_key ||
    `${item.source_type || 'inventory_count'}:${item.disposal_case_id || item.inventory_count_id || 0}`
  );

  const getRecordPayload = (entry, basePayload = {}) => {
    const sourceType = entry?.sourceType || 'inventory_count';
    if (sourceType === 'disposal_case') {
      return {
        ...basePayload,
        disposal_case_id: Number(entry.recordId),
      };
    }

    return {
      ...basePayload,
      inventory_count_id: Number(entry.recordId),
    };
  };

  const fetchRecords = useCallback(async () => {
    const params = { view: 'disposal' };
    if (activeSessionId && !listTask) params.session_id = activeSessionId;

    const sequence = ++requestSequence.current;
    setLoading(true);
    setLoadError('');
    try {
      const res = await axios.get(LARAVEL_API_URLS.inventoryCounts, { withCredentials: true, params });
      if (sequence === requestSequence.current) setRecords(Array.isArray(res.data?.records) ? res.data.records : []);
    } catch (error) {
      if (sequence === requestSequence.current) setLoadError(error?.response?.data?.message || 'Unable to load disposal records. Please retry.');
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [activeSessionId, listTask]);

  useEffect(() => {
    if (!isActive) return;
    const timer = window.setTimeout(() => {
      void fetchRecords();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchRecords, isActive]);

  useEffect(() => {
    if (!isActive || !isInspector || detailOnly || workspaceTab !== 'assets' || selectedKey || loading) return undefined;
    const controller = new AbortController();
    const update = async () => {
      const sequence = ++requestSequence.current;
      try {
        const params = { view: 'disposal', ...(activeSessionId ? { session_id: activeSessionId } : {}) };
        const response = await axios.get(LARAVEL_API_URLS.inventoryCounts, { withCredentials: true, signal: controller.signal, params });
        if (!controller.signal.aborted && sequence === requestSequence.current) {
          setRecords(Array.isArray(response.data?.records) ? response.data.records : []);
          setLoadError('');
        }
      } catch (error) {
        if (!controller.signal.aborted && sequence === requestSequence.current) setLoadError(error.response?.data?.message || 'Unable to load disposal records. Please retry.');
      }
    };
    void update();
    const timer = window.setInterval(update, 20000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [isActive, isInspector, detailOnly, workspaceTab, selectedKey, activeSessionId, loading]);

  const submit = async () => {
    if (!pendingAction || savingId) return;
    if (pendingAction.status === 'candidate' && (linksLoading || !plan.reportKey || (['Transfer', 'Others'].includes(plan.method) && !plan.details.trim()))) return;

    const trimmedRemarks = actionRemarks.trim();
    if (!trimmedRemarks) {
      showToast('Validation remarks are required before submitting disposal verification.', 'error');
      return;
    }

    setSavingId(pendingAction.recordKey); setActionError('');
    try {
      await axios.post(LARAVEL_API_URLS.inventoryCounts, getRecordPayload(pendingAction, {
        action: pendingAction.sourceType === 'disposal_case' ? 'verify_disposal_case' : 'verify_disposal',
        status: pendingAction.status,
        validation_remarks: trimmedRemarks,
        approved_method: plan.method, method_details: plan.details, report_key: plan.reportKey,
      }), {
        withCredentials: true,
      });
      await fetchRecords();
      showToast('Disposal verification updated.');
      setPendingAction(null);
      setSelectedKey(null);
      setActionRemarks('');
      if (listTask) { onChanged?.('Disposal decision saved.'); onClose?.(); }
    } catch (error) {
      const message = error?.response?.data?.message || 'Unable to update disposal verification.';
      setActionError(message); showToast(message, 'error');
    } finally {
      setSavingId('');
    }
  };

  const submitFinalization = async () => {
    if (!pendingFinalization || savingId || !completionConfirmed) return;
    const currentRecord = records.find((item) => getRecordKey(item) === pendingFinalization.recordKey);
    if (!disposalCompletionReadiness(currentRecord).can_complete) {
      showToast('Resolve the completion requirements and refresh this record before recording disposal.', 'error');
      return;
    }

    const payload = {
      date_disposed: finalizationForm.dateDisposed,
      mode_of_disposal: finalizationForm.modeOfDisposal.trim(),
      reference_number: finalizationForm.referenceNumber.trim(),
      or_number: finalizationForm.orNumber.trim() || null, sale_amount: finalizationForm.saleAmount === '' ? null : Number(finalizationForm.saleAmount),
      remarks: finalizationForm.remarks.trim(),
    };

    if (!payload.date_disposed || !payload.mode_of_disposal || !payload.reference_number || !payload.remarks) {
      showToast('Complete the disposal date, mode, reference number, and remarks before finalizing.', 'error');
      return;
    }

    setSavingId(pendingFinalization.recordKey);
    try {
      const res = await axios.post(LARAVEL_API_URLS.inventoryCounts, getRecordPayload(pendingFinalization, {
        action: pendingFinalization.sourceType === 'disposal_case' ? 'finalize_disposal_case' : 'finalize_disposal',
        ...payload,
      }), {
        withCredentials: true,
      });
      await fetchRecords();
      showToast(res.data?.message || 'Disposal finalized.');
      invalidateApiCache(LARAVEL_API_URLS.assets);
      window.dispatchEvent(new Event('assets:changed'));
      setPendingFinalization(null);
      setSelectedKey(null);
      setFinalizationForm(emptyFinalizationForm());
      if (listTask) { onChanged?.(res.data?.message || 'Disposal finalized.'); onClose?.(); }
    } catch (error) {
      showToast(error?.response?.data?.message || 'Unable to finalize disposal.', 'error');
    } finally {
      setSavingId('');
    }
  };

  const openActionModal = async (item, status) => {
    const sequence = ++linksRequestSequence.current;
    setPlan({ method: item.disposal_plan?.method || 'Sale', details: item.disposal_plan?.details || '', reportKey: '' });
    setLinkedReports([]); setLinksError(''); setActionError('');
    setPendingAction({
      recordId: Number(item.disposal_case_id || item.inventory_count_id),
      recordKey: getRecordKey(item),
      sourceType: item.source_type || 'inventory_count',
      committeeSource: isCommitteeDisposalRecord(item),
      status,
      assetName: item.asset_name || item.qr_code_string || 'Unregistered QR'
    });
    setActionRemarks(item.disposal_verification_remarks || '');
    if (status === 'candidate') {
      setLinksLoading(true);
      try {
        const { data } = await axios.get(`${LARAVEL_API_BASE_URL}/unserviceable-reports`, { withCredentials: true, params: { mode: 'disposal-links', asset_id: item.asset_id, source_type: item.source_type || 'inventory_count', source_id: item.disposal_case_id || item.inventory_count_id } });
        if (sequence !== linksRequestSequence.current) return;
        const reports = data.reports || [];
        setLinkedReports(reports);
        const matchingReport = reports.find((report) => report.report_number === item.disposal_plan?.report_reference || report.report_number === batchContext?.reportNumber);
        if (matchingReport || reports.length === 1) setPlan((current) => ({ ...current, reportKey: (matchingReport || reports[0]).key }));
      } catch (error) { if (sequence === linksRequestSequence.current) setLinksError(error.response?.data?.message || 'Unable to load linked reports.'); }
      finally { if (sequence === linksRequestSequence.current) setLinksLoading(false); }
    }
  };

  const openFinalizationModal = (item) => {
    if (!disposalCompletionReadiness(item).can_complete) return;
    setCompletionConfirmed(false);
    setPendingFinalization({
      recordId: Number(item.disposal_case_id || item.inventory_count_id),
      recordKey: getRecordKey(item),
      sourceType: item.source_type || 'inventory_count',
      assetName: item.asset_name || item.qr_code_string || 'Unregistered QR'
    });
    setFinalizationForm({
      ...emptyFinalizationForm(),
      modeOfDisposal: item.disposal_plan?.method || '',
      remarks: item.disposal_verification_remarks || ''
    });
  };

  const closeFinalizationModal = () => {
    if (savingId !== '') return;
    setPendingFinalization(null);
    setFinalizationForm(emptyFinalizationForm());
  };

  const statusOptions = [
    { key: 'pending', label: 'Awaiting Inspector', statuses: ['pending', ''] },
    { key: 'decision', label: 'Awaiting Custodian Decision', statuses: ['inspector_reviewed'] },
    { key: 'approved', label: 'For Disposal', statuses: ['candidate'] },
    { key: 'rejected', label: 'Rejected', statuses: ['not_candidate'] },
  ];
  const selectedStatus = statusOptions.find((entry) => entry.key === statusFilter);
  const selected = records.find((item) => getRecordKey(item) === selectedKey);
  useEffect(() => {
    if (!listTask || !canDecide || !selected || !['inspector_reviewed', 'candidate'].includes(selected.disposal_verification_status)) return;
    const controller = new AbortController();
    setApproval({ recordKey: selectedKey, reports: [], loading: true, error: '' });
    axios.get(`${LARAVEL_API_BASE_URL}/unserviceable-reports`, { withCredentials: true, signal: controller.signal, params: { mode: 'disposal-links', asset_id: selected.asset_id, source_type: selected.source_type || 'inventory_count', source_id: selected.disposal_case_id || selected.inventory_count_id } })
      .then(({ data }) => { if (!controller.signal.aborted) setApproval({ recordKey: selectedKey, reports: Array.isArray(data.reports) ? data.reports : [], loading: false, error: '' }); })
      .catch(error => { if (!controller.signal.aborted) setApproval({ recordKey: selectedKey, reports: [], loading: false, error: error.response?.data?.message || 'Unable to check the supporting report. Retry before recording approval.' }); });
    return () => controller.abort();
  }, [listTask, canDecide, selected, selectedKey, approvalRefresh]);
  const currentApproval = approval.recordKey === selectedKey ? approval : { reports: [], loading: true, error: '' };
  const ActionConfirmation = listTask ? DisposalDecisionConfirmation : InventoryConfirmModal;
  const scopedRecords = records.filter((item) => matchesDisposalReportScope(item, batchContext));
  const scopedAssetIds = batchContext ? normalizeDisposalAssetIds(Array.isArray(batchContext.assetIds) ? batchContext.assetIds : scopedRecords.map((item) => item.asset_id)) : null;
  const filtered = scopedRecords.filter((item) => {
    const status = item.disposal_verification_status || '';
    // Keep completed records available to archive detail views, but out of the action list.
    if (status === 'disposed') return false;
    const updated = String(item.updated_at || item.scanned_at || '').slice(0, 10);
    const text = [item.asset_name, item.property_number, item.qr_code_string, item.reference_number, item.disposal_reason].filter(Boolean).join(' ').toLowerCase();
    const sourceMatches = !sourceFilter || (sourceFilter === 'committee_finding' ? isCommitteeDisposalRecord(item) : sourceFilter === 'disposal_case' ? item.source_type === 'disposal_case' && !isCommitteeDisposalRecord(item) : (item.source_type || 'inventory_count') === sourceFilter);
    return (!selectedStatus || selectedStatus.statuses.includes(status)) && sourceMatches
      && (!dateFrom || updated >= dateFrom) && (!dateTo || updated <= dateTo) && text.includes(search.trim().toLowerCase());
  });
  const openDetails = (item, event) => {
    triggerRef.current = event.currentTarget;
    setSelectedKey(getRecordKey(item));
  };
  const closeDetails = () => { setSelectedKey(null); triggerRef.current?.focus(); onClose?.(); };
  const goToReport = (reportId = batchContext?.reportId, reportNumber = batchContext?.reportNumber) => {
    if (savingId) return;
    linksRequestSequence.current += 1;
    setPendingAction(null); setSelectedKey(null); setWorkspaceTab('reports');
    if (listTask && onNavigate) {
      const linkedId = reportId || assetRecord?.report_id || Number(currentApproval.reports[0]?.key?.split(':').at(-1)) || null;
      onClose?.();
      onNavigate('reports', { report: linkedId ? { reportId: linkedId } : { action: 'create', assetIds: [selected.asset_id] }, returnTo: 'disposalVerification' });
      return;
    }
    const target = { tab: 'reports', reportId, reportNumber };
    if (onNavigate) onNavigate('disposalVerification', target);
    else setReportTarget((current) => ({ ...target, key: (current?.key || 0) + 1 }));
  };

  const resolveBlocker = (blocker, item) => {
    if (['missing_plan', 'stage_not_approved', 'report_plan_changed'].includes(blocker.code) && canDecide && ['candidate', 'inspector_reviewed'].includes(item?.disposal_verification_status)) {
      void openActionModal(item, 'candidate');
    } else if (['report_not_finalized', 'missing_plan', 'report_plan_changed'].includes(blocker.code)) goToReport();
    else if (blocker.code === 'readiness_unavailable') void fetchRecords();
    else if (blocker.code === 'open_transfer') { setSelectedKey(null); onNavigate?.('issuance', { tab: 'issued' }); }
    else if (blocker.code === 'active_inspection') { setSelectedKey(null); isInspector ? onNavigate?.('inspectorAssigned', { status: 'active' }) : goToReport(); }
    else if (blocker.code === 'active_issuance') { setSelectedKey(null); onNavigate?.('maintenanceRequests'); }
    else { setSelectedKey(null); onNavigate?.('assets'); }
  };

  const blockerActionLabel = (code) => ({
    missing_plan: canDecide ? 'Record approval' : 'Go to report', stage_not_approved: 'Review approval', report_plan_changed: 'Review linked approval', report_not_finalized: 'Go to report',
    readiness_unavailable: 'Refresh records', open_transfer: 'Review transfer', active_inspection: isInspector ? 'My Inspections' : 'Go to report',
    active_issuance: 'Review return request',
  }[code] || 'View asset');

  const readinessPanel = (item) => {
    const readiness = disposalCompletionReadiness(item);
    return <section className="disposal-readiness" aria-label="Disposal completion requirements">
      <h4>Before recording completed disposal</h4>
      <p>{readiness.can_complete ? 'System requirements are complete. Confirm the actual disposal and its supporting reference in the next step.' : 'Complete the items below first. The asset stays For Disposal until actual completion is recorded.'}</p>
      <ul className="disposal-checklist">{completionChecklist(item).map((check) => <li key={check.label} className={check.complete ? 'complete' : 'blocked'}><span aria-hidden="true">{check.complete ? '✓' : '!'}</span><span>{check.label}<span className="disposal-check-status">{check.complete ? 'Complete' : 'Action needed'}</span></span></li>)}</ul>
      {readiness.blockers.length > 0 && <ul className="disposal-blockers">{readiness.blockers.map((blocker) => <li key={blocker.code}><span>{blocker.message}</span>{(onNavigate || ['missing_plan', 'stage_not_approved', 'readiness_unavailable', 'report_not_finalized', 'report_plan_changed'].includes(blocker.code)) && <button type="button" className="disposal-text-link" onClick={() => resolveBlocker(blocker, item)}>{blockerActionLabel(blocker.code)}</button>}</li>)}</ul>}
    </section>;
  };
  useEffect(() => {
    if (!detailOnly) return;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [detailOnly]);
  useEffect(() => {
    if (selectedKey && !pendingAction && !pendingFinalization) detailRef.current?.focus();
  }, [selectedKey, pendingAction, pendingFinalization, records]);
  useEffect(() => {
    if (!pendingFinalization) return undefined;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    finalizationRef.current?.focus();
    return () => { document.body.style.overflow = previousOverflow; if (trigger?.isConnected) trigger.focus(); };
  }, [pendingFinalization]);
  const finalizationKeyboard = (event) => {
    if (event.key === 'Escape') { event.preventDefault(); closeFinalizationModal(); }
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]')];
    const first = controls[0]; const last = controls[controls.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || document.activeElement === event.currentTarget)) { event.preventDefault(); first?.focus(); }
  };
  const detailKeyboard = (event) => {
    if (event.key === 'Escape') closeDetails();
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), a[href], input, select, textarea, [tabindex="0"]')];
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  const sourceLabel = (item) => item.source_label || (isCommitteeDisposalRecord(item) ? 'Inventory Committee Finding' : item.source_type === 'disposal_case' ? 'Return Inspection' : 'Physical Count');
  const badge = (item) => <span className={`disposal-badge disposal-badge-${item.disposal_verification_status || 'pending'}`}>{STATUS_LABELS[item.disposal_verification_status] || STATUS_LABELS.pending}</span>;

  const content = (
    <div className={detailOnly || listTask ? 'disposal-record-preview' : 'app-container disposal-page'}>
      <InventoryToast toast={toast} />
      {!detailOnly && !listTask && <>
      <PageTitleCard className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-recycle" aria-hidden="true"></i> Unserviceable Property</h2>
          <p className="report-subtitle">{isInspector ? 'View inspection reports, follow custodian decisions, and review asset disposal history.' : 'Review recommendations, complete approved disposals, and access past decisions.'}</p>
        </div>
        {!isInspector && <button hidden={showWorkspace && workspaceTab !== 'assets'} className="btn btn-gray" onClick={fetchRecords} disabled={loading}><i className="fas fa-sync-alt" aria-hidden="true" /> {loading ? 'Loading…' : 'Refresh'}</button>}
      </PageTitleCard>
      {showWorkspace && <nav className="unserviceable-tabs" aria-label="Unserviceable property views">
        <button type="button" className={workspaceTab === 'reports' ? 'active' : ''} aria-current={workspaceTab === 'reports' ? 'page' : undefined} onClick={() => setWorkspaceTab('reports')}><i className="fas fa-file-alt" aria-hidden="true" />{isInspector ? 'Reports' : 'Submitted Reports'}</button>
        <button type="button" className={workspaceTab === 'assets' ? 'active' : ''} aria-current={workspaceTab === 'assets' ? 'page' : undefined} onClick={() => setWorkspaceTab('assets')}><i className="fas fa-boxes" aria-hidden="true" />{isInspector ? 'Asset Records' : 'Asset Actions'}</button>
        {canDecide && <button type="button" className={workspaceTab === 'summary' ? 'active' : ''} aria-current={workspaceTab === 'summary' ? 'page' : undefined} onClick={() => setWorkspaceTab('summary')}><i className="fas fa-list" aria-hidden="true" />Disposal Summary</button>}
      </nav>}
      {showWorkspace && <div hidden={workspaceTab !== 'reports'}><SharedUnserviceableReports role={isInspector ? 'Inspector' : 'Property Custodian'} unified={isInspector} isActive={isActive && workspaceTab === 'reports'} onNavigate={onNavigate} initialTarget={reportTarget} /></div>}
      {canDecide && workspaceTab === 'summary' && <DisposalSummary onNavigate={onNavigate} />}
      <div hidden={showWorkspace && workspaceTab !== 'assets'}>
      {batchContext && <div className="disposal-batch-context" role="status"><div><strong>Assets from {batchContext.reportNumber || 'the selected report'}</strong><p>Showing disposal actions for this report’s {scopedAssetIds.length} {scopedAssetIds.length === 1 ? 'asset' : 'assets'}. Finalizing the report prepares its evidence; each asset still needs a disposal decision and actual completion.</p></div><div className="disposal-context-actions"><button type="button" className="btn btn-gray" onClick={() => goToReport()}>Go to report</button><button type="button" className="disposal-text-link" onClick={() => setBatchContext(null)}>Show all assets</button></div></div>}
      <p className="disposal-note">{isInspector ? <>Complete assigned assessments in <button type="button" className="inspector-text-link" onClick={() => onNavigate?.('inspectorAssigned', { status: 'active' })}>My Inspections</button>. Findings fill the linked reports automatically. The custodian records disposal decisions and actual completion. View Appendix 74 and Annex A.10 in the Reports tab.</> : 'Printable Appendix 74 and Annex A.10 forms are in Reports. Record the approved method here, then record actual completion to move the asset to Assets / Archive. Transfer here means disposal to an external entity; internal transfers stay active.'}</p>
      <div className="disposal-toolbar">
        <label className="disposal-search">Search assets<input type="search" placeholder="Name, property number, or reference" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label>Status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">All statuses</option>{statusOptions.map((entry) => <option key={entry.key} value={entry.key}>{entry.label} ({scopedRecords.filter((item) => entry.statuses.includes(item.disposal_verification_status || '')).length})</option>)}</select></label>
        <label>Source<select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}><option value="">All sources</option><option value="committee_finding">Inventory committee findings</option><option value="disposal_case">Return / other disposal cases</option><option value="inventory_count">Legacy physical-count scans</option></select></label>
        <label>Updated from<input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} /></label>
        <label>Updated to<input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} /></label>
        {(search || statusFilter || sourceFilter || dateFrom || dateTo) && <button className="btn btn-gray" onClick={() => { setSearch(''); setStatusFilter(''); setSourceFilter(''); setDateFrom(''); setDateTo(''); }}>Clear filters</button>}
      </div>
      <p className="disposal-scope">Inspector-confirmed inventory committee findings, return cases, and legacy scan assessments across inventories. Review records by disposal stage; the source observation alone does not approve disposal.</p>
      {loadError && <div className="disposal-error" role="alert">{loadError} <button onClick={fetchRecords} disabled={loading}>Retry</button></div>}
      <div className="disposal-table-wrap" aria-busy={loading}>
        <PaginatedTable className="custom-table disposal-table" loading={loading} hidePaginationWhenEmpty>
          <thead><tr><th>Asset</th><th>Source</th><th>Stage / Next step</th><th>Last updated</th><th>Action</th></tr></thead>
          <tbody>
            {filtered.map((item) => <tr key={getRecordKey(item)}>
              <td><strong>{item.asset_name || 'Unregistered asset'}</strong><span className="disposal-asset-id">{item.property_number || item.qr_code_string || 'No property number recorded'}</span></td>
              <td>{sourceLabel(item)}</td><td>{badge(item)}<span className="disposal-next-step">{disposalNextStep(item).action}</span><span className="disposal-owner">Responsible: {disposalNextStep(item).owner}</span></td><td>{formatDateTime(item.updated_at || item.scanned_at)}</td>
              <td><button className="disposal-action" onClick={(event) => openDetails(item, event)}>
                {canDecide && item.disposal_verification_status === 'inspector_reviewed' ? 'Review decision' : canDecide && item.disposal_verification_status === 'candidate' ? (disposalCompletionReadiness(item).can_complete ? 'Record completion' : 'View requirements') : 'View Record'} <i className="fas fa-arrow-right" aria-hidden="true" />
              </button></td>
            </tr>)}
            {!filtered.length && <tr><td colSpan="5"><div className="disposal-empty"><i className="fas fa-clipboard-check" aria-hidden="true" /><strong>{loading ? 'Loading disposal records…' : loadError ? 'Records unavailable' : batchContext ? 'No assets in this report need disposal actions here' : 'No disposal records match these filters'}</strong><span>{!loading && !loadError && (search || statusFilter || sourceFilter || dateFrom || dateTo ? 'Try adjusting your filters.' : batchContext ? 'Check the report for inspection outcomes, or Disposal Summary for completed disposals.' : 'Disposal records will appear here when available.')}</span></div></td></tr>}
          </tbody>
        </PaginatedTable>
      </div>
      </div>
      </>}

      {detailOnly && !selected && <div className="disposal-detail-overlay" onClick={closeDetails}>
        <section ref={detailRef} tabIndex={-1} className="disposal-detail" role="dialog" aria-modal="true" aria-labelledby="disposal-preview-title" onKeyDown={detailKeyboard} onClick={(event) => event.stopPropagation()}>
          <header><h3 id="disposal-preview-title">Disposal Record</h3><button className="disposal-close" aria-label="Close disposal record" onClick={closeDetails}>Ã—</button></header>
          <div className="disposal-detail-body" aria-busy={loading}>
            {loading ? <p role="status">Loading disposal record…</p> : <div role="alert"><p>{loadError || 'This disposal record could not be found.'}</p><button className="btn btn-gray" onClick={fetchRecords}>Retry</button></div>}
          </div>
          <footer><button className="btn btn-gray" onClick={closeDetails}>Close</button></footer>
        </section>
      </div>}

      {listTask && !selected && !pendingAction && !pendingFinalization && <UnserviceableDialog title="Review Disposal Decision" className="ua-details-dialog" returnFocus={triggerRef.current} onClose={closeDetails}>
        {loading ? <p role="status">Loading the asset's inspection and decision record...</p> : <div role="alert" className="ua-error"><p>{loadError || 'This disposal record is no longer available. Close this dialog and refresh the list.'}</p><button type="button" className="ua-secondary" onClick={fetchRecords}>Retry</button></div>}
      </UnserviceableDialog>}
      {listTask && selected && !pendingAction && !pendingFinalization && <DisposalDecisionDialog record={selected} assetRecord={assetRecord} approval={currentApproval} canDecide={canDecide} busy={savingId !== ''} returnFocus={triggerRef.current} onClose={closeDetails} onApprove={() => openActionModal(selected, 'candidate')} onReject={() => openActionModal(selected, 'not_candidate')} onComplete={() => openFinalizationModal(selected)} onReport={onNavigate ? () => goToReport() : undefined} onRefresh={() => setApprovalRefresh(value => value + 1)} completionRequirements={selected.disposal_verification_status === 'candidate' ? readinessPanel(selected) : null} />}
      {!listTask && selected && !pendingAction && !pendingFinalization && <div className="disposal-detail-overlay" onClick={closeDetails}>
        <section ref={detailRef} tabIndex={-1} className="disposal-detail" role="dialog" aria-modal="true" aria-labelledby="disposal-detail-title" onKeyDown={detailKeyboard} onClick={(event) => event.stopPropagation()}>
          <header><div><p className="disposal-eyebrow">{sourceLabel(selected)} record · #{selected.disposal_case_id || selected.inventory_count_id}</p><h3 id="disposal-detail-title">{selected.asset_name || 'Asset record'}</h3><p>{selected.property_number || selected.qr_code_string || 'No property number recorded'}</p>{badge(selected)}</div><button className="disposal-close" aria-label="Close asset record" onClick={closeDetails}><i className="fas fa-times" aria-hidden="true" /></button></header>
          <div className="disposal-detail-body">
            <div className="disposal-record-summary">
              <i className={`fas ${selected.disposal_verification_status === 'disposed' ? 'fa-archive' : 'fa-clipboard-check'}`} aria-hidden="true" />
              <div><strong>{selected.disposal_verification_status === 'disposed' ? 'Archived asset · Disposal complete' : 'Asset assessment record'}</strong><p>{selected.disposal_verification_status === 'disposed' ? 'Removed from active inventory. This record preserves the inspection and disposal history.' : 'Review the inspection evidence and custody details before recording a decision.'}</p></div>
            </div>
            <div className="disposal-next-action"><span>Next step · {disposalNextStep(selected).owner}</span><strong>{disposalNextStep(selected).action}</strong><p>{disposalNextStep(selected).detail}</p>{selected.disposal_verification_status === 'pending' && isInspector && onNavigate && <button type="button" className="disposal-text-link" onClick={() => { setSelectedKey(null); onNavigate('inspectorAssigned', { status: 'active' }); }}>Open My Inspections</button>}</div>
            <ol className="disposal-record-timeline" aria-label="Recorded milestones">
              {selected.received_at && <li><span>Received</span><strong>{formatDateTime(selected.received_at)}</strong></li>}
              <li><span>{selected.inspection_date ? 'Inspection completed' : selected.source_type === 'disposal_case' ? 'Recommendation recorded' : 'Count recorded'}</span><strong>{selected.inspection_date || formatDateTime(selected.scanned_at)}</strong></li>
              {selected.date_disposed && <li><span>Disposal completed</span><strong>{selected.date_disposed}</strong></li>}
            </ol>
            <section><h4>Asset identification</h4><dl><div><dt>Property number</dt><dd>{selected.property_number || 'Not recorded'}</dd></div><div><dt>Serial number</dt><dd>{selected.serial_number || 'Not recorded'}</dd></div><div className="disposal-wide"><dt>Description</dt><dd>{selected.asset_description || 'Not recorded'}</dd></div></dl></section>
            <section><h4>Inspection & recommendation</h4><dl>
              <div><dt>Condition</dt><dd>{selected.observed_condition_label || selected.recorded_condition_label || 'Not recorded'}</dd></div>
              <div><dt>Inspector</dt><dd>{(selected.source_type === 'disposal_case' ? selected.scanned_by_name : selected.condition_verified_by_name) || 'Not recorded'}</dd></div>
              <div className="disposal-wide"><dt>Reason for disposal</dt><dd>{selected.disposal_reason || 'Not recorded'}</dd></div>
              {selected.unserviceable_reason && <div className="disposal-wide"><dt>Reason for unserviceable condition</dt><dd>{selected.unserviceable_reason}</dd></div>}
              <div className="disposal-wide"><dt>Inspector findings</dt><dd>{selected.condition_verification_remarks || 'Awaiting inspector findings'}</dd></div>
              {selected.observed_location && <div className="disposal-wide"><dt>Location verified during inspection</dt><dd>{selected.observed_location}</dd></div>}
              {selected.inspection_date && <div className="disposal-wide"><dt>Verification results</dt><dd className="disposal-verification-results">{[['identity_verified', 'Identity'], ['location_verified', 'Location'], ['condition_verified', 'Condition']].map(([key, label]) => <span key={key}><i className={`fas ${Number(selected[key]) === 1 ? 'fa-check-circle' : 'fa-exclamation-circle'}`} aria-hidden="true" /> {label}: {Number(selected[key]) === 1 ? 'Verified' : 'Not verified'}</span>)}</dd></div>}
            </dl></section>
            {selected.received_at && <section><h4>Physical receipt</h4><dl><div><dt>Received</dt><dd>{formatDateTime(selected.received_at)}</dd></div><div><dt>Storage location</dt><dd>{selected.received_location || 'Not recorded'}</dd></div><div className="disposal-wide"><dt>Condition & accessories at handover</dt><dd>{selected.receipt_notes || 'Not recorded'}</dd></div></dl></section>}
            {selected.source_type === 'disposal_case' && !selected.received_at && <p className="disposal-note">No physical receipt details were captured for this record.</p>}
            <section><h4>Custodian decision</h4><dl><div><dt>Recorded by</dt><dd>{selected.disposal_verified_by_name || 'Awaiting decision'}</dd></div><div><dt>Last updated</dt><dd>{formatDateTime(selected.updated_at || selected.scanned_at)}</dd></div><div className="disposal-wide"><dt>Decision remarks</dt><dd>{selected.validation_remarks || selected.disposal_verification_remarks || 'No decision recorded'}</dd></div></dl></section>
            {selected.disposal_verification_status === 'disposed' && <section><h4>Completed disposal</h4><dl><div><dt>Disposal date</dt><dd>{selected.date_disposed || 'Not recorded'}</dd></div><div><dt>Method</dt><dd>{selected.mode_of_disposal || 'Not recorded'}</dd></div><div><dt>Reference number</dt><dd>{selected.reference_number || 'Not recorded'}</dd></div><div><dt>Finalized by</dt><dd>{selected.finalized_by_name || selected.disposal_verified_by_name || 'Not recorded'}</dd></div><div className="disposal-wide"><dt>Final remarks</dt><dd>{selected.final_remarks || selected.disposal_verification_remarks || 'Not recorded'}</dd></div></dl><p className="disposal-note">This disposal is complete. The record is read-only.</p></section>}
            {selected.disposal_plan && <section className="disposal-note"><strong>Approved method: {selected.disposal_plan.method}</strong><p>{selected.disposal_plan.details}</p><p>Report: {selected.disposal_plan.report_reference}</p><button className="btn btn-gray" onClick={() => { try { printUnserviceableReport(selected.disposal_plan.report_snapshot); } catch (error) { showToast(error.message, 'error'); } }}>View linked report</button></section>}
            {selected.disposal_verification_status === 'candidate' && readinessPanel(selected)}
            {selected.disposal_verification_status === 'not_candidate' && <p className="disposal-note">Disposal was rejected. Review the asset’s Repair Assessment request in Maintenance Tracking before taking further action. {canDecide && onNavigate && <button type="button" className="disposal-text-link" onClick={() => { setSelectedKey(null); onNavigate('maintenanceRequests'); }}>Review repair assessment</button>}</p>}
            {selected.disposal_verification_status === 'pending' && <p className="disposal-note">An inspector must complete the assessment before disposal can be approved.</p>}
          </div>
          <footer>
            <button className="btn btn-gray" onClick={closeDetails}>Close</button>
            {selected.disposal_verification_status === 'disposed' && <button className="btn btn-gray" onClick={() => window.print()}><i className="fas fa-print" aria-hidden="true" /> Print Record</button>}
            {canDecide && ['inspector_reviewed', 'candidate'].includes(selected.disposal_verification_status) && <button className="btn btn-gray" onClick={() => openActionModal(selected, 'not_candidate')}>Reject Disposal</button>}
            {canDecide && ['inspector_reviewed', 'candidate'].includes(selected.disposal_verification_status) && <button className={selected.disposal_verification_status === 'candidate' ? 'btn btn-gray' : 'btn btn-green'} onClick={() => openActionModal(selected, 'candidate')}>{selected.disposal_verification_status === 'candidate' ? 'Update Approved Method' : 'Record Disposal Approval'}</button>}
            {canDecide && selected.disposal_verification_status === 'candidate' && <button className="btn btn-green" disabled={!disposalCompletionReadiness(selected).can_complete} aria-describedby="disposal-completion-help" onClick={() => openFinalizationModal(selected)}>Record Completed Disposal</button>}
          </footer>
          {canDecide && selected.disposal_verification_status === 'candidate' && <p id="disposal-completion-help" className="disposal-footer-help">{disposalCompletionReadiness(selected).can_complete ? 'Record completion only after the physical disposal has taken place.' : 'Completion is unavailable until the requirements shown above are resolved.'}</p>}
        </section>
      </div>}

      <ActionConfirmation
        open={Boolean(pendingAction)}
        busy={savingId !== ''}
        returnFocus={triggerRef.current}
        title={pendingAction?.status === 'candidate' ? 'Record Disposal Approval' : pendingAction ? ACTION_LABELS[pendingAction.status] : 'Update Disposal Verification'}
        message={pendingAction ? (
          pendingAction.status === 'candidate'
            ? `Record the approved disposal method for ${pendingAction.assetName}. This keeps the asset For Disposal; it does not record physical completion.`
            : `Reject disposal for ${pendingAction.assetName} and hold it for repair assessment? It will remain unavailable for issuance.`
        ) : ''}
        confirmLabel={savingId !== '' ? 'Saving...' : (pendingAction ? ACTION_LABELS[pendingAction.status] : 'Confirm')}
        confirmTone={pendingAction?.status === 'candidate' ? 'btn-green' : 'btn-blue'}
        confirmDisabled={savingId !== '' || !actionRemarks.trim() || (pendingAction?.status === 'candidate' && (linksLoading || !plan.reportKey || (['Transfer', 'Others'].includes(plan.method) && !plan.details.trim())))}
        noteLabel="Validation Remarks"
        noteValue={actionRemarks}
        onNoteChange={setActionRemarks}
        notePlaceholder="Record the basis for this disposal decision."
        noteRequired
        onConfirm={submit}
        onClose={() => {
          if (savingId === '') {
            linksRequestSequence.current += 1;
            setPendingAction(null);
            setActionRemarks('');
            if (listTask) setApprovalRefresh(value => value + 1);
          }
        }}
      >
        {pendingAction?.status === 'candidate' && <div className="unserviceable-fields">
          <p className="disposal-approval-help">Select the finalized Appendix 74 or Annex A.10 containing this asset and its inspection source. In Reports, use Create report for return or earlier inspection records, complete the inspection review, and lock the reviewed report before recording the approved method. Preparing or finalizing a report does not record actual disposal.</p>
          <label>Supporting report containing this asset <span className="text-red" aria-hidden="true">*</span><select required aria-required="true" value={plan.reportKey} onChange={e => setPlan(p => ({ ...p, reportKey: e.target.value }))} disabled={linksLoading}><option value="">{linksLoading ? 'Loading reports...' : 'Select eligible report'}</option>{linkedReports.map(r => <option key={r.key} value={r.key}>{r.report_number} (v{r.version}) — Finalized reviewed report</option>)}</select></label>
          {linksError && <p role="alert">{linksError}</p>}
          {!linksLoading && !linksError && !linkedReports.length && <div className="disposal-prerequisite"><strong>A finalized supporting report is needed before approval.</strong><p>Open or create the unserviceable report for this source. Complete the inspection review and lock the retained unserviceable report, then return here to record approval.</p><button type="button" className="btn btn-gray" onClick={() => goToReport()}>Go to report{batchContext?.reportNumber ? `: ${batchContext.reportNumber}` : 's'}</button></div>}
          {linksError && <button type="button" className="disposal-text-link" onClick={() => selected && openActionModal(selected, 'candidate')}>Retry loading reports</button>}
          <label>Approved disposal method <span className="text-red" aria-hidden="true">*</span><select required value={plan.method} onChange={e => setPlan(p => ({ ...p, method: e.target.value }))}>{['Sale', 'Transfer', 'Destruction', 'Others'].map(method => <option key={method}>{method}</option>)}</select></label>
          <label>{plan.method === 'Transfer' ? 'Receiving external entity' : 'Method details / Others (specify)'} {['Transfer', 'Others'].includes(plan.method) && <span className="text-red" aria-hidden="true">*</span>}<textarea required={['Transfer', 'Others'].includes(plan.method)} aria-required={['Transfer', 'Others'].includes(plan.method)} maxLength={2000} value={plan.details} onChange={e => setPlan(p => ({ ...p, details: e.target.value }))} /></label>
          {plan.method === 'Transfer' && <p className="disposal-approval-help">Use Transfer for disposal to an external entity. Internal transfers are handled through Issuance.</p>}
          {plan.reportKey && <button type="button" className="btn btn-gray" onClick={() => { try { printUnserviceableReport(linkedReports.find(r => r.key === plan.reportKey).snapshot); } catch (error) { showToast(error.message, 'error'); } }}>View linked report</button>}
          <p>This records disposal approval. The asset stays For Disposal until actual completion is recorded.</p>
        </div>}
        {actionError && <p className="ua-error" role="alert">{actionError}</p>}
      </ActionConfirmation>

      {pendingFinalization ? (
        <div className="modal-overlay confirm-overlay" onClick={closeFinalizationModal}>
          <div ref={finalizationRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="disposal-finalization-title" aria-describedby="disposal-finalization-description" className="modal-card confirm-modal inventory-confirm-modal disposal-completion-modal" onKeyDown={finalizationKeyboard} onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3 id="disposal-finalization-title">Record Completed Disposal</h3>
              <button type="button" className="close-btn" aria-label="Close completed disposal form" disabled={savingId !== ''} onClick={closeFinalizationModal}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              <p id="disposal-finalization-description" className="confirm-modal-message">
                Finalize disposal for {pendingFinalization.assetName} and move it to the archive? Confirm the disposal has actually taken place.
              </p>
              <div className="inspection-form-grid">
                <div className="form-group">
                  <label htmlFor="disposal-completed-date">Date Disposed <span className="text-red">*</span></label>
                  <input
                    id="disposal-completed-date" type="date" max={todayDate()} required
                    className="form-control"
                    value={finalizationForm.dateDisposed}
                    onChange={(event) => setFinalizationForm((current) => ({ ...current, dateDisposed: event.target.value }))}
                  />
                </div>
                <div className="form-group">
                  <span className="disposal-field-label">Approved disposal method</span>
                  <strong className="disposal-approved-method">{finalizationForm.modeOfDisposal}</strong>
                  <p className="disposal-approval-help">From the recorded approval. Update the approved method before completion if it has changed.</p>
                </div>
              </div>
              <div className="form-group" style={{ marginTop: '12px' }}>
                <label htmlFor="disposal-completion-reference">Supporting Reference Number <span className="text-red">*</span></label>
                <input
                  id="disposal-completion-reference" type="text" required
                  className="form-control"
                  value={finalizationForm.referenceNumber}
                  onChange={(event) => setFinalizationForm((current) => ({ ...current, referenceNumber: event.target.value }))}
                  placeholder="IIRUP, OR, or approval reference"
                />
                <p className="disposal-approval-help">Record the reference for the approved and completed disposal, so it can be traced from the archive.</p>
              </div>
              {finalizationForm.modeOfDisposal === 'Sale' && <div className="inspection-form-grid"><label>OR number<input className="form-control" maxLength={100} value={finalizationForm.orNumber} onChange={e => setFinalizationForm(f => ({ ...f, orNumber: e.target.value }))} /></label><label>Sale amount<input className="form-control" type="number" min="0" step="0.01" value={finalizationForm.saleAmount} onChange={e => setFinalizationForm(f => ({ ...f, saleAmount: e.target.value }))} /></label></div>}
              <div className="form-group" style={{ marginTop: '12px' }}>
                <label htmlFor="disposal-completion-remarks">Completion Remarks <span className="text-red">*</span></label>
                <textarea
                  id="disposal-completion-remarks" required
                  className="form-control"
                  rows="3"
                  value={finalizationForm.remarks}
                  onChange={(event) => setFinalizationForm((current) => ({ ...current, remarks: event.target.value }))}
                  placeholder="Describe what was completed, where, and the supporting evidence."
                ></textarea>
              </div>
              <label className="disposal-physical-confirmation"><input type="checkbox" checked={completionConfirmed} onChange={(event) => setCompletionConfirmed(event.target.checked)} /><span>I confirm the physical disposal has taken place. Recording completion will move this asset to the archive.</span></label>
            </div>
            <div className="modal-footer inventory-modal-actions">
              <button type="button" className="btn btn-gray" disabled={savingId !== ''} onClick={closeFinalizationModal}>Cancel</button>
              <button
                type="button"
                className="btn btn-green"
                onClick={submitFinalization}
                disabled={
                  savingId !== '' ||
                  !completionConfirmed ||
                  !disposalCompletionReadiness(records.find((item) => getRecordKey(item) === pendingFinalization.recordKey)).can_complete ||
                  !finalizationForm.dateDisposed ||
                  !finalizationForm.modeOfDisposal.trim() ||
                  !finalizationForm.referenceNumber.trim() ||
                  !finalizationForm.remarks.trim()
                }
              >
                {savingId !== '' ? 'Finalizing...' : 'Record Completed Disposal'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
  return detailOnly || listTask ? createPortal(content, document.body) : content;
};

export default DisposalVerification;
