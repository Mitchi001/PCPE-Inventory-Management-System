import { useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import InventoryRescanDialog from './InventoryRescanDialog';

export default function InventoryRescanReviewQueue({ isActive, onChanged }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [target, setTarget] = useState(null);
  useEffect(() => {
    if (!isActive) return;
    const controller = new AbortController();
    const load = () => axios.get(LARAVEL_API_URLS.inventoryRescans, { withCredentials: true, signal: controller.signal, params: { view: 'review' } })
      .then(response => { if (!controller.signal.aborted) { setRows(response.data.records); setError(''); } })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.response?.data?.message || 'Unable to load scan corrections.'); });
    load();
    const timer = window.setInterval(load, 12000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [isActive, revision]);
  return <section className="panel rescan-review-queue" aria-label="Scan corrections awaiting approval">
    <h3>Scan corrections awaiting approval ({rows.length})</h3>
    {error ? <p role="alert">{error} <button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></p>
      : rows.length ? <ul>{rows.map(row => <li key={row.rescan_id}><div><strong>{row.property_number}</strong> · {row.session_name}<p>{row.reason}</p></div>
        <button type="button" className="btn-mini" onClick={() => setTarget({ inventory_count_id: row.inventory_count_id })}>Review correction</button></li>)}</ul> : <p>No scan corrections are awaiting approval.</p>}
    {target && isActive && <InventoryRescanDialog target={target} review onClose={() => setTarget(null)} onSaved={() => { setRevision(value => value + 1); onChanged?.(); }} />}
  </section>;
}
