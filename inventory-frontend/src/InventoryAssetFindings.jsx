import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import PaginatedTable from './PaginatedTable';
import FlagUnserviceableDialog from './FlagUnserviceableDialog';
import { invalidateApiCache, LARAVEL_API_URLS } from './api';
import { formatDateTime, InventoryStatusBadge } from './inventoryPanels/InventoryPanelShared';
import './InventoryAssetFindings.css';

const labels = { pending: 'Pending finding', found: 'Found', not_found: 'Not Found', recheck: 'Needs Recheck' };
const tones = { pending: 'gray', found: 'green', not_found: 'red', recheck: 'yellow' };
const isFinal = result => ['found', 'not_found'].includes(result);

function AssetModal({ title, children, onClose, saving = false, footer, className = '' }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  return createPortal(<dialog ref={dialogRef} className={`inventory-asset-dialog ${className}`} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); event.stopPropagation(); if (!saving) onClose(); }}>
    <header><h2 id={titleId}>{title}</h2><button type="button" className="btn-reset-light" disabled={saving} onClick={onClose} aria-label={`Close ${title}`}>Close</button></header>
    <div className="inventory-asset-dialog-body">{children}</div>
    {footer && <footer className="inventory-asset-dialog-footer">{footer}</footer>}
  </dialog>, document.body);
}

function AssetPhoto({ asset }) {
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const fileName = String(asset.asset_image || '').trim();
  // Use the same origin so the Vite uploads proxy also works over HTTPS.
  const imageUrl = fileName ? `/PCPE-Inventory-Management-System/uploads/asset_images/${encodeURIComponent(fileName)}` : null;
  const description = `${asset.asset_name || 'Asset'} — ${asset.property_number || 'No property number'}`;
  const placeholder = <div className="inventory-asset-photo-placeholder"><i className="far fa-image" aria-hidden="true" /><span>{failed ? 'Asset photo could not be loaded.' : 'No asset photo available.'}</span>{failed && <button type="button" className="btn-reset-light" onClick={() => setFailed(false)}>Retry photo</button>}</div>;

  return <div className="inventory-asset-photo">
    {imageUrl && !failed ? <button type="button" className="inventory-asset-photo-button" aria-label={`Enlarge photo of ${description}`} aria-haspopup="dialog" onClick={() => setExpanded(true)}>
      <img src={imageUrl} alt={description} onError={() => setFailed(true)} />
      <span><i className="fas fa-expand" aria-hidden="true" /> Enlarge photo</span>
    </button> : placeholder}
    {expanded && <AssetModal title={`Asset photo — ${asset.property_number || asset.asset_name || 'Asset'}`} className="inventory-asset-photo-dialog" onClose={() => setExpanded(false)}>
      {failed ? placeholder : <img className="inventory-asset-photo-full" src={imageUrl} alt={description} onError={() => setFailed(true)} />}
    </AssetModal>}
  </div>;
}

function DetailFields({ fields }) {
  return <dl className="inventory-finding-details">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? 'Not recorded'}</dd></div>)}</dl>;
}

const readableDate = value => {
  if (!value) return 'Not recorded';
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-PH', { day: 'numeric', month: 'short', year: 'numeric' });
};
const fundLabel = value => ({ GF: 'General Fund (GF)', STF: 'Special Trust Fund (STF)' }[value] || value || 'Not recorded');

