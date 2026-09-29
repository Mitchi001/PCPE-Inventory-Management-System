import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { maintenanceDate, validateMaintenanceCompletion } from './maintenancePresentation';
import './MaintenanceImprovements.css';

export default function MaintenanceCompletionDialog({ log, asset, location, conditions, form, onChange, errors, setErrors, message, setMessage, saving, onClose, onSubmit, today }) {
  const dialog = useRef(null);
  const heading = useRef(null);
  const body = useRef(null);
  const [review, setReview] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element.showModal();
    return () => { element.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
    heading.current?.focus();
  }, [review]);
  const edit = (field, value) => {
    onChange(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: undefined }));
    setMessage('');
  };
  const error = field => errors[field] ? <small id={`completion-${field}-error`} className="completion-error">{Array.isArray(errors[field]) ? errors[field].join(' ') : errors[field]}</small> : null;
  const fieldProps = field => ({ id: `completion-${field}`, disabled: saving, 'aria-invalid': Boolean(errors[field]), 'aria-describedby': errors[field] ? `completion-${field}-error` : undefined });
  const submit = async event => {
    event.preventDefault();
    if (saving) return;
    const nextErrors = validateMaintenanceCompletion(form, log, conditions, today);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setReview(false);
      setMessage('Please correct the highlighted fields.');
      requestAnimationFrame(() => dialog.current?.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!review) { setReview(true); setMessage(''); heading.current?.focus(); return; }
    const success = await onSubmit();
    if (!success) setReview(false);
  };
  const conditionLabel = conditions.find(item => Number(item.condition_rate_id) === Number(form.resulting_condition_rate_id))?.condition_label || 'Not recorded';
  const earliest = [maintenanceDate(log.created_at), maintenanceDate(log.maintenance_date)].filter(Boolean).sort().at(-1);
  return createPortal(<dialog ref={dialog} className="maintenance-completion" aria-labelledby="maintenance-completion-title" onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
    <form onSubmit={submit} noValidate>
      <header><h2 id="maintenance-completion-title" ref={heading} tabIndex={-1}>{review ? 'Review maintenance outcome' : 'Complete maintenance work'}</h2><button type="button" aria-label="Close completion dialog" disabled={saving} onClick={onClose}>×</button></header>
      <div className="completion-body" ref={body}>
        <section className="completion-asset" aria-label="Maintenance job">
          <strong>{log.asset_name || asset.asset_name || 'Unnamed asset'} · {log.property_number || asset.property_number || 'Property number not recorded'}</strong>
          <dl><div><dt>Reported problem</dt><dd>{log.fault_type || 'Not recorded'}</dd></div><div><dt>Location</dt><dd>{location && location !== '-' ? location : 'Not recorded'}</dd></div><div><dt>Current status</dt><dd>{log._status || log.maintenance_status || 'Not recorded'}</dd></div></dl>
        </section>
        {message && <p className="completion-error" role="alert">{message}</p>}
        {review ? <section aria-label="Outcome review">
          <dl className="completion-review">{[
            ['Outcome', form.maintenance_status === 'beyond_repair' ? 'Beyond Repair' : 'Resolved'],
            ['Resulting asset condition', conditionLabel], ['Work performed', form.work_done], ['Completion date', form.date_resolved],
            ['Cost', `PHP ${Number(form.repair_cost || 0).toFixed(2)}`], ['Follow-up date', form.follow_up_maintenance_date || 'None'], ['Remarks', form.remarks || 'None'],
          ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          {form.maintenance_status === 'beyond_repair' && <p>This assessment will be sent for further review.</p>}
        </section> : <div className="completion-fields">
          <label htmlFor="completion-maintenance_status">Maintenance outcome *<select {...fieldProps('maintenance_status')} value={form.maintenance_status} onChange={e => edit('maintenance_status', e.target.value)}><option value="resolved">Resolved</option><option value="beyond_repair">Beyond Repair</option></select>{error('maintenance_status')}</label>
          <label htmlFor="completion-resulting_condition_rate_id">Resulting asset condition *<select {...fieldProps('resulting_condition_rate_id')} value={form.resulting_condition_rate_id || ''} onChange={e => edit('resulting_condition_rate_id', e.target.value)}><option value="">Select condition</option>{conditions.map(item => <option key={item.condition_rate_id} value={item.condition_rate_id}>{item.condition_label}</option>)}</select>{error('resulting_condition_rate_id')}</label>
          <p className="completion-wide">Resolved describes the completed maintenance job. Record the asset’s actual condition separately.</p>
          <label className="completion-wide" htmlFor="completion-work_done">Work performed *<textarea {...fieldProps('work_done')} rows={4} maxLength={1000} value={form.work_done} onChange={e => edit('work_done', e.target.value)} placeholder="Describe the checks, repairs, and results." />{error('work_done')}</label>
          <label htmlFor="completion-date_resolved">Completion date *<input {...fieldProps('date_resolved')} type="date" min={earliest} max={today} value={form.date_resolved} onChange={e => edit('date_resolved', e.target.value)} />{error('date_resolved')}</label>
          <label htmlFor="completion-repair_cost">Cost (PHP)<input {...fieldProps('repair_cost')} type="number" min="0" step="0.01" value={form.repair_cost} onChange={e => edit('repair_cost', e.target.value)} placeholder="0.00" /><small>Optional; leave blank for zero.</small>{error('repair_cost')}</label>
          <label className="completion-wide" htmlFor="completion-follow_up_maintenance_date">Follow-up date (optional)<input {...fieldProps('follow_up_maintenance_date')} type="date" min={form.date_resolved} value={form.follow_up_maintenance_date} onChange={e => edit('follow_up_maintenance_date', e.target.value)} />{error('follow_up_maintenance_date')}</label>
          <label className="completion-wide" htmlFor="completion-remarks">Remarks {Number(form.resulting_condition_rate_id) === 5 || form.maintenance_status === 'beyond_repair' ? '*' : '(optional)'}<textarea {...fieldProps('remarks')} rows={3} maxLength={1000} value={form.remarks} onChange={e => edit('remarks', e.target.value)} placeholder="Explain any limitations or further action needed." />{error('remarks')}</label>
        </div>}
      </div>
      <footer><button type="button" disabled={saving} onClick={review ? () => setReview(false) : onClose}>{review ? 'Back to editing' : 'Cancel'}</button><button className="completion-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : review ? 'Submit outcome' : 'Review outcome'}</button></footer>
    </form>
  </dialog>, document.body);
}
