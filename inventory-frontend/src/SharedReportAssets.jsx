import { Fragment, useId, useState } from 'react';
import { hasRecordedDisposal, reportDate, reportMoney } from './sharedReportPresentation';
import { reportObservationEvidence } from './reportWorkflowPresentation';
import { snapshotCondition, snapshotInspectionStatus, snapshotMoney } from './reportSnapshotPresentation';

const text = value => value == null || String(value).trim() === '' ? 'Not recorded' : value;
const Fact = ({ label, children }) => <div className="report-fact"><dt>{label}</dt><dd>{children}</dd></div>;

export default function SharedReportAssets({ report, showDisposal, amountEditor, savedReport }) {
  const rows = report.rows || [];
  const evidenceReport = savedReport || report;
  const [expanded, setExpanded] = useState(null);
  const tableId = useId();
  return <section className="report-snapshot-assets" aria-label="Assets in the saved report">
    {!amountEditor && <p className="report-document-note">{rows.length} assets in this version. Open a row to view its saved inventory, inspection, and financial details.</p>}
    <div className="report-document-table-scroll" tabIndex={0} role="region" aria-label="Reported assets; scroll horizontally on smaller screens">
      <table className="report-document-table report-compact-assets"><caption className="report-visually-hidden">Assets and saved inspection progress</caption>
        <thead><tr>{amountEditor ? <><th scope="col">Property / Article</th><th scope="col">Acquisition cost</th><th scope="col">Depreciation</th><th scope="col">Impairment</th></> : <><th scope="col">Property number</th><th scope="col">Asset</th><th scope="col">Reported condition</th><th scope="col">Inspection status</th><th scope="col">Cost</th></>}<th scope="col">Details</th></tr></thead>
        <tbody>{rows.map(editRow => {
          const row = amountEditor ? evidenceReport.rows.find(item => item.asset_id === editRow.asset_id) || editRow : editRow;
          const rowKey = String(row.asset_id);
          const isExpanded = expanded === rowKey;
          const detailsId = `${tableId}-asset-${rowKey}`;
          const observation = reportObservationEvidence(row);
          const inspectorName = evidenceReport.people?.[row.inspected_by] || (Number(row.inspected_by) === Number(evidenceReport.acceptance?.inspector_id) ? evidenceReport.acceptance?.inspector_name : null);
          return <Fragment key={rowKey}>
            <tr className={isExpanded ? 'report-asset-is-expanded' : ''}>
              {amountEditor ? <><td><strong>{text(editRow.property_number)}</strong><small>{text(editRow.article_name)}</small></td><td className="report-compact-cost">{reportMoney(editRow.asset_value)}</td><td>{report.form_type === 'ppe' ? amountEditor(editRow, 'depreciation', 'Depreciation') : 'Not applicable'}</td><td>{amountEditor(editRow, 'impairment', 'Impairment')}</td></> : <><td><strong>{text(row.property_number)}</strong></td><td>{text(row.article_name)}</td><td>{snapshotCondition(row.clerk_condition_id)}</td>
              <td>{snapshotInspectionStatus(row)}{Number(row.inspected_by) > 0 && <small>{snapshotCondition(row.inspector_condition_id)}</small>}</td><td className="report-compact-cost">{reportMoney(row.asset_value)}</td></>}
              <td><button type="button" className="btn btn-outline report-asset-details-button" aria-label={`${isExpanded ? 'Hide' : 'View'} details for ${row.property_number || `Asset #${row.asset_id}`}`} aria-expanded={isExpanded} aria-controls={detailsId} onClick={() => setExpanded(isExpanded ? null : rowKey)}>{isExpanded ? 'Hide details' : 'View details'}</button></td>
            </tr>
            {isExpanded && <tr className="report-expanded-asset-row"><td colSpan={amountEditor ? 5 : 6}><div id={detailsId} className="report-expanded-asset" aria-label={`Saved details for ${row.property_number || `Asset #${row.asset_id}`}`}>
              <section><h5>Acquisition and financial details</h5><dl className="report-asset-facts">
                <Fact label="Description">{text(row.description)}</Fact><Fact label="Acquired">{reportDate(row.date_acquired)}</Fact><Fact label="Quantity">{row.quantity ?? 1}</Fact><Fact label="Unit acquisition cost">{reportMoney(row.asset_value)}</Fact>
                <Fact label="Depreciation">{snapshotMoney(evidenceReport, row, 'depreciation')}</Fact><Fact label="Impairment">{snapshotMoney(evidenceReport, row, 'impairment')}</Fact><Fact label="Carrying amount">{snapshotMoney(evidenceReport, row, 'carrying_amount')}</Fact><Fact label="Appraised value">{reportMoney(row.appraised_value)}</Fact>
              </dl></section>
              <section><h5>Source observation</h5><dl className="report-asset-facts">
                <Fact label="Reported condition">{snapshotCondition(row.clerk_condition_id)}</Fact><Fact label="Evidence">{observation.evidence}</Fact>{observation.scanLabel && <Fact label="QR scan evidence">{observation.scanLabel}</Fact>}<Fact label="Source activity">{text(row.inventory_session_name || row.source_label)}</Fact><Fact label="Observation findings">{text(row.remarks)}</Fact>
              </dl></section>
              <section><h5>Inspector assessment</h5><dl className="report-asset-facts">
                <Fact label="Inspection status">{snapshotInspectionStatus(row)}</Fact><Fact label="Assessed condition">{snapshotCondition(row.inspector_condition_id, 'Pending inspection')}</Fact><Fact label="Inspected by">{text(inspectorName)}</Fact><Fact label="Inspection date">{reportDate(row.inspection_date)}</Fact>
                <Fact label="Findings">{text(row.inspection_findings)}</Fact><Fact label="Reason for unserviceable condition">{text(row.unserviceable_reason)}</Fact><Fact label="Recommended action">{text(row.recommended_action)}</Fact>
              </dl></section>
              {showDisposal && <section><h5>Disposal and sales</h5><p className={`report-disposal-state ${hasRecordedDisposal(row) ? 'is-recorded' : ''}`}>{hasRecordedDisposal(row) ? 'Disposal recorded in this version' : 'Disposal not recorded in this version'}</p><dl className="report-asset-facts">
                <Fact label="Method">{text(row.mode_of_disposal)}</Fact><Fact label="Disposal date">{reportDate(row.date_disposed)}</Fact><Fact label="Reference">{text(row.reference_number)}</Fact><Fact label="Other disposal details">{text(row.other_disposal_details)}</Fact><Fact label="OR number">{text(row.or_number)}</Fact><Fact label="Sale amount">{reportMoney(row.sale_amount)}</Fact>
              </dl></section>}
            </div></td></tr>}
          </Fragment>;
        })}{!rows.length && <tr><td colSpan={amountEditor ? 5 : 6} className="report-document-empty">No assets are included in this version.</td></tr>}</tbody>
      </table>
    </div>
  </section>;
}
