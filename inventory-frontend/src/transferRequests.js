export const transferStatusMeta = {
  pending: { label: 'Pending', tone: 'pending' },
  approved: { label: 'Approved - Awaiting Transfer', tone: 'pending' },
  rejected: { label: 'Rejected', tone: 'declined' },
  completed: { label: 'Completed', tone: 'approved' },
  cancelled: { label: 'Cancelled', tone: 'declined' }
};

export function transferRequestView(record) {
  const meta = transferStatusMeta[record.status] || transferStatusMeta.pending;
  return {
    ...record,
    request_key: `transfer-${record.transfer_request_id}`,
    request_number: `TR-${record.transfer_request_id}`,
    request_type: 'transfer', request_label: 'Transfer', icon: 'fas fa-exchange-alt',
    status_label: meta.label, status_tone: meta.tone,
    asset_label: record.asset_name || `Asset #${record.asset_id}`,
    fault_type: record.reason, remarks: record.review_remarks,
    transfer_target: [record.recipient_first_name, record.recipient_last_name].filter(Boolean).join(' '),
    created_sort: record.created_at || ''
  };
}

export function transferNotification(record, currentUserId) {
  const received = Number(record.requested_by) !== Number(currentUserId);
  return {
    id: `transfer-${record.transfer_request_id}-${record.status}`,
    title: received ? 'Asset Transfer Completed to You' : `Transfer Request ${transferStatusMeta[record.status]?.label || record.status}`,
    asset_summary: `${record.asset_name || 'Asset'} · ${record.property_number || '-'}`,
    body: `${record.property_number || record.asset_name || `Asset #${record.asset_id}`}: ${record.review_remarks || transferStatusMeta[record.status]?.label || record.status}`,
    date: record.updated_at || record.created_at,
    tone: record.status === 'rejected' ? 'danger' : record.status === 'completed' ? 'success' : 'info',
    target: received ? { type: 'endUserAssets' } : { type: 'endUserRequests', requestId: `transfer-${record.transfer_request_id}` }
  };
}
