import { buildInventoryReviewRows } from './inventoryReviewRows.js';

export const emptyReviewProgress = () => ({ total: 0, pending: 0, recheck: 0, confirmed: 0, rejected: 0, unknown: 0, reviewed: 0, outstanding: 0 });

export const summarizeSessionReviews = records => {
  const sessions = new Map();
  for (const row of buildInventoryReviewRows(records)) {
    const id = Number(row.inventory_count_session_id);
    const counts = sessions.get(id) || emptyReviewProgress();
    counts.total += 1;
    const status = ['pending', 'recheck', 'confirmed', 'rejected'].includes(row.review.status) ? row.review.status : 'unknown';
    counts[status] += 1;
    counts.reviewed = counts.confirmed + counts.rejected;
    counts.outstanding = counts.pending + counts.recheck;
    sessions.set(id, counts);
  }
  return sessions;
};

export const sessionReviewStatus = counts => {
  if (!counts.total) return { label: 'No findings', tone: 'blue' };
  if (counts.unknown) return { label: 'Status needs checking', tone: 'yellow' };
  if (counts.recheck) return { label: 'Recheck Required', tone: 'yellow' };
  if (counts.pending) return { label: 'Needs Review', tone: 'yellow' };
  return { label: 'All Reviewed', tone: 'green' };
};
