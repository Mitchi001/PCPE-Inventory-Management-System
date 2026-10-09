import { useSyncExternalStore } from 'react';
import { useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

export const formatInspectorDate = value => {
  if (!value) return '-';
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
export const formatInspectorDateTime = value => {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : `${formatInspectorDate(value)}, ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
};

const storageKey = 'inventoryReviewSessionId';
let selectedId = 0;
let reviewFilter = 'active';
let reviewSelectionVersion = 0;
const readSelectionVersion = () => reviewSelectionVersion;
const readSelection = () => {
  try { return Number(window.sessionStorage.getItem(storageKey) || selectedId); }
  catch { return selectedId; }
};
const subscribe = callback => {
  window.addEventListener('inspector-session-change', callback);
  return () => window.removeEventListener('inspector-session-change', callback);
};
export const selectReviewSession = (id, filter = 'active') => {
  reviewFilter = filter;
  reviewSelectionVersion += 1;
  selectedId = Number(id);
  try { window.sessionStorage.setItem(storageKey, String(selectedId)); } catch { /* In-memory selection remains available. */ }
  window.dispatchEvent(new Event('inspector-session-change'));
};
export const useInspectorSession = (userInfo, isActive, { allSessions = false } = {}) => {
  const data = useInventorySessionsData(userInfo, { enabled: isActive, refreshMs: 20000 });
  const selectionVersion = useSyncExternalStore(subscribe, readSelectionVersion, () => 0);
  const selection = useSyncExternalStore(subscribe, readSelection, () => 0);
  const activeSessionId = data.sessions.some(session => Number(session.inventory_count_session_id) === selection)
    ? selection : allSessions ? 0 : data.joinedSessionId || Number(data.currentSession?.inventory_count_session_id || data.sessions[0]?.inventory_count_session_id || 0);
  return { ...data, activeSessionId, reviewFilter, selectionVersion };
};
