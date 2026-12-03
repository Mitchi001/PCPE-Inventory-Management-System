import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';

const unique = ids => [...new Set(ids.filter(id => typeof id === 'string' && /^[a-zA-Z0-9_.:-]{1,191}$/.test(id)))];
const cached = userId => {
  try { const ids = JSON.parse(localStorage.getItem(`seenNotifications:${userId}`) || '[]'); return Array.isArray(ids) ? unique(ids) : []; }
  catch { return []; }
};
const remember = (userId, ids) => { try { localStorage.setItem(`seenNotifications:${userId}`, JSON.stringify(ids)); } catch { /* Account storage remains authoritative. */ } };
async function save(ids) {
  for (let offset = 0; offset < ids.length; offset += 500) await axios.post(LARAVEL_API_URLS.notificationReadState, { ids: ids.slice(offset, offset + 500) }, { withCredentials: true });
}

export default function useNotificationReadState(userId, enabled) {
  const [state, setState] = useState({ userId: 0, ids: [], error: '' });
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const owner = useRef(null);
  const pendingReads = useRef(new Map());
  useEffect(() => {
    if (!enabled || !userId) return undefined;
    const identity = { userId };
    owner.current = identity;
    let active = true;
    let running = false;
    const load = async () => {
      if (running) return;
      running = true;
      try {
        const response = await axios.get(LARAVEL_API_URLS.notificationReadState, { withCredentials: true });
        if (!active) return;
        const confirmed = new Set(unique(response.data?.read_ids || []));
        // A read can arrive while this refresh is in flight. Flush the latest
        // device cache before reporting that account synchronization succeeded.
        while (active) {
          const local = unique([...cached(userId), ...(pendingReads.current.get(userId) || [])]);
          const missing = local.filter(id => !confirmed.has(id));
          if (!missing.length) break;
          await save(missing);
          missing.forEach(id => confirmed.add(id));
          pendingReads.current.set(userId, (pendingReads.current.get(userId) || []).filter(id => !confirmed.has(id)));
        }
        if (!active) return;
        setState(current => {
          const merged = unique([...confirmed, ...(current.userId === userId ? current.ids : [])]);
          remember(userId, merged);
          return { userId, ids: merged, error: '' };
        });
      } catch {
        if (active) setState(current => ({ userId, ids: current.userId === userId ? current.ids : cached(userId), error: current.userId === userId && current.error ? current.error : 'Read status could not sync. Please retry.' }));
      } finally { running = false; }
    };
    load();
    const timer = window.setInterval(load, 60000);
    const visible = () => { if (document.visibilityState === 'visible') load(); };
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', visible);
    return () => { active = false; if (owner.current === identity) owner.current = null; window.clearInterval(timer); window.removeEventListener('focus', load); document.removeEventListener('visibilitychange', visible); };
  }, [userId, enabled, revision]);

  const markRead = async (ids = []) => {
    const next = unique(ids);
    if (!enabled || !userId || !next.length) return;
    const identity = owner.current;
    pendingReads.current.set(userId, unique([...(pendingReads.current.get(userId) || []), ...next]));
    setSaving(true);
    try {
      await save(next);
      pendingReads.current.set(userId, (pendingReads.current.get(userId) || []).filter(id => !next.includes(id)));
      if (owner.current !== identity) return;
      setState(current => {
        const merged = unique([...(current.userId === userId ? current.ids : []), ...next]);
        remember(userId, merged);
        return { userId, ids: merged, error: '' };
      });
    } catch {
      if (owner.current !== identity) return;
      setState(current => {
        const merged = unique([...(current.userId === userId ? current.ids : []), ...next]);
        remember(userId, merged);
        return { userId, ids: merged, error: 'Read status is saved on this device. Retry to sync it to your account.' };
      });
    } finally { setSaving(false); }
  };
  return { seenIds: state.userId === userId ? state.ids : [], error: state.userId === userId ? state.error : '', saving, markRead, retry: () => setRevision(value => value + 1) };
}
