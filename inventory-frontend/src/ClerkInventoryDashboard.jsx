import PaginatedTable from './PaginatedTable';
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
  formatSessionScopePreview,
  getConditionLabel,
  useInventoryMonitor,
  useInventorySessionsData
} from './inventoryPanels/inventoryRoleData';

const ClerkInventoryDashboard = ({ onNavigate, userInfo, isActive = true }) => {
  const inventoryEnabled = isActive && canUseInventoryWorkflow(userInfo);
  const { monitor, loading } = useInventoryMonitor({ userInfo, enabled: inventoryEnabled, refreshMs: 20000 });
  const { sessions, currentSession, joinedSession } = useInventorySessionsData(userInfo, { enabled: inventoryEnabled });
  const activeSession = currentSession || joinedSession;
  const activeStatusId = Number(activeSession?.status_id || 0);
  const inventoryIsOngoing = activeStatusId === 13;
  const inventoryIsPaused = activeStatusId === 16;
  const recentNotifications = buildInventoryNotifications({
    role: 'clerk',
    joinedSession: activeSession,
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
  const latestScan = monitor.latest_scans[0] || null;
  const reviewBreakdown = monitor.discrepancies.reduce((totals, record) => {
    const status = String(record.scan_status_label || '').toLowerCase();
    if (status.includes('location')) totals.location += 1;
    else if (status.includes('condition')) totals.condition += 1;
    else if (status.includes('duplicate')) totals.duplicate += 1;
    else if (status.includes('unregistered')) totals.unregistered += 1;
    return totals;
  }, { location: 0, condition: 0, duplicate: 0, unregistered: 0 });
  const formatScanStatusLabel = (label) => String(label || 'Matched')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\w\S*/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
  const openScannedAssets = (view = 'scanLog') => onNavigate?.('scannedAssets', { view });
  const openDiscrepancies = (issue = 'all') => onNavigate?.('discrepancyPreview', { issue });
  const discrepancyCount = Number(monitor.stats?.discrepancies || 0);
  const headerAction = !activeSession
    ? {
        label: 'Start Inventory',
        icon: 'fas fa-play-circle',
        page: 'clerkInventorySessions',
        tone: 'btn-blue'
      }
    : inventoryIsPaused
      ? {
          label: 'Continue Inventory',
          icon: 'fas fa-play',
          page: 'clerkInventorySessions',
          tone: 'btn-green'
        }
      : {
          label: 'Open Scanner',
          icon: 'fas fa-qrcode',
          page: 'physicalCount',
          tone: 'btn-blue'
        };
  const quickLinks = inventoryIsPaused
    ? [
        { label: 'Continue Inventory', icon: 'fas fa-play', page: 'clerkInventorySessions' },
        { label: 'Scanned Assets', icon: 'fas fa-list-check', page: 'scannedAssets', options: { view: 'scanLog' } },
        { label: 'To Scan', icon: 'fas fa-magnifying-glass', page: 'scannedAssets', options: { view: 'toScan' } },
        { label: 'Discrepancies', icon: 'fas fa-search', page: 'discrepancyPreview', options: { issue: 'all' } }
      ]
    : [
        { label: headerAction.label, icon: headerAction.icon, page: headerAction.page },
        { label: 'Scanned Assets', icon: 'fas fa-list-check', page: 'scannedAssets', options: { view: 'scanLog' } },
        { label: 'To Scan', icon: 'fas fa-magnifying-glass', page: 'scannedAssets', options: { view: 'toScan' } },
        { label: 'Discrepancies', icon: 'fas fa-search', page: 'discrepancyPreview', options: { issue: 'all' } }
      ];
  const workflowSteps = [
    {
      label: activeSession ? 'Session selected' : 'Select inventory session',
      detail: activeSession?.session_name || 'Start or join an inventory session first.',
      status: activeSession ? 'done' : 'pending'
    },
    {
      label: inventoryIsPaused ? 'Inventory paused' : inventoryIsOngoing ? 'Inventory ongoing' : 'Ready for scanning',
      detail: inventoryIsPaused
        ? 'Continue the session before scanning more assets.'
        : inventoryIsOngoing
          ? 'Scanner access is available for this active session.'
          : 'Open the session workspace when you are ready.',
      status: inventoryIsPaused ? 'blocked' : activeSession ? 'done' : 'pending'
    },
    {
      label: latestScan ? 'Last scan saved' : 'No scans yet',
      detail: latestScan ? `${latestScan.asset_name || latestScan.property_number || 'Asset'} saved ${formatDateTime(latestScan.scanned_at)}` : 'Recent scan activity will appear after scanning.',
      status: latestScan ? 'done' : 'pending'
    },
    {
      label: discrepancyCount > 0 ? 'Discrepancies pending' : 'No discrepancies pending',
      detail: discrepancyCount > 0 ? `${discrepancyCount} item${discrepancyCount === 1 ? '' : 's'} to prepare for custodian review.` : 'Matched scans are clear so far.',
      status: discrepancyCount > 0 ? 'attention' : 'done'
    }
  ];

  const cards = [
    {
      key: 'scanned-today',
      title: 'Registered Assets Scanned',
      value: uniqueScannedAssets,
      caption: targetAssets > 0 ? `Out of ${targetAssets} scoped assets` : 'Unique assets scanned in this session',
      icon: 'fas fa-qrcode',
      tone: 'navy',
      percent: targetAssets > 0 ? completionPercent : (uniqueScannedAssets > 0 ? 68 : 20),
      onClick: () => openScannedAssets('scanLog')
    },
    {
      key: 'remaining',
      title: 'Still Missing',
      value: activeSession ? (targetAssets > 0 ? remainingAssets : '-') : 0,
      caption: activeSession ? completionSummary : 'Start an inventory session to begin',
      icon: 'fas fa-hourglass-half',
      tone: 'orange',
      percent: activeSession ? (targetAssets > 0 ? Math.max(20, 100 - completionPercent) : 35) : 20,
      onClick: () => openScannedAssets('toScan')
    },
    {
      key: 'my-scans',
      title: 'My Scans',
      value: Number(monitor.stats?.my_scans || 0),
      caption: contributors.length > 0 ? `${contributors.length} clerk${contributors.length === 1 ? '' : 's'} contributing` : 'Your saved scans in this session',
      icon: 'fas fa-user-check',
      tone: 'blue',
      percent: Number(monitor.stats?.my_scans || 0) > 0 ? 64 : 20,
      onClick: () => openScannedAssets('scanLog')
    },
    {
      key: 'discrepancies',
      title: 'Needs Review',
      value: discrepancyCount,
      caption: 'Items waiting for property custodian review',
      icon: 'fas fa-search-location',
      tone: 'yellow',
      percent: discrepancyCount > 0 ? 62 : 20,
      onClick: () => openDiscrepancies('all')
    }
  ];

  return (
    <div className="dashboard-container custodian-dashboard inventory-role-dashboard clerk-inventory-dashboard">
      <InventoryPageHeader
        icon="fas fa-clipboard-list"
        title="Clerk Inventory Dashboard"
        subtitle="Track the active inventory session, continue QR-assisted scanning, and keep an eye on fresh findings."
        actions={inventoryIsPaused ? null : (
          <button type="button" className={`btn ${headerAction.tone}`} onClick={() => onNavigate?.(headerAction.page)}>
            <i className={headerAction.icon}></i> {headerAction.label}
          </button>
        )}
      />

      <InventorySummaryCards cards={cards} />

      {inventoryIsPaused ? (
        <div className="panel inventory-dashboard-paused-notice">
          <i className="fas fa-pause-circle"></i>
          <div>
            <strong>Inventory is paused</strong>
            <span>Scanning and helper QR access are disabled until this inventory is continued.</span>
          </div>
          <button type="button" className="btn btn-green" onClick={() => onNavigate?.('clerkInventorySessions')}>
            <i className="fas fa-play"></i> Continue Inventory
          </button>
        </div>
      ) : null}

      <div className="panel inventory-dashboard-current-panel">
        <div className="inventory-dashboard-current-main">
          <span className="inventory-eyebrow">Current Inventory Status</span>
          <h3>{activeSession?.session_name || 'No inventory selected'}</h3>
          <p>{activeSession ? formatSessionScopePreview(activeSession) : 'Start an inventory session to see scan progress here.'}</p>
        </div>
        <div className="inventory-dashboard-current-progress">
          <strong>{uniqueScannedAssets}/{targetAssets || 0}</strong>
          <span>{targetAssets > 0 ? `${completionPercent.toFixed(1)}% complete` : 'No scope total'}</span>
          <div className="inventory-progress-track"><span style={{ width: `${Math.min(100, Math.max(0, completionPercent))}%` }}></span></div>
        </div>
        <div className="inventory-dashboard-current-actions">
          <InventoryStatusBadge label={activeSession ? (inventoryIsPaused ? 'Paused' : 'Ongoing') : 'No Session'} tone={activeSession ? (inventoryIsPaused ? 'yellow' : 'blue') : 'yellow'} />
          {!inventoryIsPaused ? (
            <button type="button" className={`btn ${headerAction.tone}`} onClick={() => onNavigate?.(headerAction.page)}>
              <i className={headerAction.icon}></i> {headerAction.label}
            </button>
          ) : null}
          <button type="button" className="btn btn-gray" onClick={() => openScannedAssets('scanLog')}>
            <i className="fas fa-list-check"></i> View Scanned Assets
          </button>
        </div>
      </div>

      <div className="inventory-dashboard-quick-links">
        {quickLinks.map((item) => (
          <button type="button" className="inventory-dashboard-quick-link" onClick={() => onNavigate?.(item.page, item.options || {})} key={item.label}>
            <i className={item.icon}></i>
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <div className="inventory-role-grid inventory-role-grid-wide">
        <div className="panel inventory-panel-table">
          <div className="panel-header-row">
            <h3>Recent Scans</h3>
            <button type="button" className="btn-mini" onClick={() => onNavigate?.('scannedAssets')}>
              View All
            </button>
          </div>
          {latestScan ? (
            <div className="inventory-dashboard-last-scan">
              <i className="fas fa-clock"></i>
              <div>
                <span>Last Scan</span>
                <strong>{latestScan.asset_name || latestScan.property_number || 'Scanned asset'}</strong>
                <small>{latestScan.scanned_by_name || 'Inventory clerk'} - {formatDateTime(latestScan.scanned_at)}</small>
              </div>
              <InventoryStatusBadge
                label={formatScanStatusLabel(latestScan.scan_status_label)}
                tone={getStatusTone(latestScan.scan_status_label)}
              />
            </div>
          ) : null}

          <div className="table-wrapper">
            <PaginatedTable className="custom-table">
              <thead>
                <tr>
                  <th>Asset Name</th>
                  <th>Property Number</th>
                  <th>Scanned Location</th>
                  <th>Observed Condition</th>
                  <th>Scanned By</th>
                  <th>Scan Date/Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" className="inventory-table-state">Loading scan activity...</td>
                  </tr>
                ) : monitor.latest_scans.length > 0 ? (
                  monitor.latest_scans.map((record) => (
                    <tr key={record.inventory_count_id}>
                      <td>{record.asset_name || '-'}</td>
                      <td>{record.property_number || record.qr_code_string || '-'}</td>
                      <td>{record.scanned_location_name || '-'}</td>
                      <td>{getConditionLabel(record)}</td>
                      <td>{record.scanned_by_name || '-'}</td>
                      <td>{formatDateTime(record.scanned_at)}</td>
                      <td>
                        <InventoryStatusBadge
                          label={formatScanStatusLabel(record.scan_status_label)}
                          tone={getStatusTone(record.scan_status_label)}
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="inventory-table-state">
                      No scans have been recorded for the current session yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </PaginatedTable>
          </div>
        </div>

        <div className="inventory-side-stack">
          <div className="panel inventory-dashboard-workflow-panel">
            <div className="panel-header-row">
              <h3>Inventory Workflow</h3>
              <InventoryStatusBadge label={activeSession ? (inventoryIsPaused ? 'Paused' : 'Active') : 'Ready'} tone={activeSession ? (inventoryIsPaused ? 'yellow' : 'blue') : 'green'} />
            </div>
            <p>Focus on the assigned count session: continue scanning, review saved scans, and prepare findings for custodian review.</p>
            <div className="inventory-workflow-checklist">
              {workflowSteps.map((step) => (
                <div className={`inventory-workflow-step ${step.status}`} key={step.label}>
                  <span className="inventory-workflow-step-icon">
                    <i className={`fas ${step.status === 'done' ? 'fa-check' : step.status === 'blocked' ? 'fa-pause' : step.status === 'attention' ? 'fa-exclamation' : 'fa-circle'}`}></i>
                  </span>
                  <div>
                    <strong>{step.label}</strong>
                    <small>{step.detail}</small>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="panel inventory-dashboard-review-panel">
            <div className="panel-header-row">
              <h3>Needs Review Breakdown</h3>
              <InventoryStatusBadge label={`${Number(monitor.stats?.discrepancies || 0)} total`} tone="yellow" />
            </div>
            <div className="inventory-dashboard-breakdown">
              <button type="button" onClick={() => openDiscrepancies('location')}><strong>{reviewBreakdown.location}</strong> Location</button>
              <button type="button" onClick={() => openDiscrepancies('condition')}><strong>{reviewBreakdown.condition}</strong> Condition</button>
              <button type="button" onClick={() => openDiscrepancies('duplicate')}><strong>{reviewBreakdown.duplicate}</strong> Duplicate</button>
              <button type="button" onClick={() => openDiscrepancies('unregistered')}><strong>{reviewBreakdown.unregistered}</strong> Unregistered</button>
            </div>
            <button type="button" className="btn btn-blue" onClick={() => openDiscrepancies('all')}>
              <i className="fas fa-search"></i> View Discrepancies
            </button>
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
