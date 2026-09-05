import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';

export default function ReturnInspectionPreview({ request, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const panel = useRef(null);
  useEffect(() => {
    const previousFocus = document.activeElement;
    panel.current?.focus();
    const controller = new AbortController();
    axios.get(LARAVEL_API_URLS.inspections, { withCredentials: true, signal: controller.signal, params: {
      action: 'detail', inspection_assignment_id: request.return_inspection_assignment_id,
    } }).then((response) => setData(response.data)).catch((err) => {
      if (!controller.signal.aborted) setError(err.response?.data?.message || 'Unable to load inspection. Close and try again.');
    });
    return () => { controller.abort(); previousFocus?.focus(); };
  }, [request.return_inspection_assignment_id]);
  return <div className="maint-modal-overlay" onClick={onClose}>
    <section className="maint-form-panel maint-form-modal return-inspection-preview" role="dialog" aria-modal="true" aria-labelledby="return-inspection-heading" tabIndex={-1} ref={panel} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') { event.preventDefault(); panel.current?.querySelector('button')?.focus(); }
    }}>
      <div className="maint-form-head"><h3 id="return-inspection-heading">Return Inspection #{request.return_inspection_assignment_id}</h3><button className="maint-form-close" aria-label="Close inspection" onClick={onClose}><i className="fas fa-times" aria-hidden="true" /></button></div>
      <h4>{request.asset_name} · {request.property_number}</h4>
      {error ? <p role="alert">{error}</p> : !data ? <p role="status">Loading inspection…</p> : <>
        <p>Status: <strong>{data.assignment?.status}</strong> · Inspector: {data.assignment?.inspector_name || 'Not assigned'}</p>
        {data.current_inspections?.length ? data.current_inspections.map((record) => <section className="return-inspection-entry" key={record.inspection_id}>
          <h4>Inspection · {record.inspection_date}</h4><dl>
            <div><dt>Inspector</dt><dd>{record.inspector_name || 'Not recorded'}</dd></div>
            <div><dt>Observed condition</dt><dd>{record.observed_condition_label || 'Not recorded'}</dd></div>
            <div><dt>Findings</dt><dd>{record.findings || 'Not recorded'}</dd></div>
            <div><dt>Remarks</dt><dd>{record.remarks || 'None recorded'}</dd></div>
          </dl>
        </section>) : <p>No inspection report has been submitted yet. The asset remains in the inspection workflow.</p>}
      </>}
    </section>
  </div>;
}
