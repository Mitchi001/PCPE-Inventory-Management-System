import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import PageTitleCard from './PageTitleCard';
import DisposalVerification from './DisposalVerification';
import UnserviceableDialog from './UnserviceableDialog';
import AssetPhoto from './AssetPhoto';
import TablePagination from './TablePagination';
import { LARAVEL_API_URLS, invalidateApiCache } from './api';
import { inspectionType } from './inspectorPresentation';
import { transferPhotoUrl as assetPhotoUrl } from './assetTransfer';
import './UnserviceableAssetList.css';

const states = { reported: 'Awaiting Inspection', inspection: 'Under Inspection', decision: 'For Custodian Decision', approved: 'Approved for Disposal', disposed: 'Disposed', closed: 'Closed' };
const date = value => value && !Number.isNaN(new Date(value).getTime()) ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not recorded';
const sourceLabel = record => ({ clerk_flag: 'Clerk flag', inventory_physical_verification: 'Inventory finding', inventory_count: 'Inventory finding', end_user_request: 'End-user report', disposal_case: 'Inspection outcome' })[record.source_type] || 'Inventory finding';
const reportEligible = record => !!record.disposal_case_id && ['decision', 'approved'].includes(record.status) && !record.report_id;
const fundLabel = (code, name) => !code ? 'Not recorded' : name?.trim() && name.trim() !== code ? name.trim() + ' (' + code + ')' : code;
const nextStep = record => record.blocking_inspection || (record.status === 'reported' ? record.report_id ? 'The linked report is awaiting an inspector assignment.' : 'An inspector can start the physical assessment directly.' : record.status === 'inspection' ? record.inspector_name ? 'Inspector: ' + record.inspector_name : 'The inspector is assessing the asset.' : record.status === 'decision' ? 'Property Custodian to review the disposal recommendation.' : record.status === 'approved' ? 'Property Custodian to complete the disposal requirements.' : record.outcome || 'Completed record; retained for reference.');
const emptyData = { records: [], counts: {}, tabs: {}, offices: [], funds: [], total: 0, page: 1, schema_ready: true };

function InspectionFindings({ records }) {
  return records.map(record => <article className="ua-history-entry" key={record.inspection_id}>
    <strong>{inspectionType(record)} · {date(record.inspection_date)}</strong>
    <small>Record #{record.inspection_id}{record.inspection_assignment_id ? ' · Assignment #' + record.inspection_assignment_id : ''}{record.observed_condition_label ? ' · ' + record.observed_condition_label : ''}</small>
    <p className="ua-prose">{record.findings || 'No findings recorded.'}</p>
    {record.unserviceable_reason && <p className="ua-prose">{record.unserviceable_reason}</p>}
  </article>);
}

