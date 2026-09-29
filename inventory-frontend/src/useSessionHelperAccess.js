import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import QRCode from 'qrcode';
import { LARAVEL_API_URLS } from './api';

export default function useSessionHelperAccess(inventoryId, enabled, refreshKey) {
  const [snapshot, setSnapshot] = useState({ inventoryId: null, cards: [] });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [qr, setQr] = useState(null);
  const [hours, setHours] = useState({});
  const request = useCallback(async (action, extra = {}) => (await axios.post(LARAVEL_API_URLS.inventorySessions, {
    action, session_id: inventoryId, ...extra
  }, { withCredentials: true })).data, [inventoryId]);

  useEffect(() => {
    if (!enabled || !inventoryId) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    axios.post(LARAVEL_API_URLS.inventorySessions, { action: 'helper_session_cards', session_id: inventoryId }, { withCredentials: true, signal: controller.signal })
      .then(response => { if (!controller.signal.aborted) setSnapshot({ inventoryId, cards: response.data.sessions || [] }); })
      .catch(failure => { if (!controller.signal.aborted) { setSnapshot({ inventoryId, cards: [] }); setError(failure.response?.data?.message || 'Unable to load helper access. Refresh to retry.'); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [inventoryId, enabled, refreshKey]);

  const showQr = async sessionId => {
    setBusy(true); setError('');
    try {
      const result = await request('helper_session_qr', { scope_session_id: sessionId, expires_hours: Number(hours[sessionId] || 24) });
      const image = await QRCode.toDataURL(result.qr_code, { width: 280, margin: 4 });
      setQr({ ...result, image, officeName: result.scope_name, sessionName: result.session_name, expiresAt: result.expires_at, sessionScope: true });
    } catch (failure) { setError(failure.response?.data?.message || 'Unable to show session QR.'); }
    finally { setBusy(false); }
  };
  const revoke = async sessionId => {
    setBusy(true); setError('');
    try {
      const result = await request('helper_session_revoke', { scope_session_id: sessionId });
      setSnapshot({ inventoryId, cards: result.sessions || [] });
    } catch (failure) { setError(failure.response?.data?.message || 'Unable to revoke QR access.'); }
    finally { setBusy(false); }
  };
  return { cards: inventoryId && snapshot.inventoryId === inventoryId ? snapshot.cards : [], loading, busy, error, qr, setQr, hours, setHours, showQr, revoke };
}
