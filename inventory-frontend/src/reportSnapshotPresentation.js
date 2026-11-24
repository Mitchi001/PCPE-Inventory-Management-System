import { recordedNumber, reportMoney } from './sharedReportPresentation.js';

const finishedStatuses = new Set(['finalized', 'completed', 'closed']);
const accountingFields = new Set(['depreciation', 'impairment', 'carrying_amount']);

export function snapshotMoney(report, row, field) {
  if (field === 'depreciation' && report.form_type === 'semi') return 'Not applicable for this form';
  if (recordedNumber(row[field]) !== null) return reportMoney(row[field]);
  if (!accountingFields.has(field)) return 'Not recorded';
  return report.custodian_review || row.financial_review || finishedStatuses.has(report.status)
    ? 'Not recorded' : 'Awaiting custodian entry';
}

export function snapshotSignatory(report, field) {
  const value = report.fields?.[field];
  if (value != null && String(value).trim() !== '') return value;
  return finishedStatuses.has(report.status) ? 'Not recorded' : 'To be completed before report locking';
}

export function snapshotInspectionStatus(row) {
  if (Number(row.inspected_by) > 0) return 'Completed';
  if (Number(row.inspection_assignment_id) > 0) return 'Assigned — awaiting inspection';
  return 'Not yet assigned';
}

export function snapshotCondition(id, missing = 'Not recorded') {
  const value = Number(id);
  if (!Number.isInteger(value) || value <= 0) return missing;
  return value >= 5 ? 'Unserviceable' : value === 4 ? 'Poor / Needs repair' : 'Serviceable';
}
