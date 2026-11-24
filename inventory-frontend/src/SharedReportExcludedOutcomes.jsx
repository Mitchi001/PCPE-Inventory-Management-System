import { reportDate } from './sharedReportPresentation';

export default function SharedReportExcludedOutcomes({ report }) {
  const rows = report.excluded_rows || [];
  if (!rows.length) return null;
  return <section className="report-excluded-outcomes report-document-section" aria-label="Inspection outcomes excluded from disposal">
    <h4>Other inspection outcomes <span className="report-section-count">{rows.length}</span></h4>
    <p>These assets remain in the assessment history and are excluded from this disposal report. A repair recommendation still requires a separate repair assessment.</p>
    <div className="report-document-table-scroll" role="region" tabIndex={0} aria-label="Assets excluded from disposal">
      <table className="custom-table"><thead><tr><th scope="col">Property / Article</th><th scope="col">Inspector outcome</th><th scope="col">Next step</th><th scope="col">Findings</th></tr></thead>
        <tbody>{rows.map(row => <tr key={`${row.asset_id}:${row.inspection_assignment_id || ''}`}><td><strong>{row.property_number || 'Not recorded'}</strong><br />{row.article_name || row.description}</td><td>{Number(row.inspector_condition_id) === 4 ? 'Poor / Needs repair' : 'Serviceable'}<br /><small>{reportDate(row.inspection_date)}</small></td><td>{Number(row.inspector_condition_id) === 4 ? 'Repair assessment' : 'Return to active use'}</td><td>{row.inspection_findings || 'Not recorded'}</td></tr>)}</tbody>
      </table>
    </div>
    {report.outcome_separation?.reason && <p className="report-document-note">Separation note: {report.outcome_separation.reason}</p>}
  </section>;
}
