export const transferStatusMeta = {
  pending: { label: 'Pending', tone: 'pending' },
  approved: { label: 'Approved - Awaiting Transfer', tone: 'pending' },
  rejected: { label: 'Rejected', tone: 'declined' },
  completed: { label: 'Completed', tone: 'approved' },
  cancelled: { label: 'Cancelled', tone: 'declined' }
};

export const transferPersonName = (record, recipient = false) => (
  recipient ? [record.recipient_first_name, record.recipient_last_name] : [record.first_name, record.last_name]
).filter(Boolean).join(' ') || 'Not recorded';

export const formatTransferDate = value => {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export function filterTransferRequests(records, status = 'open', search = '', sort = 'action') {
  const query = search.trim().toLowerCase();
  const priorities = { pending: 0, approved: 1 };
  return records.filter(record => {
    const statusMatches = status === 'all' || (status === 'open' ? ['pending', 'approved'].includes(record.status)
      : status === 'closed' ? ['rejected', 'cancelled'].includes(record.status) : record.status === status);
    return statusMatches && (!query || [
      `TR-${record.transfer_request_id}`, record.property_number, record.asset_name,
      transferPersonName(record), transferPersonName(record, true), record.reason, record.review_remarks
    ].filter(Boolean).join(' ').toLowerCase().includes(query));
  }).sort((left, right) => {
    if (sort === 'action') {
      const priority = (priorities[left.status] ?? 2) - (priorities[right.status] ?? 2);
      if (priority) return priority;
    }
    const leftDate = Date.parse(left.created_at);
    const rightDate = Date.parse(right.created_at);
    if (Number.isFinite(leftDate) !== Number.isFinite(rightDate)) return Number.isFinite(leftDate) ? -1 : 1;
    const difference = Number.isFinite(leftDate) ? leftDate - rightDate : 0;
    return (sort === 'newest' ? -difference : difference) || Number(left.transfer_request_id) - Number(right.transfer_request_id);
  });
}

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
