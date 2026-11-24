import { reportNextStep, reportStatusLabels, workflowStage } from './reportWorkflowPresentation.js';

const outcomeMetrics = [
  { key: 'unserviceable', label: 'Confirmed unserviceable' },
  { key: 'repairable', label: 'Needs repair assessment' },
  { key: 'serviceable', label: 'Serviceable' },
];

export function reportWorkflowVisibility(report, historical = false) {
  const current = !historical && !report.workflow?.is_historical;
  let metrics = [];
  if (current && report.workflow) {
    if (report.status === 'inspection') metrics = [{ key: 'inspected', label: 'Inspections complete', fraction: true }, ...outcomeMetrics];
    else if (report.status === 'inspected') metrics = [...outcomeMetrics];
    else if (report.status === 'finalized') metrics = [...outcomeMetrics, { key: 'disposed', label: 'Actual disposal recorded', fraction: true }];
    else if (report.status === 'completed') metrics = [{ key: 'disposed', label: 'Actual disposal recorded', fraction: true }];
  }
  return {
    current,
    heading: current ? 'Current stage' : 'Saved version stage',
    label: reportStatusLabels[report.status] || 'Report status not recorded',
    stage: workflowStage(report.status),
    next: current ? reportNextStep(report.status) : null,
    metrics,
    inspectorAction: current && report.status === 'inspection',
    disposalAction: current && report.status === 'finalized',
  };
}
