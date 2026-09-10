const states = {
  pending: { status: 'pending', label: 'Pending', tone: 'yellow', needsReview: true },
  recheck: { status: 'recheck', label: 'Recheck requested', tone: 'yellow', needsReview: true },
  confirmed: { status: 'confirmed', label: 'Verified', tone: 'green', needsReview: false },
  rejected: { status: 'rejected', label: 'Rejected', tone: 'red', needsReview: false }
};

export const discrepancyReviewState = record => {
  const status = String(record.discrepancy_status || 'pending').trim().toLowerCase();
  // Match the aliases accepted by the inventory-count API, including legacy values.
  const canonical = { verified: 'confirmed', invalid: 'rejected', valid: 'rejected', recount: 'recheck', reinspection: 'recheck' }[status] || status;
  return states[canonical] || { status, label: 'Unknown status', tone: 'yellow', needsReview: false };
};

export const matchesDiscrepancyReviewFilter = (record, filter) => {
  const state = discrepancyReviewState(record);
  return filter === 'all' || (filter === 'active' ? state.needsReview : state.status === filter);
};
