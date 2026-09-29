export const returnStages = [
  { key: 'pending', label: 'Pending Review', statuses: ['requested'] },
  { key: 'inspection', label: 'Inspection', statuses: ['awaiting_assignment', 'accepted', 'for_inspection', 'inspection_in_progress', 'needs_clarification', 'scheduled', 'ongoing'] },
  { key: 'approval', label: 'For Return Approval', statuses: ['for_approval'] },
  { key: 'receipt', label: 'Awaiting Receipt', statuses: ['awaiting_receipt'] },
  { key: 'completed', label: 'Completed', statuses: ['inspected', 'disposal_review', 'for_disposal', 'disposed'] },
  { key: 'declined', label: 'Declined', statuses: ['declined'] },
];

export function getReturnWaitLabel(row, now = Date.now()) {
  const timestamp = row._returnStage === 'awaiting_receipt' ? row.return_approved_at
    : row._returnStage === 'requested' ? row.created_at : null;
  if (!timestamp) return '';
  const since = Date.parse(timestamp);
  if (!Number.isFinite(since) || since > now) return '';
  const days = Math.floor((now - since) / 86400000);
  return days === 0 ? 'Waiting less than a day' : `Waiting ${days} ${days === 1 ? 'day' : 'days'}`;
}

export function filterReturnRequests(records, status = 'all', search = '', sort = 'action') {
  const stage = returnStages.find(item => item.key === status);
  const query = search.trim().toLowerCase();
  const closed = new Set(returnStages.filter(item => ['completed', 'declined'].includes(item.key)).flatMap(item => item.statuses));
  return records.filter(row => (!stage || stage.statuses.includes(row._returnStage)) &&
    [row.asset_name, row.property_number, row.requested_by_name, `#${row.maintenance_log_id}`, row.fault_type].join(' ').toLowerCase().includes(query))
    .sort((a, b) => {
      if (sort === 'action') {
        const group = Number(closed.has(a._returnStage)) - Number(closed.has(b._returnStage));
        if (group) return group;
      }
      const difference = (Date.parse(a.created_at || '') || 0) - (Date.parse(b.created_at || '') || 0);
      return (sort === 'newest' ? -difference : difference) || Number(a.maintenance_log_id) - Number(b.maintenance_log_id);
    });
}
