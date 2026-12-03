import ReportWorkspaceDialog from './ReportWorkspaceDialog';
import SharedReportDocument from './SharedReportDocument';
import SharedReportAssets from './SharedReportAssets';
import SharedReportWorkflow from './SharedReportWorkflow';
import SharedReportExcludedOutcomes from './SharedReportExcludedOutcomes';
import SharedReportViewTabs from './SharedReportViewTabs';
import SharedReportHistory from './SharedReportHistory';
import SharedReportPrintPreview from './SharedReportPrintPreview';
import DisposalBatchFields from './DisposalBatchFields';
import ReportPreparation from './ReportPreparation';
import ReportCustodianReview from './ReportCustodianReview';
import AutomaticReportLists from './AutomaticReportLists';
import { preparationIssues } from './preparationValidation';
import { reportDate, reportMoney, summarizeSharedReport, reportGroupLabel, reportListPresentation } from './sharedReportPresentation';
import { refreshRetainedReportRows, reportActionBlockers, reportStatusLabels, reportTaskTarget } from './reportWorkflowPresentation';
import { automaticOfficerSuggestion, custodianReviewIssues, preserveReviewedAmounts, reportReviewPayload } from './reportReview';
import PaginatedTable from './PaginatedTable';
import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_BASE_URL } from './api';
import { printUnserviceableReport } from './unserviceableReport';
import './UnserviceableReports.css';

const url = `${LARAVEL_API_BASE_URL}/unserviceable-reports`;
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const blank = () => ({ form_type: 'ppe', as_at: today(), status: 'draft', fields: { entity: 'Bohol Island State University - Candijay Campus', fund_cluster: '', accountable_officer: '', designation: '', station: '' }, rows: [] });
const labels = { entity: 'Entity', fund_cluster: 'Fund cluster', accountable_officer: 'Accountable officer', designation: 'Designation', station: 'Station' };
const finalHeader = { entity: 'Entity', station: 'Station', designation: 'Accountable officer designation' };
const signatories = { approved_by: 'Authorized approving official', approver_designation: 'Official designation', inspector: 'Inspection officer', witness: 'Witness' };

