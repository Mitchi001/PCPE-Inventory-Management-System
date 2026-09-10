import './StartInventory.css';
import { useState } from 'react';
import axios from 'axios';
import HelperSessionCards from './HelperSessionCards';
import { invalidateApiCache, LARAVEL_API_URLS } from './api';
import { formatDate, InventoryConfirmModal, InventoryPageHeader, InventoryStatusBadge, InventoryToast, usePanelToast } from './inventoryPanels/InventoryPanelShared';
import { useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const ClerkInventorySessions = ({ onNavigate, userInfo, isActive = true, sessionTarget }) => {
  const [saving, setSaving] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const { sessions, inventoryYear: year, loading, error, refresh, updateSessionStatus } = useInventorySessionsData(userInfo, { enabled: isActive, refreshMs: 20000 });
  const { toast, showToast } = usePanelToast();
  const session = sessions.find(item => item.scope_type === 'all' && Number(item.inventory_year) === Number(year));
  const status = Number(session?.status_id || 0);
  const closed = session && ![12, 13, 16].includes(status);
  const scanned = Number(session?.unique_scanned_assets || 0);
  const remaining = Number(session?.remaining_assets ?? 0);
  const canComplete = session && [13, 16].includes(status) && session.remaining_assets != null && remaining === 0 && !loading && !error;
  const target = Number(session?.target_assets || 0);
  const startInventory = async () => {
    setSaving(true);
    try {
      const response = await axios.post(LARAVEL_API_URLS.inventorySessions, { action: 'start_inventory', inventory_year: Number(year) }, { withCredentials: true });
      invalidateApiCache(LARAVEL_API_URLS.inventorySessions);
      invalidateApiCache(LARAVEL_API_URLS.inventoryCounts);
      await refresh();
      showToast(response.data.message, 'success');
      return true;
    } catch (failure) { showToast(failure.response?.data?.message || 'Unable to start inventory.', 'error'); return false; }
    finally { setSaving(false); }
  };
  const changeStatus = async action => {
    setSaving(true);
    const result = await updateSessionStatus(session.inventory_count_session_id, action);
    showToast(result.message, result.success ? 'success' : 'error');
    setSaving(false); setConfirmClose(false);
  };
  return <div className="app-container inventory-role-page start-inventory-page">
    <InventoryToast toast={toast} />
    <InventoryPageHeader icon="fas fa-play-circle" title="Start Inventory" subtitle="Count all assets for the current year and assign helpers to offices within the same count."
      actions={<button className="btn btn-gray" disabled={loading || saving} onClick={refresh}>Refresh</button>} />
    {error && <p className="panel" role="alert">{error}</p>}
    <section className="panel inventory-count-summary" aria-label="Current inventory">
      <div className="count-heading">
        <div><h2>{year ? `Inventory ${year}` : 'Loading inventory...'}</h2><p>All assets <span aria-hidden="true">&middot;</span> Year set automatically</p></div>
        <InventoryStatusBadge label={session?.status_label || 'Not started'} tone={status === 13 ? 'blue' : closed ? 'green' : 'yellow'} />
      </div>
      {session ? <div className="count-progress-details">
        <div className="count-progress-summary">
          <strong>{scanned} <span>scanned</span></strong>
          <button type="button" className="remaining-assets-link" disabled={saving || loading || !!error} onClick={() => onNavigate?.('scannedAssets', { view: 'toScan' })}>{remaining} remaining <i className="fas fa-arrow-right" aria-hidden="true" /></button>
          <span>{target > 0 ? Math.min(100, Math.round(scanned / target * 100)) : 0}% complete</span>
        </div>
        <progress className="count-progress-bar" value={scanned} max={Math.max(1, target)} aria-label={`${scanned} of ${target} assets scanned`} />
        <p className="count-dates">Started {formatDate(session.started_at)}{session.ended_at ? ` | Completed ${formatDate(session.ended_at)}` : ''}</p>
      </div> : <p>Start this year's count, then invite helpers to scan their assigned offices.</p>}
      {status === 16 && <p className="count-paused-notice" role="status"><i className="fas fa-pause-circle" aria-hidden="true" /> Scanning is paused for everyone. Continue inventory to resume.</p>}
      <div className="count-controls">
        <div className="count-primary-actions">
          {!closed && status !== 13 && <button className="btn btn-blue" disabled={saving || loading || Boolean(error) || !year} onClick={startInventory}>{saving ? 'Please wait...' : status === 16 ? 'Continue Inventory' : 'Start Inventory'}</button>}
          {status === 13 && <><button className="btn btn-blue" disabled={saving || loading || !!error} onClick={async () => { if (await startInventory()) onNavigate?.('physicalCount'); }}>Open Scanner</button><button className="btn btn-gray" disabled={saving} onClick={() => changeStatus('pause')}>Pause</button></>}
        </div>
        {session && !closed && <div className="count-completion-control">
          <button className="btn btn-green" disabled={saving || !canComplete} aria-describedby="completion-help" onClick={() => setConfirmClose(true)}>Complete Inventory</button>
          <small id="completion-help">{remaining > 0 ? `Available after all ${target} assets are scanned.` : 'All assets scanned. Ready to complete.'}</small>
        </div>}
      </div>
      {!session && <p className="count-dates">Starting pauses any previous all-assets count assigned to you. Previous scans are preserved.</p>}
      {closed && <p className="count-dates">This count is complete. Its scan history is preserved.</p>}
    </section>
    {session ? <HelperSessionCards sessionTarget={sessionTarget} key={session.inventory_count_session_id} inventory={session} onNavigate={onNavigate} isActive={isActive} /> : <section className="panel"><h3>Helper Assignments</h3><p>Start the inventory above to show helper sessions and their join QR codes.</p></section>}
    <InventoryConfirmModal open={confirmClose} title="Complete this inventory?" message="This stops scanning for the clerk and every helper. The count and findings remain available for history and Inspector review. This year cannot be started again." confirmLabel="Complete Inventory" confirmTone="btn-red" confirmDisabled={saving || !canComplete} onClose={() => !saving && setConfirmClose(false)} onConfirm={() => changeStatus('close')} />
  </div>;
};
export default ClerkInventorySessions;
