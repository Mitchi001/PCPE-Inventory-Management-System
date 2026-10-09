import { REQUEST_TYPE_META } from './assetRequestTypes.js';
import { transferRequestView, transferStatusMeta } from './transferRequests.js';

export const REQUEST_STATUS_META = {
  ...transferStatusMeta,
  requested: { label: 'Awaiting review', tone: 'pending' },
  scheduled: { label: 'Scheduled', tone: 'pending' },
  ongoing: { label: 'In progress', tone: 'pending' },
  inspection: { label: 'Under inspection', tone: 'pending' },
  awaiting_assignment: { label: 'Awaiting inspector', tone: 'pending' },
  for_approval: { label: 'Awaiting return decision', tone: 'pending' },
  awaiting_receipt: { label: 'Ready for handover', tone: 'pending' },
  returned: { label: 'Return completed', tone: 'approved' },
  resolved: { label: 'Repair completed', tone: 'approved' },
  beyond_repair: { label: 'Beyond repair', tone: 'declined' },
  declined: { label: 'Declined', tone: 'declined' }
};

export const formatRequestDate = value => {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export function maintenanceRequestView(log) {
  const type = String(log.maintenance_type || '').toLowerCase();
  const requestType = type.includes('disposal') ? 'disposal_evaluation' : type.includes('return') ? 'return' : 'repair';
  const isReturn = ['return', 'disposal_evaluation'].includes(requestType);
  let status = String(log.maintenance_status || '').toLowerCase();
  if (isReturn) {
    // Receipt closes the end user's return. Later disposal work belongs to staff.
    status = log.return_received_at || log.return_issuance_closed_at ? 'returned' : ({
      approved: 'awaiting_receipt', for_approval: 'for_approval', inspection: 'inspection',
      awaiting_assignment: 'awaiting_assignment', declined: 'declined', cancelled: 'cancelled',
      completed: 'for_approval'
    }[log.return_workflow_status] || (status === 'resolved' ? 'for_approval' : status));
  }
  if (!REQUEST_STATUS_META[status]) status = 'requested';
  const meta = REQUEST_STATUS_META[status];
  return {
    ...log, request_key: String(log.maintenance_log_id), request_number: `REQ-${log.maintenance_log_id}`,
    request_type: requestType, request_label: REQUEST_TYPE_META[requestType].label,
    request_title: REQUEST_TYPE_META[requestType].requestTitle || `${REQUEST_TYPE_META[requestType].label} Request`,
    icon: REQUEST_TYPE_META[requestType].icon, status, status_label: meta.label, status_tone: meta.tone,
    asset_label: log.asset_name || `Asset #${log.asset_id}`, property_number: log.property_number || '-',
    created_sort: log.created_at || log.maintenance_date || ''
  };
}

export function requestCategory(request) {
  if (['declined', 'rejected', 'cancelled'].includes(request.status)) return 'closed';
  if (['returned', 'resolved', 'completed', 'beyond_repair'].includes(request.status)) return 'completed';
  return 'open';
}

export function buildEndUserRequests(logs, transfers, userId) {
  return logs.filter(log => Number(log.requested_by_user_id) === Number(userId)).map(maintenanceRequestView)
    .concat(transfers.filter(record => Number(record.requested_by) === Number(userId)).map(transferRequestView))
    .sort((a, b) => String(b.created_sort).localeCompare(String(a.created_sort)));
}

export function openRequestsByAsset(requests) {
  return requests.filter(request => requestCategory(request) === 'open').reduce((result, request) => {
    result[request.asset_id] ??= request;
    return result;
  }, {});
}

export function requestNextAction(request) {
  const received = Boolean(request.return_received_at);
  if (request.transfer_request_id) return ({
    pending: 'Await Property Custodian review.', approved: 'Arrange the transfer with the Property Custodian. Accountability remains with you until completion.',
    completed: 'Transfer completed and accountability updated.', rejected: 'Review the rejection remarks.', cancelled: 'This transfer request was cancelled.'
  })[request.status] || 'Await a staff update.';
  return ({
    requested: request.request_type === 'repair' ? 'Await Head Technician review.' : 'Await Property Custodian review. Keep the asset until handover is approved.',
    scheduled: 'Await the assigned staff member’s action.', ongoing: 'Work is in progress. Await the technician’s result.',
    inspection: received ? 'Physical receipt recorded. Inspection is in progress.' : 'The inspector will check the asset at its current location. Keep it until handover is approved.',
    awaiting_assignment: received ? 'Physical receipt recorded. Awaiting an inspector.' : 'Await inspector assignment. Keep the asset at its current location.',
    for_approval: 'Await the Property Custodian’s return decision. Inspection alone does not end accountability.',
    awaiting_receipt: 'Arrange handover of the asset and accessories with the Property Custodian. Accountability remains active until physical receipt.',
    returned: request.return_received_at ? 'Physical receipt recorded. This asset is no longer under your accountability for this issuance.' : 'The issuance record confirms this asset was returned. Accountability for that issuance has ended.',
    resolved: 'Repair completed. Review the recorded work and resulting condition.',
    beyond_repair: 'The technician found the asset beyond repair. Request a return or report it as unserviceable for inspection and review.',
    declined: 'Review the decline reason before submitting a revised request.', cancelled: 'This request was cancelled.'
  })[request.status] || 'Await a staff update.';
}

export function requestNotification(log) {
  const request = maintenanceRequestView(log);
  return {
    id: `request-${log.maintenance_log_id}-${request.status}`,
    title: `${request.request_label}: ${request.status_label}`,
    asset_summary: `${request.asset_label} · ${request.property_number}`,
    body: `${request.asset_label} (${request.property_number}). ${requestNextAction(request)}`,
    date: (request.status === 'returned' ? log.return_received_at || log.return_issuance_closed_at : request.status === 'awaiting_receipt' ? log.return_approved_at : request.status === 'for_approval' ? log.return_inspection_completed_at || log.return_inspected_at : null) || log.completed_at || log.resolved_at || log.updated_at || log.created_at || log.maintenance_date,
    tone: requestCategory(request) === 'closed' ? 'danger' : requestCategory(request) === 'completed' ? 'success' : 'info',
    target: { type: 'endUserRequests', requestId: log.maintenance_log_id }
  };
}

export function dashboardAction(request) {
  if (request.status === 'awaiting_receipt') return { group: 'user', summary: 'Arrange handover with the Property Custodian.' };
  if (request.transfer_request_id && request.status === 'approved') return { group: 'user', summary: 'Coordinate the approved transfer with the Property Custodian.' };
  return { group: 'staff', summary: ({
    inspection: 'Await the inspector’s findings.', for_approval: 'Await the Property Custodian’s decision.',
    awaiting_assignment: 'Await inspector assignment.', ongoing: 'Await the technician’s result.',
    scheduled: 'Staff action is scheduled.'
  })[request.status] || 'Await staff review.' };
}
