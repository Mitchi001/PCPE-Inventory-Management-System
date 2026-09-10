export const selectInventoryReviewRecords = (records, sessions, sessionId = 0, history = false) => {
  const selected = sessions.filter(session => !Number(sessionId) || Number(session.inventory_count_session_id) === Number(sessionId));
  return records.filter(record => selected.some(session => {
    const original = Number(session.inventory_count_session_id);
    const source = Number(session.progress_inventory_session_id || original);
    if (history) return source !== original && Number(record.inventory_count_session_id) === original;
    if (Number(record.inventory_count_session_id) !== source) return false;
    return !Array.isArray(session.review_scope_office_ids)
      || session.review_scope_office_ids.some(id => Number(id) === Number(record.asset_office_id));
  }));
};
