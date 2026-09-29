import ReturnDetailsDialog from './ReturnDetailsDialog.jsx';
import { formatReturnDate, inspectionStatusLabel } from './returnDetailPresentation.js';
import useReturnInspection from './useReturnInspection.js';

export default function ReturnInspectionPreview({ request, onClose, onBack }) {
  const { data, error, loading, retry } = useReturnInspection(request.return_inspection_assignment_id);
  const status = inspectionStatusLabel(request, data?.assignment);
  const records = data?.current_inspections || [];
  return <ReturnDetailsDialog title={`Return Inspection #${request.return_inspection_assignment_id}`}
    subtitle={`For return request #${request.maintenance_log_id}`} onClose={onClose}
    actions={onBack && <button type="button" className="return-details-button" onClick={onBack}>Back to Request</button>}>
    <div className="return-details-asset">
      <div><h3>{request.asset_name || data?.asset?.asset_name || 'Unnamed asset'}</h3><p>{request.property_number || data?.asset?.property_number || `Asset #${request.asset_id}`}</p></div>
      <div className="return-details-status"><span>Inspection status</span><strong className={`return-detail-badge ${status.toLowerCase() === 'completed' ? 'completed' : 'inspection'}`}>{status}</strong></div>
    </div>
    {loading ? <p className="return-details-notice" role="status">Loading inspection findings…</p> : error ? <div className="return-details-error" role="alert"><p>{error}</p><button type="button" className="return-details-link" onClick={retry}>Try again</button></div> : records.length ? records.map(record => <section className="return-details-section return-inspection-report" key={record.inspection_id}>
      {records.length > 1 && <h3>Inspection report #{record.inspection_id}</h3>}
      <dl className="return-details-fields return-inspection-summary">
        <div><dt>Inspector</dt><dd>{record.inspector_name || data?.assignment?.inspector_name || 'Not recorded'}</dd></div>
        <div><dt>Inspection date</dt><dd>{formatReturnDate(record.inspection_date)}</dd></div>
        <div><dt>Observed condition</dt><dd><span className="return-detail-condition">{record.observed_condition_label || 'Not recorded'}</span></dd></div>
      </dl>
      <div className="return-inspection-text"><h3>Findings</h3><p>{record.findings || 'No findings recorded.'}</p></div>
      <div className="return-inspection-text"><h3>Remarks</h3><p>{record.remarks || 'No remarks recorded.'}</p></div>
    </section>) : <div className="return-details-notice"><strong>No inspection report yet</strong><p>{data?.assignment?.inspector_name ? `Assigned inspector: ${data.assignment.inspector_name}. ` : ''}Findings will appear here once an inspection report is submitted.</p></div>}
  </ReturnDetailsDialog>;
}
