import PaginatedTable from './PaginatedTable';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import './ClerkInventoryDiscrepancyPreview.css';
import SessionDetailsModal from './SessionDetailsModal';
import { useEffect, useMemo, useState } from 'react';
import {
  formatDateTime,
  InventoryEmptyState,
  InventoryPageHeader,
  InventoryStatusBadge,
  InventorySummaryCards
} from './inventoryPanels/InventoryPanelShared';
import {
  getDiscrepancyType,
  getExpectedValue,
  getObservedValue,
  useInventoryCountRecords,
  useInventorySessionsData
} from './inventoryPanels/inventoryRoleData';

const viewableSessionStatusIds = new Set([13, 16]);

const normalize = (value) => String(value || '').trim().toLowerCase();

const getIssueKey = (record = {}) => {
  const type = getDiscrepancyType(record);
  if (type === 'Location Mismatch') return 'location';
  if (type === 'Condition Mismatch') return 'condition';
  if (type === 'Duplicate Scan') return 'duplicate';
  if (type === 'Missing / Unregistered') return 'unregistered';
  return 'review';
};

const getIssueTone = (issueKey) => {
  if (issueKey === 'location') return 'blue';
  if (issueKey === 'condition') return 'red';
  if (issueKey === 'duplicate') return 'yellow';
  if (issueKey === 'unregistered') return 'red';
  return 'yellow';
};

const getSeverity = (record = {}) => {
  const issueKey = getIssueKey(record);
  if (issueKey === 'unregistered' || issueKey === 'duplicate') return { label: 'High', tone: 'red' };
  if (issueKey === 'location') return { label: 'Medium', tone: 'yellow' };
  if (issueKey === 'condition') return { label: 'Medium', tone: 'blue' };
  return { label: 'Low', tone: 'green' };
};

const uniqueSortedOptions = (items) => [...new Set(items.map((item) => String(item || '').trim()).filter(Boolean))]
  .sort((left, right) => left.localeCompare(right));

