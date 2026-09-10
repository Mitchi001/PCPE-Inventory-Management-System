import { useEffect, useState } from 'react';
import axios from 'axios';
import QRCode from 'qrcode';
import ScopeQrDialog from './ScopeQrDialog';
import { LARAVEL_API_URLS } from './api';
import PaginatedTable from './PaginatedTable';
import { formatDateTime, InventoryStatusBadge } from './inventoryPanels/InventoryPanelShared';
import { getConditionLabel, getConditionTone, useInventoryCountRecords } from './inventoryPanels/inventoryRoleData';

export default function SessionScansTable({ sessions, inventoryYear, isActive, refreshKey }) {
  const [selectedId, setSelectedId] = useState('');
  const [search, setSearch] = useState('');
  const [workView, setWorkView] = useState('scanLog');
  const [assetFilter, setAssetFilter] = useState('all');
  const [qr, setQr] = useState(null);
  const [qrBusy, setQrBusy] = useState(false);
  const [qrError, setQrError] = useState('');
  const [manualRefreshKey, setManualRefreshKey] = useState(0);
  const tableRefreshKey = Number(refreshKey || 0) + manualRefreshKey;
  const scopes = sessions.filter(session => ['office', 'department'].includes(session.scope_type)
    && Number(session.inventory_year) === Number(inventoryYear));
  const sessionId = scopes.some(session => String(session.inventory_count_session_id) === selectedId)
    ? selectedId : String(scopes[0]?.inventory_count_session_id || '');
  const query = search.trim().toLowerCase();
  const selectedSession = scopes.find(session => String(session.inventory_count_session_id) === sessionId);
  const inventory = sessions.find(session => session.scope_type === 'all' && Number(session.inventory_year) === Number(inventoryYear));
  const canShowQr = Boolean(selectedSession && inventory
    && [12, 13, 16].includes(Number(selectedSession.status_id))
    && [12, 13, 16].includes(Number(inventory.status_id)));
  const qrUnavailableReason = !selectedSession ? 'Select a session to show its Helper QR.'
    : !inventory ? 'Start the main inventory for this year to show Helper QR.'
      : ![12, 13, 16].includes(Number(selectedSession.status_id)) ? 'Helper QR is unavailable for a completed or cancelled session.'
        : ![12, 13, 16].includes(Number(inventory.status_id)) ? 'Helper QR is unavailable because the main inventory is closed.' : '';
  const showQr = async () => {
    if (!canShowQr || qrBusy) return;
    setQrBusy(true);
    setQrError('');
    try {
      const response = await axios.post(LARAVEL_API_URLS.inventorySessions, {
        action: 'helper_session_qr', session_id: Number(inventory.inventory_count_session_id),
        scope_session_id: Number(sessionId), expires_hours: 24
      }, { withCredentials: true });
      const result = response.data;
      const image = await QRCode.toDataURL(result.qr_code, { width: 280, margin: 4 });
      setQr({ ...result, image, officeName: result.scope_name, sessionName: result.session_name,
        expiresAt: result.expires_at, sessionScope: true, selectedSessionId: sessionId });
    } catch (failure) {
      setQrError(failure.response?.data?.message || 'Unable to show the selected session QR.');
    } finally {
      setQrBusy(false);
    }
  };
  return <section aria-label="Session scans">
    <div className="panel inventory-scan-toolbar">
    <div className="inventory-review-tabs" role="group" aria-label="Session scans view">
      <button type="button" aria-pressed={workView === 'scanLog'} className={workView === 'scanLog' ? 'active' : ''} onClick={() => setWorkView('scanLog')}>Scan Log</button>
      <button type="button" aria-pressed={workView === 'toScan'} className={workView === 'toScan' ? 'active' : ''} onClick={() => setWorkView('toScan')}>To Scan</button>
    </div>
    <button type="button" className="inventory-helper-qr-inline-btn" onClick={showQr} disabled={qrBusy || !canShowQr}
      aria-describedby={!canShowQr ? 'session-qr-unavailable' : undefined}
      title={canShowQr ? `Show join QR for ${selectedSession.session_name}` : qrUnavailableReason}>
      <i className={`fas ${qrBusy ? 'fa-spinner fa-spin' : 'fa-qrcode'}`} aria-hidden="true" />
      {qrBusy ? 'Loading QR...' : 'Helper QR'}
    </button>
    <button type="button" className="inventory-refresh-icon-btn"
      aria-label="Refresh selected session scans" title="Refresh selected session scans"
      disabled={!sessionId || !isActive}
      onClick={() => setManualRefreshKey(value => value + 1)}>
      <i className="fas fa-rotate-right" aria-hidden="true" />
    </button>
    <div className="inventory-toolbar-panel">
      <div className="search-input-icon inventory-search">
        <i className="fas fa-search" aria-hidden="true" />
        <input aria-label="Search session assets" placeholder={workView === 'scanLog' ? 'Search asset, property number, or scanner' : 'Search asset, property number, or location'} value={search} onChange={event => setSearch(event.target.value)} />
      </div>
      <select className="filter-select inventory-filter" aria-label="Session to view" value={sessionId} disabled={!scopes.length || qrBusy}
        onChange={event => { setSelectedId(event.target.value); setQr(null); setQrError(''); }}>
        {!scopes.length && <option value="">No sessions available</option>}
        {scopes.map(session => <option key={session.inventory_count_session_id} value={session.inventory_count_session_id}>{session.session_name} ({session.status_label})</option>)}
      </select>
      {workView === 'toScan' && <select className="filter-select inventory-filter" aria-label="Session asset status" value={assetFilter} onChange={event => setAssetFilter(event.target.value)}>
        <option value="all">All Scoped Assets</option><option value="scanned">Scanned</option><option value="missing">Missing</option>
      </select>}
    </div>
    </div>
    <div className="panel inventory-panel-table">
      {!canShowQr && <p id="session-qr-unavailable" role="status">{qrUnavailableReason}</p>}
      {qrError && <p role="alert">{qrError}</p>}
      {workView === 'scanLog'
        ? <SessionScanRows key={sessionId} sessionId={sessionId} isActive={isActive} refreshKey={tableRefreshKey} query={query} />
        : <SessionTargetRows key={sessionId} sessionId={sessionId} isActive={isActive} refreshKey={tableRefreshKey} query={query} assetFilter={assetFilter} />}
    </div>
    {qr && isActive && canShowQr && qr.selectedSessionId === sessionId && <ScopeQrDialog qr={qr} onClose={() => setQr(null)} />}
  </section>;
}

