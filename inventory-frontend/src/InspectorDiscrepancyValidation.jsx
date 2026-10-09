import { useMemo, useState } from 'react';
import axios from 'axios';
import './InventoryReviewCompact.css';
import PaginatedTable from './PaginatedTable';
import InventoryRescanReviewQueue from './InventoryRescanReviewQueue';

import { formatInspectorDateTime, selectReviewSession, useInspectorSession } from './inspectorUi';
import { buildInventoryReviewRows } from './inventoryReviewRows';
import { inventoryReviewPeriods, periodReviewRecords, sessionInventoryYear } from './inventoryReviewPeriods';
import { invalidateApiCache, LARAVEL_API_URLS } from './api';
import { InventoryConfirmModal, InventoryPageHeader, InventoryStatusBadge, InventoryToast, usePanelToast } from './inventoryPanels/InventoryPanelShared';
import { useInventoryCountRecords } from './inventoryPanels/inventoryRoleData';

const InventoryReviewQueue = ({ isActive, sessionData, selectedYear, setSelectedYear }) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState(['active', 'completed', 'all', 'pending', 'recheck', 'confirmed', 'rejected'].includes(sessionData.reviewFilter) ? sessionData.reviewFilter : 'active');
  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState('confirmed');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const { sessions: allSessions, activeSessionId: requestedSessionId, loading: sessionsLoading, error: sessionError, refresh: refreshSessions } = sessionData;
  const reviewData = useInventoryCountRecords({
    sessionId: 0, view: 'review', enabled: isActive, refreshMs: 12000
  });
  const { records, loading: recordsLoading, error: recordsError, refresh } = reviewData;
  const currentYear = sessionData.inventoryYear || new Date().getFullYear();
  const periods = inventoryReviewPeriods(allSessions, records, currentYear);
  const year = periods.includes(selectedYear) ? selectedYear : currentYear;
  const sessions = useMemo(() => allSessions.filter(session => sessionInventoryYear(session) === year), [allSessions, year]);
  const activeSessionId = sessions.some(session => Number(session.inventory_count_session_id) === Number(requestedSessionId)) ? requestedSessionId : 0;
  const loading = sessionsLoading || recordsLoading;
  const error = sessionError || recordsError;
  const { toast, showToast } = usePanelToast();
  const rows = useMemo(() => buildInventoryReviewRows(periodReviewRecords(records, sessions, activeSessionId)).map(row => {
    const session = sessions.find(item => Number(item.inventory_count_session_id) === Number(row.inventory_count_session_id));
    return { ...row, session_name: row.session_name || session?.session_name || `Session #${row.inventory_count_session_id}`, session_scope: session?.scope_label || row.asset_office_name || 'Office not recorded' };
  }), [records, sessions, activeSessionId]);
  const activeCount = rows.filter(row => row.review.needsReview).length;
  const filtered = rows.filter(row => {
    const matchesStatus = statusFilter === 'all' || (statusFilter === 'active' ? row.review.needsReview : statusFilter === 'completed' ? ['confirmed', 'rejected'].includes(row.review.status) : row.review.status === statusFilter);
    const query = search.trim().toLowerCase();
    return matchesStatus && (typeFilter === 'all' || row.type.includes(typeFilter)) &&
      (!query || [row.asset_name, row.property_number, row.scanned_by_name, row.review_remarks, row.remarks, row.session_name, row.session_scope].some(value => String(value || '').toLowerCase().includes(query)));
  });
  const openReview = row => { setSelected(row); setDecision('confirmed'); setRemarks(''); };
  const runAction = async () => {
    if (!selected || saving || !remarks.trim()) return;
    if (!rows.find(row => row.key === selected.key)?.review.needsReview) {
      setSelected(null);
      showToast('This finding has already been reviewed. Updating the saved decision.', 'error');
      await refresh();
      return;
    }
    setSaving(true);
    try {
      const response = await axios.post(LARAVEL_API_URLS.inventoryCounts, {
        action: 'review_finding', inventory_count_id: Number(selected.inventory_count_id), issue_type: selected.issue_type,
        status: decision, validation_remarks: remarks.trim()
      }, { withCredentials: true });
      invalidateApiCache(LARAVEL_API_URLS.inventoryCounts);
      invalidateApiCache(LARAVEL_API_URLS.inventorySessions);
      showToast(response.data?.message || 'Inventory finding reviewed.');
      setSelected(null);
      await Promise.all([refresh(), refreshSessions()]);
    } catch (requestError) {
      showToast(requestError.response?.data?.message || 'Unable to save review.', 'error');
      if (requestError.response?.status === 409) { setSelected(null); await refresh(); }
    } finally { setSaving(false); }
  };
  return <div className="app-container inventory-role-page">
    <InventoryToast toast={toast} />
    <InventoryPageHeader icon="fas fa-clipboard-check" title="Inventory Review" subtitle="Review inventory findings and view completed decisions." />
    <section className="panel inventory-review-compact">
    <InventoryRescanReviewQueue isActive={isActive} onChanged={() => { refresh(); refreshSessions(); }} />
    <div className="inventory-toolbar-panel">
      {periods.length > 1 ? <label>Inventory period<select value={year} disabled={loading || saving} onChange={event => { setSelectedYear(Number(event.target.value)); setStatusFilter('active'); selectReviewSession(0, 'active'); }}>
        {periods.map(period => <option key={period} value={period}>{period === currentYear ? `Current inventory — ${period}` : `Previous inventory — ${period}`}</option>)}
      </select></label> : <span>Current inventory — {currentYear}</span>}
    </div>
    <div className="inventory-toolbar-panel">
      <label>Review session<select value={activeSessionId} onChange={event => selectReviewSession(event.target.value, statusFilter)} disabled={sessionsLoading || saving}>
        <option value="0">All sessions</option>
        {sessions.map(session => <option key={session.inventory_count_session_id} value={session.inventory_count_session_id}>{session.session_name || `Session #${session.inventory_count_session_id}`}</option>)}
      </select></label>
      <label className="inventory-search">Search assets<input type="search" placeholder="Asset, property number, session, or office" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <label>Issue type<select value={typeFilter} onChange={event => setTypeFilter(event.target.value)}>
        <option value="all">All issue types</option>{['Condition Mismatch', 'Location Mismatch', 'Duplicate Scan', 'Missing / Unregistered'].map(type => <option key={type}>{type}</option>)}
      </select></label>
      <label>Review status<select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
        <option value="active">Needs Review</option>
        <option value="completed">Completed</option>
        <option value="all">All statuses</option>
        <option value="pending">Pending</option>
        <option value="recheck">Recheck requested</option>
        <option value="confirmed">Verified</option>
        <option value="rejected">Rejected</option>      </select></label>
      <button className="btn btn-gray" onClick={() => { setSearch(''); setTypeFilter('all'); setStatusFilter('active'); selectReviewSession(0, 'active'); }}>Clear filters</button>
    </div>
    <div className="inventory-review-results">
      <div className="panel-header-row"><h3>Inventory findings</h3><span className="inspector-review-complete">{loading ? 'Loading findings...' : `${activeCount} need review · ${rows.filter(row => ["confirmed", "rejected"].includes(row.review.status)).length} completed · ${filtered.length} shown`}</span></div>
      {error ? <div className="inventory-table-state" role="alert">{error} <button className="btn-mini" onClick={() => { refreshSessions(); refresh(); }}>Retry</button></div> :
        <div className="table-wrapper"><PaginatedTable className="custom-table" loading={loading} hidePaginationWhenEmpty>
          <thead><tr><th>Asset</th><th>Session / Office</th><th>Issue</th><th>Recorded value</th><th>Observed value</th><th>Status</th><th>Reviewer / remarks</th><th>Action</th></tr></thead>
          <tbody>{loading ? <tr><td colSpan="8" className="inventory-table-state">Loading inventory findings...</td></tr> : filtered.length ? filtered.map(row => <tr key={row.key}>
            <td className="inspector-session-name"><button type="button" className="inspector-text-link" disabled={saving} onClick={() => openReview(row)}>{row.asset_name || 'Unregistered asset'}</button><small>{row.property_number || row.qr_code_string || '-'}</small></td>
            <td className="inspector-session-name"><button type="button" className="inspector-text-link" title="Filter findings to this session" disabled={saving} onClick={() => selectReviewSession(row.inventory_count_session_id, statusFilter)}>{row.session_name}</button><small>{row.session_scope}</small></td>
            <td>{row.type}</td><td>{row.expected || '-'}</td><td className="inspector-observed">{row.observed || '-'}</td>
            <td><InventoryStatusBadge label={row.review.label} tone={row.review.tone} /></td>
            <td className="inspector-findings">{row.reviewer?.trim() || (row.review.needsReview ? 'Awaiting review' : 'Reviewer not recorded')}<small>{row.review_remarks || '-'}</small></td>
            <td><button className="btn-mini" disabled={saving} onClick={() => openReview(row)}>{row.review.needsReview ? 'Review' : 'View decision'}</button></td>
          </tr>) : <tr><td colSpan="8"><div className="inventory-table-state inspector-empty"><strong>{!rows.length ? 'No inventory findings in this period and session.' : statusFilter === 'active' && !search && typeFilter === 'all' ? 'No findings need review.' : 'No findings match your filters.'}</strong>{rows.some(row => ['confirmed', 'rejected'].includes(row.review.status)) && <button type="button" className="btn-mini" onClick={() => { setSearch(''); setTypeFilter('all'); setStatusFilter('completed'); }}>View completed decisions</button>}</div></td></tr>}</tbody>
        </PaginatedTable></div>}
    </div>
    </section>

    <InventoryConfirmModal open={Boolean(selected)} title={selected?.review.needsReview ? 'Review inventory finding' : 'Review decision'}
      message={selected ? `${selected.asset_name || 'Unregistered asset'} - ${selected.property_number || selected.qr_code_string || ''}` : ''}
      confirmLabel={selected?.review.needsReview ? (saving ? 'Saving...' : decision === 'confirmed' ? selected.issue_type === 'condition' ? 'Approve condition' : 'Verify finding' : decision === 'rejected' ? 'Reject finding' : 'Request recheck') : 'Close'}
      confirmTone={decision === 'rejected' ? 'btn-red' : decision === 'recheck' ? 'btn-gray' : 'btn-green'}
      confirmDisabled={saving || (selected?.review.needsReview && !remarks.trim())}
      noteLabel="Review remarks" noteValue={remarks} onNoteChange={selected?.review.needsReview ? setRemarks : undefined} noteRequired
      notePlaceholder="Explain your decision based on the inspection findings."
      onConfirm={selected?.review.needsReview ? runAction : () => setSelected(null)} onClose={() => { if (!saving) setSelected(null); }}>
      {selected && <div className="inspector-finding-detail">
        <dl><div><dt>Session</dt><dd>{selected.session_name}</dd></div><div><dt>Office / scope</dt><dd>{selected.session_scope}</dd></div><div><dt>Issue</dt><dd>{selected.type}</dd></div><div><dt>Recorded value</dt><dd>{selected.expected || '-'}</dd></div><div><dt>Observed value</dt><dd>{selected.observed || '-'}</dd></div>
          <div><dt>Scanned by</dt><dd>{selected.scanned_by_name || '-'}</dd></div><div><dt>Scanned at</dt><dd>{formatInspectorDateTime(selected.scanned_at)}</dd></div><div><dt>Clerk remarks</dt><dd>{selected.remarks || '-'}</dd></div>
          <div><dt>Review status</dt><dd><InventoryStatusBadge label={selected.review.label} tone={selected.review.tone} /></dd></div>
          <div><dt>Reviewed by</dt><dd>{selected.reviewer?.trim() || 'Not recorded'}</dd></div>
          <div><dt>Next step</dt><dd>{selected.review.status === 'recheck' ? 'The inventory clerk rechecks the finding before another review.' : selected.review.needsReview ? 'Verify the evidence and record your review decision below.' : 'This decision is recorded. Any repair, return, or disposal continues through its own workflow.'}</dd></div>
          {selected.review_remarks && <div><dt>Previous decision remarks</dt><dd>{selected.review_remarks}</dd></div>}
        </dl>
        {selected.review.needsReview && <label>Decision<select value={decision} disabled={saving} onChange={event => setDecision(event.target.value)}>
          <option value="confirmed">{selected.issue_type === 'condition' ? 'Approve condition finding' : 'Verify finding'}</option><option value="rejected">Reject finding</option><option value="recheck">Request recheck</option>
        </select></label>}
      </div>}
    </InventoryConfirmModal>
  </div>;
};

export default function InventoryReview({ userInfo, isActive = true, initialTab, onNavigate }) {
  const [selectedYear, setSelectedYear] = useState(null);
  const sessionData = useInspectorSession(userInfo, isActive, { allSessions: true });
  return <InventoryReviewQueue key={`${sessionData.activeSessionId}:${sessionData.selectionVersion}:${initialTab || 'active'}`} selectedYear={selectedYear} setSelectedYear={setSelectedYear} initialTab={initialTab} onNavigate={onNavigate} sessionData={sessionData} isActive={isActive} />;
}
