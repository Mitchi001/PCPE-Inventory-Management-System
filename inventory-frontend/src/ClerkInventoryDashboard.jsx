import {
  formatDateTime,
  getStatusTone,
  InventoryNotificationList,
  InventoryPageHeader,
  InventoryStatusBadge,
  InventorySummaryCards
} from './inventoryPanels/InventoryPanelShared';
import { buildInventoryNotifications, getConditionLabel, useInventoryMonitor, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const ClerkInventoryDashboard = ({ onNavigate, userInfo, isActive = true }) => {
  const { monitor, loading } = useInventoryMonitor({ enabled: isActive, refreshMs: 20000 });
  const { sessions, joinedSession } = useInventorySessionsData(userInfo, { enabled: isActive });
  const recentNotifications = buildInventoryNotifications({
    role: 'clerk',
    joinedSession,
    records: monitor.latest_scans,
    discrepancies: monitor.discrepancies,
    sessions
  });

  const cards = [
    {
      key: 'active-session',
      title: 'Active Inventory Session',
      value: joinedSession?.session_name || monitor.current_session?.session_name || 'None',
      caption: joinedSession ? 'Joined session ready for scanning' : 'Join an active session to begin',
      icon: 'fas fa-clipboard-check',
      tone: 'blue',
      percent: joinedSession ? 82 : 20
    },
    {
      key: 'scanned-today',
      title: 'Total Scanned Today',
      value: Number(monitor.stats?.total_scanned || 0),
      caption: 'Live records for the ongoing session',
      icon: 'fas fa-qrcode',
      tone: 'navy',
      percent: Number(monitor.stats?.total_scanned || 0) > 0 ? 68 : 20
    },
    {
      key: 'remaining',
      title: 'Remaining Assets to Scan',
      value: joinedSession ? 'TBD' : 0,
      caption: 'Waiting for a target asset total from the backend',
      icon: 'fas fa-hourglass-half',
      tone: 'orange',
      percent: joinedSession ? 48 : 20
    },
    {
      key: 'discrepancies',
      title: 'Discrepancies Detected',
      value: Number(monitor.stats?.discrepancies || 0),
      caption: 'Items waiting for inspector review',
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
                  ? `${joinedSession.session_name} is joined and ready for QR recording.`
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
              <h3>Recent Notifications</h3>
              <button type="button" className="btn-mini" onClick={() => onNavigate?.('notifications')}>
                View All
              </button>
            </div>
            <InventoryNotificationList
              items={recentNotifications}
              emptyText="No clerk notifications are available yet."
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ClerkInventoryDashboard;
