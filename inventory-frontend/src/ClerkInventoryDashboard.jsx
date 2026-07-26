import {
  formatDateTime,
  getStatusTone,
  InventoryNotificationList,
  InventoryPageHeader,
  InventoryStatusBadge,
  InventorySummaryCards
} from './inventoryPanels/InventoryPanelShared';
import {
  buildInventoryNotifications,
  canUseInventoryWorkflow,
  formatSessionClerkPreview,
  formatSessionScopePreview,
  getConditionLabel,
  useInventoryMonitor,
  useInventorySessionsData
} from './inventoryPanels/inventoryRoleData';

const ClerkInventoryDashboard = ({ onNavigate, userInfo, isActive = true }) => {
  const inventoryEnabled = isActive && canUseInventoryWorkflow(userInfo);
  const { monitor, loading } = useInventoryMonitor({ userInfo, enabled: inventoryEnabled, refreshMs: 20000 });
  const { sessions, joinedSession } = useInventorySessionsData(userInfo, { enabled: inventoryEnabled });
  const recentNotifications = buildInventoryNotifications({
    role: 'clerk',
    joinedSession,
    records: monitor.latest_scans,
    discrepancies: monitor.discrepancies,
    sessions
  });
  const uniqueScannedAssets = Number(monitor.stats?.unique_scanned_assets ?? monitor.stats?.total_scanned ?? 0);
  const targetAssets = Number(monitor.stats?.target_assets ?? 0);
  const remainingAssets = Math.max(0, Number(monitor.stats?.remaining_assets ?? (targetAssets - uniqueScannedAssets)));
  const completionPercent = Number(
    monitor.stats?.completion_percent
    ?? (targetAssets > 0 ? (uniqueScannedAssets / targetAssets) * 100 : 0)
  );
  const completionSummary = targetAssets > 0
    ? `${completionPercent.toFixed(1)}% completed (${uniqueScannedAssets}/${targetAssets})`
    : 'Target asset total is not available for this scope yet.';
  const contributors = Array.isArray(monitor.scan_contributors) ? monitor.scan_contributors : [];

  const cards = [
    {
      key: 'active-session',
      title: 'Current Session',
      value: joinedSession ? 'Joined' : 'None',
      caption: joinedSession
        ? formatSessionScopePreview(joinedSession)
        : 'Join an active session to begin',
      icon: 'fas fa-clipboard-check',
      tone: 'blue',
      percent: joinedSession ? 82 : 20
    },
    {
      key: 'scanned-today',
      title: 'Registered Assets Scanned',
      value: uniqueScannedAssets,
      caption: targetAssets > 0 ? `Out of ${targetAssets} scoped assets` : 'Unique assets scanned in this session',
      icon: 'fas fa-qrcode',
      tone: 'navy',
      percent: targetAssets > 0 ? completionPercent : (uniqueScannedAssets > 0 ? 68 : 20)
    },
    {
      key: 'remaining',
      title: 'Remaining Assets',
      value: joinedSession ? (targetAssets > 0 ? remainingAssets : '-') : 0,
      caption: joinedSession ? completionSummary : 'Join an active session to begin',
      icon: 'fas fa-hourglass-half',
      tone: 'orange',
      percent: joinedSession ? (targetAssets > 0 ? Math.max(20, 100 - completionPercent) : 35) : 20
    },
    {
      key: 'my-scans',
      title: 'My Scans',
      value: Number(monitor.stats?.my_scans || 0),
      caption: contributors.length > 0 ? `${contributors.length} clerk${contributors.length === 1 ? '' : 's'} contributing` : 'Your saved scans in this session',
      icon: 'fas fa-user-check',
      tone: 'blue',
      percent: Number(monitor.stats?.my_scans || 0) > 0 ? 64 : 20
    },
    {
      key: 'discrepancies',
      title: 'Discrepancies Detected',
      value: Number(monitor.stats?.discrepancies || 0),
      caption: 'Items waiting for property custodian review',
      icon: 'fas fa-search-location',
      tone: 'green',
      percent: Number(monitor.stats?.discrepancies || 0) > 0 ? 62 : 20
    }
  ];

  return (
    <div className="dashboard-container custodian-dashboard inventory-role-dashboard">
      <InventoryPageHeader
        icon="fas fa-clipboard-list"
        title="Clerk Inventory Dashboard"
        subtitle="Track the active count session, continue QR-assisted scanning, and keep an eye on fresh findings."
        actions={(
          <button type="button" className="btn btn-blue" onClick={() => onNavigate?.('physicalCount')}>
            <i className="fas fa-camera"></i> Start Scanning
          </button>
        )}
      />

      <InventorySummaryCards cards={cards} />

      <div className="inventory-role-grid inventory-role-grid-wide">
        <div className="panel inventory-panel-table">
          <div className="panel-header-row">
            <h3>Recent Scans</h3>
            <button type="button" className="btn-mini" onClick={() => onNavigate?.('scannedAssets')}>
              View All
            </button>
          </div>

          <div className="table-wrapper">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Asset Name</th>
                  <th>Property Number</th>
                  <th>Scanned Location</th>
                  <th>Observed Condition</th>
                  <th>Scan Date/Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" className="inventory-table-state">Loading scan activity...</td>
                  </tr>
                ) : monitor.latest_scans.length > 0 ? (
                  monitor.latest_scans.map((record) => (
                    <tr key={record.inventory_count_id}>
                      <td>{record.asset_name || '-'}</td>
                      <td>{record.property_number || record.qr_code_string || '-'}</td>
                      <td>{record.scanned_location_name || '-'}</td>
                      <td>{getConditionLabel(record)}</td>
                      <td>{formatDateTime(record.scanned_at)}</td>
                      <td>
                        <InventoryStatusBadge
                          label={record.scan_status_label || 'Matched'}
                          tone={getStatusTone(record.scan_status_label)}
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" className="inventory-table-state">
                      No scans have been recorded for the current session yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="inventory-side-stack">
          <div className="panel inventory-cta-panel">
            <div className="inventory-cta-copy">
              <span className="inventory-eyebrow">Quick Action</span>
              <h3>Start Scanning</h3>
              <p>
                {joinedSession
                  ? `${joinedSession.session_name} is joined. Assigned clerks: ${formatSessionClerkPreview(joinedSession)}.`
                  : 'Join a live session first, then open the mobile-friendly scan workspace.'}
              </p>
            </div>
            <div className="inventory-cta-actions">
              <button type="button" className="btn btn-blue" onClick={() => onNavigate?.('physicalCount')}>
                <i className="fas fa-qrcode"></i> Open Scanner
              </button>
              <button type="button" className="btn btn-gray" onClick={() => onNavigate?.('clerkInventorySessions')}>
                <i className="fas fa-link"></i> Join Session
              </button>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header-row">
              <h3>Team Scan Contribution</h3>
              <InventoryStatusBadge label={`${contributors.length} clerk${contributors.length === 1 ? '' : 's'}`} tone="blue" />
            </div>
            {contributors.length > 0 ? (
              <div className="inventory-contributor-list">
                {contributors.map((item) => (
                  <div className="inventory-contributor-item" key={item.user_id || item.full_name}>
                    <span>{item.full_name || 'Inventory Clerk'}</span>
                    <strong>{Number(item.total_scans || 0)} scans</strong>
                  </div>
                ))}
              </div>
            ) : (
              <InventoryNotificationList
                items={recentNotifications}
                emptyText="No scan contributions yet."
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ClerkInventoryDashboard;
