import { preserveReviewedAmounts } from './reportReview.js';

export const reportStatusLabels = {
  draft: 'Draft', submitted: 'Pending Custodian Review', inspection: 'Inspection In Progress',
  inspected: 'Inspection Complete - Custodian Review', returned: 'Needs Correction',
  finalized: 'Reviewed report locked', completed: 'Completed disposal report', closed: 'Closed - No disposal needed',
};

export const reportStages = ['Prepare report', 'Custodian review', 'Inspect assets', 'Lock reviewed report', 'Approve disposal method', 'Record actual disposal', 'Completed report'];

export function workflowStage(status) {
  return ({ draft: 0, returned: 0, submitted: 1, inspection: 2, inspected: 3, finalized: 4, completed: 6 })[status] ?? -1;
}

export function reportNextStep(status) {
  return ({
    draft: { owner: 'Report preparer', instruction: 'Review the asset list and submit the report for Property Custodian review.' },
    returned: { owner: 'Report preparer', instruction: 'Read the correction request, update the report, and submit it again.' },
    submitted: { owner: 'Property Custodian', instruction: 'Review this report and assign the remaining inspections.' },
    inspection: { owner: 'Inspector', instruction: 'Complete this report’s assigned inspections in My Inspections.' },
    inspected: { owner: 'Property Custodian', instruction: 'Review the findings. Separate repairable or serviceable outcomes, then confirm and lock the unserviceable report.' },
    finalized: { owner: 'Property Custodian', instruction: 'Open this report’s asset actions, record the approved method and actual disposal, then create the completed report.' },
    completed: { owner: 'No further report action', instruction: 'View or print the saved completed disposal report.' },
    closed: { owner: 'No disposal action', instruction: 'The saved findings remain available. Assets assessed Poor still require repair assessment.' },
  })[status] || { owner: 'Review report', instruction: 'Review the saved report details.' };
}

export function reportActionBlockers(report, { confirmed = false, historical = false } = {}) {
  const workflow = report?.workflow;
  const readOnly = historical || workflow?.is_historical;
  const finalize = [...(workflow?.finalize_blockers || [])];
  const complete = [...(workflow?.complete_blockers || [])];
  if (readOnly) {
    finalize.push('Open the current version before changing this report.');
    complete.push('Open the current version before changing this report.');
  }
  if (report?.status === 'inspected') {
    if (!workflow) finalize.push('Refresh this report to check the current inspection evidence.');
    else if (!workflow.can_finalize && !finalize.length) finalize.push('Review the current inspection evidence before locking this report.');
    for (const [key, label] of [['entity', 'Entity'], ['station', 'Station'], ['designation', 'Accountable officer designation']]) {
      if (!String(report.fields?.[key] || '').trim()) finalize.push(`${label} is required in the final report header.`);
    }
    if (report.batch && !report.batch.name?.trim()) finalize.push('Enter the disposal batch name.');
    if (report.batch && !confirmed) finalize.push('Review the batch details and confirm this report.');
  }
  if (report?.status === 'finalized') {
    if (!workflow) complete.push('Refresh this report to check actual disposal progress.');
    else if (!workflow.can_complete && !complete.length) complete.push('Record actual disposal for every included asset first.');
  }
  return { finalize: [...new Set(finalize)], complete: [...new Set(complete)] };
}

export function reportTaskTarget(report, tab) {
  const rows = report.rows || [];
  const recordKeys = rows.map(row => {
    if (row.source_type === 'inventory_physical_verification') {
      const caseId = Number(row.disposal_case_id);
      return Number.isSafeInteger(caseId) && caseId > 0 ? `disposal_case:${caseId}` : null;
    }
    const source = row.source_type || 'inventory_count';
    const sourceId = Number(row.source_id);
    return ['inventory_count', 'disposal_case'].includes(source) && Number.isSafeInteger(sourceId) && sourceId > 0 ? `${source}:${sourceId}` : null;
  }).filter(Boolean);
  return { ...(tab ? { tab } : {}), reportId: report.id, reportNumber: report.report_number, assetIds: rows.map(row => row.asset_id), ...(tab === 'assets' ? { recordKeys: [...new Set(recordKeys)] } : {}) };
}

export function reportObservationEvidence(row) {
  if (row.source_type === 'disposal_case') return { evidence: row.source_label || 'Return / maintenance inspection', scanLabel: null };
  if (row.source_context === 'legacy_inspection') return { evidence: row.source_label || 'Legacy inspection', scanLabel: null };
  const committee = row.source_type === 'inventory_physical_verification' || Number(row.physical_verification_id) > 0;
  let scanLabel = null;
  if (Object.hasOwn(row, 'scan_source_id')) scanLabel = Number(row.scan_source_id) > 0 ? 'QR scan recorded' : 'No QR scan recorded';
  else if ((row.source_type || 'inventory_count') === 'inventory_count' && Number(row.source_id) > 0) scanLabel = 'QR scan recorded';
  return { evidence: committee ? 'Committee finding' : 'Scan observation', scanLabel };
}

export function refreshRetainedReportRows(rows, eligible) {
  const sourceKey = row => row.source_type && Number(row.source_id) > 0 ? `${row.source_type}:${row.source_id}` : `asset:${row.asset_id}`;
  const latestBySource = new Map(eligible.map(row => [sourceKey(row), row]));
  const missing = rows.filter(row => !latestBySource.has(sourceKey(row)));
  return {
    missing,
    rows: rows.map(previous => {
      const latest = latestBySource.get(sourceKey(previous));
      return latest ? preserveReviewedAmounts(previous, latest) : previous;
    }),
  };
}
