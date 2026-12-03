export function inspectionType(item = {}) {
  const scope = String(item.inspection_scope || '').trim().toLowerCase();
  if (scope === 'return') return 'Return';
  if (scope === 'maintenance') return 'Maintenance';
  if (scope === 'unserviceable') return 'Unserviceable asset';
  if (Number(item.shared_report_id) > 0) return 'Inventory report';
  if (/returned asset/i.test(item.reason_for_inspection || '')) return 'Return';
  if (Number(item.inventory_count_id) > 0) return 'Inventory report';
  if (scope === 'delivery' || Number(item.group_asset_count) > 1) return 'Delivery';
  return 'Asset';
}

export function inspectionAction(item = {}) {
  if (item.status === 'Completed') return 'View report';
  if (item.status === 'Cancelled') return 'View details';
  if (['In Progress', 'Awaiting Tag Scan'].includes(item.status)) return 'Continue';
  return 'Start inspection';
}

// Describe the handoff, not an approval inferred from a completed inspection.
export function inspectionHandoff(item = {}) {
  if (item.status === 'Cancelled') return 'This assignment is cancelled. Its details remain available for reference.';
  if (item.status === 'Returned for Clarification') return 'Inspector: review the clarification request and submit updated findings.';
  if (item.status === 'Awaiting Tag Scan') return 'Inspector: complete the property tag verification to continue registration.';
  const type = inspectionType(item);
  if (type === 'Return') return 'The custodian handles the return decision and physical receipt. Inspection alone does not close accountability.';
  if (type === 'Inventory report') return 'Verified findings fill the linked unserviceable report. The custodian reviews the report and any disposal recommendation.';
  if (type === 'Maintenance') return 'Findings determine repair or disposal review. Maintenance handles repair assessments; the custodian decides disposal recommendations.';
  if (type === 'Unserviceable asset') return 'Confirm the reported condition. Unserviceable findings go to the custodian for a disposal decision; repairable findings go to repair assessment. Inspection does not clear accountability.';
  return 'Record identity, location, condition, and findings. Follow the asset registration or custodian review steps shown for this assignment.';
}

export function latestInspectionResult(records = []) {
  return records.find(row => Number(row.is_latest_result) === 1)
    || [...records].sort((a, b) => Number(b.inspection_id) - Number(a.inspection_id))[0]
    || null;
}

export function returnProgress(record, assignment = {}) {
  if (!record) return { label: 'Return progress unavailable', tone: 'neutral', message: 'No return record is linked to this assignment. Approval and physical receipt cannot be confirmed here.' };
  const status = String(record.status || '').toLowerCase();
  if (status === 'cancelled' || status === 'declined') return {
    label: status === 'cancelled' ? 'Return cancelled' : 'Return declined', tone: 'neutral',
    message: `This return was ${status}. The inspection remains available as a historical record.`
  };
  if (record.received_at) return {
    label: 'Physically received', tone: 'success',
    message: assignment.status === 'Completed'
      ? 'Inspection completed and physical receipt recorded. Any repair or disposal continues through its separate workflow.'
      : assignment.status === 'Cancelled' ? 'Physical receipt recorded. This inspection assignment is cancelled; the custodian handles any further assessment.'
        : 'Physical receipt recorded. The inspection still needs to be completed.'
  };
  if (status === 'approved') return {
    label: 'Awaiting physical receipt', tone: 'warning',
    message: 'Return approved; awaiting physical receipt by the custodian. Accountability remains active until receipt.'
  };
  if (assignment.status === 'Completed' && ['inspection', 'for_approval', 'awaiting_approval'].includes(status)) return {
    label: 'Awaiting custodian decision', tone: 'warning',
    message: 'Inspection completed. The custodian must review the return before approval and physical receipt.'
  };
  if (['inspection', 'awaiting_assignment'].includes(status)) return {
    label: 'Inspection pending', tone: 'neutral',
    message: 'Record the inspection findings for the custodian’s return decision. Physical receipt has not been recorded.'
  };
  return { label: 'Return progress needs confirmation', tone: 'neutral', message: 'Physical receipt is not recorded. Review the linked return details with the custodian.' };
}