export default function InventoryAssetFindings({ sessionId, isActive, visible, refreshKey, initialView, initialViewKey, onSummary, onChanged, onRescan, onNavigate }) {
  const [data, setData] = useState({ records: [], conditions: [] });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [scanFilter, setScanFilter] = useState('all');
  const [findingFilter, setFindingFilter] = useState('all');
  const [officeFilter, setOfficeFilter] = useState('all');
  const [detailsId, setDetailsId] = useState(null);
  const [flagAsset, setFlagAsset] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [reopenCount, setReopenCount] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const completed = Number(data.session?.status_id) === 14;
  const editable = data.schema_ready && [13, 16].includes(Number(data.session?.status_id)) && !loading && !loadError;
  const unresolved = data.records.filter(row => !isFinal(row.verification?.result)).length;
  const details = data.records.find(row => row.asset_id === detailsId);

  useEffect(() => {
    if (!initialViewKey) return;
    setScanFilter(['toScan', 'missing'].includes(initialView) ? 'unscanned' : initialView === 'scanned' ? 'scanned' : 'all');
    setFindingFilter(initialView === 'verification' || initialView === 'findings' ? 'unresolved' : 'all');
    setSearch(''); setOfficeFilter('all');
  }, [initialView, initialViewKey]);

  useEffect(() => {
    if (!isActive) return;
    if (!sessionId) { onSummary({ total: 0, scanned: 0, missing: 0 }); return; }
    const controller = new AbortController();
    setLoading(true); setLoadError('');
    axios.get(LARAVEL_API_URLS.physicalVerifications, { withCredentials: true, signal: controller.signal, params: { session_id: sessionId } })
      .then(response => {
        if (controller.signal.aborted) return;
        setData(response.data);
        const records = response.data.records || [];
        const scanned = records.filter(row => Number(row.scan_count) > 0).length;
        onSummary({ total: records.length, scanned, missing: records.length - scanned });
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setData({ records: [], conditions: [] });
          onSummary({ total: 0, scanned: 0, missing: 0 });
          setLoadError(error.response?.data?.message || 'Unable to load assets and committee findings.');
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [sessionId, isActive, refreshKey, revision, onSummary]);

  const refreshAfterChange = () => {
    invalidateApiCache(LARAVEL_API_URLS.inventorySessions);
    invalidateApiCache(LARAVEL_API_URLS.reports);
    invalidateApiCache(LARAVEL_API_URLS.unserviceableAssets);
    setRevision(value => value + 1);
    onChanged?.();
  };
  const openFinding = row => {
    const reopening = isFinal(row.verification?.result);
    setDetailsId(null); setNotice(''); setActionError('');
    setForm({ asset_id: row.asset_id, property_number: row.property_number, previous_verification_id: Number(row.verification?.verification_id || 0), result: reopening ? 'recheck' : 'found', reopening,
      observed_condition_rate_id: '', observed_location: '', accountability_findings: '', remarks: '', committee_confirmed: false });
  };
  const saveFinding = async event => {
    event.preventDefault(); setSaving(true); setActionError('');
    try {
      await axios.post(LARAVEL_API_URLS.physicalVerifications, { ...form, session_id: sessionId }, { withCredentials: true });
      const reportEligible = form.result === 'found' && [4, 5].includes(Number(form.observed_condition_rate_id));
      setForm(null); setNotice(Number(form.observed_condition_rate_id) === 5 && reportEligible ? 'Unserviceable finding recorded. The asset is now visible in Unserviceable Property for custodian review; no report preparation is needed to list it.' : reportEligible ? 'Poor condition recorded. The asset can be included in an assessment report for repair review.' : 'Committee finding recorded.'); refreshAfterChange();
    } catch (error) { setActionError(error.response?.data?.message || 'Unable to save the committee finding.'); }
    finally { setSaving(false); }
  };
  const changeCount = async (event, action) => {
    event.preventDefault(); setSaving(true); setActionError('');
    try {
      await axios.post(LARAVEL_API_URLS.inventorySessions, { action, session_id: sessionId, reason: reopenReason }, { withCredentials: true });
      setReopenCount(false); setReopenReason('');
      setNotice(action === 'reopen' ? 'Inventory reopened for correction. Complete it again after recording the corrections.' : 'Corrected inventory completed.');
      refreshAfterChange();
    } catch (error) { setActionError(error.response?.data?.message || 'Unable to update inventory.'); }
    finally { setSaving(false); }
  };
  const update = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  const offices = [...new Set(data.records.map(row => row.office_name || 'Unassigned'))].sort();
  const rows = data.records.filter(row => {
    const result = row.verification?.result || 'pending';
    return (scanFilter === 'all' || (scanFilter === 'scanned' ? Number(row.scan_count) > 0 : Number(row.scan_count) === 0))
      && (findingFilter === 'all' || (findingFilter === 'unresolved' ? !isFinal(result) : result === findingFilter))
      && (officeFilter === 'all' || (row.office_name || 'Unassigned') === officeFilter)
      && [row.property_number, row.asset_name, row.description, row.office_name, row.serial_number].some(value => String(value || '').toLowerCase().includes(search.trim().toLowerCase()));
  });
  const conditionName = id => data.conditions.find(condition => Number(condition.condition_rate_id) === Number(id))?.condition_label || '-';

  return <section className="panel inventory-asset-findings" aria-label="Assets and committee findings">
    <div className="inventory-findings-toolbar">
      <input className="filter-select" type="search" aria-label="Search inventory assets" placeholder="Property number, asset, description, or office" value={search} onChange={event => setSearch(event.target.value)} />
      <select className="filter-select" aria-label="Filter by scan status" value={scanFilter} onChange={event => setScanFilter(event.target.value)}><option value="all">All scan statuses</option><option value="scanned">Scanned</option><option value="unscanned">Not yet scanned</option></select>
      <select className="filter-select" aria-label="Filter by committee finding" value={findingFilter} onChange={event => setFindingFilter(event.target.value)}><option value="all">All committee findings</option><option value="unresolved">Pending or needs recheck</option>{Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      <select className="filter-select" aria-label="Filter by office" value={officeFilter} onChange={event => setOfficeFilter(event.target.value)}><option value="all">All offices</option>{offices.map(office => <option key={office}>{office}</option>)}</select>
      <button className="btn-reset-light" type="button" disabled={saving || loading || !sessionId} onClick={() => setRevision(value => value + 1)}>Refresh</button>
    </div>
    <p className="inventory-findings-help">Scan status shows whether a QR scan was recorded. The assigned clerk records the committee's physical finding separately.</p>
    <p className="inventory-findings-help">Use Flag Unserviceable after physically finding a damaged asset. The custodian can see it immediately in Unserviceable Property. A confirmed Found / Unserviceable committee finding also appears there, even without a QR scan. Inspection confirms the condition; a flag does not approve disposal.</p>
    {notice && <p role="status">{notice}</p>}
    {actionError && !form && !reopenCount && <p role="alert">{actionError}</p>}
    {completed && <div className="inventory-findings-count-notice"><span>Completed inventory: findings are read only.</span><button className="btn-reset-light" type="button" disabled={saving} onClick={() => { setActionError(''); setReopenCount(true); }}>Reopen count for correction</button></div>}
    {!completed && data.session?.reopened_at && <div className="inventory-findings-count-notice"><span>Open for correction. {unresolved} findings still pending or needing recheck.</span><button type="button" className="btn-reset-light" disabled={saving || loading || !!loadError || unresolved > 0} onClick={event => changeCount(event, 'close')}>Complete corrected count</button></div>}
    {data.schema_ready === false && <p role="alert">Physical verification setup is required before recording findings.</p>}
    {!sessionId ? <p>Select an inventory session to view assets and findings.</p> : loadError ? <p role="alert">{loadError}</p> : <>
      <p className="inventory-findings-summary">{data.records.length} eligible assets · {unresolved} findings pending or needing recheck</p>
      <div className="table-wrapper"><PaginatedTable className="custom-table inventory-findings-table">
        <thead><tr><th>Property number</th><th>Asset / Description</th><th>Recorded office</th><th>Scan status</th><th>Committee finding</th><th>Actions</th></tr></thead>
        <tbody>{loading ? <tr><td colSpan="6" role="status">Loading inventory assets...</td></tr> : rows.length ? rows.map(row => <tr key={row.asset_id}>
          <td>{row.property_number || '-'}</td><td><strong>{row.asset_name || 'Asset'}</strong><span className="inventory-findings-description">{row.description || '-'}</span></td><td>{row.office_name || 'Unassigned'}</td>
          <td><InventoryStatusBadge label={Number(row.scan_count) > 0 ? 'Scanned' : 'Not yet scanned'} tone={Number(row.scan_count) > 0 ? 'blue' : 'gray'} /></td>
          <td><InventoryStatusBadge label={labels[row.verification?.result || 'pending']} tone={tones[row.verification?.result || 'pending']} /></td>
          <td><div className="action-buttons"><button type="button" className="btn-icon btn-view" title="View asset details and decision history" aria-label={`View asset details and decision history for ${row.property_number}`} onClick={() => { setActionError(''); setDetailsId(row.asset_id); }}><i className="fas fa-eye" aria-hidden="true" /></button>
            {onRescan && Number(row.scan_count) > 0 && <button type="button" className="btn-reset-light" onClick={() => onRescan(row)}><i className="fas fa-qrcode" aria-hidden="true" /> Rescan</button>}
            <button type="button" className="btn-reset-light" disabled={saving || !editable} title={editable ? undefined : completed ? 'Reopen the completed inventory to change findings' : 'The inventory must be ongoing or paused to record findings'} onClick={() => openFinding(row)}>{isFinal(row.verification?.result) ? 'Reopen for recheck' : 'Record finding'}</button>
            <button type="button" className="btn-reset-light" disabled={saving || ((!row.unserviceable_flag_id && !(row.verification?.result === 'found' && Number(row.verification.observed_condition_rate_id) === 5)) && (!editable || [6, 7].includes(Number(row.status_id))))} onClick={() => row.unserviceable_flag_id || (row.verification?.result === 'found' && Number(row.verification.observed_condition_rate_id) === 5) ? onNavigate?.('disposalVerification') : setFlagAsset(row)}>{row.unserviceable_flag_id || (row.verification?.result === 'found' && Number(row.verification.observed_condition_rate_id) === 5) ? 'View Unserviceable List' : 'Flag Unserviceable'}</button>
          </div></td>
        </tr>) : <tr><td colSpan="6">No assets match the selected filters.</td></tr>}</tbody>
      </PaginatedTable></div>
    </>}
    {details && visible && <AssetModal title="Asset details" className="inventory-asset-details-dialog" onClose={() => setDetailsId(null)} footer={<>
      <p id="finding-action-help">{completed ? 'Completed inventory. Reopen the count to change findings.' : !editable ? 'Findings can be recorded when the inventory is ongoing or paused and its data is ready.' : isFinal(details.verification?.result) ? 'Reopen for recheck to correct this finding. Previous decisions stay in history.' : 'Record the committee?s physical finding after checking this asset.'}</p>
      <button type="button" className="btn btn-blue" disabled={saving || !editable} aria-describedby="finding-action-help" onClick={() => openFinding(details)}><i className={`fas ${isFinal(details.verification?.result) ? 'fa-rotate-left' : 'fa-clipboard-check'}`} aria-hidden="true" /> {isFinal(details.verification?.result) ? 'Reopen for recheck' : 'Record finding'}</button>
    </>}>
      <div className="inventory-asset-identity">
        <AssetPhoto key={`${details.asset_id}-${details.asset_image || ''}`} asset={details} />
        <div className="inventory-asset-identity-text"><span className="inventory-asset-property">{details.property_number || 'No property number'}</span><h3>{details.asset_name || 'Asset'}</h3><p>{details.description || 'No description recorded.'}</p></div>
      </div>
      <div className="inventory-asset-status-grid">
        <section aria-label="Scan status"><span className="inventory-detail-label">Scan status</span><InventoryStatusBadge label={Number(details.scan_count) > 0 ? 'Scanned' : 'Not yet scanned'} tone={Number(details.scan_count) > 0 ? 'blue' : 'gray'} /><p>{Number(details.scan_count) > 0 ? `${details.scan_count} scan${Number(details.scan_count) === 1 ? '' : 's'} recorded` : 'No QR scan recorded for this inventory.'}</p></section>
        <section aria-label="Committee finding"><span className="inventory-detail-label">Committee finding</span><InventoryStatusBadge label={labels[details.verification?.result || 'pending']} tone={tones[details.verification?.result || 'pending']} /><p>{details.verification ? `Recorded ${formatDateTime(details.verification.recorded_at)}` : 'Awaiting the committee?s physical finding.'}</p></section>
      </div>
      {details.verification?.result === 'found' && [4, 5].includes(Number(details.verification.observed_condition_rate_id)) && <section className="inventory-asset-detail-section" aria-label="Unserviceable assessment report">
        <h3>Next step: review the observed condition</h3><p>{Number(details.verification.observed_condition_rate_id) === 5 ? 'This Unserviceable finding is visible to the custodian in the asset list. Inspection and any disposal decision follow from that record.' : 'This Poor finding can be included in an assessment report for inspection and repair review.'}</p>
        {onNavigate && <button type="button" className="btn btn-blue" onClick={() => { setDetailsId(null); if (Number(details.verification.observed_condition_rate_id) === 5) onNavigate('disposalVerification'); else onNavigate('reports', { report: { action: 'create', inventorySessionId: Number(sessionId), ...(data.session?.inventory_year ? { inventoryYear: Number(data.session.inventory_year) } : {}) } }); }}>{Number(details.verification.observed_condition_rate_id) === 5 ? 'View Unserviceable List' : 'Create Assessment Report'}</button>}
      </section>}
      <div className="inventory-asset-detail-sections">
        <section className="inventory-asset-detail-section" aria-labelledby="asset-record-heading">
          <h3 id="asset-record-heading"><i className="fas fa-box" aria-hidden="true" /> Asset record</h3>
          <DetailFields fields={[
            ['Serial number', details.serial_number || 'Not recorded'],
            ['Classification', details.classification_name || 'Not recorded'],
            ['Recorded office', details.office_name || 'Unassigned'],
            ['Recorded condition', details.condition_label || 'Not recorded'],
          ]} />
        </section>
        <section className="inventory-asset-detail-section" aria-labelledby="asset-acquisition-heading">
          <h3 id="asset-acquisition-heading"><i className="fas fa-file-alt" aria-hidden="true" /> Acquisition & inventory</h3>
          <DetailFields fields={[
            ['Fund', fundLabel(details.fund_source)],
            ['Acquired', readableDate(details.date_acquired)],
            ['Inventory session', data.session?.session_name || 'Not recorded'],
            ['Last scanned', details.last_scanned_at ? formatDateTime(details.last_scanned_at) : Number(details.scan_count) > 0 ? 'Timestamp not recorded' : 'Not yet scanned'],
          ]} />
        </section>
      </div>
      <section className="inventory-asset-history-section" aria-labelledby="asset-history-heading">
        <div className="inventory-asset-history-heading"><h3 id="asset-history-heading"><i className="fas fa-history" aria-hidden="true" /> Decision history</h3><span>{details.history?.length || 0} record{details.history?.length === 1 ? '' : 's'}</span></div>
        {details.history?.length ? <>
          <p className="inventory-asset-history-caption">Most recent first. Previous findings are kept for reference.</p>
          <ol className="inventory-finding-history">{details.history.map((item, index) => <li key={item.verification_id}>
            <div className="inventory-history-entry-heading"><InventoryStatusBadge label={labels[item.result]} tone={tones[item.result]} />{index === 0 && <span className="inventory-history-latest">Latest finding</span>}<time>{formatDateTime(item.recorded_at)}</time></div>
            <p className="inventory-history-author">Recorded by {item.recorded_by_name || `Clerk #${item.recorded_by_user_id}`}</p>
            {item.result === 'found' && <DetailFields fields={[
              ['Observed condition', conditionName(item.observed_condition_rate_id)],
              ['Observed location', item.observed_location || 'Not recorded'],
              ['Accountability findings', item.accountability_findings || 'Not recorded'],
            ]} />}
            <div className="inventory-history-remarks"><span className="inventory-detail-label">Committee findings / reason</span><p>{item.remarks || 'No remarks recorded.'}</p></div>
          </li>)}</ol>
        </> : <div className="inventory-finding-empty-history"><i className="far fa-clipboard" aria-hidden="true" /><div><strong>No findings recorded yet</strong><p>The first committee finding will appear here with its recorder, date, and supporting notes.</p></div></div>}
      </section>
    </AssetModal>}
    {form && visible && <AssetModal title={`${form.reopening ? 'Reopen for recheck' : 'Record committee finding'} — ${form.property_number}`} saving={saving} onClose={() => setForm(null)}>
      <form onSubmit={saveFinding} className="inventory-finding-form">
        {actionError && <p role="alert">{actionError}</p>}
        <fieldset disabled={saving}>
          <label>Committee result<select required className="form-control" disabled={form.reopening} value={form.result} onChange={event => update('result', event.target.value)}><option value="found">Found</option><option value="not_found">Not Found</option><option value="recheck">Needs Recheck</option></select></label>
          {form.reopening && <p>The previous decision will stay in history. Record the reason for recheck before entering a corrected finding.</p>}
          {form.result === 'found' && <>
            <label>Observed condition<select required className="form-control" value={form.observed_condition_rate_id} onChange={event => update('observed_condition_rate_id', event.target.value)}><option value="">Select condition</option>{data.conditions.map(condition => <option key={condition.condition_rate_id} value={condition.condition_rate_id}>{condition.condition_label}</option>)}</select></label>
            {[4, 5].includes(Number(form.observed_condition_rate_id)) && <p className="inventory-findings-help">{Number(form.observed_condition_rate_id) === 5 ? 'After saving, this finding appears in Unserviceable Property for custodian review. No QR scan or report preparation is required to list it.' : 'This Poor finding can enter an assessment report for inspection and repair review.'} Inspection and disposal approval are separate steps.</p>}
            <label>Observed location<input required maxLength={255} className="form-control" value={form.observed_location} onChange={event => update('observed_location', event.target.value)} /></label>
            <label>Accountability findings<textarea required maxLength={2000} className="form-control" placeholder="Accountable person confirmed, or describe the discrepancy" value={form.accountability_findings} onChange={event => update('accountability_findings', event.target.value)} /></label>
          </>}
          <label>Committee findings / reason<textarea required maxLength={4000} className="form-control" value={form.remarks} onChange={event => update('remarks', event.target.value)} /></label>
          <label className="inventory-finding-confirm"><input type="checkbox" required checked={form.committee_confirmed} onChange={event => update('committee_confirmed', event.target.checked)} /> I am recording the Inventory Committee's findings or instruction to recheck.</label>
        </fieldset>
        <footer><button type="button" className="btn-reset-light" disabled={saving} onClick={() => setForm(null)}>Cancel</button><button className="btn btn-blue" disabled={saving}>{saving ? 'Saving...' : 'Save finding'}</button></footer>
      </form>
    </AssetModal>}
    {flagAsset && visible && <FlagUnserviceableDialog asset={flagAsset} sessionId={sessionId} onClose={() => setFlagAsset(null)} onSaved={message => { setFlagAsset(null); setNotice(message); refreshAfterChange(); }} />}
    {reopenCount && visible && <AssetModal title="Reopen inventory for correction" saving={saving} onClose={() => setReopenCount(false)}>
      <form className="inventory-finding-form" onSubmit={event => changeCount(event, 'reopen')}>
        <p>Previous decisions and report versions are preserved. Complete the inventory again after the corrections.</p>
        {actionError && <p role="alert">{actionError}</p>}
        <label>Reason for reopening<textarea required maxLength={4000} className="form-control" disabled={saving} value={reopenReason} onChange={event => setReopenReason(event.target.value)} /></label>
        <footer><button className="btn btn-blue" disabled={saving || !reopenReason.trim()}>{saving ? 'Reopening...' : 'Reopen count'}</button></footer>
      </form>
    </AssetModal>}
  </section>;
}
