import { useState } from 'react';
import { discrepancyReviewState } from './discrepancyReviewState';
import { formatDateTime, InventoryPageHeader, InventoryStatusBadge, InventorySummaryCards } from './inventoryPanels/InventoryPanelShared';
import { canUseInventoryWorkflow, formatSessionScopePreview, useInventoryMonitor, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';
import './ClerkInventoryDashboard.css';
import DashboardHelperSessions from './DashboardHelperSessions';

const ClerkInventoryDashboard = ({ onNavigate, userInfo, isActive = true }) => {
  const [selectedYear, setSelectedYear] = useState('');
  const data = useInventorySessionsData(userInfo, { enabled: isActive });
  const annual = data.sessions.filter(item => item.scope_type === 'all' && !item.parent_inventory_session_id);
  const years = [...new Set(annual.map(item => Number(item.inventory_year)).filter(Boolean))].sort((a, b) => b - a);
  const session = annual.find(item => String(item.inventory_year) === selectedYear)
    || annual.find(item => Number(item.inventory_year) === Number(data.inventoryYear)) || annual[0];
  return <DashboardContent key={session?.inventory_count_session_id || 'none'} {...{ onNavigate, userInfo, isActive }} selectedSession={session}
    sessionsLoading={data.loading} sessionsError={data.error} refreshSessions={data.refresh}
    historical={Boolean(session && Number(session.inventory_year) !== Number(data.inventoryYear))}
    yearSelector={<label className="clerk-dashboard-year">Year <select className="filter-select" value={session?.inventory_year || ''} disabled={!years.length}
      onChange={event => setSelectedYear(event.target.value)}>
      {!years.length && <option value="">No inventories available</option>}
      {years.map(year => <option value={year} key={year}>{year}</option>)}
    </select></label>} />;
};

const DashboardContent = ({ onNavigate, userInfo, isActive, selectedSession, sessionsLoading, sessionsError, refreshSessions, historical, yearSelector }) => {
  const data = useInventoryMonitor({ userInfo, enabled: isActive && Boolean(selectedSession) && canUseInventoryWorkflow(userInfo), refreshMs: 20000, sessionId: selectedSession?.inventory_count_session_id || 0 });
  const { monitor } = data;
  const loading = data.loading || sessionsLoading;
  const error = data.error || sessionsError;
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([data.refresh({ silent: true }), refreshSessions({ silent: true })]);
    } finally {
      setRefreshing(false);
    }
  };
  const session = monitor.selected_session || selectedSession;
  const verification = monitor.verification_summary;
  const verificationPercent = verification?.total ? (verification.completed / verification.total) * 100 : 0;
  const status = Number(session?.status_id || 0);
  const stats = monitor.stats || {};
  const summary = monitor.review_summary;
  const helpers = monitor.helper_activity || [];
  const manageHelpers = () => onNavigate?.('clerkInventorySessions');
  const showHelpers = () => {
    const details = document.getElementById('dashboard-helper-contributions');
    if (!details) return;
    details.open = true;
    details.scrollIntoView({ block: 'nearest' });
    details.querySelector('summary')?.focus();
  };
  const scanned = Number(stats.unique_scanned_assets || 0);
  const target = Number(stats.target_assets || 0);
  const remaining = Number(stats.remaining_assets || 0);
  const percent = Math.min(100, Math.max(0, Number(stats.completion_percent || 0)));
  const activeHelpers = new Set(helpers.filter(helper => helper.access_status === 'Joined').map(helper => helper.id)).size;
  const openScans = (view = 'scanLog') => onNavigate?.('scannedAssets', { view, year: session?.inventory_year });
  const openFindings = () => onNavigate?.('discrepancyPreview', { issue: 'all', sessionId: session?.inventory_count_session_id });
  const statusLabel = { 12: 'Planned', 13: 'Ongoing', 14: 'Completed', 16: 'Paused' }[status] || session?.status_name || (session ? 'Closed' : 'No session');
  const actionLabel = status === 13 ? 'Open Scanner' : status === 16 ? 'Continue Inventory' : session ? 'Open Session' : 'Select Session';
  const display = value => loading ? 'Loading...' : error ? 'Unavailable' : value;
  const cards = [
    { showProgress: false, key: 'scanned', title: 'Scanned', value: display(scanned), caption: `Of ${target} eligible assets`, tone: 'navy', icon: 'fas fa-qrcode', onClick: () => openScans('scanned') },
    { showProgress: false, key: 'remaining', title: 'Not Yet Scanned', value: display(remaining), caption: 'Unscanned assets are not confirmed missing', tone: 'orange', icon: 'fas fa-hourglass-half', onClick: () => openScans('missing') },
    { showProgress: false, key: 'pending', title: 'Inspector Review', value: display(summary?.pending ?? (session ? 'Unavailable' : 0)), caption: `${summary?.recheck || 0} rechecks tracked separately`, tone: 'yellow', icon: 'fas fa-search', onClick: openFindings },
    { showProgress: false, key: 'committee', title: 'Committee Findings', value: display(verification?.remaining ?? (session ? 'Unavailable' : 0)), caption: 'Assets awaiting a finding or recheck', tone: 'yellow', icon: 'fas fa-clipboard-check', onClick: () => openScans('findings') },
    { showProgress: false, key: 'helpers', title: 'Helpers with Access', value: display(activeHelpers), caption: 'Joined helpers with valid access', tone: 'blue', icon: 'fas fa-users', onClick: showHelpers }
  ];

  return <div className="dashboard-container custodian-dashboard inventory-role-dashboard clerk-inventory-dashboard clerk-dashboard-focused">
    <InventoryPageHeader icon="fas fa-clipboard-list" title="Clerk Inventory Dashboard" subtitle="Track annual progress, follow up on findings, and coordinate helpers."
      actions={<>{yearSelector}<button className="btn btn-gray" disabled={loading || refreshing} onClick={refresh}>Refresh</button></>} />
    {error && <p className="panel" role="alert">{error} Counts are unavailable until refresh succeeds.</p>}
    <section className="panel inventory-dashboard-current-panel" aria-label="Current session">
      <div className="inventory-dashboard-current-main">
        <span className="inventory-eyebrow">{session?.scope_type === 'all' ? 'Main Inventory' : 'Current Session'}</span>
        <h3>{session?.session_name || (loading ? 'Loading session...' : 'No inventory selected')}</h3>
        <p>{session ? formatSessionScopePreview(session, 20) : 'Select a session to start counting and invite helpers.'}</p>
        {session && <p>Started: {session.started_at ? formatDateTime(session.started_at) : 'Not started'}{session.ended_at ? ` | Ended: ${formatDateTime(session.ended_at)}` : ''}</p>}
      </div>
      <div className="inventory-dashboard-progress-pair">
      <div className="inventory-dashboard-current-progress">
        <span>Scanning progress</span><strong>{display(`${scanned} / ${target}`)}</strong><span>{percent.toFixed(1)}% scanned</span>
        <progress max="100" value={percent} aria-label="Scanning progress" />
      </div>
      <div className="inventory-dashboard-current-progress">
        <span>Committee findings progress</span>
        <strong>{display(verification ? `${verification.completed} / ${verification.total}` : session ? 'Unavailable' : '0 / 0')}</strong>
        <span>{verification ? `${verificationPercent.toFixed(1)}% recorded | ${verification.found} found | ${verification.not_found} not found` : 'Awaiting committee results'}</span>
        <progress max="100" value={verificationPercent} aria-label="Committee findings progress" />
      </div>
      </div>
      <div className="inventory-dashboard-current-actions">
        <InventoryStatusBadge label={statusLabel} tone={status === 13 ? 'blue' : status === 14 ? 'green' : 'yellow'} />
        {!historical && [0, 12, 13, 16].includes(status) && <button className="btn btn-blue" disabled={loading || Boolean(error)} onClick={() => onNavigate?.(status === 13 ? 'physicalCount' : 'clerkInventorySessions')}>{actionLabel}</button>}
        {!historical && [12, 13, 16].includes(status) && <button className="btn btn-gray" disabled={!session} onClick={manageHelpers}>Manage Helpers</button>}
        <button className="btn btn-gray" disabled={!session} onClick={() => openScans()}>View Scanned Assets</button>
      </div>
      {historical && <p className="clerk-dashboard-history-note">Viewing a previous inventory year. Open assets or findings to review its records.</p>}
      {!historical && status === 16 && <p className="clerk-dashboard-paused" role="status"><i className="fas fa-pause-circle" aria-hidden="true" /> Counting is paused. Continue inventory to resume scanning for everyone.</p>}
    </section>
    <InventorySummaryCards cards={cards} />
    <div className="inventory-role-grid inventory-role-grid-wide">
      <section className="panel inventory-panel-table">
        <div className="panel-header-row"><h3>Recent Scans</h3><button className="btn-mini" onClick={() => openScans()}>View All</button></div>
        {!loading && !error && !monitor.latest_scans.length ? <div className="clerk-dashboard-empty"><p>{historical || status === 14 ? 'No scans recorded for this inventory.' : status === 16 ? 'No scans yet. Use Continue Inventory above to resume counting.' : session ? 'No scans yet. Open the scanner to begin counting.' : 'Start an inventory to begin recording scans.'}</p></div> : <div className="table-wrapper"><table className="custom-table"><thead><tr><th>Asset / Property Number</th><th>Scanned By / Time</th><th>Finding / Review</th></tr></thead><tbody>
          {monitor.latest_scans.slice(0, 5).map(record => {
            const finding = record.scan_status_label !== 'Matched';
            const review = discrepancyReviewState(record);
            return <tr key={record.inventory_count_id}>
              <td><strong>{record.asset_name || 'Unregistered asset'}</strong><small>{record.property_number || record.qr_code_string || '-'}</small><details><summary>Scan details</summary><p>Location: {record.scanned_location_name || '-'}</p><p>Condition: {record.observed_condition_label || '-'}</p><p>Remarks: {record.remarks || 'None'}</p></details></td>
              <td>{record.scanned_by_name || 'Unknown'}<small>{formatDateTime(record.scanned_at)}</small></td>
              <td><span>{record.scan_status_label || 'Matched'}</span>{finding && <div><InventoryStatusBadge label={review.label} tone={review.tone} /></div>}</td>
            </tr>;
          })}
          {!monitor.latest_scans.length && <tr><td colSpan="3" className="inventory-table-state">{loading ? 'Loading recent scans...' : error ? 'Scan activity unavailable.' : 'No scans recorded for this session yet.'}</td></tr>}
        </tbody></table></div>}
      </section>
      <section className="panel">
        <h3>Items Needing Attention</h3>
        {loading ? <p>Loading session totals...</p> : error ? <p>Refresh to load the current work queue.</p> : !session ? <p>Select an inventory session to see remaining work.</p> : <div className="clerk-attention-list">
          {!historical && status === 16 && <button onClick={manageHelpers}><strong>Inventory paused</strong><span>Continue inventory to resume scanning</span></button>}
          {remaining > 0 && <button onClick={() => openScans('missing')}><strong>{remaining} assets left to scan</strong><span>Open the list of unscanned assets</span></button>}
          {verification?.remaining > 0 && <button onClick={() => openScans('findings')}><strong>{verification.remaining} assets await Committee findings</strong><span>{verification.pending} pending | {verification.recheck} need recheck</span></button>}
          {summary?.pending > 0 && <button onClick={openFindings}><strong>{summary.pending} findings awaiting Inspector review</strong><span>{summary.reviewed || 0} findings already reviewed</span></button>}
          {summary?.recheck > 0 && <button onClick={openFindings}><strong>{summary.recheck} rechecks requested</strong><span>Check findings and follow up on corrections</span></button>}
          {!historical && activeHelpers === 0 && [12, 13, 16].includes(status) && <button onClick={manageHelpers}><strong>No helpers with access</strong><span>Share a session QR so helpers can join</span></button>}
          {summary && verification?.remaining === 0 && (historical || status !== 16) && remaining === 0 && !summary.pending && !summary.recheck && !summary.unknown && (historical || activeHelpers > 0 || ![12, 13, 16].includes(status)) && <p>No outstanding items need attention.</p>}
          {summary?.unknown > 0 && <p role="status">{summary.unknown} findings have an unrecognized review status and need checking.</p>}
          {!summary && <p>Review totals are unavailable. Refresh after updating the backend.</p>}
        </div>}
      </section>
    </div>
    <section className="panel clerk-dashboard-helpers">
      {session?.scope_type === 'all' && <DashboardHelperSessions inventory={session} isActive={isActive} onNavigate={onNavigate} refreshKey={monitor} historical={historical} />}
      <details id="dashboard-helper-contributions">
      <summary>Helper contributions ({activeHelpers} with access) | My scans: {display(Number(stats.my_scans || 0))}</summary>
      <p>Access status shows who can participate; last scan shows their latest recorded activity.</p>
      {!loading && !error && !helpers.length ? <div className="clerk-dashboard-empty"><p>{historical || status === 14 ? 'No helper contributions recorded for this inventory.' : 'No helpers have joined yet. Share a session QR from Physical Inventory.'}</p></div> : <div className="table-wrapper"><table className="custom-table"><thead><tr><th>Helper</th><th>Assigned Office</th><th>Access</th><th>Scans</th><th>Last Scan</th></tr></thead><tbody>
        {helpers.map(helper => <tr key={`${helper.invitation_id}-${helper.id}`}><td>{helper.helper_name}</td><td>{helper.office_name}</td><td><InventoryStatusBadge label={helper.access_status} tone={helper.access_status === 'Joined' ? 'green' : 'yellow'} /></td><td>{helper.total_scans}</td><td>{helper.last_scanned_at ? formatDateTime(helper.last_scanned_at) : 'No scans yet'}</td></tr>)}
        {!helpers.length && <tr><td colSpan="5">{loading ? 'Loading helpers...' : error ? 'Helper activity unavailable.' : 'No helper invitations for this session.'}</td></tr>}
      </tbody></table></div>}
      {monitor.scan_contributors.length > 0 && <div className="inventory-contributor-list">{monitor.scan_contributors.map(person => <div className="inventory-contributor-item" key={person.user_id || person.full_name}><span>{person.full_name || 'Clerk'}</span><strong>{person.total_scans} scans</strong></div>)}</div>}
      </details>
    </section>
  </div>;
};
export default ClerkInventoryDashboard;
