import { selectInventoryReviewRecords } from './inventoryReviewScope.js';

export const sessionInventoryYear = session => Number(session.inventory_year || String(session.created_at || '').slice(0, 4)) || 0;

export const inventoryReviewPeriods = (sessions, records, currentYear) => {
  const withRecords = new Set(records.map(record => Number(record.inventory_count_session_id)));
  const years = new Set([currentYear]);
  for (const session of sessions) {
    if (withRecords.has(Number(session.inventory_count_session_id))) years.add(sessionInventoryYear(session));
  }
  return [...years].filter(Boolean).sort((a, b) => b - a);
};

export const periodReviewRecords = (records, sessions, sessionId = 0) => {
  const scoped = new Set(selectInventoryReviewRecords(records, sessions, sessionId));
  const originals = new Set(sessions.filter(session => !Number(sessionId) || Number(session.inventory_count_session_id) === Number(sessionId)).map(session => Number(session.inventory_count_session_id)));
  return records.filter(record => scoped.has(record) || originals.has(Number(record.inventory_count_session_id)));
};