export default function SharedUnserviceableReports({ role, unified = false, onNavigate, isActive = true, initialTarget }) {
  const clerk = role === 'Clerk Inventory';
  const inspector = role === 'Inspector';
  const custodian = role === 'Property Custodian';
  const [defaults, setDefaults] = useState({});
  const [funds, setFunds] = useState([]);
  const [preparedBy, setPreparedBy] = useState(null);
  const [officers, setOfficers] = useState([]);
  const [formType, setFormType] = useState(initialTarget?.formType || 'ppe');
  const [inventory, setInventory] = useState('');
  const [year, setYear] = useState('');
  const [sessions, setSessions] = useState([]);
  const [readOnly, setReadOnly] = useState(false);
  const [reportTab, setReportTab] = useState('overview');
  const [savedReport, setSavedReport] = useState('');
  const [creationStage, setCreationStage] = useState('candidate');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState([]);
  const [eligible, setEligible] = useState([]);
  const [automaticGroups, setAutomaticGroups] = useState([]);
  const [disposedEligible, setDisposedEligible] = useState([]);
  const [disposedGroups, setDisposedGroups] = useState([]);
  const [creation, setCreation] = useState(null);
  const [report, setReport] = useState(null);
  const [historical, setHistorical] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [inspectors, setInspectors] = useState([]);
  const [assignment, setAssignment] = useState({ inspector_id: '', scheduled_date: '', instructions: '', reuse_existing: false });
  const [batchConfirmed, setBatchConfirmed] = useState(false);
  const handledTarget = useRef(null);
  const load = useCallback(async () => {
    setLoading(true);
    const requests = { reports: axios.get(url, { withCredentials: true }) };
    if (custodian) requests.inspectors = axios.get(url, { withCredentials: true, params: { mode: 'inspectors' } });
    if (clerk || custodian) requests.eligible = axios.get(url, { withCredentials: true, params: { mode: 'eligible' } });
    if (custodian) requests.disposed = axios.get(url, { withCredentials: true, params: { mode: 'eligible', stage: 'disposed' } });
    if (unified && clerk) requests.sessions = axios.get(`${LARAVEL_API_BASE_URL}/inventory-sessions`, { withCredentials: true });
    const keys = Object.keys(requests);
    const results = await Promise.allSettled(Object.values(requests));
    const responses = Object.fromEntries(results.flatMap((result, index) => result.status === 'fulfilled' ? [[keys[index], result.value.data]] : []));
    if (responses.reports) { setReports(responses.reports.reports || []); setDefaults(responses.reports.defaults || {}); setFunds(responses.reports.funds || []); setPreparedBy(responses.reports.prepared_by || null); setOfficers(responses.reports.officers || []); }
    if (responses.inspectors) setInspectors(responses.inspectors.inspectors || []);
    if (responses.eligible) { setEligible(responses.eligible.rows || []); setAutomaticGroups(responses.eligible.automatic_groups || []); }
    if (responses.disposed) { setDisposedEligible(responses.disposed.rows || []); setDisposedGroups(responses.disposed.automatic_groups || []); }
    if (responses.sessions) setSessions(responses.sessions.sessions || []);
    setLoading(false);
    const failure = results.find(r => r.status === 'rejected');
    if (failure) throw failure.reason;
  }, [clerk, custodian, unified]);
  useEffect(() => { load().catch(err => setError(err.response?.data?.message || 'Unable to load reports.')); }, [load]);
  useEffect(() => {
    if (!inspector || !isActive || report || busy || loading) return undefined;
    const controller = new AbortController();
    const update = async () => {
      try {
        const { data } = await axios.get(url, { withCredentials: true, signal: controller.signal });
        if (!controller.signal.aborted) { setReports(data.reports || []); setError(''); }
      } catch (err) {
        if (!controller.signal.aborted) setError(err.response?.data?.message || 'Unable to load reports.');
      }
    };
    void update();
    const timer = window.setInterval(update, 20000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [inspector, isActive, report, busy, loading]);
  const open = useCallback(async (id, version, mode = 'edit') => {
    setBusy(true); setError('');
    try {
      const { data } = await axios.get(url, { withCredentials: true, params: { id, version } });
      if (custodian && !version) {
        try {
          const { data: options } = await axios.get(url, { withCredentials: true, params: { mode: 'inspectors', report_id: id } });
          setInspectors(options.inspectors || []);
        } catch (err) {
          setInspectors([]);
          setError(err.response?.data?.message || 'Report opened, but inspector options could not be loaded. Refresh progress to retry.');
        }
      }
      setCreation(null);
      setReport(data); setSavedReport(JSON.stringify(data)); setHistorical(Boolean(version) && data.workflow?.is_historical !== false); setReadOnly(mode !== 'edit'); setReportTab(mode === 'print' ? 'print' : mode === 'history' ? 'history' : 'overview'); setReason('');
      setBatchConfirmed(false);
      setAssignment({ inspector_id: '', scheduled_date: '', instructions: '', reuse_existing: false });
    } catch (err) { setError(err.response?.data?.message || 'Unable to open report.'); }
    finally { setBusy(false); }
  }, [custodian]);
  const targetId = Number(initialTarget?.reportId || initialTarget?.id || 0);
  const targetKey = targetId ? `${initialTarget?.key || ''}:${targetId}` : '';
  useEffect(() => {
    if (!isActive || loading || error || !targetId || handledTarget.current === targetKey) return;
    // A navigation target opens only after the accessible report list has loaded.
    if (reports.some(item => Number(item.id) === targetId)) {
      handledTarget.current = targetKey;
      void open(targetId, initialTarget?.version, initialTarget?.version ? 'history' : 'edit');
    } else {
      setError(`The selected report (${initialTarget?.reportNumber || targetId}) is unavailable. Refresh the report list or choose another report.`);
    }
  }, [isActive, loading, error, targetId, targetKey, reports, open, initialTarget?.reportNumber, initialTarget?.version]);
  const createTargetKey = (clerk || custodian) && initialTarget?.action === 'create' ? `create:${initialTarget.key || ''}` : '';
  useEffect(() => {
    if (!isActive || loading || busy || !createTargetKey || handledTarget.current === createTargetKey) return;
    handledTarget.current = createTargetKey;
    setReport(null);
    if (custodian && Array.isArray(initialTarget?.assetIds) && initialTarget.assetIds.length) {
      const ids = new Set(initialTarget.assetIds.map(Number));
      const chosen = eligible.filter(row => ids.has(Number(row.asset_id)));
      if (chosen.length !== ids.size) { setCreation(null); setError('Some selected assets are no longer eligible or already belong to a report. Refresh the list and continue their existing assessment.'); return; }
      const forms = new Set(chosen.map(row => row.form_type));
      const funds = new Set(chosen.map(row => row.fund_source));
      if (forms.size !== 1 || funds.size !== 1 || !['ppe', 'semi'].includes(chosen[0].form_type)) { setCreation(null); setError('Select assets with one form and fund per report. Record any missing acquisition costs before preparing the report.'); return; }
      const draft = { ...blank(), prepared_by: preparedBy, form_type: chosen[0].form_type,
        fields: { ...blank().fields, ...defaults, fund_cluster: chosen[0].fund_source, accountable_officer: '' },
        rows: chosen.map(row => ({ ...row })), batch: { name: `Unserviceable assets / ${today()}` } };
      setCreation(null); setCreationStage('candidate'); setReport(draft); setSavedReport(JSON.stringify(draft));
      setHistorical(false); setReadOnly(false); setReportTab('overview'); setBatchConfirmed(false); setError('');
      return;
    }
    setCreation({ initialFormType: '', initialInventory: String(initialTarget?.inventorySessionId || ''), initialYear: String(initialTarget?.inventoryYear || '') });
  }, [isActive, loading, busy, createTargetKey, initialTarget?.inventorySessionId, initialTarget?.inventoryYear, initialTarget?.assetIds, custodian, eligible, defaults, preparedBy]);
  const selectedInspectorId = inspectors.length === 1 ? String(inspectors[0].user_id) : inspectors.some(inspector => String(inspector.user_id) === String(assignment.inspector_id)) ? assignment.inspector_id : '';
  const selectedInspector = inspectors.find(inspector => String(inspector.user_id) === String(selectedInspectorId));
  const legacyAssessments = (report?.rows || []).filter(row => row.source_context === 'legacy_inspection');
  const reuseRequired = Boolean(selectedInspector?.reuse_only || legacyAssessments.length);
  const originalInspectorMismatch = legacyAssessments.some(row => Number(row.existing_inspector_id) > 0 && Number(row.existing_inspector_id) !== Number(selectedInspectorId));
  const invalidSchedule = Boolean(assignment.scheduled_date && assignment.scheduled_date < today());
  const act = async action => {
    if (busy || (['return', 'close', 'separate_outcomes'].includes(action) && !canLeave())) return;
    setBusy(true); setError('');
    try {
      const { data } = await axios.post(url, { id: report.id, version: report.version, action, ...(report.automatic_group ? { automatic_group: report.automatic_group.key } : {}), form_type: report.form_type, as_at: report.as_at, fields: Object.fromEntries(Object.keys(labels).map(k => [k, report.fields[k] || ''])), batch: { name: report.batch?.name || '', confirmed: batchConfirmed }, signatories: Object.fromEntries(Object.keys(signatories).map(k => [k, report.fields[k] || ''])), ...(action === 'finalize' ? { final_header: Object.fromEntries(Object.keys(finalHeader).map(k => [k, report.fields[k] || ''])) } : {}), items: ['save', 'submit', 'archive_completed'].includes(action) ? report.rows.map(row => ({ asset_id: row.asset_id, source_type: row.source_type, source_id: row.source_id, ...(action === 'archive_completed' ? { depreciation: row.depreciation, impairment: row.impairment } : {}) })) : undefined, ...(custodian && ['review', 'accept', 'finalize'].includes(action) ? reportReviewPayload(report) : {}), reason, ...assignment, ...(action === 'accept' ? { inspector_id: selectedInspectorId, scheduled_date: assignment.scheduled_date || null } : {}) }, { withCredentials: true });
      setHistorical(false);
      if (action === 'review') {
        // Batch names and signatories are saved when locking the report. Keep any
        // unfinished edits to them when saving only the review fields/amounts.
        const previouslySaved = JSON.parse(savedReport || '{}');
        const pendingFields = Object.fromEntries(Object.keys(signatories).filter(key => (report.fields[key] || '') !== (previouslySaved.fields?.[key] || '')).map(key => [key, report.fields[key]]));
        const preservePending = reviewed => ({ ...reviewed, fields: { ...reviewed.fields, ...pendingFields }, ...(report.batch?.name !== previouslySaved.batch?.name ? { batch: { ...reviewed.batch, name: report.batch?.name } } : {}) });
        setSavedReport(JSON.stringify(data));
        setReport(preservePending(data));
        try {
          const { data: reviewed } = await axios.get(url, { withCredentials: true, params: { id: data.id } });
          setSavedReport(JSON.stringify(reviewed));
          setReport(preservePending(reviewed));
        } catch { setError('Review saved. Refresh to load the latest report history.'); }
        await load();
      } else { setReport(data); await load(); await open(data.id); }
    } catch (err) { setError(err.response?.data?.message || 'Unable to save report.'); }
    finally { setBusy(false); }
  };
  const archival = !report?.id && report?.capture_stage === 'disposed';
  const editable = (clerk || (custodian && (!report?.id || report?.workflow?.can_edit_draft))) && !historical && !readOnly && ['draft', 'returned'].includes(report?.status);
  const issues = preparationIssues(report, funds, batchConfirmed, today());
  const draftBlocked = Boolean(issues.assets || issues.fund || issues.date || issues.amounts);
  const preparationFooter = editable && <div className="preparation-actions"><p>{busy ? 'Saving report...' : Object.keys(issues).length ? `${Object.keys(issues).length} ${Object.keys(issues).length === 1 ? 'step' : 'steps'} remaining. ${Object.values(issues)[0]}` : archival ? 'Ready to preserve the recorded completed disposal.' : 'Ready to submit for custodian review.'}</p>{archival ? <button type="button" className="btn btn-blue" disabled={busy || Object.keys(issues).length > 0} onClick={() => act('archive_completed')}>Record completed disposal report</button> : <><button type="button" className="btn btn-outline" disabled={busy || draftBlocked} onClick={() => act('save')}>Save draft</button><button type="button" className="btn btn-blue" disabled={busy || Object.keys(issues).length > 0} onClick={() => act('submit')}>Submit for review</button></>}</div>;
  const headerEditable = custodian && !historical && !readOnly && report?.status === 'inspected';
  const reviewEditable = custodian && !historical && !readOnly && ['submitted', 'inspected'].includes(report?.status);
  const minimalReview = custodian && Boolean(report?.id) && !editable;
  const canReturnForCorrection = custodian && !historical && !readOnly && Boolean(report?.workflow?.can_return_for_correction);
  const reviewIssues = report ? Object.values(custodianReviewIssues(report)) : [];
  const assignmentDirty = custodian && !historical && !readOnly && report?.status === 'submitted'
    && Boolean(assignment.inspector_id || assignment.scheduled_date || assignment.instructions.trim() || assignment.reuse_existing);
  const dirty = ((editable || reviewEditable) && JSON.stringify(report) !== savedReport) || assignmentDirty;
  const viewReport = dirty && savedReport ? JSON.parse(savedReport) : report;
  const canLeave = () => !dirty || window.confirm('Discard unsaved changes to this report?');
  const actionBlockers = reportActionBlockers(report, { confirmed: batchConfirmed, historical });
  const assignmentProblems = [...reviewIssues,
    ...(!selectedInspectorId ? ['Select an inspector.'] : []),
    ...(reuseRequired && !assignment.reuse_existing ? ['Confirm reuse of the completed inspection.'] : []),
    ...(originalInspectorMismatch ? ['Select the original inspector for the completed assessment.'] : []),
    ...(invalidSchedule ? ['Choose a valid inspection schedule.'] : []),
    ...(!assignment.instructions.trim() ? ['Enter inspection instructions.'] : []),
  ];
  const assignmentLabel = legacyAssessments.length === report?.rows.length ? 'Confirm Inspection Review' : 'Assign Inspection';
  const navigateToTask = (page, tab) => {
    if (busy || !onNavigate || !canLeave()) return;
    const target = reportTaskTarget(report, tab);
    setReport(null); setError('');
    onNavigate(page, target);
  };
  const refreshProgress = () => {
    if (!busy && canLeave()) void open(report.id, undefined, readOnly ? 'view' : 'edit');
  };
  const closeReport = () => {
    if (busy || !canLeave()) return;
    setReport(null); setCreation(null); setError('');
  };
  const startCreate = () => {
    if (busy || loading || !canLeave()) return;
    setReport(null); setError('');
    setCreationStage('candidate');
    setCreation({ initialFormType: formType, initialInventory: '', initialYear: '' });
    load().catch(err => setError(err.response?.data?.message || 'Unable to load report batches.'));
  };
  const chooseAnotherBatch = () => {
    if (busy || !canLeave()) return;
    setReport(null); setError('');
    setCreation({ initialFormType: report.form_type, initialInventory: '', initialYear: '' });
    load().catch(err => setError(err.response?.data?.message || 'Unable to load report batches.'));
  };
  const prepare = group => {
    const draft = { ...blank(), form_type: group.form_type, prepared_by: preparedBy, fields: { ...blank().fields, ...defaults, fund_cluster: group.fund_source, accountable_officer: automaticOfficerSuggestion(group) }, automatic_group: { ...group, rows: undefined }, rows: group.rows.map(row => ({ ...row })), ...(creationStage === 'disposed' ? { capture_stage: 'disposed', stage: 'disposed' } : {}), batch: { name: `${reportGroupLabel(group)} / ${group.fund_source} / ${group.form_type.toUpperCase()} / Batch ${group.part}`.slice(0, 160) } };
    setCreation(null); setFormType(group.form_type); setYear(''); setInventory(''); setStatusFilter(''); setSearch('');
    setReport(draft); setSavedReport(JSON.stringify(draft)); setHistorical(false); setReadOnly(false); setReportTab('overview'); setError('');
    setBatchConfirmed(false);
  };
  const refreshAutomaticList = async () => {
    setBusy(true); setError('');
    try {
      const { data } = await axios.get(url, { withCredentials: true, params: { mode: 'eligible', ...(archival ? { stage: 'disposed' } : {}), ...(report.id ? { report_id: report.id } : {}) } });
      if (report.outcome_separation) {
        const refreshed = refreshRetainedReportRows(report.rows, data.rows || []);
        if (refreshed.missing.length) throw new Error(`These retained assets are no longer eligible: ${refreshed.missing.map(row => row.property_number || `Asset #${row.asset_id}`).join(', ')}. Ask the custodian to review the changed observations before continuing. The separated asset list has been preserved.`);
        setBatchConfirmed(false);
        setReport(current => ({ ...current, rows: refreshed.rows.map(row => preserveReviewedAmounts(current.rows.find(previous => Number(previous.asset_id) === Number(row.asset_id)), row)) }));
        return;
      }
      const group = (data.automatic_groups || []).find(group => group.key === report.automatic_group.key);
      if (!group) throw new Error('This list is no longer eligible or its grouping changed. Review the inventory records before continuing.');
      setBatchConfirmed(false);
      setReport(current => ({ ...current, automatic_group: { ...group, rows: undefined }, rows: group.rows.map(row => preserveReviewedAmounts(current.rows.find(item => Number(item.asset_id) === Number(row.asset_id)), row)) }));
    } catch (err) { setError(err.response?.data?.message || err.message || 'Unable to refresh the list.'); }
    finally { setBusy(false); }
  };
  const openVersion = (version) => { if (!busy && canLeave()) open(report.id, version, 'history'); };
  const field = (key, value) => { setBatchConfirmed(false); setReport(r => ({ ...r, fields: { ...r.fields, [key]: value } })); };
  const item = (id, key, value) => { setBatchConfirmed(false); setReport(r => ({ ...r, rows: r.rows.map(row => row.asset_id === id ? { ...row, [key]: value } : row) })); };
  const statusLabels = reportStatusLabels;
  const typedReports = reports.filter(r => r.form_type === formType);
  const inventories = [...new Map(typedReports.flatMap(r => r.inventory_sessions || []).map(s => [String(s.id), s.name || `Inventory #${s.id}`])).entries()];
  const inventoryLabel = r => (r.inventory_sessions || []).map(s => s.name || `Inventory #${s.id}`).join(', ') || (r.source_label || (r.has_return_items ? 'Return / maintenance inspection' : 'Not recorded'));
  const reportYears = r => [...new Set((r.inventory_sessions || []).map(item => item.inventory_year || sessions.find(session => String(session.inventory_count_session_id) === String(item.id))?.inventory_year).filter(Boolean).map(String))];
  const years = [...new Set(typedReports.flatMap(reportYears))].sort((a, b) => Number(b) - Number(a));
  const visibleReports = typedReports.filter(r => (!unified || !year || reportYears(r).includes(year)) && (!statusFilter || r.status === statusFilter) && (!inventory || (r.inventory_sessions || []).some(s => String(s.id) === inventory)) && [r.report_number, r.batch_name, r.accountable_officer, inventoryLabel(r), reportListPresentation(r, funds).details].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const printTools = report?.id && (custodian || unified || clerk) && <>
    {editable && <button type="button" className="btn btn-outline" disabled={busy || dirty} onClick={() => open(report.id, undefined, 'view')}>View saved report</button>}
    <button type="button" className="btn btn-blue" disabled={busy || dirty} onClick={() => { try { printUnserviceableReport(viewReport); } catch (err) { setError(err.message); } }}>Print / Save PDF</button>
  </>;
  const reportSummary = summarizeSharedReport(viewReport?.rows || []);
  const reviewFooter = minimalReview && <div className="report-review-footer">
    <small role="status">{busy ? 'Saving...' : reportTab === 'overview' && reviewEditable ? report.status === 'submitted' ? assignmentProblems[0] || 'Ready to accept this inspection review.' : actionBlockers.finalize[0] || reviewIssues[0] || 'Ready to lock the reviewed report.' : historical ? 'Historical version · Read-only' : ''}</small>
    <div>
      <button type="button" className="btn btn-gray" disabled={busy} onClick={closeReport}>Close</button>
      {reportTab === 'overview' && reviewEditable && <button type="button" className="btn btn-outline" disabled={busy || reviewIssues.length > 0} onClick={() => act('review')}>Save Review</button>}
      {reportTab === 'overview' && reviewEditable && report.status === 'submitted' && <button type="button" className="btn btn-blue" disabled={busy || assignmentProblems.length > 0} onClick={() => act('accept')}>{assignmentLabel}</button>}
      {reportTab === 'overview' && headerEditable && <button type="button" className="btn btn-blue" disabled={busy || reviewIssues.length > 0 || actionBlockers.finalize.length > 0} onClick={() => act('finalize')}>Lock Reviewed Report</button>}
      {reportTab === 'overview' && custodian && !historical && !readOnly && report.status === 'finalized' && <button type="button" className="btn btn-blue" disabled={busy || actionBlockers.complete.length > 0} onClick={() => act('complete')}>Create Completed Report</button>}
    </div>
  </div>;
  const inspectorSchedule = <label>Inspection schedule (optional)<input type="date" min={today()} value={assignment.scheduled_date} onChange={e => setAssignment(a => ({ ...a, scheduled_date: e.target.value }))} /><small>Leave blank if no schedule has been arranged.</small>{invalidSchedule && <small role="alert">Choose today or a future date, or leave the schedule blank.</small>}</label>;
  const reuseControl = <label className="report-reuse-check"><input type="checkbox" aria-required={reuseRequired} checked={assignment.reuse_existing} onChange={e => setAssignment(a => ({ ...a, reuse_existing: e.target.checked }))} /> Reuse an existing inspection only when it matches the same source item and selected inspector.</label>;
  return <section className="unserviceable-reports shared-report-workspace panel" aria-label="Unserviceable property report">
    {(!report || unified) && <><h3>{clerk ? (unified ? 'Unserviceable Property Reports' : 'Unserviceable Property - Inventory Section') : inspector ? 'Unserviceable Property - Inspection and Disposal Section' : 'Unserviceable Property Reports'}</h3>
    <p>{clerk ? (unified ? 'Prepare, track, view, and print your reports in one place.' : 'Prepare inventory details and track submitted reports.') : inspector ? 'Complete assigned inspections in My Inspections. Verified findings automatically fill these reports.' : 'Review submitted reports and open the complete inventory and inspection form.'}</p></>}
    {inspector && onNavigate && <button type="button" className="btn-mini" onClick={() => onNavigate('inspectorAssigned', { status: 'active' })}>Open My Inspections</button>}
    {error && !creation && (!report || (!unified && !clerk)) && <p role="alert" className="disposal-error">{error}{!report && <button type="button" className="btn btn-gray" disabled={busy || loading} onClick={() => { setError(''); load().catch(err => setError(err.response?.data?.message || 'Unable to load reports.')); }}>Retry</button>}</p>}
    {(!report || unified) && <>
      {!unified && <nav className="unserviceable-tabs" aria-label="Submitted report forms">{[['ppe', 'Appendix 74 - PPE'], ['semi', 'Annex A.10 - Semi-expendable']].map(([key, label]) => <button type="button" key={key} className={formType === key ? 'active' : ''} aria-current={formType === key ? 'page' : undefined} onClick={() => { setFormType(key); setInventory(''); }}>{label}</button>)}</nav>}
      <div className="shared-report-toolbar">
        {unified && <label>Report type<select value={formType} onChange={e => { setFormType(e.target.value); setYear(''); }}><option value="ppe">Appendix 74 - PPE</option><option value="semi">Annex A.10 - Semi-expendable</option></select></label>}
        {unified && <label>Inventory year<select value={year} onChange={e => setYear(e.target.value)}><option value="">All years</option>{years.map(value => <option key={value} value={value}>{value}</option>)}</select></label>}
        <label className="shared-report-search">Search reports<input type="search" placeholder="Inventory, report number, officer, or fund" value={search} onChange={e => setSearch(e.target.value)} /></label>
        {!unified && <label>Inventory session<select value={inventory} onChange={e => setInventory(e.target.value)}><option value="">All inventories</option>{inventories.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>}
        <label>Status<select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">All statuses</option>{Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        {!inspector && <button className="btn btn-gray" disabled={busy || loading} onClick={() => { setError(''); load().catch(err => setError(err.response?.data?.message || 'Unable to refresh.')); }}><i className="fas fa-sync-alt" aria-hidden="true" /> Refresh</button>}
        {(clerk || custodian) && <button type="button" className="btn btn-blue" disabled={busy || loading} onClick={startCreate}>Create report</button>}
      </div>
      <div className="shared-report-table" aria-busy={loading || busy}>
        <PaginatedTable className="custom-table" loading={loading || busy} hidePaginationWhenEmpty>
          <thead><tr><th>{unified ? 'Year / Source activity' : 'Source activity'}</th><th>Report number</th><th>Accountable officer</th><th>As at</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{visibleReports.map(r => {
            const summary = reportListPresentation(r, funds);
            return <tr key={r.id}><td>{unified ? reportYears(r).join(', ') || inventoryLabel(r) : inventoryLabel(r)}</td><td><strong>{r.report_number}</strong><div className="shared-report-list-summary">{summary.batchTitle && <small>{summary.batchTitle}</small>}<small>{summary.details}</small></div></td><td>{r.accountable_officer || 'Not recorded'}</td><td>{r.as_at || 'Not recorded'}</td><td><span className={`shared-report-status status-${r.status}`}>{statusLabels[r.status] || r.status}</span></td><td>{unified ? <div className="shared-report-row-actions">
              <button type="button" className="btn btn-outline" disabled={busy || loading} onClick={() => open(r.id, undefined, clerk && !['draft', 'returned'].includes(r.status) ? 'view' : 'edit')}>{['draft', 'returned'].includes(r.status) && (clerk || r.can_edit_draft) ? 'Continue Editing' : custodian && ['submitted', 'inspection', 'inspected', 'finalized'].includes(r.status) ? 'Review' : 'View'}</button>
              <button type="button" className="btn btn-outline" disabled={busy || loading} onClick={() => open(r.id, undefined, 'print')}>Print / PDF</button>
              <button type="button" className="btn btn-outline" disabled={busy || loading} onClick={() => open(r.id, undefined, 'history')}>Version History</button>
            </div> : <button className="disposal-action" disabled={busy || loading} onClick={() => open(r.id)}>Open report <i className="fas fa-arrow-right" aria-hidden="true" /></button>}</td></tr>;
          })}
            {!visibleReports.length && <tr><td colSpan="6"><div className="shared-report-empty"><i className="far fa-file-alt" aria-hidden="true" /><strong>{loading ? 'Loading reports...' : error ? 'Reports unavailable' : 'No Record'}</strong><span>{!loading && !error && (reports.length ? 'Try another report type, inventory, report number, officer, or status.' : clerk ? 'Choose Create report to select an inventory batch and review its reported Poor / Unserviceable assets.' : inspector ? 'Reports appear here after the Property Custodian accepts them and assigns their inspections to you. Reports pending custodian review are not yet available.' : 'Create a report from return or earlier inspection records, or review reports submitted by the inventory clerk.')}</span></div></td></tr>}
          </tbody>
        </PaginatedTable>
      </div>
    </>}
    {(creation || report) && <ReportWorkspaceDialog enabled={unified || clerk || custodian} title={creation || !report?.id ? 'Create report' : report.report_number} busy={busy || (Boolean(creation) && loading)} onClose={closeReport} footer={!creation && (preparationFooter || reviewFooter)} contentKey={creation ? 'choose-batch' : editable ? 'prepare-report' : undefined} headerActions={!creation && (unified || clerk || custodian) ? printTools : undefined} className={minimalReview && !creation ? 'report-workspace-minimal' : ''} status={minimalReview && !creation ? <span className={`shared-report-status status-${report.status}`}>{statusLabels[report.status] || report.status}</span> : undefined}>
      {(unified || clerk || custodian) && error && <p role="alert" className="disposal-error">{error}{creation && <button type="button" className="btn btn-gray" disabled={busy || loading} onClick={() => { setError(''); load().catch(err => setError(err.response?.data?.message || 'Unable to load report batches.')); }}>Retry</button>}</p>}
      {creation ? !error && <>{custodian && <nav className="unserviceable-tabs" aria-label="Report preparation stage">{[['candidate', 'For assessment'], ['disposed', 'Completed disposal']].map(([stage, label]) => <button type="button" key={stage} className={creationStage === stage ? 'active' : ''} aria-current={creationStage === stage ? 'page' : undefined} onClick={() => setCreationStage(stage)}>{label}</button>)}</nav>}<AutomaticReportLists groups={creationStage === 'disposed' ? disposedGroups : automaticGroups} funds={funds} sessions={sessions} busy={busy || loading} onReview={prepare} completedDisposal={creationStage === 'disposed'} custodian={custodian} {...creation} /></> : report && <>
      {!unified && !clerk && !minimalReview && <button className="btn btn-gray" disabled={busy} onClick={closeReport}><i className="fas fa-arrow-left" aria-hidden="true" /> Back to reports</button>}
      <header className="report-detail-heading report-view-heading"><div>{!unified && !clerk && !minimalReview && <h4>{report.report_number || 'New draft'}</h4>}{minimalReview ? <div className="report-inline-summary"><span>{reportSummary.assets} {reportSummary.assets === 1 ? 'asset' : 'assets'}</span><span>{reportMoney(reportSummary.acquisition)}</span><span>{funds.find(fund => fund.fund_code === report.fields.fund_cluster)?.fund_name || report.fields.fund_cluster || 'Fund not recorded'}</span><span>{reportDate(report.as_at)}</span>{report.version && <span>Version {report.version}</span>}{historical && <strong>Historical version · Read-only</strong>}</div> : <div className="report-detail-meta"><span className={`shared-report-status status-${report.status}`}>{statusLabels[report.status] || report.status}</span><span>As at {reportDate(report.as_at)}</span><span>Accountable officer: {viewReport.fields.accountable_officer || 'Not recorded'}</span>{report.version && <span>Version {report.version}</span>}{historical && <strong>Historical version · Read-only</strong>}</div>}</div>
        {!unified && !clerk && !minimalReview && <div className="report-detail-tools">{printTools}</div>}
        {!historical && readOnly && (clerk || (custodian && report.workflow?.can_edit_draft)) && ['draft', 'returned'].includes(report.status) && <button type="button" className="btn btn-outline report-view-edit-link" disabled={busy} onClick={() => open(report.id)}>Continue editing</button>}
        {!historical && readOnly && custodian && ['submitted', 'inspection', 'inspected', 'finalized'].includes(report.status) && <button type="button" className="btn btn-outline report-view-edit-link" disabled={busy} onClick={() => open(report.id)}>Continue review</button>}
      </header>
      {dirty && <p className="report-view-unsaved" role="status">{editable ? 'Save your draft before viewing or printing its saved version.' : minimalReview ? 'Unsaved changes. Save the review or complete the current action. History and asset details show the saved version.' : 'Unsaved review or inspection assignment details. Complete the action on Overview; Assets and History show the saved version.'}</p>}
      {editable && !report.id && <button type="button" className="btn btn-outline" disabled={busy} onClick={chooseAnotherBatch}>Choose another batch</button>}
      {editable && report.return_reason && <p>Correction requested: {report.return_reason}</p>}
      {editable ? <><ReportPreparation report={report} setReport={setReport} eligible={archival ? disposedEligible : eligible} funds={funds} officers={officers} busy={busy} preparedBy={preparedBy} confirmed={batchConfirmed} setConfirmed={setBatchConfirmed} issues={issues} today={today()} onRefresh={refreshAutomaticList} completedDisposal={archival} />{archival && <ReportCustodianReview report={report} officers={officers} busy={busy} issues={reviewIssues} onFieldChange={field} onAmountChange={item} />}</> : <SharedReportViewTabs value={minimalReview && reportTab === 'print' ? 'overview' : reportTab} onChange={setReportTab} busy={busy} printBlocked={dirty} tabs={minimalReview ? [['overview', 'Review'], ['history', 'History']] : undefined}>
      {reportTab === 'overview' && <>
      <SharedReportWorkflow report={viewReport} historical={historical} busy={busy} role={role} onRefresh={refreshProgress} onInspect={onNavigate ? () => navigateToTask('inspectorAssigned') : undefined} onDisposal={onNavigate ? () => navigateToTask('disposalVerification', 'assets') : undefined} minimal={minimalReview} />
      {report.return_reason && <p>Correction requested: {report.return_reason}</p>}{report.closure_reason && <p>Closed without disposal: {report.closure_reason}</p>}
      {!minimalReview && <SharedReportDocument report={viewReport} showDisposal={!clerk} view="overview" />}
      {reviewEditable && <ReportCustodianReview report={report} savedReport={viewReport} compact={minimalReview} officers={officers} busy={busy} issues={reviewIssues} onFieldChange={field} onAmountChange={item} onSave={() => act('review')} />}
      {minimalReview && !reviewEditable && <SharedReportAssets key={`${report.id}:${report.version}`} report={viewReport} showDisposal />}
      {headerEditable && report.batch && <DisposalBatchFields name={report.batch.name} onNameChange={name => { setBatchConfirmed(false); setReport(current => ({ ...current, batch: { ...current.batch, name } })); }} confirmed={batchConfirmed} onConfirm={setBatchConfirmed} disabled={busy} />}
      {headerEditable && <fieldset disabled={busy}><legend>Final report signatories</legend><div className="unserviceable-fields">{Object.entries(signatories).map(([key, label]) => <label key={key}>{label}<input maxLength={255} value={report.fields[key] || ''} onChange={e => field(key, e.target.value)} /></label>)}</div><p>Signatories and the confirmed batch are saved when you lock the reviewed report.</p></fieldset>}
      {custodian && !historical && !readOnly && report.status === 'submitted' && <fieldset className={minimalReview ? 'report-assignment-minimal' : ''} disabled={busy}><legend>{minimalReview ? 'Inspection assignment' : 'Review and assign inspection'}</legend>{!minimalReview && <p>Review the inspector and enter instructions. Add an inspection schedule only if one has been arranged, then accept to assign the inspection. Your officer confirmation and Accounting amounts are saved with acceptance.</p>}<div className="unserviceable-fields">
        <label>Inspector{inspectors.length === 1 ? <input readOnly value={`${inspectors[0].first_name} ${inspectors[0].last_name}`} /> : <select value={selectedInspectorId} onChange={e => setAssignment(a => ({ ...a, inspector_id: e.target.value, reuse_existing: false }))}><option value="">Select an inspector</option>{inspectors.map(i => <option key={i.user_id} value={i.user_id}>{i.first_name} {i.last_name}{i.reuse_only ? ' (inactive; completed assessment only)' : ''}</option>)}</select>}{inspectors.length === 1 && <small>{inspectors[0].reuse_only ? 'Automatically selected: the original inspector of this completed assessment.' : 'Automatically selected: your only active Inspector.'}</small>}{!inspectors.length && <small role="alert">No active Inspector is available. Activate an Inspector account before assigning.</small>}</label>
        {!minimalReview && inspectorSchedule}
        <label>Inspection instructions (required)<textarea required aria-required="true" rows={2} maxLength={2000} value={assignment.instructions} onChange={e => setAssignment(a => ({ ...a, instructions: e.target.value }))} /></label>
      </div>{minimalReview && <details className="report-assignment-options" open={invalidSchedule || undefined}><summary>Additional options</summary><div className="unserviceable-fields">{inspectorSchedule}</div>{!reuseRequired && reuseControl}</details>}{(!minimalReview || reuseRequired) && reuseControl}{selectedInspector?.reuse_only ? <p className="report-assignment-help">This Inspector account is inactive. Confirm reuse of the original completed assessment. New inspection assignments require an active Inspector.</p> : legacyAssessments.length > 0 && <p className="report-assignment-help">Select the original inspector and confirm reuse of the completed assessments.</p>}{originalInspectorMismatch && <p role="alert" className="report-assignment-help">The selected inspector does not match the original completed assessment.</p>}{!minimalReview && <><p>Acceptance preserves current completed inspections and assigns only items still needing inspection. It does not approve disposal.</p><button disabled={busy || assignmentProblems.length > 0} onClick={() => act('accept')}>Accept / Assign Remaining Inspections</button></>}</fieldset>}
      {inspector && report.status === 'inspection' && <p>Complete each assigned physical inspection in My Inspections. Findings, assessed condition, and appraisal are saved to this report automatically.</p>}
      {!historical && !readOnly && <div className={minimalReview ? 'report-secondary-actions' : 'unserviceable-actions'}>

        {minimalReview && (canReturnForCorrection || report.status === 'inspected') && <details className="report-supporting-details"><summary>Return or close report</summary><label className="report-correction-reason">Reason<input aria-label="Reason for correction or closure" placeholder="Reason for correction or closure" value={reason} onChange={e => setReason(e.target.value)} /></label><div className="unserviceable-actions">{canReturnForCorrection && <button type="button" className="btn btn-outline" disabled={busy || !reason.trim()} onClick={() => act('return')}>{report.status === 'finalized' ? 'Return for correction' : 'Return to preparer'}</button>}{report.status === 'inspected' && <button type="button" className="btn btn-outline" disabled={busy || !reason.trim() || !report.rows.length || report.rows.some(row => ![1, 2, 3, 4].includes(Number(row.inspector_condition_id)))} onClick={() => act('close')}>Close - No disposal needed</button>}</div><small>Returning preserves earlier versions. Close without disposal only when every asset is serviceable or needs repair.</small></details>}
        {!minimalReview && canReturnForCorrection && <><input aria-label="Reason for correction or closure" placeholder="Reason for correction or closure" value={reason} onChange={e => setReason(e.target.value)} /><button disabled={busy || !reason.trim()} onClick={() => act('return')}>{report.status === 'finalized' ? 'Return for correction' : 'Return to preparer'}</button>{report.status === 'finalized' && <p>Returning preserves the locked version. Complete the corrections and lock the reviewed report again before using it to support disposal approval.</p>}</>}
        {custodian && report.status === 'inspected' && <>
          {report.workflow?.can_separate && <div className="report-outcome-separation"><strong>Mixed inspection outcomes</strong><p>Keep {report.workflow.unserviceable} confirmed unserviceable assets in this report. Move {report.workflow.repairable} repairable and {report.workflow.serviceable} serviceable assets to the recorded other outcomes. Saved findings and earlier versions remain available.</p><button type="button" className="btn btn-blue" disabled={busy || dirty} onClick={() => act('separate_outcomes')}>Separate inspection outcomes</button>{dirty && <p>Separate outcomes before editing the final report header, or refresh to discard those edits.</p>}</div>}
          {!minimalReview && <><button type="button" disabled={busy || readOnly || reviewIssues.length > 0 || actionBlockers.finalize.length > 0} onClick={() => act('finalize')}>Confirm and lock reviewed report</button><button type="button" disabled={busy || !reason.trim() || !report.rows.length || report.rows.some(row => ![1, 2, 3, 4].includes(Number(row.inspector_condition_id)))} onClick={() => act('close')}>Close - No disposal needed</button></>}
          {actionBlockers.finalize.length > 0 && <div className="report-action-blockers" role="status"><strong>Before locking the report:</strong><ul>{actionBlockers.finalize.map(message => <li key={message}>{message}</li>)}</ul></div>}
          {!minimalReview && <p>Only inspector-confirmed unserviceable assets continue to disposal. When every item is serviceable or needs repair, enter a reason and close the report without disposal. Return to the preparer when the report details need correction.</p>}
        </>}
        {custodian && report.status === 'finalized' && <>{!minimalReview && <button type="button" disabled={busy || actionBlockers.complete.length > 0} onClick={() => act('complete')}>Create completed disposal report</button>}{actionBlockers.complete.length > 0 && <div className="report-action-blockers" role="status"><strong>Before completing the report:</strong><ul>{actionBlockers.complete.map(message => <li key={message}>{message}</li>)}</ul></div>}</>}
      </div>}
      {minimalReview && <><SharedReportDocument report={reviewEditable ? report : viewReport} compact editing={reviewEditable} busy={busy} onFieldChange={field} /><SharedReportExcludedOutcomes report={viewReport} /></>}
      {custodian && !minimalReview && <p className="report-snapshot-note"><strong>Report status and disposal status are tracked separately.</strong> Finalizing a report preserves its contents. Disposal details reflect the records saved in this version; manage disposal decisions and actual disposal in Asset Actions.</p>}
      </>}
      {reportTab === 'assets' && <><SharedReportDocument key={`${report.id}:${report.version}`} report={viewReport} showDisposal={!clerk} view="assets" /><SharedReportExcludedOutcomes report={viewReport} /></>}
      {reportTab === 'history' && <SharedReportHistory report={viewReport} historical={historical} busy={busy} onOpenVersion={openVersion} />}
      {reportTab === 'print' && !dirty && <>{minimalReview && <button type="button" className="btn btn-outline report-back-to-review" onClick={() => setReportTab('overview')}>Back to Review</button>}<SharedReportPrintPreview key={`${report.id}:${report.version}`} report={viewReport} historical={historical} /></>}
      </SharedReportViewTabs>}
      </>}
    </ReportWorkspaceDialog>}
  </section>;
}
