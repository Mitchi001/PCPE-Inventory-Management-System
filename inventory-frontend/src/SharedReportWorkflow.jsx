import { reportStages } from './reportWorkflowPresentation';
import { reportWorkflowVisibility } from './reportWorkflowVisibility';
import './SharedReportWorkflow.css';

const metricValue = (workflow, metric) => {
  const value = workflow[metric.key];
  if (value == null) return 'Not recorded';
  return metric.fraction ? `${value} / ${workflow.total ?? 'Not recorded'}` : value;
};

export default function SharedReportWorkflow({ report, historical, busy, onRefresh, onInspect, onDisposal, role, minimal = false }) {
  const view = reportWorkflowVisibility(report, historical);
  const finished = ['closed', 'completed'].includes(report.status);
  if (minimal) return <div className="report-next-action" aria-label="Current report stage and next step">
    <div><strong>{view.current ? 'Next action' : 'Historical version'}</strong><p>{view.next?.instruction || 'This preserved version is read-only.'}</p>
      {view.metrics.length > 0 && <p className="report-inline-metrics">{view.metrics.map(metric => metric.label + ': ' + metricValue(report.workflow, metric)).join(' · ')}</p>}
    </div>
    <div className="report-next-action-tools">
      {view.current && role === 'Inspector' && view.inspectorAction && onInspect && <button type="button" className="btn btn-outline" disabled={busy} onClick={onInspect}>My Inspections</button>}
      {view.current && role === 'Property Custodian' && view.disposalAction && onDisposal && <button type="button" className="btn btn-outline" disabled={busy} onClick={onDisposal}>Disposal Actions</button>}
      {view.current && report.id && onRefresh && <button type="button" className="btn btn-outline report-refresh-progress" title="Refresh progress" aria-label="Refresh progress" disabled={busy} onClick={onRefresh}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6 7a7 7 0 0 1 12-1l2 2M4 16l2 2a7 7 0 0 0 12-1" /></svg></button>}
    </div>
  </div>;
  return <section className="report-workflow report-workflow-compact" aria-label={view.current ? 'Current report stage and next step' : 'Saved report workflow stage'}>
    <div className="report-workflow-current">
      <div className="report-workflow-stage-heading"><span>{view.heading}</span><h4>{view.label}</h4></div>
      {view.next && <div className="report-workflow-next">
        <span>{finished ? 'Report guidance' : 'Next responsible person'}</span><strong>{view.next.owner}</strong><p>{view.next.instruction}</p>
      </div>}
    </div>
    {view.metrics.length > 0 && <dl className="report-workflow-counts">{view.metrics.map(metric => <div key={metric.key}>
      <dt>{metric.label}</dt><dd>{metricValue(report.workflow, metric)}</dd>
    </div>)}</dl>}
    {view.current && <div className="unserviceable-actions report-workflow-actions">
      {role === 'Inspector' && view.inspectorAction && onInspect && <button type="button" className="btn btn-blue" disabled={busy} onClick={onInspect}>Inspect this report’s assets</button>}
      {role === 'Property Custodian' && view.disposalAction && onDisposal && <button type="button" className="btn btn-blue" disabled={busy} onClick={onDisposal}>Open this report’s disposal actions</button>}
      {report.id && onRefresh && <button type="button" className="btn btn-outline" disabled={busy} onClick={onRefresh}>Refresh progress</button>}
    </div>}
    <details className="report-workflow-details"><summary>View workflow</summary>
      <ol className="report-workflow-stages">{reportStages.map((label, index) => <li key={label}
        className={index < view.stage ? 'is-done' : index === view.stage ? 'is-current' : report.status === 'finalized' && index === 5 ? 'is-required' : ''}
        aria-current={index === view.stage ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}</ol>
      {report.status === 'closed' && <p className="report-workflow-note">This assessment closed without disposal.</p>}
    </details>
    <p className="report-workflow-note">{view.current ? 'Progress reflects current records. Saved report details and printouts preserve the recorded version.' : 'This is a preserved version. Open the current report to see its next action and live progress.'}</p>
  </section>;
}
