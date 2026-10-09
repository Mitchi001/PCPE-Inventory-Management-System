import ReportWorkspaceDialog from './ReportWorkspaceDialog';
import SharedReportDocument from './SharedReportDocument';
import DisposalBatchFields from './DisposalBatchFields';
import ReportPreparation from './ReportPreparation';
import AutomaticReportLists from './AutomaticReportLists';
import { preparationIssues } from './preparationValidation';
import { reportDate, reportEventLabel, reportMoney } from './sharedReportPresentation';
import UnserviceableReports from './UnserviceableReports';
import PaginatedTable from './PaginatedTable';
import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_BASE_URL } from './api';
import { buildUnserviceableReport, printUnserviceableReport, UNSERVICEABLE_REPORT_CSS } from './unserviceableReport';
import './UnserviceableReports.css';

const url = `${LARAVEL_API_BASE_URL}/shared-unserviceable-reports`;
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const blank = () => ({ form_type: 'ppe', as_at: today(), status: 'draft', fields: { entity: 'Bohol Island State University - Candijay Campus', fund_cluster: '', accountable_officer: '', designation: '', station: '' }, rows: [] });
const labels = { entity: 'Entity', fund_cluster: 'Fund cluster', accountable_officer: 'Accountable officer', designation: 'Designation', station: 'Station' };
const finalHeader = { entity: 'Entity', station: 'Station', designation: 'Accountable officer designation' };
const signatories = { approved_by: 'Authorized approving official', approver_designation: 'Official designation', inspector: 'Inspection officer', witness: 'Witness' };
const condition = id => Number(id) >= 5 ? 'Unserviceable' : Number(id) === 4 ? 'Poor / Needs repair' : id ? 'Serviceable' : 'Pending inspection';

