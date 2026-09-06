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

const sessionQrValue = (sessionId) => `PCPE_SESSION:${sessionId}`;

const sessionQrImageUrl = (sessionId, size = 180) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(sessionQrValue(sessionId))}`;

const viewableSessionStatusIds = new Set([13, 16]);

const ClerkInventoryScannedAssets = ({ onNavigate, userInfo, isActive = true, initialView = '', initialViewKey = 0 }) => {
  const [search, setSearch] = useState('');
  const [conditionFilter, setConditionFilter] = useState('all');
  const [ownershipFilter, setOwnershipFilter] = useState('team');
  const [statusFilter, setStatusFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [workView, setWorkView] = useState('scanLog');
  const [showHelperQr, setShowHelperQr] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [targetAssets, setTargetAssets] = useState([]);
  const [targetSummary, setTargetSummary] = useState({ total: 0, scanned: 0, missing: 0 });
  const [targetLoading, setTargetLoading] = useState(false);
  const [targetError, setTargetError] = useState('');
  const [targetRefreshKey, setTargetRefreshKey] = useState(0);
  const scanVersionRef = useRef('');
  const tableWrapperRef = useRef(null);
  const { currentSession, joinedSessionId, joinedSession } = useInventorySessionsData(userInfo, { enabled: isActive });
  const currentStatusId = Number(currentSession?.status_id || 0);
  const joinedStatusId = Number(joinedSession?.status_id || 0);
  const activeSession = viewableSessionStatusIds.has(currentStatusId)
    ? currentSession
    : viewableSessionStatusIds.has(joinedStatusId)
      ? joinedSession
      : joinedSession;
  const activeSessionId = Number(activeSession?.inventory_count_session_id || 0);
  const { records, loading, error, refresh } = useInventoryCountRecords({
    sessionId: activeSessionId,
    view: 'scans',
    enabled: Boolean(activeSessionId) && isActive,
    refreshMs: 0
  });
  const countIsStarted = Number(activeSession?.status_id || 0) === 13;
  const helperQrCode = activeSessionId ? sessionQrValue(activeSessionId) : '';

  useEffect(() => {
    if (!initialViewKey) return;
    if (initialView === 'toScan') {
      setWorkView('toScan');
      setStatusFilter('all');
      setConditionFilter('all');
      return;
    }
    if (initialView === 'scanLog') {
      setWorkView('scanLog');
    }
  }, [initialView, initialViewKey]);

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
      setTargetAssets([]);
      setTargetSummary({ total: 0, scanned: 0, missing: 0 });
      setTargetError('');
      setTargetLoading(false);
      return undefined;
    }

    let isMounted = true;

    const loadTargetAssets = async () => {
      const scrollPosition = captureScrollPosition();
      setTargetLoading(true);
      try {
        const response = await axios.get(LARAVEL_API_URLS.inventorySessions, {
          withCredentials: true,
          params: {
            mode: 'target-assets',
            session_id: activeSessionId
          }
        });

        if (!isMounted) return;
        setTargetAssets(Array.isArray(response.data?.assets) ? response.data.assets : []);
        setTargetSummary({
          total: Number(response.data?.summary?.total || 0),
          scanned: Number(response.data?.summary?.scanned || 0),
          missing: Number(response.data?.summary?.missing || 0)
        });
        setTargetError('');
      } catch (fetchError) {
        if (!isMounted) return;
        setTargetAssets([]);
        setTargetSummary({ total: 0, scanned: 0, missing: 0 });
        setTargetError(fetchError?.response?.data?.message || 'Unable to load scoped assets.');
      } finally {
        if (isMounted) {
          setTargetLoading(false);
          restoreScrollPosition(scrollPosition);
        }
      }
    };

    loadTargetAssets();

    return () => {
      isMounted = false;
    };
  }, [activeSessionId, captureScrollPosition, isActive, restoreScrollPosition, targetRefreshKey]);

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
          version.latest_scanned_at || ''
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

  const locationOptions = useMemo(() => {
    const sourceItems = workView === 'scanLog' ? ownershipRecords : targetAssets;
    const locations = new Set();

    sourceItems.forEach((item) => {
      const location = String(
        workView === 'scanLog'
          ? item.scanned_location_name || item.expected_location_name || ''
          : item.expected_location_name || ''
      ).trim();

      if (location && location !== '-') {
        locations.add(location);
      }
    });

    return [...locations].sort((left, right) => left.localeCompare(right));
  }, [ownershipRecords, targetAssets, workView]);

  useEffect(() => {
    if (locationFilter !== 'all' && !locationOptions.includes(locationFilter)) {
      setLocationFilter('all');
    }
  }, [locationFilter, locationOptions]);

  const filteredRecords = useMemo(() => {
    const query = String(search).trim().toLowerCase();

    return ownershipRecords.filter((record) => {
      const recordLocation = String(record.scanned_location_name || record.expected_location_name || '').trim();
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
      const matchesLocation = locationFilter === 'all' || recordLocation === locationFilter;

      return matchesSearch && matchesStatus && matchesCondition && matchesLocation;
    });
  }, [conditionFilter, locationFilter, ownershipRecords, search, statusFilter]);

  const filteredTargetAssets = useMemo(() => {
    const query = String(search).trim().toLowerCase();

    return targetAssets.filter((asset) => {
      const assetLocation = String(asset.expected_location_name || '').trim();
      const matchesSearch = !query || [
        asset.asset_name,
        asset.property_number,
        asset.qr_code_string,
        asset.expected_location_name,
        asset.office_name,
        asset.department_name,
        asset.condition_label
      ].some((value) => String(value || '').toLowerCase().includes(query));

      const scanCount = Number(asset.scan_count || 0);
      const matchesStatus = conditionFilter === 'mismatch'
        ? scanCount === 0
        : statusFilter === 'matched'
          ? scanCount > 0
          : true;
      const matchesLocation = locationFilter === 'all' || assetLocation === locationFilter;

      return matchesSearch && matchesStatus && matchesLocation;
    });
  }, [conditionFilter, locationFilter, search, statusFilter, targetAssets]);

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

  const setQuickStatus = (nextStatus) => {
    setStatusFilter(nextStatus);
    if (nextStatus === 'all' || nextStatus === 'matched') {
      setConditionFilter('all');
    }
  };

  const setTargetMissingFilter = () => {
    setWorkView('toScan');
    setStatusFilter('all');
    setConditionFilter('mismatch');
  };

  return (
    <div className="app-container inventory-role-page">
      <InventoryPageHeader
        icon="fas fa-list-check"
        title="Scanned Assets"
        subtitle={activeSession
          ? `Showing scan records for ${activeSession.session_name}.`
          : 'Review the live list of scanned records, search by property number, and isolate condition-related findings.'}
      />

      <div className="inventory-scan-summary-grid">
        {[
          { key: 'scope', label: 'Scope Assets', value: targetSummary.total, icon: 'fas fa-boxes-stacked', tone: 'blue' },
          { key: 'total', label: 'Total Scans', value: scanSummary.total, icon: 'fas fa-qrcode', tone: 'blue' },
          { key: 'matched', label: 'Scanned Assets', value: targetSummary.scanned || scanSummary.matched, icon: 'fas fa-check-circle', tone: 'green' },
          { key: 'missing', label: 'Still Missing', value: targetSummary.missing, icon: 'fas fa-magnifying-glass', tone: 'red' },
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

      <div className="panel inventory-review-strip">
        <div className="inventory-review-tab-stack">
          <div className="inventory-review-tabs" aria-label="Scanned assets view">
            <button type="button" className={workView === 'scanLog' ? 'active' : ''} onClick={() => setWorkView('scanLog')}>
              Scan Log
            </button>
            <button type="button" className={workView === 'toScan' ? 'active' : ''} onClick={() => setWorkView('toScan')}>
              To Scan
            </button>
          </div>
          {activeSessionId ? (
            <button
              type="button"
              className="inventory-helper-qr-inline-btn"
              onClick={() => setShowHelperQr(true)}
              disabled={!countIsStarted}
              title={countIsStarted ? 'Show helper scanner QR' : 'Start the inventory first to show the helper QR'}
            >
              <i className={`fas ${countIsStarted ? 'fa-qrcode' : 'fa-lock'}`}></i>
              Helper QR
            </button>
          ) : null}
        </div>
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

      <div className="panel inventory-toolbar-panel">
        <div className="search-input-icon inventory-search">
          <i className="fas fa-search"></i>
          <input
            type="text"
            placeholder="Search asset, property number, location, or remarks"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {workView === 'scanLog' ? (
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
              <option value="condemned">Condemned</option>
              <option value="mismatch">With Discrepancy</option>
            </select>

            <select
              className="filter-select inventory-filter"
              value={locationFilter}
              onChange={(event) => setLocationFilter(event.target.value)}
              disabled={locationOptions.length === 0}
            >
              <option value="all">All Locations</option>
              {locationOptions.map((location) => (
                <option value={location} key={location}>{location}</option>
              ))}
            </select>
          </>
        ) : (
          <>
            <select
              className="filter-select inventory-filter"
              value={conditionFilter === 'mismatch' ? 'missing' : statusFilter}
              onChange={(event) => {
                if (event.target.value === 'missing') {
                  setTargetMissingFilter();
                } else {
                  setQuickStatus(event.target.value);
                }
              }}
            >
              <option value="all">All Scoped Assets</option>
              <option value="matched">Scanned</option>
              <option value="missing">Missing</option>
            </select>

            <select
              className="filter-select inventory-filter"
              value={locationFilter}
              onChange={(event) => setLocationFilter(event.target.value)}
              disabled={locationOptions.length === 0}
            >
              <option value="all">All Locations</option>
              {locationOptions.map((location) => (
                <option value={location} key={location}>{location}</option>
              ))}
            </select>
          </>
        )}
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
          {workView === 'scanLog' ? (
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
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="9" className="inventory-table-state">Loading scanned assets...</td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan="9" className="inventory-table-state">{error}</td>
                  </tr>
                ) : !activeSessionId ? (
                  <tr>
                    <td colSpan="9">
                      <InventoryEmptyState
                        icon="fas fa-play-circle"
                        title="Start inventory first"
                        description="Scanned asset records will appear after an inventory session is started."
                        onIconClick={() => onNavigate?.('clerkInventorySessions')}
                        iconLabel="Go to Start Inventory"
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
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="9" className="inventory-table-state">
                      No scanned asset records match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </PaginatedTable>
          ) : (
            <PaginatedTable className="custom-table inventory-scanned-assets-table">
              <thead>
                <tr>
                  <th>Asset Name</th>
                  <th>Property Number</th>
                  <th>Expected Location</th>
                  <th>Office</th>
                  <th>Recorded Condition</th>
                  <th>Last Scanned</th>
                  <th>Scan Count</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {targetLoading ? (
                  <tr>
                    <td colSpan="8" className="inventory-table-state">Loading scoped assets...</td>
                  </tr>
                ) : targetError ? (
                  <tr>
                    <td colSpan="8" className="inventory-table-state">{targetError}</td>
                  </tr>
                ) : !activeSessionId ? (
                  <tr>
                    <td colSpan="8">
                      <InventoryEmptyState
                        icon="fas fa-boxes-stacked"
                        title="Start inventory first"
                        description="The scoped asset checklist will appear after an inventory session is selected."
                        onIconClick={() => onNavigate?.('clerkInventorySessions')}
                        iconLabel="Go to Start Inventory"
                      />
                    </td>
                  </tr>
                ) : filteredTargetAssets.length > 0 ? (
                  filteredTargetAssets.map((asset) => {
                    const scanCount = Number(asset.scan_count || 0);
                    return (
                      <tr className={`inventory-target-row ${scanCount > 0 ? 'is-scanned' : 'is-missing'}`} key={asset.asset_id}>
                        <td>{asset.asset_name || '-'}</td>
                        <td>{asset.property_number || asset.qr_code_string || '-'}</td>
                        <td>{asset.expected_location_name || '-'}</td>
                        <td>{asset.office_name || '-'}</td>
                        <td>{asset.condition_label || '-'}</td>
                        <td>{formatDateTime(asset.last_scanned_at)}</td>
                        <td>
                          {scanCount > 1 ? (
                            <span className="inventory-duplicate-count">
                              <i className="fas fa-copy"></i>
                              Scanned {scanCount} times
                            </span>
                          ) : (
                            scanCount
                          )}
                        </td>
                        <td>
                          <InventoryStatusBadge
                            label={scanCount > 0 ? 'Scanned' : 'Missing'}
                            tone={scanCount > 0 ? 'green' : 'red'}
                          />
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="8" className="inventory-table-state">
                      No scoped assets match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </PaginatedTable>
          )}
        </div>
      </div>

      {showHelperQr ? (
        <div className="modal-overlay inventory-helper-qr-overlay" onClick={() => setShowHelperQr(false)}>
          <div className="modal-card inventory-helper-qr-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>Helper Scanner QR</h3>
              <button type="button" className="close-btn" onClick={() => setShowHelperQr(false)} aria-label="Close helper QR">
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="inventory-helper-qr-modal-body">
              <img
                src={sessionQrImageUrl(activeSessionId, 260)}
                alt={`Helper QR for ${activeSession?.session_name || 'active inventory'}`}
              />
              <strong>{helperQrCode}</strong>
              <span>{activeSession?.session_name || 'Active inventory'}</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default ClerkInventoryScannedAssets;
