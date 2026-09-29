export function formatReturnDate(value) {
  if (!value) return 'Not recorded';
  const text = String(value);
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function inspectionStatusLabel(request, assignment) {
  const status = assignment?.status || request.return_inspection_status;
  if (status) return String(status).replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  if (request.return_inspection_completed_at) return 'Completed';
  return Number(request.return_inspection_assignment_id) > 0 ? 'Not recorded' : 'Not yet assigned';
}

export function disposalStatusLabel(status) {
  return ({ pending: 'Pending review', inspector_reviewed: 'For custodian decision', candidate: 'Approved for disposal', not_candidate: 'Disposal declined — repair assessment', disposed: 'Disposed' })[status] || String(status).replace(/_/g, ' ');
}
