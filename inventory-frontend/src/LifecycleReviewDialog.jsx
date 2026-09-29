import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { LARAVEL_API_URLS, invalidateApiCache } from './api';
import { reviewOutcomes, reviewRiskLabel, reviewSubmissionKey, reviewNextAction } from './lifecycleReviewPresentation';
import './LifecycleReviews.css';

const activeInspection = item => ['Pending', 'Assigned', 'In Progress', 'Returned for Clarification'].includes(item.status);

export default function LifecycleReviewDialog({ asset, onClose, onSaved }) {
  const dialog = useRef(null);
  const savingRef = useRef(false);
  const submissionKey = useRef(reviewSubmissionKey());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const evidence = useRef(null);
  const formRef = useRef(null);
  const [form, setForm] = useState({ outcome: 'continue_monitoring', findings: '', remarks: '', next_review_date: '', inspection_assignment_id: '', inspector_id: '', disposal_case_id: '' });

  useEffect(() => {
    const previous = document.activeElement;
    dialog.current.showModal();
    return () => { previous?.focus(); };
  }, []);

  useEffect(() => {
    let active = true;
    axios.get(LARAVEL_API_URLS.lifecycleReviews, { params: { asset_id: asset.asset_id }, withCredentials: true })
      .then(response => { if (active) setData(response.data); })
      .catch(err => { if (active) setError(err.response?.data?.message || 'Unable to load review history. Close and try again.'); });
    return () => { active = false; };
  }, [asset.asset_id]);

  const update = event => {
    setForm(previous => ({ ...previous, [event.target.name]: event.target.value }));
    submissionKey.current = reviewSubmissionKey();
  };
  const save = async event => {
    event.preventDefault();
    if (savingRef.current || !data || saved) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const response = await axios.post(LARAVEL_API_URLS.lifecycleReviews, {
        ...form, asset_id: asset.asset_id, submission_key: submissionKey.current,
        expected_latest_id: data.history[0]?.review_id || 0,
        inspection_assignment_id: form.inspection_assignment_id || null,
        inspector_id: form.outcome === 'refer_inspection' && !form.inspection_assignment_id ? form.inspector_id || null : null,
        disposal_case_id: form.disposal_case_id || null,
      }, { withCredentials: true });
      invalidateApiCache();
      setData(previous => ({ ...previous, history: [response.data.review, ...previous.history] }));
      setSaved(true);
      setEditing(false);
      onSaved(response.data.review);
      // Fetch the newly created assignment too; saving is already complete if this refresh fails.
      axios.get(LARAVEL_API_URLS.lifecycleReviews, { params: { asset_id: asset.asset_id }, withCredentials: true })
        .then(result => setData(result.data)).catch(() => {});
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save the review. Your entries are preserved; please try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const reload = async () => {
    try {
      const response = await axios.get(LARAVEL_API_URLS.lifecycleReviews, { params: { asset_id: asset.asset_id }, withCredentials: true });
      setData(response.data);
      submissionKey.current = reviewSubmissionKey();
      setError('');
    } catch (err) { setError(err.response?.data?.message || 'Unable to reload history.'); }
  };
  const inspections = (data?.inspections || []).filter(item => form.outcome === 'refer_inspection' ? activeInspection(item) : item.status !== 'Cancelled');
  const latest = data?.history?.[0];
  const linkedInspection = data?.inspections?.find(item => Number(item.inspection_assignment_id) === Number(latest?.inspection_assignment_id));
  const startReview = () => {
    setSaved(false);
    setEditing(true);
    setForm(previous => ({ ...previous, outcome: 'continue_monitoring', inspector_id: '', inspection_assignment_id: linkedInspection && linkedInspection.status !== 'Cancelled' ? String(linkedInspection.inspection_assignment_id) : '', findings: '', remarks: '', next_review_date: '' }));
    submissionKey.current = reviewSubmissionKey();
    requestAnimationFrame(() => formRef.current?.querySelector('select')?.focus());
  };
  const openInspection = id => {
    const target = document.getElementById(`lifecycle-evidence-${id}`);
    if (!target || !evidence.current) return;
    evidence.current.open = true;
    target.focus();
    target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const historyEntry = review => <article key={review.review_id}>
    <h4>{reviewOutcomes[review.outcome]}</h4><p>{review.reviewer_name} - {review.created_at}</p>
    <p><strong>Risk at review:</strong> {reviewRiskLabel[review.risk_level]} ? <strong>Next review:</strong> {review.next_review_date}</p>
    <p><strong>Decision and reason:</strong> {review.remarks}</p>
    {review.findings && <p><strong>Recorded observations:</strong> {review.findings}</p>}
    {review.inspection_assignment_id && <button type="button" onClick={() => openInspection(review.inspection_assignment_id)}>View inspection #{review.inspection_assignment_id}</button>}
    {review.disposal_case_id && <p>Linked disposal case #{review.disposal_case_id} - {data.disposal_cases.find(item => Number(item.disposal_case_id) === Number(review.disposal_case_id))?.status || 'Status unavailable'}</p>}
  </article>;
  const canRecord = asset.urgency !== 'normal' || data?.history?.length > 0;

  return createPortal(<dialog ref={dialog} className="lifecycle-review-dialog" aria-labelledby="lifecycle-review-title"
    onCancel={event => { event.preventDefault(); if (!savingRef.current) onClose(); }}>
    <header><div><h2 id="lifecycle-review-title">Lifecycle review</h2><p>{asset.asset_name} · {asset.property_number || `Asset #${asset.asset_id}`}</p></div>
      <button type="button" onClick={onClose} disabled={saving} aria-label="Close lifecycle review">Close</button></header>
    <div className="lifecycle-review-dialog-body">
      {error && <div className="lifecycle-review-error" role="alert">{error} <button type="button" disabled={saving} onClick={reload}>Reload history</button></div>}
      {!data ? <p>Loading review history…</p> : <>
        {saved && <p className="lifecycle-review-success" role="status">Review recorded. Next review: {latest.next_review_date}.</p>}
        {!editing && <section className="lifecycle-latest-review" aria-label="Latest decision">
          <h3>{latest ? reviewOutcomes[latest.outcome] : 'No review recorded yet'}</h3>
          <p><strong>Current risk:</strong> {asset.assessment_status === 'needs_validation' ? 'Needs validation (provisional risk)' : asset.urgency[0].toUpperCase() + asset.urgency.slice(1)}</p>
          {latest && <>
            <p><strong>Next review:</strong> {latest.next_review_date}</p>
            <p>{reviewNextAction(asset, { ...latest, inspection_status: linkedInspection?.status || latest.inspection_status }, data.today)}</p>
            <p><strong>Decision and reason:</strong> {latest.remarks}</p>
            {latest.findings && <p><strong>Recorded observations:</strong> {latest.findings}</p>}
            <p className="lifecycle-review-attribution">{latest.reviewer_name} - {latest.created_at}</p>
            {latest.inspection_assignment_id && <p>Inspection #{latest.inspection_assignment_id} - {linkedInspection?.status || latest.inspection_status || 'Status unavailable'}</p>}
            {latest.disposal_case_id && <p>Linked disposal case #{latest.disposal_case_id} - {data.disposal_cases.find(item => Number(item.disposal_case_id) === Number(latest.disposal_case_id))?.status || 'Status unavailable'}</p>}
          </>}
          <div className="lifecycle-review-actions">
            {latest?.inspection_assignment_id && <button type="button" onClick={() => openInspection(latest.inspection_assignment_id)}>View inspection</button>}
            {canRecord && <button type="button" className="lifecycle-review-primary" onClick={startReview}>{latest ? 'Record follow-up' : 'Record review'}</button>}
          </div>
        </section>}
        {editing && canRecord && <form onSubmit={save} ref={formRef}>
            <h3>{latest ? 'Record follow-up' : 'Record review'}</h3>
            <p className="lifecycle-review-note">Reference the inspection and explain your decision. Add observations only when there is new information.</p>
            <fieldset disabled={saving}>
              <label>Review outcome<select name="outcome" value={form.outcome} onChange={event => {
                update(event); setForm(previous => ({ ...previous, inspection_assignment_id: '', inspector_id: '' }));
              }}>{Object.entries(reviewOutcomes).map(([value, label]) => <option key={value} value={value} disabled={value === 'refer_inspection' && !data.can_assign_inspection}>{label}</option>)}</select></label>
              <label>Decision and reason<textarea name="remarks" required maxLength={4000} rows={3} value={form.remarks} onChange={update} placeholder="Explain the outcome and the next action." /></label>
              <label>Additional observations (optional)<textarea name="findings" maxLength={4000} rows={3} value={form.findings} onChange={update} placeholder="New observations not already in the inspection report" /></label>
              <label>Next review date<input name="next_review_date" type="date" required min={data.today ? new Date(Date.parse(data.today + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10) : undefined} value={form.next_review_date} onChange={update} /></label>
              <label>{form.outcome === 'refer_inspection' ? 'Inspection referral' : 'Related inspection (optional)'}<select name="inspection_assignment_id" value={form.inspection_assignment_id} onChange={update}>
                <option value="">{form.outcome === 'refer_inspection' ? 'Create an inspection assignment' : 'No linked inspection'}</option>
                {inspections.map(item => <option key={item.inspection_assignment_id} value={item.inspection_assignment_id}>Inspection #{item.inspection_assignment_id} · {item.status}</option>)}
              </select></label>
              {form.outcome === 'refer_inspection' && !form.inspection_assignment_id && <label>Assign Inspector<select name="inspector_id" required value={form.inspector_id} onChange={update}>
                <option value="">Select an Inspector</option>{data.inspectors.map(item => <option key={item.user_id} value={item.user_id}>{item.first_name} {item.last_name}</option>)}
              </select>{data.inspectors.length === 0 && <small>No active Inspectors are available. Link an existing assignment or ask your administrator to configure an Inspector account.</small>}</label>}
              {data.disposal_cases.length > 0 && <label>Related disposal case (optional)<select name="disposal_case_id" value={form.disposal_case_id} onChange={update}><option value="">No linked disposal case</option>
                {data.disposal_cases.map(item => <option key={item.disposal_case_id} value={item.disposal_case_id}>Case #{item.disposal_case_id} · {item.status}</option>)}
              </select></label>}
              {form.outcome === 'recommend_replacement' && <p className="lifecycle-review-note">This records a recommendation for assessment. Follow the existing inspection and disposal processes for further action.</p>}
              <div className="lifecycle-review-actions"><button type="button" onClick={() => setEditing(false)}>Cancel</button><button type="submit" className="lifecycle-review-primary">{saving ? 'Saving…' : 'Save review'}</button></div>
            </fieldset>
          </form>}
        {!editing && data.history.length > 1 && <details className="lifecycle-review-history">
          <summary>View earlier reviews ({data.history.length - 1})</summary>
          {data.history.slice(1).map(historyEntry)}
        </details>}
        {data.inspections.length > 0 && <details className="lifecycle-review-history" ref={evidence}>
          <summary>Inspection evidence ({data.inspections.length})</summary>
          {data.inspections.map(inspection => <article key={inspection.inspection_assignment_id} id={`lifecycle-evidence-${inspection.inspection_assignment_id}`} tabIndex={-1}>
            <h4>Inspection #{inspection.inspection_assignment_id} - {inspection.status}</h4>
            {(data.inspection_records || []).filter(item => Number(item.inspection_assignment_id) === Number(inspection.inspection_assignment_id)).map(item => <div key={item.inspection_id}>
              <p>{item.inspection_date}</p><p><strong>Findings:</strong> {item.findings}</p>{item.remarks && <p><strong>Inspector remarks:</strong> {item.remarks}</p>}
            </div>)}
            {!(data.inspection_records || []).some(item => Number(item.inspection_assignment_id) === Number(inspection.inspection_assignment_id)) && <p>No submitted findings available. {inspection.reason_for_inspection}</p>}
          </article>)}
        </details>}

      </>}
    </div>
  </dialog>, document.body);
}
