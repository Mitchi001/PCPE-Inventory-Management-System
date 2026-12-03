import { useState } from 'react';
import { discrepancyReviewState } from './discrepancyReviewState';
import { formatDiscrepancyTime } from './discrepancyPresentation';
import { InventoryPageHeader, InventoryStatusBadge } from './inventoryPanels/InventoryPanelShared';
import { canUseInventoryWorkflow, formatSessionScopePreview, useInventoryMonitor, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';
import DashboardHelperSessions from './DashboardHelperSessions';
import UnserviceableDialog from './UnserviceableDialog';
import './ClerkInventoryDashboard.css';

const formatDashboardDate = (value, withTime = false) => {
  if (withTime) return formatDiscrepancyTime(value);
  const source = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(value) ? `${value.replace(' ', 'T')}Z` : value;
  const date = source ? new Date(source) : null;
  if (!date || Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', day: 'numeric', month: 'short', year: 'numeric' });
};

const ClerkInventoryDashboard = ({ onNavigate, userInfo, isActive = true }) => {
  const [selectedYear, setSelectedYear] = useState('');
  const data = useInventorySessionsData(userInfo, { enabled: isActive, refreshMs: 20000 });
  const annual = data.sessions.filter(item => item.scope_type === 'all' && !item.parent_inventory_session_id);
  const years = [...new Set(annual.map(item => Number(item.inventory_year)).filter(Boolean))].sort((a, b) => b - a);
  const session = annual.find(item => String(item.inventory_year) === selectedYear)
    || annual.find(item => Number(item.inventory_year) === Number(data.inventoryYear)) || annual[0];
  return <DashboardContent key={session?.inventory_count_session_id || 'none'} {...{ onNavigate, userInfo, isActive }} selectedSession={session}
    sessionsLoading={data.loading} sessionsError={data.error} retrySessions={data.refresh}
    historical={Boolean(session && Number(session.inventory_year) !== Number(data.inventoryYear))}
    yearSelector={<label className="clerk-dashboard-year">Year <select className="filter-select" aria-label="Inventory year" value={session?.inventory_year || ''} disabled={!years.length}
      onChange={event => setSelectedYear(event.target.value)}>
      {!years.length && <option value="">No inventories available</option>}
      {years.map(year => <option value={year} key={year}>{year}</option>)}
    </select></label>} />;
};

const DashboardContent = ({ onNavigate, userInfo, isActive, selectedSession, sessionsLoading, sessionsError, retrySessions, historical, yearSelector }) => {
  const [scanDetail, setScanDetail] = useState(null);
  const data = useInventoryMonitor({ userInfo, enabled: isActive && Boolean(selectedSession) && canUseInventoryWorkflow(userInfo), refreshMs: 20000, sessionId: selectedSession?.inventory_count_session_id || 0 });
  const { monitor } = data;
  const loading = data.loading || sessionsLoading;
  const error = data.error || sessionsError;
  const session = monitor.selected_session || selectedSession;
  const verification = monitor.verification_summary;
  const verificationPercent = verification?.total ? (verification.completed / verification.total) * 100 : 0;
  const status = Number(session?.status_id || 0);
  const stats = monitor.stats || {};
  const summary = monitor.review_summary;
  const helpers = monitor.helper_activity || [];
  const scanned = Number(stats.unique_scanned_assets || 0);
  const target = Number(stats.target_assets || 0);
  const remaining = Number(stats.remaining_assets || 0);
  const percent = Math.min(100, Math.max(0, Number(stats.completion_percent || 0)));
  const activeHelpers = new Set(helpers.filter(helper => helper.access_status === 'Joined').map(helper => helper.id)).size;
  const ready = !loading && !error && Boolean(session);
  const manageHelpers = () => onNavigate?.('clerkInventorySessions');
  const showHelpers = () => {
    const details = document.getElementById('dashboard-helper-contributions');
    if (!details) return;
    details.open = true;
    details.scrollIntoView({ block: 'nearest' });
    details.querySelector('summary')?.focus();
  };
  const openScans = (view = 'scanLog') => onNavigate?.('scannedAssets', { view, year: session?.inventory_year });
  const openFindings = (reviewStatus = 'pending') => onNavigate?.('discrepancyPreview', { issue: 'all', status: reviewStatus, sessionId: session?.inventory_count_session_id });
  const statusLabel = { 12: 'Planned', 13: 'Ongoing', 14: 'Completed', 16: 'Paused' }[status] || session?.status_name || (session ? 'Closed' : 'No session');
  const canManageHelpers = !historical && [12, 13, 16].includes(status);
  const canRecordFindings = !historical && [13, 16].includes(status);
  const scope = session ? formatSessionScopePreview(session, 20) : '';
  const display = value => loading ? 'Loading...' : error ? 'Unavailable' : value;
  const cards = [
    { key: 'remaining', title: 'Assets to scan', value: remaining, caption: 'Unscanned assets are not confirmed missing.', action: 'View Unscanned Assets', onClick: () => openScans('missing') },
    { key: 'committee', title: 'Assets awaiting committee findings', value: verification?.remaining ?? 'Unavailable', caption: verification ? `${verification.pending} pending · ${verification.recheck} need recheck` : 'Committee totals are unavailable.', action: canRecordFindings ? 'Record Committee Findings' : 'View Committee Findings', onClick: () => openScans('findings'), unavailable: !verification },
    { key: 'pending', title: 'Findings awaiting inspector review', value: summary?.pending ?? 'Unavailable', caption: summary ? `${summary.reviewed || 0} reviewed · ${summary.recheck || 0} rechecks tracked separately` : 'Review totals are unavailable.', action: 'View Pending Reviews', onClick: () => openFindings(), unavailable: !summary, attention: summary?.pending > 0 }
  ];

  return <div className="dashboard-container custodian-dashboard inventory-role-dashboard clerk-inventory-dashboard clerk-dashboard-focused">
    <InventoryPageHeader icon="fas fa-clipboard-list" title="Clerk Inventory Dashboard" subtitle="Scan assets, record committee findings, and follow pending reviews." />
    {error && <div className="panel clerk-dashboard-error" role="alert"><p>{error} Counts are unavailable.</p><button className="btn btn-gray" onClick={() => sessionsError ? retrySessions() : data.refresh()}>Retry Dashboard</button></div>}
    <section className="panel inventory-dashboard-current-panel" aria-label="Current inventory" aria-busy={loading}>
      <div className="clerk-dashboard-session-heading">
        <div className="inventory-dashboard-current-main">
          <span className="inventory-eyebrow">Main inventory</span>
          <div className="clerk-dashboard-session-title"><h2>{session?.session_name || (loading ? 'Loading inventory...' : 'No inventory selected')}</h2><InventoryStatusBadge label={statusLabel} tone={status === 13 ? 'blue' : status === 14 ? 'green' : 'yellow'} /></div>
          <p>{session ? `Started: ${session.started_at ? formatDashboardDate(session.started_at) : 'Not started'}${session.ended_at ? ` · Ended: ${formatDashboardDate(session.ended_at)}` : ''}` : 'Start an inventory from Physical Inventory to begin counting.'}{scope && scope !== '-' ? ` · ${scope}` : ''}</p>
        </div>
        {yearSelector}
      </div>
      <div className="inventory-dashboard-progress-pair">
        <div className="inventory-dashboard-current-progress">
          <div className="clerk-dashboard-progress-heading"><span>Assets scanned</span><strong>{display(`${scanned} / ${target}`)}</strong></div>
          {!error && <progress max="100" value={loading ? undefined : percent} aria-label="Scanning progress" />}
          <span>{ready ? `${percent.toFixed(1)}% scanned` : loading ? 'Loading scan totals...' : error ? 'Scan totals are unavailable.' : 'No inventory selected.'}</span>
        </div>
        <div className="inventory-dashboard-current-progress">
          <div className="clerk-dashboard-progress-heading"><span>Committee findings recorded</span><strong>{display(verification ? `${verification.completed} / ${verification.total}` : session ? 'Unavailable' : '0 / 0')}</strong></div>
          {!error && (loading || verification) && <progress max="100" value={loading ? undefined : verificationPercent} aria-label="Committee findings progress" />}
          <span>{ready && verification ? `${verificationPercent.toFixed(1)}% recorded · ${verification.found} found · ${verification.not_found} not found` : loading ? 'Loading committee totals...' : error || session ? 'Committee totals are unavailable.' : 'No inventory selected.'}</span>
        </div>
      </div>
      <div className="inventory-dashboard-current-actions">
        {!historical && [12, 13, 16].includes(status) && <button className="btn btn-blue" disabled={!ready} onClick={() => onNavigate?.(status === 13 ? 'physicalCount' : 'clerkInventorySessions')}>{status === 13 ? 'Open Scanner' : status === 16 ? 'Continue Inventory' : 'Open Session'}</button>}
        <button className="btn btn-gray" disabled={!ready} onClick={() => openScans('all')}>View Assets</button>
        <button className="btn btn-gray clerk-dashboard-helper-button" disabled={!ready} onClick={canManageHelpers ? manageHelpers : showHelpers} aria-label={`${canManageHelpers ? 'Manage' : 'View'} helpers, ${ready ? activeHelpers : 'unavailable'} with access`}><span>{canManageHelpers ? 'Manage Helpers' : 'View Helpers'}</span><span className="clerk-dashboard-helper-count" aria-hidden="true">{display(activeHelpers)}</span></button>
      </div>
      {historical && <p className="clerk-dashboard-history-note">Viewing a previous inventory year. Open assets or findings to review its records.</p>}
      {!historical && status === 16 && <p className="clerk-dashboard-paused" role="status">Counting is paused. Continue inventory to resume scanning for everyone.</p>}
    </section>

    <section className="clerk-dashboard-work" aria-labelledby="clerk-dashboard-work-title" aria-busy={loading}>
      <div className="clerk-dashboard-section-heading"><h2 id="clerk-dashboard-work-title">Pending work</h2><p>Asset counts and review findings are tracked separately.</p></div>
      <div className="clerk-dashboard-work-grid">{cards.map(card => <button type="button" key={card.key} className={`clerk-dashboard-work-card${card.attention ? ' has-pending-reviews' : ''}`} disabled={!ready || card.unavailable} onClick={card.onClick}>
        <span className="clerk-dashboard-work-label">{card.title}</span><strong>{display(card.value)}</strong><span className="clerk-dashboard-work-caption">{ready ? card.caption : loading ? 'Loading totals...' : error ? 'Counts are unavailable.' : 'No inventory selected.'}</span><span className="clerk-dashboard-work-action">{card.action}<span aria-hidden="true"> →</span></span>
      </button>)}</div>
      {ready && summary?.recheck > 0 && <p className="clerk-dashboard-followup"><button type="button" onClick={() => openFindings('recheck')}>View {summary.recheck} findings needing recheck →</button></p>}
      {ready && summary?.unknown > 0 && <p className="clerk-dashboard-followup" role="status">{summary.unknown} findings have an unrecognized review status. <button type="button" onClick={() => openFindings('all')}>View all findings</button></p>}
    </section>

    <section className="panel inventory-panel-table clerk-dashboard-recent" aria-labelledby="clerk-dashboard-recent-title" aria-busy={loading}>
      <div className="panel-header-row"><h2 id="clerk-dashboard-recent-title">Recent Scans</h2><button className="btn-mini" disabled={!ready} onClick={() => openScans()}>View All Scans</button></div>
      {!loading && !error && !monitor.latest_scans.length ? <div className="clerk-dashboard-empty"><p>{historical || status === 14 ? 'No scans recorded for this inventory.' : status === 16 ? 'No scans yet. Use Continue Inventory above to resume counting.' : session ? 'No scans yet. Open the scanner to begin counting.' : 'Start an inventory to begin recording scans.'}</p></div> : <div className="clerk-dashboard-scan-table" role="region" aria-label="Recent scans table" tabIndex={0}><table className="custom-table"><thead><tr><th>Asset / Property Number</th><th>Scanned By</th><th>Date / Time</th><th>Finding / Review</th><th>Action</th></tr></thead><tbody>
        {!loading && !error && monitor.latest_scans.slice(0, 5).map(record => {
          const finding = (record.scan_status_label || 'Matched') !== 'Matched';
          const review = discrepancyReviewState(record);
          return <tr key={record.inventory_count_id}>
            <td><strong>{record.asset_name || 'Unregistered asset'}</strong><small>{record.property_number || record.qr_code_string || '-'}</small></td>
            <td>{record.scanned_by_name || 'Unknown'}</td><td className="clerk-dashboard-scan-time">{formatDashboardDate(record.scanned_at, true)}</td>
            <td><span className="clerk-dashboard-finding">{record.scan_status_label || 'Matched'}</span>{finding && <InventoryStatusBadge label={review.label} tone={review.tone} />}</td>
            <td><button type="button" className="clerk-dashboard-details-button" title="View Scan Details" aria-label={`View scan details for ${record.property_number || record.qr_code_string || record.asset_name || 'unregistered asset'}`} onClick={() => setScanDetail(record)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg></button></td>
          </tr>;
        })}
        {(loading || error) && <tr><td colSpan="5" className="inventory-table-state">{loading ? 'Loading recent scans...' : 'Scan activity unavailable.'}</td></tr>}
      </tbody></table></div>}
    </section>

    <section className="panel clerk-dashboard-helpers">
      <details id="dashboard-helper-contributions"><summary>Helper sessions and contributions</summary>
        {session?.scope_type === 'all' && <DashboardHelperSessions inventory={session} isActive={isActive} onNavigate={onNavigate} refreshKey={monitor} historical={historical} />}
        <p>{display(activeHelpers)} helpers with access · My scans: {display(Number(stats.my_scans || 0))}</p>
        {!loading && !error && !helpers.length ? <div className="clerk-dashboard-empty"><p>{historical || status === 14 ? 'No helper contributions recorded for this inventory.' : 'No helpers have joined yet. Share a session QR from Physical Inventory.'}</p></div> : <div className="clerk-dashboard-scan-table" role="region" aria-label="Helper contributions" tabIndex={0}><table className="custom-table"><thead><tr><th>Helper</th><th>Assigned Office</th><th>Access</th><th>Scans</th><th>Last Scan</th></tr></thead><tbody>
          {!loading && !error && helpers.map(helper => <tr key={`${helper.invitation_id}-${helper.id}`}><td>{helper.helper_name}</td><td>{helper.office_name}</td><td><InventoryStatusBadge label={helper.access_status} tone={helper.access_status === 'Joined' ? 'green' : 'yellow'} /></td><td>{helper.total_scans}</td><td>{helper.last_scanned_at ? formatDashboardDate(helper.last_scanned_at, true) : 'No scans yet'}</td></tr>)}
          {(loading || error) && <tr><td colSpan="5">{loading ? 'Loading helpers...' : 'Helper activity unavailable.'}</td></tr>}
        </tbody></table></div>}
        {!error && monitor.scan_contributors.length > 0 && <div className="inventory-contributor-list">{monitor.scan_contributors.map(person => <div className="inventory-contributor-item" key={person.user_id || person.full_name}><span>{person.full_name || 'Clerk'}</span><strong>{person.total_scans} scans</strong></div>)}</div>}
      </details>
    </section>
    {scanDetail && <UnserviceableDialog title="Scan Details" className="clerk-scan-details-dialog" onClose={() => setScanDetail(null)}>
      <div className="clerk-scan-details-identity"><h3>{scanDetail.asset_name || 'Unregistered asset'}</h3><p>{scanDetail.property_number || scanDetail.qr_code_string || 'No property number'}</p></div>
      <dl className="clerk-scan-details-facts">
        <div><dt>Scanned by</dt><dd>{scanDetail.scanned_by_name || 'Unknown'}</dd></div><div><dt>Date / Time</dt><dd>{formatDashboardDate(scanDetail.scanned_at, true)}</dd></div>
        <div><dt>Observed location</dt><dd>{scanDetail.scanned_location_text || 'Not recorded'}</dd></div><div><dt>Observed condition</dt><dd>{scanDetail.observed_condition_label || 'Not recorded'}</dd></div>
        <div><dt>Finding</dt><dd>{scanDetail.scan_status_label || 'Matched'}</dd></div>
        {scanDetail.scan_status_label && scanDetail.scan_status_label !== 'Matched' && <div><dt>Review</dt><dd><InventoryStatusBadge {...discrepancyReviewState(scanDetail)} /></dd></div>}
      </dl>
      <div className="clerk-scan-details-notes"><h3>Scan remarks</h3><p>{scanDetail.remarks || 'No remarks recorded.'}</p>{scanDetail.discrepancy_remarks && <><h3>Review remarks</h3><p>{scanDetail.discrepancy_remarks}</p></>}</div>
    </UnserviceableDialog>}
  </div>;
};
export default ClerkInventoryDashboard;
