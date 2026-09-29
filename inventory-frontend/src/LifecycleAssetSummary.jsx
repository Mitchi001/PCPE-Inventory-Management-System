import { benchmarkLabel, verificationLabel, verificationBasis, reviewAction } from './lifecycleDetailPresentation';
import { reviewOutcomes } from './lifecycleReviewPresentation';

export default function LifecycleAssetSummary({ asset, review, today, reviewsLoading, reviewsError, onReview, supportingDetails, children }) {
  const inspection = asset.narrative_context?.latest_completed_inspection;
  const actions = asset.action_items || [];
  const followUp = reviewAction(review, today);
  return <section className="lifecycle-current-summary" aria-label="Current asset status and actions">
    <div className="lifecycle-status-column">
    <h3>Current status</h3>
    <div className="lifecycle-status-grid">
      <div><span>Useful-life benchmark</span><strong>{benchmarkLabel(asset)}</strong><small>{asset.useful_life_years ? `${asset.useful_life_years}-year benchmark` : 'Useful life not recorded'}. Age alone does not establish failure.</small></div>
      <div><span>Recorded condition</span><strong>{asset.recorded_condition || asset.condition_band || 'Unknown'}</strong><small>{asset.condition_review_recommended ? 'Review whether this condition is still current.' : 'The condition recorded in the asset register.'}</small></div>
      <div><span>Latest review decision</span><strong>{reviewsLoading ? 'Loading...' : reviewsError ? 'Unavailable' : reviewOutcomes[review?.outcome] || 'No review recorded'}</strong><small>{reviewsError || (review?.next_review_date ? `Next review: ${review.next_review_date}` : 'A documented review determines the next action.')}</small></div>
      <div className={asset.confirmed_missing || asset.physical_count_overdue ? 'needs-attention' : ''}><span>Committee physical verification</span><strong>{verificationLabel(asset)}</strong><small>{asset.verification_due_date ? `Verification due: ${asset.verification_due_date}. ` : ''}{verificationBasis(asset)}</small></div>
    </div>
    <div className="lifecycle-inspection-summary">
      <strong>Latest completed technical inspection</strong>
      {inspection ? <><p>Inspection #{inspection.inspection_assignment_id} · {inspection.inspection_date}</p><p className="lifecycle-inspection-finding">{inspection.findings || 'No findings text recorded.'}</p></> : <p>No completed technical inspection is recorded.</p>}
      <small>Inspection findings support review; they do not automatically update the recorded condition or complete committee verification.</small>
    </div>
    </div>
    <section className="lifecycle-action-panel" aria-label="Outstanding actions">
      <h3>What needs attention</h3>
      <ul className="lifecycle-action-checklist">{actions.map(action => <li key={action.id}><span aria-hidden="true" className="lifecycle-action-marker">&#8226;</span><div><strong>{action.title}</strong><small>{action.owner}</small></div></li>)}</ul>
      {reviewsLoading ? <p>Loading the latest review before showing follow-up actions...</p> : reviewsError ? <p role="status">Review actions are unavailable. {reviewsError}</p> : <div className="lifecycle-follow-up"><strong>{followUp.title}</strong><p>{review?.next_review_date ? `Follow-up ${review.next_review_date <= today ? 'due' : 'scheduled'} on ${review.next_review_date}.` : 'Record a decision and a next-review date.'}</p>{onReview && <button type="button" className="btn btn-outline" onClick={onReview}>{review ? 'View review / record follow-up' : 'Record lifecycle review'}</button>}</div>}
      {actions.length > 0 && <details className="lifecycle-action-details"><summary>View action details</summary><dl>{actions.map(action => <div key={action.id}><dt>{action.title}</dt><dd>{action.detail}</dd></div>)}</dl><p>A monitoring decision does not clear unresolved verification or accountability findings.</p></details>}
      {children}
    </section>
    {supportingDetails}
  </section>;
}