export default function SharedUnserviceableReports({ role, unified = false, onNavigate, isActive = true }) {
  const clerk = role === 'Clerk Inventory';
  const inspector = role === 'Inspector';
  const custodian = role === 'Property Custodian';
  const [defaults, setDefaults] = useState({});
  const [funds, setFunds] = useState([]);
  const [preparedBy, setPreparedBy] = useState(null);
  const [officers, setOfficers] = useState([]);
  const [formType, setFormType] = useState('ppe');
  const [inventory, setInventory] = useState('');
  const [year, setYear] = useState('');
  const [sessions, setSessions] = useState([]);
  const [readOnly, setReadOnly] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [savedReport, setSavedReport] = useState('');
  const [preparationStage, setPreparationStage] = useState('candidate');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState([]);
  const [eligible, setEligible] = useState([]);
  const [automaticGroups, setAutomaticGroups] = useState([]);
  const [report, setReport] = useState(null);
  const [historical, setHistorical] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [inspectors, setInspectors] = useState([]);
  const [assignment, setAssignment] = useState({ inspector_id: '', scheduled_date: '', instructions: '', reuse_existing: false });
  const [preview, setPreview] = useState(false);
  const [batchConfirmed, setBatchConfirmed] = useState(false);
  const [batchFund, setBatchFund] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    const requests = [axios.get(url, { withCredentials: true })];
    if (custodian) requests.push(axios.get(url, { withCredentials: true, params: { mode: 'inspectors' } }));
    if (clerk) requests.push(axios.get(url, { withCredentials: true, params: { mode: 'eligible' } }));
    if (unified && clerk) requests.push(axios.get(`${LARAVEL_API_BASE_URL}/inventory-sessions`, { withCredentials: true }));
    const results = await Promise.allSettled(requests);
    if (results[0].status === 'fulfilled') { setReports(results[0].value.data.reports); setDefaults(results[0].value.data.defaults || {}); setFunds(results[0].value.data.funds || []); setPreparedBy(results[0].value.data.prepared_by || null); setOfficers(results[0].value.data.officers || []); }
    if (custodian && results[1].status === 'fulfilled') setInspectors(results[1].value.data.inspectors);
    if (clerk && results[1].status === 'fulfilled') { setEligible(results[1].value.data.rows); setAutomaticGroups(results[1].value.data.automatic_groups || []); }
    if (unified && clerk && results[2].status === 'fulfilled') setSessions(results[2].value.data.sessions || []);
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
  const open = async (id, version, mode = 'edit') => {
    setBusy(true); setError(''); setPreview(false);
    try {
      const { data } = await axios.get(url, { withCredentials: true, params: { id, version } });
      setReport(data); setSavedReport(JSON.stringify(data)); setHistorical(Boolean(version)); setReadOnly(mode !== 'edit'); setPreview(mode === 'print'); setHistoryOpen(mode === 'history'); setReason('');
      setBatchConfirmed(false); setBatchFund(data.fields?.fund_cluster || data.rows?.[0]?.fund_source || '');
      setAssignment({ inspector_id: '', scheduled_date: '', instructions: '', reuse_existing: false });
    } catch (err) { setError(err.response?.data?.message || 'Unable to open report.'); }
    finally { setBusy(false); }
  };
  const selectedInspectorId = inspectors.length === 1 ? String(inspectors[0].user_id) : inspectors.some(inspector => String(inspector.user_id) === String(assignment.inspector_id)) ? assignment.inspector_id : '';
  const invalidSchedule = Boolean(assignment.scheduled_date && assignment.scheduled_date < today());
  const act = async action => {
    setBusy(true); setError('');
    try {
      const { data } = await axios.post(url, { id: report.id, version: report.version, action, ...(report.automatic_group ? { automatic_group: report.automatic_group.key } : {}), form_type: report.form_type, as_at: report.as_at, fields: Object.fromEntries(Object.keys(labels).map(k => [k, report.fields[k] || ''])), batch: { name: report.batch?.name || '', confirmed: batchConfirmed }, signatories: Object.fromEntries(Object.keys(signatories).map(k => [k, report.fields[k] || ''])), ...(action === 'finalize' ? { final_header: Object.fromEntries(Object.keys(finalHeader).map(k => [k, report.fields[k] || ''])) } : {}), items: ['save', 'submit'].includes(action) ? report.rows : undefined, reason, ...assignment, ...(action === 'accept' ? { inspector_id: selectedInspectorId, scheduled_date: assignment.scheduled_date || null } : {}) }, { withCredentials: true });
      setReport(data); setHistorical(false); setPreview(false); await load();
      await open(data.id);
    } catch (err) { setError(err.response?.data?.message || 'Unable to save report.'); }
    finally { setBusy(false); }
  };
  const editable = clerk && !historical && !readOnly && ['draft', 'returned'].includes(report?.status);
  const issues = preparationIssues(report, funds, batchConfirmed, today());
  const draftBlocked = Boolean(issues.assets || issues.fund || issues.date || issues.amounts);
  const preparationFooter = editable && <div className="preparation-actions"><p>{busy ? 'Saving report…' : Object.keys(issues).length ? `${Object.keys(issues).length} ${Object.keys(issues).length === 1 ? 'step' : 'steps'} remaining before submission. ${Object.values(issues)[0]}` : 'Ready to submit for custodian review.'}</p><button type="button" className="btn btn-outline" disabled={busy || draftBlocked} onClick={() => act('save')}>Save draft</button><button type="button" className="btn btn-blue" disabled={busy || Object.keys(issues).length > 0} onClick={() => act('submit')}>Submit for review</button></div>;
  const availableAssets = eligible.filter(row => row.form_type === report?.form_type && row.fund_source === batchFund && !report?.rows.some(selected => selected.asset_id === row.asset_id));
  const otherFormType = report?.form_type === 'ppe' ? 'semi' : 'ppe';
  const otherFormLabel = otherFormType === 'semi' ? 'Annex A.10 — Semi-expendable' : 'Appendix 74 — PPE';
  const otherFormCount = eligible.filter(row => row.form_type === otherFormType).length;
  const headerEditable = custodian && !historical && !readOnly && report?.status === 'inspected';
  const documentView = !editable && !headerEditable;
  const dirty = (editable || headerEditable) && JSON.stringify(report) !== savedReport;
  const canLeave = () => !dirty || window.confirm('Discard unsaved changes to this report?');
  const closeReport = () => {
    if (busy || !canLeave()) return;
    setReport(null); setPreview(false); setError('');
  };
  const prepare = group => {
    const draft = { ...blank(), form_type: group.form_type, prepared_by: preparedBy, fields: { ...blank().fields, ...defaults, fund_cluster: group.fund_source }, automatic_group: { ...group, rows: undefined }, rows: group.rows.map(row => ({ ...row })), batch: { name: `${group.inventory_session_name} ? ${group.fund_source} ? ${group.form_type.toUpperCase()} ? Batch ${group.part}`.slice(0, 160) } };
    setReport(draft); setSavedReport(JSON.stringify(draft)); setHistorical(false); setReadOnly(false); setPreview(false); setHistoryOpen(false); setError('');
    setBatchConfirmed(false); setBatchFund(group.fund_source);
  };
  const refreshAutomaticList = async () => {
    setBusy(true); setError('');
    try {
      const { data } = await axios.get(url, { withCredentials: true, params: { mode: 'eligible', ...(report.id ? { report_id: report.id } : {}) } });
      const group = (data.automatic_groups || []).find(group => group.key === report.automatic_group.key);
      if (!group) throw new Error('This list is no longer eligible or its grouping changed. Review the inventory records before continuing.');
      setBatchConfirmed(false);
      setReport(current => ({ ...current, automatic_group: { ...group, rows: undefined }, rows: group.rows.map(row => { const previous = current.rows.find(item => item.asset_id === row.asset_id); return { ...row, depreciation: previous?.depreciation ?? null, impairment: previous?.impairment ?? null }; }) }));
    } catch (err) { setError(err.response?.data?.message || err.message || 'Unable to refresh the list.'); }
    finally { setBusy(false); }
  };
  const openVersion = (version) => { if (canLeave()) open(report.id, version, 'history'); };
  const field = (key, value) => { setBatchConfirmed(false); setReport(r => ({ ...r, fields: { ...r.fields, [key]: value } })); };
  const item = (id, key, value) => { setBatchConfirmed(false); setReport(r => ({ ...r, rows: r.rows.map(row => row.asset_id === id ? { ...row, [key]: value } : row) })); };
  const numberInput = (row, key, enabled) => enabled ? <input aria-label={`${key} ${row.property_number}`} type="number" min="0" step="0.01" disabled={busy} value={row[key] ?? ''} onChange={e => item(row.asset_id, key, e.target.value === '' ? null : Number(e.target.value))} /> : <span>{reportMoney(row[key])}</span>;
  const statusLabels = { draft: 'Draft', submitted: 'Pending Custodian Review', inspection: 'Inspection Assigned', inspected: 'Ready for review', returned: 'Needs Correction', finalized: 'Finalized', completed: 'Completed', closed: 'Closed - No disposal needed' };
  const typedReports = reports.filter(r => r.form_type === formType);
  const inventories = [...new Map(typedReports.flatMap(r => r.inventory_sessions || []).map(s => [String(s.id), s.name || `Inventory #${s.id}`])).entries()];
  const inventoryLabel = r => (r.inventory_sessions || []).map(s => s.name || `Inventory #${s.id}`).join(', ') || (r.has_return_items ? 'Return inspection' : 'Not recorded');
  const reportYears = r => [...new Set((r.inventory_sessions || []).map(item => item.inventory_year || sessions.find(session => String(session.inventory_count_session_id) === String(item.id))?.inventory_year).filter(Boolean).map(String))];
  const years = [...new Set(typedReports.flatMap(reportYears))].sort((a, b) => Number(b) - Number(a));
  const visibleReports = typedReports.filter(r => (!unified || !year || reportYears(r).includes(year)) && (!statusFilter || r.status === statusFilter) && (!inventory || (r.inventory_sessions || []).some(s => String(s.id) === inventory)) && [r.report_number, r.batch_name, r.accountable_officer, inventoryLabel(r)].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="unserviceable-reports shared-report-workspace panel" aria-label="Unserviceable property report">
    {(!report || unified) && <><h3>{clerk ? (unified ? 'Unserviceable Property Reports' : 'Unserviceable Property - Inventory Section') : inspector ? 'Unserviceable Property - Inspection and Disposal Section' : 'Unserviceable Property Reports'}</h3>
    <p>{clerk ? (unified ? 'Prepare, track, view, and print your reports in one place.' : 'Prepare inventory details and track submitted reports.') : inspector ? 'Complete assigned inspections in My Inspections. Verified findings automatically fill these reports.' : 'Review submitted reports and open the complete inventory and inspection form.'}</p></>}
    {inspector && onNavigate && <button type="button" className="btn-mini" onClick={() => onNavigate('inspectorAssigned', { status: 'active' })}>Open My Inspections</button>}
    {error && (!unified || !report) && <p role="alert" className="disposal-error">{error}{inspector && !report && <button type="button" className="btn btn-gray" disabled={busy || loading} onClick={() => { setError(''); load().catch(err => setError(err.response?.data?.message || 'Unable to load reports.')); }}>Retry</button>}</p>}
    {(!report || unified) && <>
      {!unified && <nav className="unserviceable-tabs" aria-label="Submitted report forms">{[['ppe', 'Appendix 74 - PPE'], ['semi', 'Annex A.10 - Semi-expendable']].map(([key, label]) => <button type="button" key={key} className={formType === key ? 'active' : ''} aria-current={formType === key ? 'page' : undefined} onClick={() => { setFormType(key); setInventory(''); }}>{label}</button>)}</nav>}
      <div className="shared-report-toolbar">
        {unified && <label>Report type<select value={formType} onChange={e => { setFormType(e.target.value); setYear(''); }}><option value="ppe">Appendix 74 - PPE</option><option value="semi">Annex A.10 - Semi-expendable</option></select></label>}
        {unified && <label>Inventory year<select value={year} onChange={e => setYear(e.target.value)}><option value="">All years</option>{years.map(value => <option key={value} value={value}>{value}</option>)}</select></label>}
        <label className="shared-report-search">Search reports<input type="search" placeholder="Inventory, report number, or accountable officer" value={search} onChange={e => setSearch(e.target.value)} /></label>
        {!unified && <label>Inventory session<select value={inventory} onChange={e => setInventory(e.target.value)}><option value="">All inventories</option>{inventories.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>}
        <label>Status<select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">All statuses</option>{Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        {!inspector && <button className="btn btn-gray" disabled={busy || loading} onClick={() => { setError(''); load().catch(err => setError(err.response?.data?.message || 'Unable to refresh.')); }}><i className="fas fa-sync-alt" aria-hidden="true" /> Refresh</button>}
        {clerk && <button className="btn btn-blue" disabled={busy || loading || Boolean(error)} onClick={() => document.getElementById('automatic-report-lists')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>View unserviceable lists</button>}
      </div>
      {clerk && <AutomaticReportLists groups={automaticGroups} funds={funds} busy={busy || loading} onReview={prepare} />}
      <div className="shared-report-table" aria-busy={loading || busy}>
        <PaginatedTable className="custom-table" loading={loading || busy} hidePaginationWhenEmpty>
          <thead><tr><th>{unified ? 'Inventory year' : 'Inventory session'}</th><th>Report number</th><th>Accountable officer</th><th>As at</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{visibleReports.map(r => <tr key={r.id}><td>{unified ? reportYears(r).join(', ') || 'Not recorded' : inventoryLabel(r)}</td><td><strong>{r.report_number}</strong>{r.batch_name && <><br /><small>{r.batch_name} ? {r.asset_count} assets ? {r.fund_cluster}</small></>}</td><td>{r.accountable_officer || 'Not recorded'}</td><td>{r.as_at || 'Not recorded'}</td><td><span className={`shared-report-status status-${r.status}`}>{statusLabels[r.status] || r.status}</span></td><td>{unified ? <div className="shared-report-row-actions">
              <button type="button" className="btn btn-outline" disabled={busy || loading} onClick={() => open(r.id, undefined, ['draft', 'returned'].includes(r.status) ? 'edit' : 'view')}>{['draft', 'returned'].includes(r.status) ? 'Continue Editing' : 'View'}</button>
              <button type="button" className="btn btn-outline" disabled={busy || loading} onClick={() => open(r.id, undefined, 'print')}>Print / PDF</button>
              <button type="button" className="btn btn-outline" disabled={busy || loading} onClick={() => open(r.id, undefined, 'history')}>Version History</button>
            </div> : <button className="disposal-action" disabled={busy || loading} onClick={() => open(r.id)}>Open report <i className="fas fa-arrow-right" aria-hidden="true" /></button>}</td></tr>)}
            {!visibleReports.length && <tr><td colSpan="6"><div className="shared-report-empty"><i className="far fa-file-alt" aria-hidden="true" /><strong>{loading ? 'Loading reports...' : error ? 'Reports unavailable' : 'No Record'}</strong><span>{!loading && !error && (reports.length ? 'Try another report type, inventory, report number, officer, or status.' : clerk ? 'Review an unserviceable asset list above to start a report.' : inspector ? 'Reports appear here after the Property Custodian accepts them and assigns their inspections to you. Reports pending custodian review are not yet available.' : 'Reports will appear here when inventory clerks submit them for your review.')}</span></div></td></tr>}
          </tbody>
        </PaginatedTable>
      </div>
      {custodian && <details><summary>Prepare a report for returns or legacy inspections</summary><label>Report stage<select value={preparationStage} onChange={e => setPreparationStage(e.target.value)}><option value="candidate">For Disposal</option><option value="disposed">Completed Disposal</option></select></label><UnserviceableReports key={formType} stage={preparationStage} fixedFormType={formType} /></details>}
    </>}
    {report && <ReportWorkspaceDialog enabled={unified} title={report.report_number || 'Prepare Report'} busy={busy} onClose={closeReport} footer={preparationFooter}>
      {unified && error && <p role="alert" className="disposal-error">{error}</p>}
      {!unified && <button className="btn btn-gray" disabled={busy} onClick={closeReport}><i className="fas fa-arrow-left" aria-hidden="true" /> Back to reports</button>}
      <header className="report-detail-heading"><div><span className="report-detail-eyebrow">Unserviceable property report</span><h4>{report.report_number || 'New draft'}</h4><div className="report-detail-meta"><span className={`shared-report-status status-${report.status}`}>{statusLabels[report.status] || report.status}</span><span>As at {reportDate(report.as_at)}</span><span>{report.fields.accountable_officer || 'Accountable officer not recorded'}</span>{report.version && <span>Version {report.version}</span>}{historical && <strong>Historical version · Read-only</strong>}</div></div>
        {(custodian || unified) && <div className="report-detail-tools"><button type="button" className="btn btn-outline" disabled={busy || dirty || !report.id} onClick={() => setPreview(value => !value)}>{preview ? 'Hide print preview' : 'Preview original format'}</button><button type="button" className="btn btn-blue" disabled={busy || dirty || !report.id} onClick={() => { try { printUnserviceableReport(report); } catch (err) { setError(err.message); } }}>Print / Save PDF</button>{dirty && <p className="report-print-help">Save or finalize your changes before printing.</p>}</div>}
      </header>
      {report.return_reason && <p>Correction requested: {report.return_reason}</p>}{report.closure_reason && <p>Closed without disposal: {report.closure_reason}</p>}
      {editable ? <ReportPreparation report={report} setReport={setReport} eligible={eligible} funds={funds} officers={officers} busy={busy} preparedBy={preparedBy} confirmed={batchConfirmed} setConfirmed={setBatchConfirmed} issues={issues} today={today()} onRefresh={refreshAutomaticList} /> : documentView ? <SharedReportDocument report={report} showDisposal={!clerk} /> : <>
      {(editable || (headerEditable && report.batch)) && <DisposalBatchFields name={report.batch?.name} onNameChange={name => { setBatchConfirmed(false); setReport(current => ({ ...current, batch: { ...current.batch, name } })); }} confirmed={batchConfirmed} onConfirm={setBatchConfirmed} disabled={busy} />}
      <fieldset disabled={busy}><legend>Inventory details</legend>
        <div className="unserviceable-fields">
          <label>Form<select disabled={!editable} value={report.form_type} onChange={e => { setBatchConfirmed(false); setReport(r => ({ ...r, form_type: e.target.value, rows: [] })); }}><option value="ppe">Appendix 74 — PPE</option><option value="semi">Annex A.10 — Semi-expendable</option></select></label>
          <label>As at<input disabled={!editable} type="date" max={today()} value={report.as_at} onChange={e => { setBatchConfirmed(false); setReport(r => ({ ...r, as_at: e.target.value })); }} /></label>
          <label>Prepared by<input readOnly value={report.prepared_by?.name || preparedBy?.name || 'Not recorded'} /></label>
          {Object.entries(labels).filter(([key]) => !Object.hasOwn(finalHeader, key) && key !== 'fund_cluster').map(([key, label]) => <label key={key}>{label}<input disabled={!editable} maxLength={255} value={report.fields[key] || ''} onChange={e => field(key, e.target.value)} /></label>)}
          <label>Batch fund<select disabled={!editable || report.rows.length > 0} value={batchFund} onChange={event => { setBatchFund(event.target.value); field('fund_cluster', event.target.value); }}><option value="">Select one fund</option>{batchFund && !funds.some(fund => fund.fund_code === batchFund) && <option value={batchFund} disabled>{batchFund} (not registered)</option>}{funds.map(fund => <option key={fund.fund_code} value={fund.fund_code}>{fund.fund_code}{fund.fund_name ? ` — ${fund.fund_name}` : ''}</option>)}</select></label>
        </div>
        {editable && <>
          <label>Add flagged asset<select value="" disabled={!batchFund || !availableAssets.length || report.rows.length >= 200} onChange={e => { const row = availableAssets.find(r => String(r.asset_id) === e.target.value); if (row) { setBatchConfirmed(false); setReport(r => ({ ...r, rows: [...r.rows, row] })); } }}><option value="">{!batchFund ? 'Select the batch fund first' : availableAssets.length ? 'Select an asset from your inventory observations' : 'No additional flagged assets for this fund and form'}</option>{availableAssets.map(r => <option key={r.asset_id} value={r.asset_id}>{r.property_number} — {r.article_name}{r.description ? ` — ${r.description}` : ''} — {condition(r.clerk_condition_id)}</option>)}</select></label>
          <button type="button" className="btn btn-outline" disabled={!batchFund || !availableAssets.length || report.rows.length + availableAssets.length > 200} onClick={() => { setBatchConfirmed(false); setReport(current => ({ ...current, rows: [...current.rows, ...availableAssets] })); }}>Add all matching assets ({availableAssets.length})</button>
          <p>Select assets from this activity only. Maximum 200 assets per report; larger batches require separate reports.</p>
          <p>Eligibility uses the latest physical verification for the scan's inventory session, or the scan observation when no verification has been recorded.</p>
          <p>Assets are grouped by acquisition cost: Appendix 74 — PPE for ₱50,000 or more; Annex A.10 — Semi-expendable for less than ₱50,000.</p>
          {otherFormCount > 0 && <p role="status">
            {otherFormCount} flagged {otherFormCount === 1 ? 'asset is' : 'assets are'} available in {otherFormLabel}.
            {!report.rows.length && <> <button type="button" className="btn btn-outline" onClick={() => setReport(r => ({ ...r, form_type: otherFormType, rows: [] }))}>Switch to {otherFormLabel}</button></>}
          </p>}
        </>}
        <div className="unserviceable-items"><table className="custom-table"><thead><tr><th>Property / Article</th><th>Acquired / Cost</th><th>Inventory observation</th>{report.form_type === 'ppe' && <th>Depreciation</th>}<th>Impairment</th><th>Inspector assessment</th>{!clerk && <><th>Appraised value</th><th>Disposal / Sales</th></>}{editable && <th>Action</th>}</tr></thead><tbody>{report.rows.map(row => <tr key={row.asset_id}>
          <td>{row.property_number}<br />{row.article_name} {row.description}</td><td>{row.date_acquired}<br />{reportMoney(row.asset_value)}</td><td>{condition(row.clerk_condition_id)}{row.physical_verification_id && <><br />Physical verification</>}<br />{row.remarks}</td>
          {report.form_type === 'ppe' && <td>{numberInput(row, 'depreciation', editable)}</td>}<td>{numberInput(row, 'impairment', editable)}</td>
          <td>{condition(row.inspector_condition_id)}<br />{row.inspection_findings}{row.unserviceable_reason && <p><strong>Reason for unserviceable condition:</strong> {row.unserviceable_reason}</p>}</td>
          {!clerk && <><td>{numberInput(row, 'appraised_value', false)}</td><td>{row.mode_of_disposal || 'Not recorded'} {row.date_disposed}<br />{row.reference_number}<br />{row.or_number ? `OR: ${row.or_number}` : ''} {row.sale_amount != null ? `Sale amount: ${Number(row.sale_amount).toLocaleString()}` : ''}</td></>}
          {editable && <td><button onClick={() => { setBatchConfirmed(false); setReport(r => ({ ...r, rows: r.rows.filter(x => x.asset_id !== row.asset_id) })); }}>Remove</button></td>}
        </tr>)}</tbody></table></div>
        {!report.rows.length && <p>{editable ? (availableAssets.length ? 'No items selected. Select an asset flagged Poor or Unserviceable from the dropdown above.' : 'No flagged assets are available for the selected form from your scans or their latest physical verifications.') : 'No items selected.'}</p>}
      </fieldset>
      {clerk && <p>Station: {report.fields.station || defaults.station}. Filled automatically from campus settings for new reports. Enter the officer responsible for these assets; the preparer is recorded separately.</p>}
      {!clerk && <fieldset disabled={busy}><legend>Final report header</legend>
        <div className="unserviceable-fields">{Object.entries(finalHeader).filter(([key]) => key !== 'station').map(([key, label]) => <label key={key}>{label}<input disabled={!headerEditable} required maxLength={255} value={report.fields[key] || ''} onChange={e => field(key, e.target.value)} /></label>)}</div>
        {headerEditable && <p>These details are saved when you finalize the report. Designation belongs to the accountable officer.</p>}
      </fieldset>}
      {custodian && <div className="unserviceable-fields">{Object.entries(signatories).map(([key, label]) => <label key={key}>{label}<input disabled={busy || !headerEditable} maxLength={255} value={report.fields[key] || ''} onChange={e => field(key, e.target.value)} /></label>)}</div>}
      {report.acceptance && <p>Accepted by {report.acceptance.accepted_by_name || report.people?.[report.acceptance.accepted_by] || 'Name unavailable'}. Inspector: {report.acceptance.inspector_name || 'Name unavailable'}. Scheduled: {report.acceptance.scheduled_date ? reportDate(report.acceptance.scheduled_date) : 'Not scheduled'}. Instructions: {report.acceptance.instructions}</p>}
      </>}
      {custodian && !historical && report.status === 'submitted' && <fieldset disabled={busy}><legend>Review and assign inspection</legend><p>Review the inspector and enter instructions. Add an inspection schedule only if one has been arranged, then accept to assign the inspection.</p><div className="unserviceable-fields">
        <label>Inspector{inspectors.length === 1 ? <input readOnly value={`${inspectors[0].first_name} ${inspectors[0].last_name}`} /> : <select value={selectedInspectorId} onChange={e => setAssignment(a => ({ ...a, inspector_id: e.target.value }))}><option value="">Select an inspector</option>{inspectors.map(i => <option key={i.user_id} value={i.user_id}>{i.first_name} {i.last_name}</option>)}</select>}{inspectors.length === 1 && <small>Automatically selected: your only active Inspector.</small>}{!inspectors.length && <small role="alert">No active Inspector is available. Activate an Inspector account before assigning.</small>}</label>
        <label>Inspection schedule (optional)<input type="date" min={today()} value={assignment.scheduled_date} onChange={e => setAssignment(a => ({ ...a, scheduled_date: e.target.value }))} /><small>Leave blank if no schedule has been arranged. The assignment date is recorded automatically.</small>{invalidSchedule && <small role="alert">Choose today or a future date, or leave the schedule blank.</small>}</label>
        <label>Inspection instructions<textarea maxLength={2000} value={assignment.instructions} onChange={e => setAssignment(a => ({ ...a, instructions: e.target.value }))} /></label>
      </div><label><input type="checkbox" checked={assignment.reuse_existing} onChange={e => setAssignment(a => ({ ...a, reuse_existing: e.target.checked }))} /> Reuse an active inspection only when it matches the same inventory item and selected inspector.</label><p>Acceptance preserves current completed inspections and assigns only items still needing inspection. It does not approve disposal.</p><button disabled={busy || !selectedInspectorId || invalidSchedule || !assignment.instructions.trim()} onClick={() => act('accept')}>Accept / Assign Remaining Inspections</button></fieldset>}
      {inspector && report.status === 'inspection' && <p>Complete each assigned physical inspection in My Inspections. Findings, assessed condition, and appraisal are saved to this report automatically.</p>}
      {!historical && <div className="unserviceable-actions">

        {(custodian && ['submitted', 'inspection', 'inspected'].includes(report.status)) && <><input aria-label="Reason for correction or closure" placeholder="Reason for correction or closure" value={reason} onChange={e => setReason(e.target.value)} /><button disabled={busy || !reason.trim()} onClick={() => act('return')}>Return to clerk</button></>}
        {custodian && report.status === 'inspected' && <><button disabled={busy || (Boolean(report.batch) && (!batchConfirmed || !report.batch.name?.trim())) || Object.keys(finalHeader).some(key => !String(report.fields[key] || '').trim()) || report.rows.some(row => Number(row.inspector_condition_id) < 5)} onClick={() => act('finalize')}>Finalize report snapshot</button><button disabled={busy || !reason.trim() || report.rows.some(row => ![1, 2, 3, 4].includes(Number(row.inspector_condition_id)))} onClick={() => act('close')}>Close - No disposal needed</button><p>For closure, enter a reason and confirm every item is serviceable or routed to repair. For mixed results, return for correction and remove serviceable or repairable items; valid inspections on retained items are preserved.</p></>}
        {custodian && report.status === 'finalized' && <button disabled={busy} onClick={() => act('complete')}>Create completed disposal version</button>}
      </div>}
      {custodian && <p className="report-snapshot-note"><strong>Report status and disposal status are tracked separately.</strong> Finalizing a report preserves its contents. Disposal details reflect the records saved in this version; manage disposal decisions and actual disposal in Asset Actions.</p>}
      {preview && (custodian || unified) && <iframe title="Unserviceable property report original format" srcDoc={`<!doctype html><html><head><style>${UNSERVICEABLE_REPORT_CSS}</style></head><body>${buildUnserviceableReport(report)}</body></html>`} />}
      {report.history?.length > 0 && <details open={historyOpen} onToggle={e => setHistoryOpen(e.currentTarget.open)}><summary>Version History</summary>{report.history.map(v => <p key={v.version}><button disabled={busy} onClick={() => openVersion(v.version)}>Version {v.version} — {reportEventLabel(v.action)} — {reportDate(v.created_at)}{v.actor_name ? ` — ${v.actor_name}` : ''}</button></p>)}<button disabled={busy} onClick={() => openVersion(undefined)}>Open current version</button></details>}
      {unified && historyOpen && !report.history?.length && <p>No saved versions are available for this report.</p>}
    </ReportWorkspaceDialog>}
  </section>;
}
