import PaginatedTable from './PaginatedTable';
import UnserviceableReports from './UnserviceableReports';
import { formatInspectorDateTime as formatDateTime } from './inspectorUi';
import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { createPortal } from 'react-dom';
import './DisposalVerification.css';
import { LARAVEL_API_URLS, invalidateApiCache } from './api';
import {
  InventoryConfirmModal,
  InventoryToast,
  usePanelToast
} from './inventoryPanels/InventoryPanelShared';
import { useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const ACTION_LABELS = {
  candidate: 'Approve Candidate',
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
  remarks: ''
});

const DisposalVerification = ({ userInfo, isActive = true, initialRecordKey = null, detailOnly = false, onClose }) => {
  const canDecide = !detailOnly && String(userInfo?.user_type || userInfo?.role || '').toLowerCase() === 'property custodian';
  const [records, setRecords] = useState([]);
  const [activeTab, setActiveTab] = useState('pending');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedKey, setSelectedKey] = useState(initialRecordKey);
  const detailRef = useRef(null);
  const triggerRef = useRef(null);
  const requestSequence = useRef(0);
  const [savingId, setSavingId] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [pendingFinalization, setPendingFinalization] = useState(null);
  const [actionRemarks, setActionRemarks] = useState('');
  const [finalizationForm, setFinalizationForm] = useState(emptyFinalizationForm);
  const { currentSession, joinedSessionId } = useInventorySessionsData(userInfo, { enabled: isActive });
  const { toast, showToast } = usePanelToast();
  const activeSessionId = joinedSessionId || Number(currentSession?.inventory_count_session_id || 0);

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
    if (activeSessionId) params.session_id = activeSessionId;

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
  }, [activeSessionId]);

  useEffect(() => {
    if (!isActive) return;
    const timer = window.setTimeout(() => {
      void fetchRecords();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchRecords, isActive]);

  const submit = async () => {
    if (!pendingAction || savingId) return;

    const trimmedRemarks = actionRemarks.trim();
    if (!trimmedRemarks) {
      showToast('Validation remarks are required before submitting disposal verification.', 'error');
      return;
    }

    setSavingId(pendingAction.recordKey);
    try {
      await axios.post(LARAVEL_API_URLS.inventoryCounts, getRecordPayload(pendingAction, {
        action: pendingAction.sourceType === 'disposal_case' ? 'verify_disposal_case' : 'verify_disposal',
        status: pendingAction.status,
        validation_remarks: trimmedRemarks,
      }), {
        withCredentials: true,
      });
      await fetchRecords();
      showToast('Disposal verification updated.');
      setPendingAction(null);
      setSelectedKey(null);
      setActiveTab(pendingAction.status === 'candidate' ? 'approved' : 'rejected');
      setActionRemarks('');
    } catch (error) {
      showToast(error?.response?.data?.message || 'Unable to update disposal verification.', 'error');
    } finally {
      setSavingId('');
    }
  };

  const submitFinalization = async () => {
    if (!pendingFinalization || savingId) return;

    const payload = {
      date_disposed: finalizationForm.dateDisposed,
      mode_of_disposal: finalizationForm.modeOfDisposal.trim(),
      reference_number: finalizationForm.referenceNumber.trim(),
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
      setActiveTab('disposed');
      setFinalizationForm(emptyFinalizationForm());
    } catch (error) {
      showToast(error?.response?.data?.message || 'Unable to finalize disposal.', 'error');
    } finally {
      setSavingId('');
    }
  };

  const openActionModal = (item, status) => {
    setPendingAction({
      recordId: Number(item.disposal_case_id || item.inventory_count_id),
      recordKey: getRecordKey(item),
      sourceType: item.source_type || 'inventory_count',
      status,
      assetName: item.asset_name || item.qr_code_string || 'Unregistered QR'
    });
    setActionRemarks(item.disposal_verification_remarks || '');
  };

  const openFinalizationModal = (item) => {
    setPendingFinalization({
      recordId: Number(item.disposal_case_id || item.inventory_count_id),
      recordKey: getRecordKey(item),
      sourceType: item.source_type || 'inventory_count',
      assetName: item.asset_name || item.qr_code_string || 'Unregistered QR'
    });
    setFinalizationForm({
      ...emptyFinalizationForm(),
      remarks: item.disposal_verification_remarks || ''
    });
  };

  const closeFinalizationModal = () => {
    if (savingId !== '') return;
    setPendingFinalization(null);
    setFinalizationForm(emptyFinalizationForm());
  };

  const tabs = [
    { key: 'pending', label: 'Pending Review', statuses: ['pending', 'inspector_reviewed', ''] },
    { key: 'approved', label: 'For Disposal', statuses: ['candidate'] },
    { key: 'disposed', label: 'Disposed', statuses: ['disposed'] },
    { key: 'rejected', label: 'Rejected', statuses: ['not_candidate'] },
  ];
  const tab = tabs.find((entry) => entry.key === activeTab);
  const selected = records.find((item) => getRecordKey(item) === selectedKey);
  const filtered = records.filter((item) => {
    const status = item.disposal_verification_status || '';
    const updated = String(item.updated_at || item.scanned_at || '').slice(0, 10);
    const text = [item.asset_name, item.property_number, item.qr_code_string, item.reference_number, item.disposal_reason].filter(Boolean).join(' ').toLowerCase();
    return tab.statuses.includes(status) && (!sourceFilter || (item.source_type || 'inventory_count') === sourceFilter)
      && (!dateFrom || updated >= dateFrom) && (!dateTo || updated <= dateTo) && text.includes(search.trim().toLowerCase());
  });
  const openDetails = (item, event) => {
    triggerRef.current = event.currentTarget;
    setSelectedKey(getRecordKey(item));
  };
  const closeDetails = () => { setSelectedKey(null); triggerRef.current?.focus(); onClose?.(); };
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
  const detailKeyboard = (event) => {
    if (event.key === 'Escape') closeDetails();
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), a[href], input, select, textarea, [tabindex="0"]')];
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  const sourceLabel = (item) => item.source_label || (item.source_type === 'disposal_case' ? 'Return Inspection' : 'Physical Count');
  const badge = (item) => <span className={`disposal-badge disposal-badge-${item.disposal_verification_status || 'pending'}`}>{STATUS_LABELS[item.disposal_verification_status] || STATUS_LABELS.pending}</span>;

  const content = (
    <div className={detailOnly ? 'disposal-record-preview' : 'app-container disposal-page'}>
      <InventoryToast toast={toast} />
      {!detailOnly && <>
      <div className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-recycle" aria-hidden="true"></i> Unserviceable Property</h2>
          <p className="report-subtitle">Review recommendations, complete approved disposals, and access past decisions.</p>
        </div>
        <button className="btn btn-gray" onClick={fetchRecords} disabled={loading}><i className="fas fa-sync-alt" aria-hidden="true" /> {loading ? 'Loading…' : 'Refresh'}</button>
      </div>
      <div className="disposal-tabs" aria-label="Disposal stages">
        {tabs.map((entry) => <button key={entry.key} type="button" aria-pressed={activeTab === entry.key} className={activeTab === entry.key ? 'active' : ''} onClick={() => setActiveTab(entry.key)}>
          {entry.label}<span>{records.filter((item) => entry.statuses.includes(item.disposal_verification_status || '')).length}</span>
        </button>)}
      </div>
      {canDecide && ['approved', 'disposed'].includes(activeTab) && <details key={activeTab} className="unserviceable-report-menu"><summary>Generate Report / Saved Reports — Appendix 74 and Annex A.10</summary><UnserviceableReports stage={activeTab === 'disposed' ? 'disposed' : 'candidate'} /></details>}
      <div className="disposal-toolbar">
        <label className="disposal-search">Search assets<input type="search" placeholder="Name, property number, or reference" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label>Source<select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}><option value="">All sources</option><option value="disposal_case">Disposal cases / returns</option><option value="inventory_count">Physical count</option></select></label>
        <label>Updated from<input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} /></label>
        <label>Updated to<input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} /></label>
        {(search || sourceFilter || dateFrom || dateTo) && <button className="btn btn-gray" onClick={() => { setSearch(''); setSourceFilter(''); setDateFrom(''); setDateTo(''); }}>Clear filters</button>}
      </div>
      <p className="disposal-scope">Return cases across sessions{activeSessionId ? ` · Physical count: session #${activeSessionId}` : ' · Select an inventory session to include physical-count records'} · Review records by disposal stage.</p>
      {loadError && <div className="disposal-error" role="alert">{loadError} <button onClick={fetchRecords} disabled={loading}>Retry</button></div>}
      <div className="disposal-table-wrap" aria-busy={loading}>
        <PaginatedTable className="custom-table disposal-table" loading={loading}>
          <thead><tr><th>Asset</th><th>Source</th><th>Status</th><th>Last updated</th><th>Action</th></tr></thead>
          <tbody>
            {filtered.map((item) => <tr key={getRecordKey(item)}>
              <td><strong>{item.asset_name || 'Unregistered asset'}</strong><span className="disposal-asset-id">{item.property_number || item.qr_code_string || 'No property number recorded'}</span></td>
              <td>{sourceLabel(item)}</td><td>{badge(item)}</td><td>{formatDateTime(item.updated_at || item.scanned_at)}</td>
              <td><button className="disposal-action" onClick={(event) => openDetails(item, event)}>
                {canDecide && item.disposal_verification_status === 'inspector_reviewed' ? 'Review Asset' : canDecide && item.disposal_verification_status === 'candidate' ? 'Review & Finalize' : 'View Record'} <i className="fas fa-arrow-right" aria-hidden="true" />
              </button></td>
            </tr>)}
            {!filtered.length && <tr><td colSpan="5"><div className="disposal-empty"><i className="fas fa-clipboard-check" aria-hidden="true" /><strong>{loading ? 'Loading disposal records…' : loadError ? 'Records unavailable' : `No ${tab.label.toLowerCase()} records`}</strong><span>{!loading && !loadError && (search || sourceFilter || dateFrom || dateTo ? 'Try adjusting your filters.' : 'Use the tabs above to view other stages of disposal.')}</span></div></td></tr>}
          </tbody>
        </PaginatedTable>
      </div>
      </>}

      {detailOnly && !selected && <div className="disposal-detail-overlay" onClick={closeDetails}>
        <section ref={detailRef} tabIndex={-1} className="disposal-detail" role="dialog" aria-modal="true" aria-labelledby="disposal-preview-title" onKeyDown={detailKeyboard} onClick={(event) => event.stopPropagation()}>
          <header><h3 id="disposal-preview-title">Disposal Record</h3><button className="disposal-close" aria-label="Close disposal record" onClick={closeDetails}>×</button></header>
          <div className="disposal-detail-body" aria-busy={loading}>
            {loading ? <p role="status">Loading disposal record…</p> : <div role="alert"><p>{loadError || 'This disposal record could not be found.'}</p><button className="btn btn-gray" onClick={fetchRecords}>Retry</button></div>}
          </div>
          <footer><button className="btn btn-gray" onClick={closeDetails}>Close</button></footer>
        </section>
      </div>}

      {selected && !pendingAction && !pendingFinalization && <div className="disposal-detail-overlay" onClick={closeDetails}>
        <section ref={detailRef} tabIndex={-1} className="disposal-detail" role="dialog" aria-modal="true" aria-labelledby="disposal-detail-title" onKeyDown={detailKeyboard} onClick={(event) => event.stopPropagation()}>
          <header><div><p className="disposal-eyebrow">{sourceLabel(selected)} record · #{selected.disposal_case_id || selected.inventory_count_id}</p><h3 id="disposal-detail-title">{selected.asset_name || 'Asset record'}</h3><p>{selected.property_number || selected.qr_code_string || 'No property number recorded'}</p>{badge(selected)}</div><button className="disposal-close" aria-label="Close asset record" onClick={closeDetails}><i className="fas fa-times" aria-hidden="true" /></button></header>
          <div className="disposal-detail-body">
            <div className="disposal-record-summary">
              <i className={`fas ${selected.disposal_verification_status === 'disposed' ? 'fa-archive' : 'fa-clipboard-check'}`} aria-hidden="true" />
              <div><strong>{selected.disposal_verification_status === 'disposed' ? 'Archived asset · Disposal complete' : 'Asset assessment record'}</strong><p>{selected.disposal_verification_status === 'disposed' ? 'Removed from active inventory. This record preserves the inspection and disposal history.' : 'Review the inspection evidence and custody details before recording a decision.'}</p></div>
            </div>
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
              <div className="disposal-wide"><dt>Inspector findings</dt><dd>{selected.condition_verification_remarks || 'Awaiting inspector findings'}</dd></div>
              {selected.observed_location && <div className="disposal-wide"><dt>Location verified during inspection</dt><dd>{selected.observed_location}</dd></div>}
              {selected.inspection_date && <div className="disposal-wide"><dt>Verification results</dt><dd className="disposal-verification-results">{[['identity_verified', 'Identity'], ['location_verified', 'Location'], ['condition_verified', 'Condition']].map(([key, label]) => <span key={key}><i className={`fas ${Number(selected[key]) === 1 ? 'fa-check-circle' : 'fa-exclamation-circle'}`} aria-hidden="true" /> {label}: {Number(selected[key]) === 1 ? 'Verified' : 'Not verified'}</span>)}</dd></div>}
            </dl></section>
            {selected.received_at && <section><h4>Physical receipt</h4><dl><div><dt>Received</dt><dd>{formatDateTime(selected.received_at)}</dd></div><div><dt>Storage location</dt><dd>{selected.received_location || 'Not recorded'}</dd></div><div className="disposal-wide"><dt>Condition & accessories at handover</dt><dd>{selected.receipt_notes || 'Not recorded'}</dd></div></dl></section>}
            {selected.source_type === 'disposal_case' && !selected.received_at && <p className="disposal-note">No physical receipt details were captured for this record.</p>}
            <section><h4>Custodian decision</h4><dl><div><dt>Recorded by</dt><dd>{selected.disposal_verified_by_name || 'Awaiting decision'}</dd></div><div><dt>Last updated</dt><dd>{formatDateTime(selected.updated_at || selected.scanned_at)}</dd></div><div className="disposal-wide"><dt>Decision remarks</dt><dd>{selected.validation_remarks || selected.disposal_verification_remarks || 'No decision recorded'}</dd></div></dl></section>
            {selected.disposal_verification_status === 'disposed' && <section><h4>Completed disposal</h4><dl><div><dt>Disposal date</dt><dd>{selected.date_disposed || 'Not recorded'}</dd></div><div><dt>Method</dt><dd>{selected.mode_of_disposal || 'Not recorded'}</dd></div><div><dt>Reference number</dt><dd>{selected.reference_number || 'Not recorded'}</dd></div><div><dt>Finalized by</dt><dd>{selected.finalized_by_name || selected.disposal_verified_by_name || 'Not recorded'}</dd></div><div className="disposal-wide"><dt>Final remarks</dt><dd>{selected.final_remarks || selected.disposal_verification_remarks || 'Not recorded'}</dd></div></dl><p className="disposal-note">This disposal is complete. The record is read-only.</p></section>}
            {selected.disposal_verification_status === 'not_candidate' && <p className="disposal-note">Disposal was rejected. Review the asset’s Repair Assessment request in Maintenance Tracking before taking further action.</p>}
            {selected.disposal_verification_status === 'pending' && <p className="disposal-note">An inspector must complete the assessment before disposal can be approved.</p>}
          </div>
          <footer>
            <button className="btn btn-gray" onClick={closeDetails}>Close</button>
            {selected.disposal_verification_status === 'disposed' && <button className="btn btn-gray" onClick={() => window.print()}><i className="fas fa-print" aria-hidden="true" /> Print Record</button>}
            {canDecide && ['inspector_reviewed', 'candidate'].includes(selected.disposal_verification_status) && <button className="btn btn-gray" onClick={() => openActionModal(selected, 'not_candidate')}>Reject Disposal</button>}
            {canDecide && selected.disposal_verification_status === 'inspector_reviewed' && <button className="btn btn-green" onClick={() => openActionModal(selected, 'candidate')}>Approve for Disposal</button>}
            {canDecide && selected.disposal_verification_status === 'candidate' && <button className="btn btn-green" onClick={() => openFinalizationModal(selected)}>Finalize Disposal</button>}
          </footer>
        </section>
      </div>}

      <InventoryConfirmModal
        open={Boolean(pendingAction)}
        title={pendingAction ? ACTION_LABELS[pendingAction.status] : 'Update Disposal Verification'}
        message={pendingAction ? (
          pendingAction.status === 'candidate'
            ? `Approve ${pendingAction.assetName} as a disposal candidate and mark the asset as condemned?`
            : `Reject disposal for ${pendingAction.assetName} and hold it for repair assessment? It will remain unavailable for issuance.`
        ) : ''}
        confirmLabel={savingId !== '' ? 'Saving...' : (pendingAction ? ACTION_LABELS[pendingAction.status] : 'Confirm')}
        confirmTone={pendingAction?.status === 'candidate' ? 'btn-green' : 'btn-blue'}
        confirmDisabled={savingId !== '' || !actionRemarks.trim()}
        noteLabel="Validation Remarks"
        noteValue={actionRemarks}
        onNoteChange={setActionRemarks}
        notePlaceholder="Record the basis for this disposal decision."
        noteRequired
        onConfirm={submit}
        onClose={() => {
          if (savingId === '') {
            setPendingAction(null);
            setActionRemarks('');
          }
        }}
      />

      {pendingFinalization ? (
        <div className="modal-overlay confirm-overlay" onClick={closeFinalizationModal}>
          <div className="modal-card confirm-modal inventory-confirm-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>Finalize Disposal</h3>
              <button type="button" className="close-btn" onClick={closeFinalizationModal}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              <p className="confirm-modal-message">
                Finalize disposal for {pendingFinalization.assetName} and mark the asset as disposed?
              </p>
              <div className="inspection-form-grid">
                <div className="form-group">
                  <label>Date Disposed <span className="text-red">*</span></label>
                  <input
                    type="date" max={todayDate()}
                    className="form-control"
                    value={finalizationForm.dateDisposed}
                    onChange={(event) => setFinalizationForm((current) => ({ ...current, dateDisposed: event.target.value }))}
                  />
                </div>
                <div className="form-group">
                  <label>Mode of Disposal <span className="text-red">*</span></label>
                  <select
                    className="form-control"
                    value={finalizationForm.modeOfDisposal}
                    onChange={(event) => setFinalizationForm((current) => ({ ...current, modeOfDisposal: event.target.value }))}
                  >
                    <option value="Destruction">Destruction</option>
                    <option value="Auction">Auction</option>
                    <option value="Donation">Donation</option>
                    <option value="Transfer">Transfer</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
              <div className="form-group" style={{ marginTop: '12px' }}>
                <label>Reference Number <span className="text-red">*</span></label>
                <input
                  type="text"
                  className="form-control"
                  value={finalizationForm.referenceNumber}
                  onChange={(event) => setFinalizationForm((current) => ({ ...current, referenceNumber: event.target.value }))}
                  placeholder="IIRUP, OR, or approval reference"
                />
              </div>
              <div className="form-group" style={{ marginTop: '12px' }}>
                <label>Final Remarks <span className="text-red">*</span></label>
                <textarea
                  className="form-control"
                  rows="3"
                  value={finalizationForm.remarks}
                  onChange={(event) => setFinalizationForm((current) => ({ ...current, remarks: event.target.value }))}
                  placeholder="Record the final disposal basis."
                ></textarea>
              </div>
            </div>
            <div className="modal-footer inventory-modal-actions">
              <button type="button" className="btn btn-gray" onClick={closeFinalizationModal}>Cancel</button>
              <button
                type="button"
                className="btn btn-green"
                onClick={submitFinalization}
                disabled={
                  savingId !== '' ||
                  !finalizationForm.dateDisposed ||
                  !finalizationForm.modeOfDisposal.trim() ||
                  !finalizationForm.referenceNumber.trim() ||
                  !finalizationForm.remarks.trim()
                }
              >
                {savingId !== '' ? 'Finalizing...' : 'Finalize Disposal'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
  return detailOnly ? createPortal(content, document.body) : content;
};

export default DisposalVerification;