export default function UnserviceableProperty({ userInfo, isActive = true, onNavigate, navigationTarget }) {
  const inspector = userInfo?.user_type === 'Inspector';
  const custodian = userInfo?.user_type === 'Property Custodian';
  const legacyView = navigationTarget?.tab === 'summary' || (navigationTarget?.tab === 'assets' && navigationTarget.recordKeys?.length > 1) || (inspector && navigationTarget?.tab === 'reports');
  const [data, setData] = useState(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [view, setView] = useState('active');
  const [status, setStatus] = useState('all');
  const [office, setOffice] = useState('');
  const [fund, setFund] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState([]);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeReason, setCloseReason] = useState('');
  const [disposalTask, setDisposalTask] = useState(null);
  const sequence = useRef(0);
  const detailSequence = useRef(0);
  const submitting = useRef(false);
  const load = useCallback(async signal => {
    const current = ++sequence.current;
    setLoading(true); setError('');
    try {
      const { data: result } = await axios.get(LARAVEL_API_URLS.unserviceableAssets, { withCredentials: true, signal, params: { view, status, office_id: office, fund_source: fund, search, page, per_page: pageSize } });
      if (current === sequence.current) {
        const records = Array.isArray(result.records) ? result.records : [];
        setData({ ...emptyData, ...result, records, offices: Array.isArray(result.offices) ? result.offices : [], funds: Array.isArray(result.funds) ? result.funds : [], tabs: result.tabs || {} });
        setSelectedIds(ids => ids.filter(id => !records.some(record => record.asset_id === id && !reportEligible(record))));
      }
    } catch (failure) { if (!signal?.aborted && current === sequence.current) setError(failure.response?.data?.message || 'Unable to load flagged assets. Please try again.'); }
    finally { if (current === sequence.current && !signal?.aborted) setLoading(false); }
  }, [view, status, office, fund, search, page, pageSize]);
  useEffect(() => {
    if (!isActive || legacyView) return;
    const controller = new AbortController();
    const timer = setTimeout(() => load(controller.signal), 200);
    return () => { clearTimeout(timer); controller.abort(); sequence.current += 1; };
  }, [load, isActive, legacyView]);
  useEffect(() => {
    if (!navigationTarget) return;
    if (!inspector && (navigationTarget.reportId || navigationTarget.tab === 'reports')) {
      onNavigate?.('reports', { report: navigationTarget.reportId ? { reportId: navigationTarget.reportId } : {} });
      return;
    }
    if (navigationTarget.recordKey) setDisposalTask(navigationTarget.recordKey);
    else if (navigationTarget.tab === 'assets' && navigationTarget.recordKeys?.length === 1) setDisposalTask(navigationTarget.recordKeys[0]);
    else setDisposalTask(null);
  }, [navigationTarget, inspector]);
  useEffect(() => {
    if (!isActive || legacyView || disposalTask || detail) return;
    const timer = setInterval(() => load(), 30000);
    return () => clearInterval(timer);
  }, [isActive, legacyView, disposalTask, detail, load]);

  const open = async record => {
    const current = ++detailSequence.current;
    setDetail({ record, history: [], current_assessment: null, previous_inspections: [], inventory_findings: [] });
    setClosing(false); setCloseReason(''); setDetailError(''); setActionError(''); setDetailLoading(true);
    try {
      const { data: result } = await axios.get(LARAVEL_API_URLS.unserviceableAssets, { withCredentials: true, params: { asset_id: record.asset_id } });
      if (current === detailSequence.current) setDetail(result);
    } catch (failure) { if (current === detailSequence.current) setDetailError(failure.response?.data?.message || 'Unable to load the asset history. Please retry.'); }
    finally { if (current === detailSequence.current) setDetailLoading(false); }
  };
  const closeDetail = () => { if (!submitting.current) { detailSequence.current += 1; setDetail(null); } };
  const inspect = record => { closeDetail(); onNavigate?.('inspectorAssigned', { assignmentId: record.inspection_assignment_id, returnTo: 'disposalVerification' }); };
  const start = async record => {
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setActionError(''); setError('');
    try {
      const { data: result } = await axios.post(LARAVEL_API_URLS.unserviceableAssets, { action: 'start', asset_id: record.asset_id, ...(record.flag_id ? { flag_id: record.flag_id } : { source_type: record.source_type, source_id: record.source_id }) }, { withCredentials: true });
      invalidateApiCache(); detailSequence.current += 1; setDetail(null); setNotice(result.message);
      onNavigate?.('inspectorAssigned', { assignmentId: result.inspection_assignment_id, returnTo: 'disposalVerification' });
      await load();
    } catch (failure) {
      const message = failure.response?.data?.message || 'Unable to start the assessment. Please try again.';
      if (detail) setActionError(message); else setError(message);
    } finally { submitting.current = false; setBusy(false); }
  };
  const closeFlag = async event => {
    event.preventDefault();
    if (submitting.current || detailLoading || detailError) return;
    submitting.current = true; setBusy(true); setActionError('');
    try {
      const { data: result } = await axios.post(LARAVEL_API_URLS.unserviceableAssets, { action: 'close', asset_id: detail.record.asset_id, flag_id: detail.record.flag_id, reason: closeReason.trim() }, { withCredentials: true });
      invalidateApiCache(); setNotice(result.message); setDetail(null); await load();
    } catch (failure) { setActionError(failure.response?.data?.message || 'Unable to close this flag. Please try again.'); }
    finally { submitting.current = false; setBusy(false); }
  };
  const reports = ids => inspector ? onNavigate?.('disposalVerification', { tab: 'reports' }) : onNavigate?.('reports', { report: ids?.length ? { action: 'create', assetIds: ids } : {} });
  const action = record => {
    if (inspector && (record.can_continue || record.can_view_assessment)) { inspect(record); return; }
    if (inspector && record.can_start) { void start(record); return; }
    if (custodian && record.disposal_case_id && ['decision', 'approved', 'disposed', 'closed'].includes(record.status)) { setDisposalTask('disposal_case:' + record.disposal_case_id); return; }
    if (custodian && record.source_type === 'end_user_request') { onNavigate?.('maintenanceRequests', { maintenanceLogId: record.source_id }); return; }
    void open(record);
  };
  const actionLabel = record => inspector && record.can_continue ? 'Continue Inspection' : inspector && record.can_start ? 'Start Inspection' : inspector && record.can_view_assessment ? 'View Findings' : custodian && record.disposal_case_id && record.status === 'decision' ? 'Review Decision' : custodian && record.disposal_case_id && record.status === 'approved' ? 'Record Disposal' : custodian && record.source_type === 'end_user_request' ? 'Review Request' : 'View Details';
  const resetFilters = () => { setSearch(''); setStatus('all'); setOffice(''); setFund(''); setPage(1); };
  const selectView = next => { setView(next); resetFilters(); setSelectedIds([]); };

  if (legacyView) return <div><button type="button" className="ua-secondary ua-back" onClick={() => onNavigate?.('disposalVerification')}>Back to Unserviceable List</button><DisposalVerification userInfo={userInfo} isActive={isActive} navigationTarget={navigationTarget} onNavigate={onNavigate} /></div>;
  return <div className="app-container unserviceable-assets-page">
    <PageTitleCard className="page-header-row"><div><h1>Unserviceable Property</h1><p className="report-subtitle">Flagged assets, physical assessments, and disposal decisions.</p></div></PageTitleCard>
    <div className="ua-list-heading">
      <nav className="ua-view-tabs" aria-label="Unserviceable property views">{[['active', 'Active Assets'], ['history', 'History']].map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => selectView(key)}>{label}<span>{data.tabs[key] ?? 0}</span></button>)}</nav>
      <div>{(custodian || inspector) && <button type="button" className="ua-secondary" onClick={() => reports()}>Reports</button>}<button type="button" className="ua-secondary" disabled={loading || busy} onClick={() => load()}>{loading ? 'Refreshing...' : 'Refresh'}</button></div>
    </div>
    <div className="ua-toolbar">
      <button type="button" className="ua-secondary" onClick={resetFilters}>Reset Filters</button>
      <label className="ua-search"><span className="ua-sr-only">Search assets</span><input type="search" value={search} placeholder="Search property no., article, or problem..." onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
      <label><span className="ua-sr-only">Inspection status</span><select aria-label="Inspection status" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="all">All Inspection Statuses</option>{Object.entries(states).filter(([key]) => view === 'history' ? ['closed', 'disposed'].includes(key) : !['closed', 'disposed'].includes(key)).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label><span className="ua-sr-only">Office</span><select aria-label="Office" value={office} onChange={event => { setOffice(event.target.value); setPage(1); }}><option value="">All Offices</option>{data.offices.map(item => <option key={item.office_id} value={item.office_id}>{item.office_name}</option>)}</select></label>
      <label><span className="ua-sr-only">Fund source</span><select aria-label="Fund source" value={fund} onChange={event => { setFund(event.target.value); setPage(1); }}><option value="">All Funds</option>{data.funds.map(item => <option key={item.fund_code} value={item.fund_code}>{fundLabel(item.fund_code, item.fund_name)}</option>)}{data.has_missing_fund && <option value="__missing__">Not recorded</option>}</select></label>
    </div>
    {custodian && selectedIds.length > 0 && <div className="ua-selection"><span>{selectedIds.length} selected for supporting documentation</span><button type="button" className="ua-primary" disabled={loading || busy} onClick={() => reports(selectedIds)}>Prepare Report ({selectedIds.length})</button><button type="button" className="ua-text" onClick={() => setSelectedIds([])}>Clear selection</button></div>}
    {notice && <p role="status" className="ua-notice">{notice}</p>}
    {error && <div role="alert" className="ua-error">{error} <button type="button" className="ua-secondary" disabled={loading} onClick={() => load()}>Try again</button></div>}
    {!data.schema_ready && <p role="alert" className="ua-error">The flag list is unavailable. Contact the system administrator.</p>}
    <div aria-busy={loading}>
      <div className="ua-table-wrap" role="region" aria-label="Unserviceable asset list" tabIndex={0}><table className="ua-table"><thead><tr>{custodian && view === 'active' && <th scope="col">Select</th>}<th scope="col">Property Number</th><th scope="col">Article</th><th scope="col">Reported Problem</th><th scope="col">Fund Source</th><th scope="col">Assigned Office</th><th scope="col">Observed Location</th><th scope="col">Flagged By</th><th scope="col">Date Flagged</th><th scope="col">Inspection Status</th><th scope="col">Action</th></tr></thead><tbody>
        {data.records.map(record => {
          const label = actionLabel(record);
          return <tr key={record.asset_id}>
          {custodian && view === 'active' && <td><input type="checkbox" aria-label={'Select ' + (record.property_number || record.asset_name) + ' for report'} disabled={loading || busy || !reportEligible(record)} checked={selectedIds.includes(record.asset_id)} onChange={event => setSelectedIds(ids => event.target.checked ? [...ids, record.asset_id] : ids.filter(id => id !== record.asset_id))} /></td>}
          <td><strong>{record.property_number || 'Not recorded'}</strong></td><td>{record.asset_name || 'Asset'}</td><td className="ua-problem"><span title={record.reason}>{record.reason || 'Not recorded'}</span><small>{sourceLabel(record)}</small></td><td className="ua-fund">{fundLabel(record.fund_source, record.fund_name)}</td><td className="ua-office">{record.office_name || 'Not recorded'}</td><td>{record.observed_location || 'Not recorded'}</td><td>{record.reported_by || 'Not recorded'}</td><td className="ua-date">{date(record.created_at)}</td><td><span className={'ua-badge status-' + record.status}>{states[record.status] || record.status}</span>{record.status === 'inspection' && record.inspector_name && <small>{record.inspector_name}</small>}</td>
          <td><div className="ua-row-actions">
            {label !== 'View Details' && <button type="button" className={record.can_start || record.can_continue || (custodian && record.status === 'decision') ? 'ua-primary' : 'ua-secondary'} disabled={loading || busy || (record.can_start && !data.schema_ready)} onClick={() => action(record)}>{busy && inspector && record.can_start ? 'Starting...' : label}</button>}
            <button type="button" className="ua-secondary ua-details-button" title="View Details" aria-label={'View details for ' + (record.property_number || record.asset_name || 'asset')} aria-haspopup="dialog" disabled={loading || busy} onClick={() => label === 'View Details' ? action(record) : open(record)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
            </button>
          </div></td>
        </tr>;
        })}
        {!data.records.length && <tr><td colSpan={custodian && view === 'active' ? 11 : 10}><div className="ua-empty" role="status"><h2>{loading ? 'Loading flagged assets...' : error ? 'Assets unavailable' : 'No matching unserviceable assets'}</h2><p>{!loading && !error && (search || office || fund || status !== 'all' ? 'Try another search or reset the filters.' : view === 'history' ? 'Closed flags and disposed assets appear here.' : 'Assets appear here as soon as a clerk flags them or records an Unserviceable inventory finding.')}</p></div></td></tr>}
      </tbody></table></div>
      <TablePagination label="unserviceable assets" total={data.total} page={data.page} pages={Math.max(1, Math.ceil(data.total / pageSize))} start={(data.page - 1) * pageSize} end={Math.min(data.page * pageSize, data.total)} pageSize={pageSize} loading={loading} onPageChange={setPage} onPageSizeChange={value => { setPageSize(value); setPage(1); }} />
    </div>
    {disposalTask && <DisposalVerification key={disposalTask} userInfo={userInfo} isActive={isActive} initialRecordKey={disposalTask} assetRecord={data.records.find(record => 'disposal_case:' + record.disposal_case_id === disposalTask)} listTask onClose={() => setDisposalTask(null)} onChanged={message => { setNotice(message); void load(); }} onNavigate={onNavigate} />}
    {detail && <UnserviceableDialog className="ua-details-dialog" title={detail.record.property_number || 'Flagged asset'} busy={busy} onClose={closeDetail} footer={<>
      <button type="button" className="ua-secondary" disabled={busy} onClick={closeDetail}>Close</button>
      {custodian && detail.record.report_id && onNavigate && <button type="button" className="ua-secondary" disabled={busy || detailLoading || !!detailError} onClick={() => { closeDetail(); onNavigate('reports', { report: { reportId: detail.record.report_id } }); }}>View Linked Report</button>}
      {custodian && !closing && detail.record.can_close && <button type="button" className="ua-secondary" disabled={detailLoading || !!detailError} onClick={() => setClosing(true)}>Close Flag</button>}
      {inspector && detail.record.can_start && <button type="button" className="ua-primary" disabled={busy || detailLoading || !!detailError || !data.schema_ready} onClick={() => start(detail.record)}>{busy ? 'Starting...' : 'Start Inspection'}</button>}
      {inspector && (detail.record.can_continue || detail.record.can_view_assessment) && <button type="button" className="ua-primary" disabled={busy || detailLoading || !!detailError} onClick={() => inspect(detail.record)}>{detail.record.can_continue ? 'Continue Inspection' : 'View Findings'}</button>}
      {closing && <button type="submit" form="ua-close-form" className="ua-primary" disabled={busy || !closeReason.trim()}>{busy ? 'Saving...' : 'Save Closure'}</button>}
    </>}>
      <div className="ua-detail-layout">
        <aside className="ua-detail-sidebar" aria-label="Asset information">
          <div className="ua-identity ua-asset-header">
            <div className="ua-asset-photo"><AssetPhoto key={detail.record.asset_id + ':' + assetPhotoUrl(detail.record, LARAVEL_API_URLS.unserviceableAssets)} src={assetPhotoUrl(detail.record, LARAVEL_API_URLS.unserviceableAssets)} name={(detail.record.asset_name || 'Asset') + (detail.record.property_number ? ' — ' + detail.record.property_number : '')} placeholder="No asset photo available" /></div>
            <div className="ua-asset-summary"><strong>{detail.record.asset_name || 'Asset'}</strong><span className="ua-asset-property">{detail.record.property_number || 'Property number not recorded'}</span><span className={'ua-badge status-' + detail.record.status}>{states[detail.record.status]}</span></div>
            <dl className="ua-asset-facts"><div><dt>Description</dt><dd className="ua-prose">{detail.record.description || 'Not recorded'}</dd></div><div><dt>Fund source</dt><dd>{fundLabel(detail.record.fund_source, detail.record.fund_name)}</dd></div></dl>
          </div>
        </aside>
        <div className="ua-detail-main">
          <div className="ua-next-step"><strong>Next step</strong><p>{nextStep(detail.record)}</p></div>
          <section className="ua-detail-section"><h3>Flag details</h3><dl className="ua-fields">
            <div><dt>Flagged by</dt><dd>{detail.record.reported_by || 'Not recorded'}</dd></div><div><dt>Date flagged</dt><dd>{date(detail.record.created_at)}</dd></div>
            <div><dt>Assigned office</dt><dd>{detail.record.office_name || 'Not recorded'}</dd></div><div><dt>Observed location</dt><dd>{detail.record.observed_location || 'Not recorded'}</dd></div>
            <div className="ua-field-wide"><dt>Source</dt><dd>{sourceLabel(detail.record)}{detail.record.inventory_session_name ? ' · ' + detail.record.inventory_session_name : ''}</dd></div>
            <div className="ua-field-wide"><dt>Reported condition</dt><dd>Unserviceable — reported observation</dd></div>
          </dl></section>
          <section className="ua-detail-section"><h3>Reported problem</h3><div className="ua-section-content"><p className="ua-prose">{detail.record.reason || 'Not recorded'}</p></div></section>
          {detailLoading ? <p role="status">Loading assessment and history...</p> : detailError ? <div role="alert" className="ua-error">{detailError}<button type="button" className="ua-secondary" onClick={() => open(detail.record)}>Retry details</button></div> : <>
            <section className="ua-detail-section ua-current-assessment"><h3>Current flag assessment</h3><div className="ua-section-content">{detail.current_assessment ? <><p>{detail.current_assessment.inspector_name || 'Inspector'} · {detail.current_assessment.status}</p>{detail.current_assessment.records?.length ? <InspectionFindings records={detail.current_assessment.records} /> : <p>No findings submitted for this flag yet.</p>}</> : <p>{['closed', 'disposed'].includes(detail.record.status) ? 'No inspection was linked to this flag.' : detail.record.report_id ? 'Awaiting inspection. Assign an inspector through the linked report to continue this assessment.' : 'Awaiting inspection. An inspector can start this assessment directly from the flagged-assets list.'}</p>}</div></section>
            {detail.record.outcome && <p className="ua-notice">{detail.record.outcome}</p>}
            {!!detail.previous_inspections?.length && <details className="ua-history"><summary>Previous inspections ({detail.previous_inspections.length})</summary><p className="ua-help">Earlier assessments are retained as history and do not confirm the condition reported in this flag.</p><InspectionFindings records={detail.previous_inspections} /></details>}
            {!!detail.history?.length && <details className="ua-history"><summary>Flag history ({detail.history.length})</summary>{detail.history.map(record => <article className="ua-history-entry" key={record.flag_id}><strong>Flag #{record.flag_id} · {date(record.created_at)}</strong><p className="ua-prose">{record.reason}</p>{record.outcome && <p className="ua-prose">{record.outcome}</p>}</article>)}</details>}
            {!!detail.inventory_findings?.length && <details className="ua-history"><summary>Inventory findings ({detail.inventory_findings.length})</summary>{detail.inventory_findings.map(record => <article className="ua-history-entry" key={record.verification_id}><strong>{record.result === 'found' ? 'Found' : record.result === 'not_found' ? 'Not Found' : 'Needs Recheck'} · {date(record.recorded_at)}</strong><p className="ua-prose">{record.remarks || 'No remarks recorded.'}</p></article>)}</details>}
          </>}
          {actionError && <p className="ua-error" role="alert">{actionError}</p>}
          {closing && <form id="ua-close-form" className="ua-form" onSubmit={closeFlag}><label>Reason for closing this flag<textarea required rows={3} maxLength={4000} value={closeReason} disabled={busy} onChange={event => setCloseReason(event.target.value)} /></label></form>}
        </div>
      </div>
    </UnserviceableDialog>}
  </div>;
}
