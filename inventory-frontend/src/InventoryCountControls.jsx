import './StartInventory.css';
import { useState } from 'react';
import axios from 'axios';
import { invalidateApiCache, LARAVEL_API_URLS } from './api';
import { formatDate, getInventorySessionTone, InventoryConfirmModal, InventoryStatusBadge, InventoryToast, usePanelToast } from './inventoryPanels/InventoryPanelShared';

const InventoryCountControls = ({ onNavigate, session, year, loading, error, refresh, saving, setSaving }) => {
  const [confirmClose, setConfirmClose] = useState(false);
  const { toast, showToast } = usePanelToast();
  const status = Number(session?.status_id || 0);
  const correcting = status === 16 && Boolean(session?.reopened_at);
  const closed = session && ![12, 13, 16].includes(status);
  const scanned = Number(session?.unique_scanned_assets || 0);
  const remaining = Number(session?.remaining_assets ?? 0);
  const awaitingVerification = session?.verification_remaining_assets;
  const canComplete = session && [13, 16].includes(status) && awaitingVerification != null && Number(awaitingVerification) === 0 && !loading && !error;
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
    try {
      const response = await axios.post(LARAVEL_API_URLS.inventorySessions, { action, session_id: session.inventory_count_session_id }, { withCredentials: true });
      invalidateApiCache(LARAVEL_API_URLS.inventorySessions);
      invalidateApiCache(LARAVEL_API_URLS.inventoryCounts);
      await refresh();
      showToast(response.data.message || 'Inventory updated.', 'success');
      setConfirmClose(false);
    } catch (failure) { showToast(failure.response?.data?.message || 'Unable to update inventory.', 'error'); }
    finally { setSaving(false); }
  };
  return <>
    <InventoryToast toast={toast} />
    <section className="panel inventory-count-summary" aria-label="Current inventory">
      <div className="count-heading">
        <div><h2>{year ? `Inventory ${year}` : 'Loading inventory...'}</h2><p>Annual count <span aria-hidden="true">&middot;</span> All assets</p></div>
        <InventoryStatusBadge label={correcting ? 'Open for correction' : session?.status_label || 'Not started'} tone={correcting ? 'yellow' : getInventorySessionTone(session?.status_label)} />
      </div>
      {session ? <div className="count-progress-details">
        <div className="count-progress-summary">
          <strong>{scanned}/{target} <span>assets scanned</span></strong>
          <button type="button" className="remaining-assets-link" disabled={saving || loading || !!error} onClick={() => onNavigate?.('scannedAssets', { view: 'toScan' })}>{remaining} not yet scanned <i className="fas fa-arrow-right" aria-hidden="true" /></button>
          <span>{target > 0 ? Math.min(100, Math.round(scanned / target * 100)) : 0}% scanned</span>
        </div>
        <progress className="count-progress-bar" value={scanned} max={Math.max(1, target)} aria-label={`${scanned} of ${target} assets scanned`} />
        <button className="btn btn-outline count-verification-link" onClick={() => onNavigate?.('scannedAssets', { view: 'findings' })}>Committee Findings ({awaitingVerification ?? 'Unknown'} pending)</button>
        <details className="count-progress-help"><summary>How scan and verification progress differ</summary><p>Scanned counts unique assets with a scan. Physical verification counts assets still awaiting a committee result of Found or Not Found. These groups can overlap; scanning does not complete physical verification.</p></details>
        <p className="count-dates">Started {formatDate(session.started_at)}{session.ended_at ? ` | Completed ${formatDate(session.ended_at)}` : ''}</p>
      </div> : <p>Start this year's count, then invite helpers to scan their assigned offices.</p>}
      {status === 16 && <p className="count-paused-notice" role="status"><i className="fas fa-pause-circle" aria-hidden="true" /> {correcting ? 'Open for committee corrections. Use Assets & Findings in Scanned Assets, then complete the corrected count.' : 'Scanning is paused for everyone. Continue inventory to resume.'}</p>}
      <div className="count-controls">
        <div className="count-primary-actions">
          {!closed && !correcting && status !== 13 && <button className="btn btn-blue inventory-primary-action" disabled={saving || loading || Boolean(error) || !year} onClick={startInventory}><i className="fas fa-play" aria-hidden="true" /> {saving ? 'Please wait...' : status === 16 ? 'Continue Inventory' : 'Start Inventory'}</button>}
          {status === 13 && <><button className="btn btn-blue inventory-primary-action" disabled={saving || loading || !!error} onClick={async () => { if (await startInventory()) onNavigate?.('physicalCount'); }}><i className="fas fa-qrcode" aria-hidden="true" /> Open Scanner</button><button className="btn btn-gray" disabled={saving} onClick={() => changeStatus('pause')}>Pause Inventory</button></>}
        </div>
        {session && !closed && <div className="count-completion-control">
          <button className="btn btn-outline" disabled={saving || !canComplete} aria-describedby="completion-help" onClick={() => setConfirmClose(true)}>Complete Inventory</button>
          <small id="completion-help">{awaitingVerification == null ? 'Refresh to check physical verification.' : Number(awaitingVerification) > 0 ? `${awaitingVerification} assets await committee physical verification.` : 'All physical verification results recorded. Ready to complete.'}</small>
        </div>}
      </div>
      {!session && <p className="count-dates">Starting pauses any previous all-assets count assigned to you. Previous scans are preserved.</p>}
      {closed && <p className="count-dates">This count is complete. Its scan history is preserved.</p>}
    </section>
    <InventoryConfirmModal open={confirmClose} title="Complete this inventory?" message="This stops scanning for the clerk and every helper. The count and findings remain available for history and Inspector review. To correct a completed count, use Reopen count for correction in Assets & Findings and provide a reason." confirmLabel="Complete Inventory" confirmTone="btn-red" confirmDisabled={saving || !canComplete} onClose={() => !saving && setConfirmClose(false)} onConfirm={() => changeStatus('close')} />
  </>;
};
export default InventoryCountControls;
