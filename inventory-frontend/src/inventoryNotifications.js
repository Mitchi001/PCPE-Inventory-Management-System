import { discrepancyReviewState } from './discrepancyReviewState.js';

// Event keys change only when the notification's meaningful state changes.
const fingerprint = value => {
  let hash = 2166136261;
  for (const character of String(value)) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(36);
};

export function buildInventoryNotifications({ joinedSession, discrepancies = [], records = [], sessions = [] }) {
  const items = [];
  const findings = new Map();
  for (const record of records) {
    if (record.scan_status_label && record.scan_status_label !== 'Matched') findings.set(Number(record.inventory_count_id), record);
  }
  for (const record of discrepancies) findings.set(Number(record.inventory_count_id), record);
  for (const [id, record] of findings) {
    if (!id) continue;
    const state = discrepancyReviewState(record);
    const review = {
      pending: ['Finding awaiting inspector review', 'info', 1],
      recheck: ['Recheck requested', 'warning', 3],
      confirmed: ['Finding verified', 'info', 1],
      rejected: ['Finding reviewed', 'info', 1],
    }[state.status] || ['Review status needs checking', 'warning', 2];
    const identity = [record.property_number || record.qr_code_string, record.asset_name || 'Unregistered asset'].filter(Boolean).join(' · ');
    const detail = state.status === 'pending' ? record.scan_status_label || 'Inventory finding' : record.discrepancy_remarks || state.label;
    items.push({
      id: `finding-${id}-${state.status}-${fingerprint([detail, state.status === 'pending' ? '' : record.updated_at || ''].join('|'))}`,
      title: review[0], body: `${identity} · ${detail}`, date: state.status === 'pending' ? record.scanned_at : record.updated_at || record.scanned_at,
      tone: review[1], priority: review[2], actionLabel: 'View finding',
      target: { page: 'discrepancyPreview', options: { issue: 'all', status: 'all', sessionId: Number(record.inventory_count_session_id || joinedSession?.inventory_count_session_id || 0), recordId: id } },
    });
  }
  const inventories = new Map();
  for (const session of [...sessions, joinedSession].filter(Boolean)) {
    if (session.scope_type === 'all' && !session.parent_inventory_session_id) inventories.set(Number(session.inventory_count_session_id), session);
  }
  for (const [id, session] of inventories) {
    const status = Number(session.status_id);
    if (![13, 14, 16].includes(status)) continue;
    const date = status === 16 ? session.updated_at : status === 14 ? session.ended_at || session.updated_at : session.started_at;
    const label = { 13: 'Inventory started', 14: 'Inventory completed', 16: 'Inventory paused' }[status];
    items.push({
      id: `inventory-${id}-${status}-${fingerprint(date || '')}`, title: label,
      body: `${session.session_name}${status === 16 ? ' · Scanning is paused.' : status === 14 ? ' · View the recorded results.' : ' · Ready for scanning.'}`,
      date, tone: status === 16 ? 'warning' : 'info', priority: status === 16 ? 2 : 0, actionLabel: 'View inventory',
      target: { page: 'scannedAssets', options: { view: 'all', year: session.inventory_year } },
    });
  }
  return items;
}