function SessionTargetRows({ sessionId, isActive, refreshKey, query, assetFilter }) {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(Boolean(sessionId));
  const [error, setError] = useState('');
  useEffect(() => {
    if (!sessionId || !isActive) return undefined;
    let cancelled = false;
    const load = async () => {
      try {
        const response = await axios.get(LARAVEL_API_URLS.inventorySessions, {
          withCredentials: true, params: { mode: 'target-assets', session_id: Number(sessionId) }
        });
        if (cancelled) return;
        setAssets(Array.isArray(response.data?.assets) ? response.data.assets : []);
        setError('');
      } catch (failure) {
        if (!cancelled) setError(failure.response?.data?.message || 'Unable to load session assets.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    const timer = window.setInterval(load, 12000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [sessionId, isActive, refreshKey]);
  const rows = assets.filter(asset => (!query || [asset.asset_name, asset.property_number, asset.qr_code_string, asset.expected_location_name, asset.office_name]
    .some(value => String(value || '').toLowerCase().includes(query)))
    && (assetFilter === 'all' || (assetFilter === 'scanned' ? Number(asset.scan_count) > 0 : Number(asset.scan_count) === 0)));
  return <div className="table-wrapper">
    <PaginatedTable className="custom-table inventory-scanned-assets-table" loading={loading}>
      <thead><tr><th>Asset Name</th><th>Property Number</th><th>Expected Location</th><th>Office</th><th>Recorded Condition</th><th>Last Scanned</th><th>Scan Count</th><th>Status</th></tr></thead>
      <tbody>{!sessionId || loading || error || !rows.length
        ? <tr><td colSpan="8" className="inventory-table-state">{!sessionId ? 'No office or department sessions for this inventory year.' : loading ? 'Loading session assets...' : error || 'No session assets match the current filters.'}</td></tr>
        : rows.map(asset => {
          const scanCount = Number(asset.scan_count || 0);
          return <tr className={`inventory-target-row ${scanCount > 0 ? 'is-scanned' : 'is-missing'}`} key={asset.asset_id}>
          <td>{asset.asset_name || '-'}</td><td>{asset.property_number || asset.qr_code_string || '-'}</td>
          <td>{asset.expected_location_name || '-'}</td><td>{asset.office_name || '-'}</td><td>{asset.condition_label || '-'}</td>
          <td>{formatDateTime(asset.last_scanned_at)}</td>
          <td>{scanCount > 1 ? <span className="inventory-duplicate-count"><i className="fas fa-copy" aria-hidden="true" />Scanned {scanCount} times</span> : scanCount}</td>
          <td><InventoryStatusBadge label={scanCount > 0 ? 'Scanned' : 'Missing'} tone={scanCount > 0 ? 'green' : 'red'} /></td>
        </tr>;
        })}
      </tbody>
    </PaginatedTable>
  </div>;
}

function SessionScanRows({ sessionId, isActive, refreshKey, query }) {
  const { records, loading, error, refresh } = useInventoryCountRecords({
    sessionId, view: 'session-scans', enabled: isActive && Boolean(sessionId), refreshMs: 12000
  });
  useEffect(() => {
    if (refreshKey) refresh({ silent: true });
  }, [refreshKey, refresh]);
  const rows = records.filter(record => !query || [record.asset_name, record.property_number, record.scanned_by_name, record.scanned_location_name]
    .some(value => String(value || '').toLowerCase().includes(query)));
  return <div className="table-wrapper">
    <PaginatedTable className="custom-table inventory-scanned-assets-table" loading={loading}>
      <thead><tr><th>Asset Name</th><th>Property Number</th><th>Scanned Location</th><th>Observed Condition</th><th>Scan Date/Time</th><th>Scanned By</th><th>Status</th></tr></thead>
      <tbody>
        {!sessionId || loading || error || !rows.length
          ? <tr><td colSpan="7" className="inventory-table-state">{!sessionId ? 'No office or department sessions for this inventory year.' : loading ? 'Loading session scans...' : error || 'No session scans match the current search.'}</td></tr>
          : rows.map(record => <tr key={record.inventory_count_id}>
            <td>{record.asset_name || '-'}</td><td>{record.property_number || record.qr_code_string || '-'}</td>
            <td>{record.scanned_location_name || '-'}</td><td>{getConditionLabel(record)}</td>
            <td>{formatDateTime(record.scanned_at)}</td><td>{record.scanned_by_name || '-'}</td>
            <td><InventoryStatusBadge label={record.scan_status_label || 'Matched'} tone={getConditionTone(record.scan_status_label)} /></td>
          </tr>)}
      </tbody>
    </PaginatedTable>
  </div>;
}