const ClerkInventoryDiscrepancyPreview = ({ userInfo, isActive = true, initialIssue = '', initialIssueKey = 0 }) => {
  const [search, setSearch] = useState('');
  const [issueFilter, setIssueFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [scannerFilter, setScannerFilter] = useState('all');
  const [ownershipFilter, setOwnershipFilter] = useState('team');
  const [selectedSessionId, setSelectedSessionId] = useState(0);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [moreFilters, setMoreFilters] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [freshness, setFreshness] = useState(null);
  const { sessions, currentSession, joinedSessionId, joinedSession } = useInventorySessionsData(userInfo, { enabled: isActive });
  const currentStatusId = Number(currentSession?.status_id || 0);
  const joinedStatusId = Number(joinedSession?.status_id || 0);
  const activeSession = viewableSessionStatusIds.has(currentStatusId)
    ? currentSession
    : viewableSessionStatusIds.has(joinedStatusId)
      ? joinedSession
      : joinedSession;
  const defaultSessionId = Number(activeSession?.inventory_count_session_id || joinedSessionId || 0);
  const activeSessionId = Number(selectedSessionId || defaultSessionId || 0);
  const selectedSession = sessions.find((session) => Number(session.inventory_count_session_id) === activeSessionId) || activeSession;
  const { records, loading, error, refresh } = useInventoryCountRecords({
    sessionId: activeSessionId,
    view: 'discrepancies',
    enabled: Boolean(activeSessionId) && isActive,
    refreshMs: 15000
  });

  useEffect(() => {
    if (!isActive || !activeSessionId || loading || error) return undefined;
    let cancelled = false;
    axios.get(LARAVEL_API_URLS.inventoryCounts, { withCredentials: true, params: { session_id: activeSessionId, view: 'version' } })
      .then(response => { if (!cancelled) setFreshness({ sessionId: activeSessionId, scans: Number(response.data?.version?.total_scans || 0), at: new Date() }); })
      .catch(() => { if (!cancelled) setFreshness(null); });
    return () => { cancelled = true; };
  }, [activeSessionId, isActive, records, loading, error]);
  const handleRefresh = async () => {
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  };
  const hasFilters = Boolean(search.trim() || issueFilter !== 'all' || statusFilter !== 'all' || locationFilter !== 'all' || scannerFilter !== 'all' || ownershipFilter !== 'team');
  const chooseIssue = issue => { clearFilters(); setIssueFilter(issue); };

  useEffect(() => {
    if (!initialIssueKey) return;

    if (['all', 'location', 'condition', 'duplicate', 'unregistered'].includes(initialIssue)) {
      setIssueFilter(initialIssue);
      setStatusFilter('all');
    }
  }, [initialIssue, initialIssueKey]);

  useEffect(() => {
    if (!selectedSessionId || sessions.some((session) => Number(session.inventory_count_session_id) === Number(selectedSessionId))) {
      return;
    }

    setSelectedSessionId(0);
  }, [selectedSessionId, sessions]);

  const clearFilters = () => {
    setSearch('');
    setIssueFilter('all');
    setStatusFilter('all');
    setLocationFilter('all');
    setScannerFilter('all');
    setOwnershipFilter('team');
  };

  const handleSessionChange = (sessionId) => {
    setSelectedRecord(null);
    setSelectedSessionId(Number(sessionId || 0));
    clearFilters();
  };

  const summary = useMemo(() => records.reduce((totals, record) => {
    const issueKey = getIssueKey(record);
    totals.total += 1;
    totals[issueKey] = (totals[issueKey] || 0) + 1;
    if (normalize(record.discrepancy_status || 'pending') === 'pending') totals.pending += 1;
    return totals;
  }, {
    total: 0,
    location: 0,
    condition: 0,
    duplicate: 0,
    unregistered: 0,
    review: 0,
    pending: 0
  }), [records]);

  const locationOptions = useMemo(() => uniqueSortedOptions(records.flatMap((record) => [
    record.expected_location_name,
    record.scanned_location_name
  ])), [records]);

  const scannerOptions = useMemo(() => uniqueSortedOptions(records.map((record) => record.scanned_by_name || 'Unassigned scanner')), [records]);

  const statusOptions = useMemo(() => uniqueSortedOptions(records.map((record) => record.discrepancy_status || 'pending')), [records]);

  const cards = [
    {
      key: 'total',
      title: 'Total Discrepancies',
      value: summary.total,
      caption: 'Findings that need checking',
      icon: 'fas fa-triangle-exclamation',
      tone: 'orange',
      percent: summary.total > 0 ? 72 : 20,
      active: issueFilter === 'all',
      onClick: () => chooseIssue('all')
    },
    {
      key: 'location',
      title: 'Location Mismatch',
      value: summary.location,
      caption: 'Observed location differs',
      icon: 'fas fa-map-marker-alt',
      tone: 'blue',
      percent: summary.location > 0 ? 62 : 20,
      active: issueFilter === 'location',
      onClick: () => chooseIssue('location')
    },
    {
      key: 'condition',
      title: 'Condition Mismatch',
      value: summary.condition,
      caption: 'Observed condition differs',
      icon: 'fas fa-tools',
      tone: 'green',
      percent: summary.condition > 0 ? 64 : 20,
      active: issueFilter === 'condition',
      onClick: () => chooseIssue('condition')
    },
    {
      key: 'duplicate',
      title: 'Duplicate Scans',
      value: summary.duplicate,
      caption: 'Assets scanned more than once',
      icon: 'fas fa-copy',
      tone: 'yellow',
      percent: summary.duplicate > 0 ? 54 : 20,
      active: issueFilter === 'duplicate',
      onClick: () => chooseIssue('duplicate')
    },
    {
      key: 'unregistered',
      title: 'Unregistered QR',
      value: summary.unregistered,
      caption: 'QR not matched to an asset',
      icon: 'fas fa-box-open',
      tone: 'red',
      percent: summary.unregistered > 0 ? 58 : 20,
      active: issueFilter === 'unregistered',
      onClick: () => chooseIssue('unregistered')
    },
    {
      key: 'pending',
      title: 'Pending Review',
      value: summary.pending,
      caption: 'Awaiting Inspector review',
      icon: 'fas fa-hourglass-half',
      tone: 'orange',
      percent: summary.pending > 0 ? 68 : 20,
      active: statusFilter === 'pending',
      onClick: () => { clearFilters(); setStatusFilter('pending'); }
    }
  ];

  const filteredRecords = useMemo(() => {
    const query = normalize(search);

    return records.filter((record) => {
      const issueKey = getIssueKey(record);
      const status = normalize(record.discrepancy_status || 'pending');
      const scanner = String(record.scanned_by_name || 'Unassigned scanner').trim();
      const expectedLocation = String(record.expected_location_name || '').trim();
      const scannedLocation = String(record.scanned_location_name || '').trim();
      const matchesSearch = !query || [
        record.asset_name,
        record.property_number,
        record.qr_code_string,
        expectedLocation,
        scannedLocation,
        record.recorded_condition_label,
        record.observed_condition_label,
        record.scanned_by_name,
        record.remarks,
        record.scan_status_label
      ].some((value) => normalize(value).includes(query));
      const matchesIssue = issueFilter === 'all' || issueKey === issueFilter;
      const matchesStatus = statusFilter === 'all' || status === statusFilter;
      const matchesLocation = locationFilter === 'all' || expectedLocation === locationFilter || scannedLocation === locationFilter;
      const matchesScanner = scannerFilter === 'all' || scanner === scannerFilter;
      const matchesOwnership = ownershipFilter === 'team' || Number(record.scanned_by_user_id || 0) === Number(userInfo?.user_id || 0);

      return matchesSearch && matchesIssue && matchesStatus && matchesLocation && matchesScanner && matchesOwnership;
    });
  }, [issueFilter, locationFilter, ownershipFilter, records, scannerFilter, search, statusFilter, userInfo?.user_id]);

  return (
    <div className="app-container inventory-role-page discrepancy-preview-page">
      <InventoryPageHeader
        icon="fas fa-search"
        title="Discrepancy Preview"
        subtitle={selectedSession
          ? `Review discrepancy findings for ${selectedSession.session_name}.`
          : 'Review inventory findings and follow up on Inspector review.'}
        actions={<div className="discrepancy-refresh"><small>{!error && freshness?.sessionId === activeSessionId ? `Updated ${formatDateTime(freshness.at)}` : 'Waiting for current data'}</small><button className="btn btn-gray" disabled={loading || refreshing || !activeSessionId} onClick={handleRefresh}>{refreshing ? 'Refreshing...' : 'Refresh'}</button></div>}
      />

      <InventorySummaryCards cards={cards.map(card => ({ ...card, showProgress: false, value: loading ? '…' : error ? '—' : card.value, active: card.key === 'pending' ? statusFilter === 'pending' : statusFilter === 'all' && card.active }))} />

      <div className="panel inventory-toolbar-panel">
        <div className="search-input-icon inventory-search">
          <i className="fas fa-search"></i>
          <input
            type="text"
            placeholder="Search asset, property number, location, scanner, or remarks"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select className="filter-select inventory-filter" value={activeSessionId || ''} onChange={(event) => handleSessionChange(event.target.value)}>
          <option value="">Current Session</option>
          {sessions.map((session) => (
            <option value={session.inventory_count_session_id} key={session.inventory_count_session_id}>
              {session.session_name}
            </option>
          ))}
        </select>


        <select className="filter-select inventory-filter" value={issueFilter} onChange={(event) => setIssueFilter(event.target.value)}>
          <option value="all">All Issues</option>
          <option value="location">Location Mismatch</option>
          <option value="condition">Condition Mismatch</option>
          <option value="duplicate">Duplicate Scan</option>
          <option value="unregistered">Unregistered QR</option>
        </select>

        <select className="filter-select inventory-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="all">All Statuses</option>
          {uniqueSortedOptions(['pending', ...statusOptions]).map((status) => (
            <option value={normalize(status)} key={status}>{status}</option>
          ))}
        </select>

        <button type="button" className="btn btn-gray" aria-expanded={moreFilters} aria-controls="discrepancy-more-filters" onClick={() => setMoreFilters(value => !value)}>More Filters{locationFilter !== 'all' || scannerFilter !== 'all' || ownershipFilter !== 'team' ? ' •' : ''}</button>
        {hasFilters && <button type="button" className="btn btn-gray" onClick={clearFilters}>Clear Filters</button>}
        <div id="discrepancy-more-filters" className="discrepancy-more-filters" hidden={!moreFilters}>
        <select aria-label="Scan ownership" className="filter-select inventory-filter" value={ownershipFilter} onChange={(event) => setOwnershipFilter(event.target.value)}>
          <option value="team">Team Scans</option><option value="mine">My Scans</option>
        </select>
        <select aria-label="Location" className="filter-select inventory-filter" value={locationFilter} onChange={(event) => setLocationFilter(event.target.value)} disabled={locationOptions.length === 0}>
          <option value="all">All Locations</option>
          {locationOptions.map((location) => (
            <option value={location} key={location}>{location}</option>
          ))}
        </select>

        <select className="filter-select inventory-filter" value={scannerFilter} onChange={(event) => setScannerFilter(event.target.value)} disabled={scannerOptions.length === 0}>
          <option value="all">All Scanners</option>
          {scannerOptions.map((scanner) => (
            <option value={scanner} key={scanner}>{scanner}</option>
          ))}
        </select>

        </div>
      </div>

      <div className="panel inventory-panel-table">
        <div className="panel-header-row">
          <h3>Findings</h3>
          <InventoryStatusBadge label={`${filteredRecords.length} shown`} tone={filteredRecords.length > 0 ? 'yellow' : 'green'} />
        </div>

        <div className="table-wrapper">
          <PaginatedTable className="custom-table inventory-discrepancy-table">
            <thead>
              <tr>
                <th>Issue</th>
                <th>Asset / Property Number</th>
                <th>Expected / Observed</th>
                <th>Severity</th>
                <th>Scanned By</th>
                <th>Scan Date/Time</th>
                <th>Review Result</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="inventory-table-state">Loading discrepancy preview...</td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="8" className="inventory-table-state">{error}</td>
                </tr>
              ) : !activeSessionId ? (
                <tr>
                  <td colSpan="8">
                    <InventoryEmptyState
                      icon="fas fa-play-circle"
                      title="Start inventory first"
                      description="Discrepancy findings will appear after an inventory session is started."
                    />
                  </td>
                </tr>
              ) : filteredRecords.length > 0 ? (
                filteredRecords.map((record) => {
                  const issueKey = getIssueKey(record);
                  const severity = getSeverity(record);
                  return (
                    <tr key={record.inventory_count_id}>
                      <td>
                        <InventoryStatusBadge label={getDiscrepancyType(record)} tone={getIssueTone(issueKey)} />
                      </td>
                      <td><strong>{record.asset_name || '-'}</strong><small>{record.property_number || record.qr_code_string || '-'}</small></td>
                      <td><div><strong>Expected:</strong> {getExpectedValue(record)}</div><div><strong>Observed:</strong> {getObservedValue(record)}</div></td>
                      <td>
                        <InventoryStatusBadge label={severity.label} tone={severity.tone} />
                      </td>
                      <td>{record.scanned_by_name || '-'}</td>
                      <td>{formatDateTime(record.scanned_at)}</td>
                      <td>
                        <InventoryStatusBadge label={record.discrepancy_status || 'Pending'} tone={normalize(record.discrepancy_status) === 'pending' ? 'yellow' : 'blue'} />
                        {record.discrepancy_verified_by_name ? (
                          <div className="inventory-review-result-note">By {record.discrepancy_verified_by_name}</div>
                        ) : null}
                      </td>
                      <td>
                        <button type="button" className="btn-mini" onClick={() => setSelectedRecord(record)}>
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="8">
                    <InventoryEmptyState
                      icon={records.length > 0 ? 'fas fa-filter' : freshness?.sessionId === activeSessionId && freshness.scans > 0 ? 'fas fa-check-circle' : 'fas fa-qrcode'}
                      title={records.length > 0 ? 'No findings match these filters' : freshness?.sessionId !== activeSessionId ? 'No discrepancy records available' : freshness.scans === 0 ? 'No scans yet' : 'No discrepancies detected in recorded scans'}
                      description={records.length > 0 ? 'Clear or adjust the filters to see other findings.' : freshness?.sessionId !== activeSessionId ? 'Refresh to check the current scan activity.' : freshness.scans === 0 ? 'Start scanning to identify discrepancies.' : 'Continue counting the remaining assets. This does not mean the inventory is complete.'}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </PaginatedTable>
        </div>
      </div>

      {selectedRecord ? (
        <SessionDetailsModal label="Discrepancy details" onClose={() => setSelectedRecord(null)}>
          <div className="inventory-discrepancy-modal discrepancy-modal-content">
            <div className="modal-header">
              <h3>Discrepancy Details</h3>
              <button type="button" className="close-btn" onClick={() => setSelectedRecord(null)} aria-label="Close discrepancy details">
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="modal-body">
              <div className="inventory-discrepancy-detail-head">
                <InventoryStatusBadge label={getDiscrepancyType(selectedRecord)} tone={getIssueTone(getIssueKey(selectedRecord))} />
                <span>{formatDateTime(selectedRecord.scanned_at)}</span>
              </div>
              <dl className="inventory-detail-list inventory-discrepancy-detail-list">
                <div><dt>Asset</dt><dd>{selectedRecord.asset_name || '-'}</dd></div>
                <div><dt>Property No.</dt><dd>{selectedRecord.property_number || selectedRecord.qr_code_string || '-'}</dd></div>
                <div><dt>Expected</dt><dd>{getExpectedValue(selectedRecord)}</dd></div>
                <div><dt>Observed</dt><dd>{getObservedValue(selectedRecord)}</dd></div>
                <div><dt>Severity</dt><dd>{getSeverity(selectedRecord).label}</dd></div>
                <div><dt>Expected Location</dt><dd>{selectedRecord.expected_location_name || '-'}</dd></div>
                <div><dt>Scanned Location</dt><dd>{selectedRecord.scanned_location_name || '-'}</dd></div>
                <div><dt>Recorded Condition</dt><dd>{selectedRecord.recorded_condition_label || '-'}</dd></div>
                <div><dt>Observed Condition</dt><dd>{selectedRecord.observed_condition_label || '-'}</dd></div>
                <div><dt>Scanned By</dt><dd>{selectedRecord.scanned_by_name || '-'}</dd></div>
                <div><dt>Remarks</dt><dd>{selectedRecord.remarks || '-'}</dd></div>
                <div><dt>Review Status</dt><dd>{selectedRecord.discrepancy_status || 'Pending'}</dd></div>
                <div><dt>Reviewed By</dt><dd>{selectedRecord.discrepancy_verified_by_name || '-'}</dd></div>
                <div><dt>Review Remarks</dt><dd>{selectedRecord.discrepancy_remarks || '-'}</dd></div>
                <div><dt>Last Updated</dt><dd>{formatDateTime(selectedRecord.updated_at)}</dd></div>
              </dl>
            </div>
            <div className="modal-footer inventory-modal-actions">
              <button type="button" className="btn btn-gray" onClick={() => setSelectedRecord(null)}>Close</button>
            </div>
          </div>
        </SessionDetailsModal>
      ) : null}
    </div>
  );
};

export default ClerkInventoryDiscrepancyPreview;
