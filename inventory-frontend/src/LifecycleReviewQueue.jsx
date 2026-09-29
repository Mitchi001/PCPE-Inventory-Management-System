import { useState } from 'react';
import { reviewOutcomes, reviewState, reviewNextAction } from './lifecycleReviewPresentation';
import './LifecycleReviews.css';

export default function LifecycleReviewQueue({ assets, reviews, today, onReview, loading, error, onRetry }) {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const rows = assets.filter(asset => {
    const state = reviewState(reviews[asset.asset_id], today);
    return (filter === 'all' || (filter === 'due' ? ['overdue', 'due_today'].includes(state) : state === filter))
      && `${asset.asset_name} ${asset.property_number} ${asset.office_name}`.toLowerCase().includes(search.trim().toLowerCase());
  }).sort((left, right) => {
    const rank = { overdue: 0, due_today: 1, pending: 2, scheduled: 3 };
    return rank[reviewState(reviews[left.asset_id], today)] - rank[reviewState(reviews[right.asset_id], today)]
      || String(reviews[left.asset_id]?.next_review_date || '').localeCompare(reviews[right.asset_id]?.next_review_date || '');
  });
  if (error) return <div className="lifecycle-review-error" role="alert">{error} <button type="button" onClick={onRetry}>Retry reviews</button></div>;
  if (loading) return <p>Loading lifecycle reviews…</p>;
  return <div className="lifecycle-review-queue">
    <div className="lifecycle-review-filters"><label>Search assets<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, property number, or office" /></label>
      <label>Review status<select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All reviews</option><option value="pending">Review pending</option><option value="due">Follow-up due</option><option value="scheduled">Follow-up scheduled</option></select></label>
      <span role="status">{rows.length} {rows.length === 1 ? 'asset' : 'assets'}</span></div>
    <div className="lifecycle-table-scroll" role="region" aria-label="Lifecycle review queue" tabIndex={0}><table className="lifecycle-table"><thead><tr>
      <th scope="col">Asset</th><th scope="col">Current Risk</th><th scope="col">Next Action</th><th scope="col">Last Outcome</th><th scope="col">Next Review</th><th scope="col">Action</th>
    </tr></thead><tbody>{rows.map(asset => {
      const review = reviews[asset.asset_id];
      const state = reviewState(review, today);
      return <tr key={asset.asset_id}><td><strong>{asset.asset_name}</strong><small>{asset.property_number || `Asset #${asset.asset_id}`}</small><small>{asset.office_name || 'Unassigned office'}</small></td>
        <td><span className={`near-eol-pill ${asset.urgency}`}>{asset.assessment_status === 'needs_validation' ? 'Needs validation (provisional risk)' : asset.urgency[0].toUpperCase() + asset.urgency.slice(1)}</span></td>
        <td><span className={`lifecycle-review-status ${state}`}>{reviewNextAction(asset, review, today)}</span></td>
        <td>{review ? reviewOutcomes[review.outcome] : 'Not reviewed'}{review && <small>{review.reviewer_name}</small>}</td>
        <td>{review?.next_review_date || '—'}</td><td><button type="button" className="lifecycle-review-button" onClick={() => onReview(asset)}>{review ? 'View review' : 'Record review'}</button></td></tr>;
    })}{rows.length === 0 && <tr><td colSpan={6} className="lifecycle-empty">No assets match this review queue.</td></tr>}</tbody></table></div>
  </div>;
}
