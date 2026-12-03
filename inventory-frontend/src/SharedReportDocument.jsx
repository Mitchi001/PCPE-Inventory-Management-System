import { reportDate, reportMoney, summarizeSharedReport } from './sharedReportPresentation';
import { snapshotSignatory } from './reportSnapshotPresentation';
import SharedReportAssets from './SharedReportAssets';
import './SharedReportDocument.css';

const text = value => value == null || String(value).trim() === '' ? 'Not recorded' : value;
function Detail({ label, children }) {
  return <div className="report-fact"><dt>{label}</dt><dd>{children}</dd></div>;
}

export default function SharedReportDocument({ report, showDisposal = true, view = 'overview', compact = false, editing = false, onFieldChange, busy }) {
  const rows = report.rows || [];
  const fields = report.fields || {};
  const summary = summarizeSharedReport(rows);
  const acceptance = report.acceptance;
  if (view === 'assets') return <div className="shared-report-document"><SharedReportAssets key={`${report.id || ''}:${report.version || ''}`} report={report} showDisposal={showDisposal} /></div>;
  if (compact) return <details className="report-supporting-details shared-report-document"><summary>Report details</summary>
    <dl className="report-facts">
      {report.batch?.name && <Detail label="Batch">{report.batch.name}</Detail>}
      <Detail label="Form">{report.form_type === 'ppe' ? 'Appendix 74 — PPE' : 'Annex A.10 — Semi-expendable'}</Detail>
      <Detail label="Prepared by">{text(report.prepared_by?.name)}</Detail>
      {!editing && <Detail label="Accountable officer">{text(fields.accountable_officer)}</Detail>}
      {!(editing && report.status === 'inspected') && <Detail label="Officer designation">{text(fields.designation)}</Detail>}
      <Detail label="Entity">{editing ? <input aria-label="Report entity" disabled={busy} maxLength={255} value={fields.entity || ''} onChange={event => onFieldChange('entity', event.target.value)} /> : text(fields.entity)}</Detail>
      <Detail label="Station">{text(fields.station)}</Detail>
      {acceptance && <><Detail label="Accepted by">{acceptance.accepted_by_name || report.people?.[acceptance.accepted_by] || 'Not recorded'}</Detail><Detail label="Assigned inspector">{acceptance.inspector_name || report.people?.[acceptance.inspector_id] || 'Not recorded'}</Detail><Detail label="Inspection schedule">{acceptance.scheduled_date ? reportDate(acceptance.scheduled_date) : 'Not scheduled'}</Detail><Detail label="Instructions">{text(acceptance.instructions)}</Detail></>}
    </dl>
    {!(editing && report.status === 'inspected') && <details className="report-snapshot-signatories"><summary>Signatories</summary><dl className="report-facts"><Detail label="Authorized approving official">{snapshotSignatory(report, 'approved_by')}</Detail><Detail label="Official designation">{snapshotSignatory(report, 'approver_designation')}</Detail><Detail label="Inspection officer">{snapshotSignatory(report, 'inspector')}</Detail><Detail label="Witness">{snapshotSignatory(report, 'witness')}</Detail></dl></details>}
  </details>;
  return <div className="shared-report-document">
    <dl className="report-summary report-summary-compact">
      <div><dt>Assets in this report</dt><dd>{summary.assets}</dd></div>
      <div><dt>Total acquisition cost</dt><dd>{reportMoney(summary.acquisition)}</dd></div>
    </dl>
    <section className="report-document-section" aria-label="Saved report details">
      <h4>Report details</h4>
      <dl className="report-facts">
        {report.batch?.name && <Detail label="Disposal batch">{report.batch.name}</Detail>}
        <Detail label="Form">{report.form_type === 'ppe' ? 'Appendix 74 — PPE' : 'Annex A.10 — Semi-expendable'}</Detail>
        <Detail label="As at">{reportDate(report.as_at)}</Detail>
        <Detail label="Fund cluster">{text(fields.fund_cluster)}</Detail>
        <Detail label="Accountable officer">{text(fields.accountable_officer)}</Detail>
        <Detail label="Prepared by">{text(report.prepared_by?.name)}</Detail>
        <Detail label="Entity">{text(fields.entity)}</Detail>
        <Detail label="Station">{text(fields.station)}</Detail>
        <Detail label="Officer designation">{text(fields.designation)}</Detail>
      </dl>
    </section>
    {acceptance && <section className="report-document-section" aria-label="Inspection acceptance details"><h4>Inspection assignment</h4><dl className="report-facts">
      <Detail label="Accepted by">{acceptance.accepted_by_name || report.people?.[acceptance.accepted_by] || 'Name unavailable'}</Detail>
      <Detail label="Assigned inspector">{acceptance.inspector_name || report.people?.[acceptance.inspector_id] || 'Name unavailable'}</Detail>
      <Detail label="Scheduled inspection">{acceptance.scheduled_date ? reportDate(acceptance.scheduled_date) : 'Not scheduled'}</Detail>
      <Detail label="Instructions">{text(acceptance.instructions)}</Detail>
    </dl></section>}
    <details className="report-document-section report-snapshot-signatories"><summary>Signatories</summary><dl className="report-facts report-signatory-facts">
      <Detail label="Authorized approving official">{snapshotSignatory(report, 'approved_by')}</Detail><Detail label="Official designation">{snapshotSignatory(report, 'approver_designation')}</Detail><Detail label="Inspection officer">{snapshotSignatory(report, 'inspector')}</Detail><Detail label="Witness">{snapshotSignatory(report, 'witness')}</Detail>
    </dl><p className="report-document-note">Names appear on the printed form. They do not represent electronic approvals.</p></details>
  </div>;
}
