export const returnStages = [
  { key: 'pending', label: 'Pending Review', statuses: ['requested'] },
  { key: 'inspection', label: 'Inspection', statuses: ['awaiting_assignment', 'accepted', 'for_inspection', 'inspection_in_progress', 'needs_clarification', 'scheduled', 'ongoing'] },
  { key: 'approval', label: 'For Return Approval', statuses: ['for_approval'] },
  { key: 'receipt', label: 'Awaiting Receipt', statuses: ['awaiting_receipt'] },
  { key: 'completed', label: 'Inspection Outcomes', statuses: ['inspected', 'disposal_review', 'for_disposal', 'disposed'] },
  { key: 'declined', label: 'Declined', statuses: ['declined'] },
];

export const returnRequestKind = row => String(row.maintenance_type || '').toLowerCase().includes('disposal') ? 'unserviceable' : 'return';

export function returnRowPresentation(row, stage = row._returnStage) {
  const labels = {
    requested: 'Pending Review', for_approval: 'For Return Approval', awaiting_receipt: 'Awaiting Receipt',
    awaiting_assignment: 'Awaiting Inspector', accepted: 'Awaiting Inspection', for_inspection: 'Awaiting Inspection',
    inspection_in_progress: 'Inspection Ongoing', needs_clarification: 'Needs Clarification',
    inspected: 'Inspection Completed', disposal_review: 'For Disposal Review', for_disposal: 'Approved for Disposal',
    disposed: 'Disposed · Archived', declined: 'Declined', scheduled: 'Awaiting Inspection', ongoing: 'Inspection Ongoing'
  };
  const received = stage === 'inspected' && Boolean(row.return_received_at);
  const needsAction = ['requested', 'for_approval', 'awaiting_receipt', 'awaiting_assignment', 'disposal_review', 'for_disposal'].includes(stage);
  let action = { label: 'View Return Record', target: 'view' };
  if (stage === 'requested') action = { label: 'Review Request', target: 'view' };
  if (stage === 'for_approval') action = { label: 'Review Findings', target: 'view' };
  if (stage === 'awaiting_receipt' && row.return_workflow_status === 'approved') action = { label: 'Receive Asset', target: 'advance' };
  if (stage === 'awaiting_assignment' && row.return_workflow_status === 'awaiting_assignment') action = { label: 'Retry Inspection', target: 'advance' };
  if (['disposal_review', 'for_disposal'].includes(stage)) action = Number(row.return_disposal_case_id) > 0
    ? { label: stage === 'disposal_review' ? 'Review Disposal' : 'Record Disposal', target: 'disposal' }
    : { label: 'Review Return Record', target: 'view' };
  const hints = {
    inspected: received ? 'Inspection and physical receipt recorded.' : 'Physical receipt not recorded.',
    disposal_review: 'Custodian disposal decision pending.', for_disposal: 'Actual disposal not yet recorded.',
    needs_clarification: 'Inspection clarification pending.'
  };
  const tone = received ? 'received' : stage;
  return { label: received ? 'Return Received' : labels[stage] || 'Status not recorded', tone, hint: hints[stage] || '', needsAction, action };
}

export function getReturnWaitLabel(row, now = Date.now()) {
  const timestamp = row._returnStage === 'awaiting_receipt' ? row.return_approved_at
    : row._returnStage === 'requested' ? row.created_at : null;
  if (!timestamp) return '';
  const since = Date.parse(timestamp);
  if (!Number.isFinite(since) || since > now) return '';
  const days = Math.floor((now - since) / 86400000);
  return days === 0 ? 'Waiting less than a day' : `Waiting ${days} ${days === 1 ? 'day' : 'days'}`;
}

export function filterReturnRequests(records, status = 'all', search = '', sort = 'action', kind = 'all') {
  const stage = returnStages.find(item => item.key === status);
  const query = search.trim().toLowerCase();
  const closed = new Set(returnStages.filter(item => ['completed', 'declined'].includes(item.key)).flatMap(item => item.statuses));
  return records.filter(row => (status === 'action' ? returnRowPresentation(row).needsAction : !stage || stage.statuses.includes(row._returnStage)) &&
    (kind === 'all' || returnRequestKind(row) === kind) &&
    [row.asset_name, row.property_number, row.requested_by_name, `#${row.maintenance_log_id}`, row.fault_type, row.maintenance_type, returnRequestKind(row) === 'unserviceable' ? 'Unserviceable report' : 'Asset return'].join(' ').toLowerCase().includes(query))
    .sort((a, b) => {
      if (sort === 'action') {
        const priority = row => returnRowPresentation(row).needsAction ? 0 : closed.has(row._returnStage) ? 2 : 1;
        const group = priority(a) - priority(b);
        if (group) return group;
      }
      const left = Date.parse(a.created_at);
      const right = Date.parse(b.created_at);
      if (Number.isFinite(left) !== Number.isFinite(right)) return Number.isFinite(left) ? -1 : 1;
      const difference = Number.isFinite(left) ? left - right : 0;
      return (sort === 'newest' ? -difference : difference) || Number(a.maintenance_log_id) - Number(b.maintenance_log_id);
    });
}
