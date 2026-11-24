import SessionScansTable from './SessionScansTable';
import InventoryRescanDialog from './InventoryRescanDialog';
import InventoryAssetFindings from './InventoryAssetFindings';
import './ClerkInventoryScannedAssets.css';
import PaginatedTable from './PaginatedTable';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import {
  formatDateTime,
  InventoryEmptyState,
  InventoryPageHeader,
  InventoryStatusBadge
} from './inventoryPanels/InventoryPanelShared';
import {
  getConditionLabel,
  getConditionTone,
  getDiscrepancyType,
  getExpectedValue,
  getObservedValue,
  useInventoryCountRecords,
  useInventorySessionsData
} from './inventoryPanels/inventoryRoleData';
import { LARAVEL_API_URLS } from './api';

const viewableSessionStatusIds = new Set([13, 16]);

const ClerkInventoryScannedAssets = ({ onNavigate, userInfo, isActive = true, initialView = '', initialYear = '', initialViewKey = 0 }) => {
  const [search, setSearch] = useState('');
  const [rescanTarget, setRescanTarget] = useState(null);
  const [conditionFilter, setConditionFilter] = useState('all');
  const [ownershipFilter, setOwnershipFilter] = useState('team');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedYear, setSelectedYear] = useState('');
  const [selectedHelperSessionId, setSelectedHelperSessionId] = useState('');
  const [scanTab, setScanTab] = useState('all');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [targetSummary, setTargetSummary] = useState({ total: 0, scanned: 0, missing: 0 });
  const [targetRefreshKey, setTargetRefreshKey] = useState(0);
  const scanVersionRef = useRef('');
  const tableWrapperRef = useRef(null);
  const { currentSession, joinedSession, sessions, inventoryYear, refresh: refreshSessions } = useInventorySessionsData(userInfo, { enabled: isActive });
  const mainSessions = sessions.filter(session => session.scope_type === 'all' && !session.parent_inventory_session_id);
  const defaultSession = [currentSession, joinedSession].find(session => session?.scope_type === 'all' && viewableSessionStatusIds.has(Number(session.status_id)))
    || mainSessions.find(session => Number(session.inventory_year) === Number(inventoryYear)) || mainSessions[0];
  const inventoryYears = [...new Set(mainSessions.map(session => Number(session.inventory_year)).filter(Boolean))].sort((left, right) => right - left);
  const activeSession = mainSessions.find(session => String(session.inventory_year) === selectedYear) || defaultSession;
  const activeSessionId = Number(activeSession?.inventory_count_session_id || 0);
  const helperSessions = sessions.filter(session => ['office', 'department'].includes(session.scope_type)
    && Number(session.inventory_year) === Number(activeSession?.inventory_year)
    && (!session.parent_inventory_session_id || Number(session.parent_inventory_session_id) === activeSessionId));
  const activeHelperSession = helperSessions.find(session => String(session.inventory_count_session_id) === selectedHelperSessionId) || helperSessions[0];
  const activeHelperSessionId = String(activeHelperSession?.inventory_count_session_id || '');
  const { records, loading, error, refresh } = useInventoryCountRecords({
    sessionId: activeSessionId,
    view: 'scans',
    enabled: Boolean(activeSessionId) && isActive,
    refreshMs: 0
  });

  useEffect(() => {
    if (!initialViewKey) return;
    if (initialYear) setSelectedYear(String(initialYear));
    setScanTab(initialView === 'scanLog' ? 'scanLog' : 'all');
  }, [initialView, initialYear, initialViewKey]);

  const captureScrollPosition = useCallback(() => ({
    pageX: window.scrollX,
    pageY: window.scrollY,
    tableLeft: tableWrapperRef.current?.scrollLeft || 0,
    tableTop: tableWrapperRef.current?.scrollTop || 0
  }), []);

  const restoreScrollPosition = useCallback((position) => {
    window.requestAnimationFrame(() => {
      window.scrollTo(position.pageX, position.pageY);
      if (tableWrapperRef.current) {
        tableWrapperRef.current.scrollLeft = position.tableLeft;
        tableWrapperRef.current.scrollTop = position.tableTop;
      }
    });
  }, []);

  useEffect(() => {
    if (!loading && activeSessionId && !error) {
      setLastUpdatedAt(new Date());
    }
  }, [activeSessionId, error, loading, records]);

  useEffect(() => {
    if (!activeSessionId || !isActive) {
      scanVersionRef.current = '';
      return undefined;
    }

    let isMounted = true;

    const checkForNewScans = async () => {
      try {
        const response = await axios.get(LARAVEL_API_URLS.inventoryCounts, {
          withCredentials: true,
          params: {
            session_id: activeSessionId,
            view: 'version'
          }
        });

        if (!isMounted) return;

        const version = response.data?.version || {};
        const signature = [
          version.total_scans || 0,
          version.latest_scan_id || 0,
          version.latest_scanned_at || '',
          version.latest_rescan_id || 0,
          version.latest_rescan_reviewed_at || ''
        ].join('|');

        if (!scanVersionRef.current) {
          scanVersionRef.current = signature;
          return;
        }

        if (signature !== scanVersionRef.current) {
          const scrollPosition = captureScrollPosition();
          scanVersionRef.current = signature;
          await refresh({ silent: true });
          setTargetRefreshKey((current) => current + 1);
          setLastUpdatedAt(new Date());
          restoreScrollPosition(scrollPosition);
        }
      } catch {
        // Keep the current table visible if a background freshness check fails.
      }
    };

    checkForNewScans();
    const timer = window.setInterval(checkForNewScans, 12000);

    return () => {
      isMounted = false;
      window.clearInterval(timer);
    };
  }, [activeSessionId, captureScrollPosition, isActive, refresh, restoreScrollPosition]);

  const ownershipRecords = useMemo(() => records.filter((record) => (
    ownershipFilter === 'team'
      || Number(record.scanned_by_user_id || 0) === Number(userInfo?.user_id || 0)
  )), [ownershipFilter, records, userInfo?.user_id]);

  const scanSummary = useMemo(() => {
    const summary = {
      total: ownershipRecords.length,
      matched: 0,
      condition: 0,
      location: 0,
      duplicate: 0,
      unregistered: 0,
      needsReview: 0
    };

    ownershipRecords.forEach((record) => {
      const scanStatus = String(record.scan_status_label || '').toLowerCase();
      if (scanStatus.includes('matched')) summary.matched += 1;
      if (Number(record.is_condition_match) === 0) summary.condition += 1;
      if (Number(record.is_location_match) === 0) summary.location += 1;
      if (Number(record.is_duplicate || 0) === 1) summary.duplicate += 1;
      if (record.asset_id === null || scanStatus.includes('unregistered')) summary.unregistered += 1;
      if (
        Number(record.is_condition_match) === 0
        || Number(record.is_location_match) === 0
        || Number(record.is_duplicate || 0) === 1
        || record.asset_id === null
        || scanStatus.includes('unregistered')
      ) {
        summary.needsReview += 1;
      }
    });

    return summary;
  }, [ownershipRecords]);

  const scannerContributors = useMemo(() => {
    const grouped = new Map();
    ownershipRecords.forEach((record) => {
      const name = record.scanned_by_name || 'Unassigned scanner';
      grouped.set(name, (grouped.get(name) || 0) + 1);
    });

    return [...grouped.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((left, right) => right.count - left.count);
  }, [ownershipRecords]);

  const filteredRecords = useMemo(() => {
    const query = String(search).trim().toLowerCase();

    return ownershipRecords.filter((record) => {
      const matchesSearch = !query || [
        record.asset_name,
        record.property_number,
        record.scanned_location_name,
        record.expected_location_name,
        record.recorded_condition_label,
        record.observed_condition_label,
        record.remarks,
        record.qr_code_string,
        record.scanned_by_name
      ].some((value) => String(value || '').toLowerCase().includes(query));

      const conditionLabel = String(getConditionLabel(record)).toLowerCase();
      const scanStatus = String(record.scan_status_label || '').toLowerCase();
      const matchesStatus = statusFilter === 'all'
        ? true
        : statusFilter === 'matched'
          ? scanStatus.includes('matched')
          : statusFilter === 'duplicate'
            ? Number(record.is_duplicate || 0) === 1
            : statusFilter === 'location'
              ? Number(record.is_location_match) === 0
              : statusFilter === 'condition'
                ? Number(record.is_condition_match) === 0
                : statusFilter === 'unregistered'
                  ? record.asset_id === null || scanStatus.includes('unregistered')
                  : true;
      const matchesCondition = conditionFilter === 'all'
        ? true
        : conditionFilter === 'mismatch'
          ? scanStatus.includes('mismatch') || Number(record.is_duplicate || 0) === 1 || record.asset_id === null || scanStatus.includes('unregistered')
        : conditionLabel === conditionFilter;
      return matchesSearch && matchesStatus && matchesCondition;
    });
  }, [conditionFilter, ownershipRecords, search, statusFilter]);

  const reviewCount = scanSummary.needsReview;

  const handleRefresh = async () => {
    const scrollPosition = captureScrollPosition();
    setRefreshing(true);
    try {
      await refresh();
      setTargetRefreshKey((current) => current + 1);
      setLastUpdatedAt(new Date());
    } finally {
      setRefreshing(false);
      restoreScrollPosition(scrollPosition);
    }
  };

  const getRowClassName = (record) => {
    const scanStatus = String(record.scan_status_label || '').toLowerCase();
    if (record.asset_id === null || scanStatus.includes('unregistered')) return 'inventory-scan-row is-unregistered';
    if (Number(record.is_duplicate || 0) === 1) return 'inventory-scan-row is-duplicate';
    if (Number(record.is_location_match) === 0 || Number(record.is_condition_match) === 0) return 'inventory-scan-row is-mismatch';
    return 'inventory-scan-row is-matched';
  };

  return (
    <div className="app-container inventory-role-page clerk-scanned-assets-page">
      <InventoryPageHeader
        icon="fas fa-list-check"
        title="Scanned Assets"
        subtitle={activeSession
          ? `Assets, scans, and committee findings for ${activeSession.session_name}.`
          : 'Review the live list of scanned records, search by property number, and isolate condition-related findings.'}
      />

      <div className="inventory-scan-summary-grid">
        {[
          { key: 'scope', label: 'Inventory Assets', value: targetSummary.total, icon: 'fas fa-boxes-stacked', tone: 'blue' },
          { key: 'total', label: 'Total Scans', value: scanSummary.total, icon: 'fas fa-qrcode', tone: 'blue' },
          { key: 'matched', label: 'Scanned Assets', value: targetSummary.scanned, icon: 'fas fa-check-circle', tone: 'green' },
          { key: 'missing', label: 'Not Yet Scanned', value: targetSummary.missing, icon: 'fas fa-magnifying-glass', tone: 'yellow' },
          { key: 'review', label: 'Needs Review', value: reviewCount, icon: 'fas fa-triangle-exclamation', tone: 'red' },
          { key: 'condition', label: 'Condition Issues', value: scanSummary.condition, icon: 'fas fa-clipboard-check', tone: 'yellow' }
        ].map((item) => (
          <div className={`inventory-scan-summary-card ${item.tone}`} key={item.key}>
            <span><i className={item.icon}></i></span>
            <div>
              <strong>{item.value}</strong>
              <small>{item.label}</small>
            </div>
          </div>
        ))}
      </div>

      <div className="inventory-scan-section-tabs">
          <div className="inventory-review-tabs" role="tablist" aria-label="Scan tables">
            {[
              ['all', 'Assets & Findings'],
              ['scanLog', 'Scan Log'],
              ['sessionScans', 'Session Scans']
            ].map(([view, label], index, tabs) => (
              <button type="button" role="tab" id={`scans-tab-${view}`} key={view}
                aria-selected={scanTab === view} aria-controls={`scans-panel-${view}`}
                tabIndex={scanTab === view ? 0 : -1}
                className={scanTab === view ? 'active' : ''} onClick={() => setScanTab(view)}
                onKeyDown={event => {
                  const nextIndex = event.key === 'ArrowRight' ? (index + 1) % tabs.length
                    : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
                      : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null;
                  if (nextIndex === null) return;
                  event.preventDefault();
                  setScanTab(tabs[nextIndex][0]);
                  document.getElementById(`scans-tab-${tabs[nextIndex][0]}`)?.focus();
                }}>
                {label}
              </button>
            ))}
          </div>
          <span className="session-scans-info">
            <button type="button" className="session-scans-info-button" aria-label={scanTab === 'sessionScans' ? 'About session scans' : 'About all scans'} aria-describedby="session-scans-info-text">
              <i className="fas fa-circle-info" aria-hidden="true" />
            </button>
            <span className="session-scans-info-tooltip" id="session-scans-info-text" role="tooltip">
              {scanTab === 'sessionScans'
                ? 'Scans within the selected session’s office or department, including scans by other team members.'
                : 'Assets & Findings includes every eligible asset. Scan status and committee findings are recorded separately; use Scan Log for individual scans.'}
            </span>
          </span>
      </div>

      <div className="inventory-context-filters" role="group" aria-label="Inventory filters">
        <span className="inventory-context-label">Inventory</span>
        <label className="inventory-year-filter">Year
          <select className="filter-select" value={activeSession?.inventory_year || ''} disabled={!inventoryYears.length}
            onChange={event => { setSelectedYear(event.target.value); setSelectedHelperSessionId(''); }}>
            {!inventoryYears.length && <option value="">No inventories available</option>}
            {inventoryYears.map(year => <option key={year} value={year}>{year}</option>)}
          </select>
        </label>
        {scanTab === 'sessionScans' && <label className="inventory-helper-session-filter">Session
          <select className="filter-select" value={activeHelperSessionId} disabled={!helperSessions.length}
            onChange={event => setSelectedHelperSessionId(event.target.value)}>
            {!helperSessions.length && <option value="">No sessions for this year</option>}
            {helperSessions.map(session => <option key={session.inventory_count_session_id} value={session.inventory_count_session_id}>{session.session_name} ({session.status_label})</option>)}
          </select>
        </label>}
      </div>
      <div role="tabpanel" id="scans-panel-all" aria-labelledby="scans-tab-all" hidden={scanTab !== 'all'} tabIndex={0}>
        <InventoryAssetFindings key={activeSessionId} sessionId={activeSessionId} isActive={isActive} visible={isActive && scanTab === 'all'} refreshKey={targetRefreshKey} initialView={initialView} initialViewKey={initialViewKey} onNavigate={onNavigate} onSummary={setTargetSummary} onChanged={refreshSessions} onRescan={asset => setRescanTarget({ session_id: activeSessionId, asset_id: asset.asset_id })} />
      </div>
      <div role="tabpanel" id="scans-panel-scanLog" aria-labelledby="scans-tab-scanLog" hidden={scanTab !== 'scanLog'} tabIndex={0}>
      <div className="panel inventory-scan-toolbar">
      <div className="inventory-review-strip">
        <div className="inventory-refresh-status">
          <button
            type="button"
            className="inventory-refresh-icon-btn"
            onClick={handleRefresh}
            disabled={refreshing || !activeSessionId}
            title={lastUpdatedAt ? `Refresh scan data. Last updated ${formatDateTime(lastUpdatedAt)}` : 'Refresh scan data'}
            aria-label="Refresh scan data"
          >
            <i className={`fas ${refreshing ? 'fa-spinner fa-spin' : 'fa-rotate-right'}`}></i>
          </button>
        </div>
      </div>

      <div className="inventory-toolbar-panel">
        <div className="search-input-icon inventory-search">
          <i className="fas fa-search"></i>
          <input
            type="text"
            placeholder="Search asset, property number, location, or remarks"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

          <>
            <select className="filter-select inventory-filter" value={ownershipFilter} onChange={(event) => setOwnershipFilter(event.target.value)}>
              <option value="team">Team Scans</option>
              <option value="mine">My Scans</option>
            </select>

            <select className="filter-select inventory-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">All Statuses</option>
              <option value="matched">Matched</option>
              <option value="duplicate">Duplicate</option>
              <option value="location">Location Mismatch</option>
              <option value="condition">Condition Mismatch</option>
              <option value="unregistered">Unregistered QR</option>
            </select>

            <select className="filter-select inventory-filter" value={conditionFilter} onChange={(event) => setConditionFilter(event.target.value)}>
              <option value="all">All Conditions</option>
              <option value="new">New</option>
              <option value="good">Good</option>
              <option value="fair">Fair</option>
              <option value="poor">Poor</option>
              <option value="unserviceable">Unserviceable</option>
              <option value="mismatch">With Discrepancy</option>
            </select>

          </>
      </div>

      </div>

      {scannerContributors.length > 0 ? (
        <div className="inventory-scanner-contributors" aria-label="Scanner contributions">
          {scannerContributors.slice(0, 6).map((scanner) => (
            <span key={scanner.name}>
              <strong>{scanner.name}</strong>
              {scanner.count} scan{scanner.count === 1 ? '' : 's'}
            </span>
          ))}
        </div>
      ) : null}

      <div className="panel inventory-panel-table">
        <div className="table-wrapper" ref={tableWrapperRef}>
            <PaginatedTable className="custom-table inventory-scanned-assets-table">
              <thead>
                <tr>
                  <th>Asset Name</th>
                  <th>Property Number</th>
                  <th>Scanned Location</th>
                  <th>Observed Condition</th>
                  <th>Expected vs Observed</th>
                  <th>Scan Date/Time</th>
                  <th>Scanned By</th>
                  <th>Remarks</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="10" className="inventory-table-state">Loading scanned assets...</td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan="10" className="inventory-table-state">{error}</td>
                  </tr>
                ) : !activeSessionId ? (
                  <tr>
                    <td colSpan="10">
                      <InventoryEmptyState
                        icon="fas fa-play-circle"
                        title="Start inventory first"
                        description="Scanned asset records will appear after an inventory session is started."
                        onIconClick={() => onNavigate?.('clerkInventorySessions')}
                        iconLabel="Go to Physical Inventory"
                      />
                    </td>
                  </tr>
                ) : filteredRecords.length > 0 ? (
                  filteredRecords.map((record) => (
                    <tr className={getRowClassName(record)} key={record.inventory_count_id}>
                      <td>{record.asset_name || '-'}</td>
                      <td>{record.property_number || record.qr_code_string || '-'}</td>
                      <td>{record.scanned_location_name || '-'}</td>
                      <td>{getConditionLabel(record)}</td>
                      <td>
                        {getDiscrepancyType(record) === 'For Review' ? (
                          <span className="inventory-scan-match-note">No discrepancy</span>
                        ) : (
                          <div className="inventory-expected-observed">
                            <span>{getDiscrepancyType(record)}</span>
                            <strong>Expected: {getExpectedValue(record)}</strong>
                            <strong>Observed: {getObservedValue(record)}</strong>
                          </div>
                        )}
                      </td>
                      <td>{formatDateTime(record.scanned_at)}</td>
                      <td>{record.scanned_by_name || '-'}</td>
                      <td className="inventory-remarks-cell" title={record.remarks || ''}>{record.remarks || '-'}</td>
                      <td>
                        <InventoryStatusBadge
                          label={record.scan_status_label || 'Matched'}
                          tone={getConditionTone(record.scan_status_label)}
                        />
                      </td>
                      <td>{Number(record.asset_id) > 0 && !Number(record.is_duplicate) && <button type="button" className="btn-mini" onClick={() => setRescanTarget({ inventory_count_id: record.inventory_count_id })}><i className="fas fa-qrcode" aria-hidden="true" /> Rescan</button>}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="10" className="inventory-table-state">
                      No scanned asset records match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </PaginatedTable>
        </div>
      </div>

      </div>

      <div role="tabpanel" id="scans-panel-sessionScans" aria-labelledby="scans-tab-sessionScans" hidden={scanTab !== 'sessionScans'} tabIndex={0}>
        <SessionScansTable key={`${activeSessionId}-${activeHelperSessionId}`} inventory={activeSession} selectedSession={activeHelperSession} isActive={isActive && scanTab === 'sessionScans'} refreshKey={targetRefreshKey} onRescan={record => setRescanTarget({ inventory_count_id: record.inventory_count_id })} />
      </div>
      {rescanTarget && isActive && <InventoryRescanDialog target={rescanTarget} onClose={() => setRescanTarget(null)} onSaved={handleRefresh} />}
    </div>
  );
};

export default ClerkInventoryScannedAssets;
