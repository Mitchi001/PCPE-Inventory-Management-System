import { hasRecordedDisposal, reportDate, reportEventLabel, reportMoney, summarizeSharedReport } from './sharedReportPresentation';
import './SharedReportDocument.css';

const text = value => value == null || String(value).trim() === '' ? 'Not recorded' : value;
const condition = id => Number(id) >= 5 ? 'Unserviceable' : Number(id) === 4 ? 'Poor / Needs repair' : id ? 'Serviceable' : 'Pending inspection';
function Detail({ label, children, money = false }) {
  return <div className={money ? 'report-fact report-fact-money' : 'report-fact'}><dt>{label}</dt><dd>{children}</dd></div>;
}

export default function SharedReportDocument({ report, showDisposal = true }) {
  const rows = report.rows || [];
  const fields = report.fields || {};
  const summary = summarizeSharedReport(rows);
  const acceptance = report.acceptance;
  const events = (report.history || []).filter(event => event.action !== 'save' && (!report.version || Number(event.version) <= Number(report.version))).sort((a, b) => Number(a.version) - Number(b.version));
  return <div className="shared-report-document">
    <dl className="report-summary">
      <div><dt>Assets in this report</dt><dd>{summary.assets}</dd><span>{report.form_type === 'ppe' ? 'Property, plant and equipment' : 'Semi-expendable property'}</span></div>
      <div><dt>Total acquisition cost</dt><dd>{reportMoney(summary.acquisition)}</dd><span>Saved unit cost × quantity</span></div>
      {showDisposal && <><div><dt>Recorded sale proceeds</dt><dd>{reportMoney(summary.sales)}</dd><span>{summary.salesRecorded} of {summary.assets} assets have a recorded sale amount</span></div>
        <div><dt>Recorded disposals</dt><dd>{summary.disposed} <small>/ {summary.assets}</small></dd><span>Assets with a disposal method and date</span></div></>}
    </dl>
    <section className="report-document-section" aria-label="Report details">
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
    <section className="report-document-section" aria-label="Reported assets">
      <h4>Reported assets <span className="report-section-count">{rows.length}</span></h4>
      <div className="report-document-table-scroll" tabIndex={0} role="region" aria-label="Asset details; scroll horizontally on smaller screens">
        <table className="report-document-table"><caption className="report-visually-hidden">Acquisition, inventory, inspection and recorded disposal details</caption>
          <thead><tr><th scope="col">Property / Article</th><th scope="col">Acquisition &amp; valuation</th><th scope="col">Inventory observation</th><th scope="col">Inspector assessment</th>{showDisposal && <th scope="col">Disposal &amp; sales</th>}</tr></thead>
          <tbody>{rows.map(row => <tr key={row.asset_id}>
            <td><strong className="report-property-number">{text(row.property_number)}</strong><span className="report-article-name">{text(row.article_name)}</span>{row.description && <p>{row.description}</p>}</td>
            <td><dl className="report-cell-facts"><Detail label="Acquired">{reportDate(row.date_acquired)}</Detail><Detail label="Quantity">{row.quantity ?? 1}</Detail><Detail label="Unit cost" money>{reportMoney(row.asset_value)}</Detail>{report.form_type === 'ppe' && <Detail label="Depreciation" money>{reportMoney(row.depreciation)}</Detail>}<Detail label="Impairment" money>{reportMoney(row.impairment)}</Detail>{showDisposal && <Detail label="Appraised value" money>{reportMoney(row.appraised_value)}</Detail>}</dl></td>
            <td><span className="report-condition">{condition(row.clerk_condition_id)}</span>{row.physical_verification_id && <small className="report-evidence-source">Physical verification</small>}<p>{text(row.remarks)}</p></td>
            <td><span className="report-condition">{condition(row.inspector_condition_id)}</span><p>{text(row.inspection_findings)}</p>{row.unserviceable_reason && <dl className="report-cell-facts"><Detail label="Reason for unserviceable condition">{row.unserviceable_reason}</Detail></dl>}</td>
            {showDisposal && <td><span className={`report-disposal-state ${hasRecordedDisposal(row) ? 'is-recorded' : ''}`}>{hasRecordedDisposal(row) ? 'Disposal recorded' : 'Disposal not recorded'}</span><dl className="report-cell-facts"><Detail label="Method">{text(row.mode_of_disposal)}</Detail><Detail label="Date">{reportDate(row.date_disposed)}</Detail><Detail label="Reference">{text(row.reference_number)}</Detail><Detail label="OR number">{text(row.or_number)}</Detail><Detail label="Sale amount" money>{reportMoney(row.sale_amount)}</Detail></dl></td>}
          </tr>)}</tbody>
        </table>
      </div>
      {!rows.length && <p className="report-document-empty">No assets are included in this version.</p>}
    </section>
    <div className="report-document-bottom">
      <section className="report-document-section" aria-label="Signatories"><h4>Signatories</h4><dl className="report-facts report-signatory-facts">
        <Detail label="Authorized approving official">{text(fields.approved_by)}</Detail><Detail label="Official designation">{text(fields.approver_designation)}</Detail><Detail label="Inspection officer">{text(fields.inspector)}</Detail><Detail label="Witness">{text(fields.witness)}</Detail>
      </dl><p className="report-document-note">Names appear on the printed form. They do not represent electronic approvals.</p></section>
      <section className="report-document-section" aria-label="Report activity"><h4>Report activity</h4>
        {acceptance && <dl className="report-facts report-signatory-facts"><Detail label="Accepted by">{acceptance.accepted_by_name || report.people?.[acceptance.accepted_by] || 'Name unavailable'}</Detail><Detail label="Assigned inspector">{acceptance.inspector_name || report.people?.[acceptance.inspector_id] || 'Name unavailable'}</Detail><Detail label="Scheduled inspection">{acceptance.scheduled_date ? reportDate(acceptance.scheduled_date) : 'Not scheduled'}</Detail><Detail label="Instructions">{text(acceptance.instructions)}</Detail></dl>}
        {events.length ? <ol className="report-timeline">{events.map(event => <li key={event.version}><div><strong>{reportEventLabel(event.action)}</strong><span>{event.actor_name || report.people?.[event.actor_id] || 'Name unavailable'} · Version {event.version}</span></div><time dateTime={event.created_at}>{reportDate(event.created_at)}</time></li>)}</ol> : <p className="report-document-note">No activity is recorded for this version.</p>}
      </section>
    </div>
  </div>;
}
