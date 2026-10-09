import { serviceLifeEstimate, lifecycleAssessment } from './endUserLifecyclePresentation';

export default function EndUserLifecycleOverview({ assets, loading, error, conditionLabel, onViewAsset, onViewAll, onRetry }) {
  const items = assets.map(asset => {
    const estimate = serviceLifeEstimate(asset);
    const assessment = lifecycleAssessment(asset, estimate);
    const needsAttention = assessment.label !== 'Normal' || assessment.reasons.length > 0;
    const priority = assessment.tone === 'critical' ? 3 : assessment.tone === 'warning' ? 2 : needsAttention ? 1 : 0;
    return { asset, estimate, assessment, needsAttention, priority };
  }).sort((a, b) => b.priority - a.priority).slice(0, 3);

  return <section className="enduser-overview-assets-panel enduser-lifecycle-overview" aria-labelledby="enduser-lifecycle-title" aria-busy={loading}>
    <div className="enduser-overview-assets-header">
      <h3 id="enduser-lifecycle-title">Asset lifecycle overview</h3>
      <p>Your assigned assets. Items needing attention appear first.</p>
    </div>
    {loading ? <p className="enduser-dashboard-empty" role="status">Loading asset lifecycle...</p>
      : error ? <div className="enduser-dashboard-empty" role="status"><p>{error}</p><button type="button" className="enduser-dashboard-link" onClick={onRetry}>Try again</button></div>
        : items.length === 0 ? <p className="enduser-dashboard-empty">No assets are currently assigned to you.</p>
          : <>
            <div className="enduser-lifecycle-list">
              {items.map(({ asset, estimate, assessment, needsAttention }) => <article className="enduser-lifecycle-item" key={asset.issuance_id || asset.asset_id}>
                <div className="enduser-lifecycle-item-head">
                  <div><h4>{asset.asset_name || 'Asset'}</h4><p>{asset.property_number || 'Property number not recorded'}</p></div>
                  <button type="button" className="enduser-lifecycle-view" aria-label={`View lifecycle details for ${asset.asset_name || 'asset'} (${asset.property_number || asset.asset_id})`} aria-haspopup="dialog" onClick={event => onViewAsset(asset, event.currentTarget)}>View details</button>
                </div>
                <p className="enduser-lifecycle-condition">Recorded condition: <strong>{conditionLabel(asset)}</strong></p>
                {estimate.available ? <div className="enduser-lifecycle-estimate">
                  <span>Estimated service life</span>
                  <div className="enduser-lifecycle-estimate-summary"><strong>{estimate.summary}</strong><span>{estimate.elapsedPercent}% elapsed</span></div>
                  <div className="enduser-lifecycle-track" role="progressbar" aria-label={`Expected service life elapsed for ${asset.asset_name || 'asset'}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={estimate.progressPercent} aria-valuetext={`${estimate.elapsedPercent}% of expected service life elapsed`}>
                    <span style={{ width: `${estimate.progressPercent}%` }} />
                  </div>
                </div> : <p className="enduser-lifecycle-missing">{estimate.message}</p>}
                {needsAttention && <p className={`enduser-lifecycle-attention ${assessment.tone}`}><strong>Needs attention</strong>{assessment.reasons[0] || (assessment.label === 'Not available' ? 'Lifecycle assessment not available.' : assessment.label === 'Needs validation' ? assessment.reasonFallback : `${assessment.label} lifecycle assessment. View details for the recorded findings.`)}{assessment.reasons.length > 1 && <span> +{assessment.reasons.length - 1} more in details.</span>}</p>}
              </article>)}
            </div>
            <p className="enduser-lifecycle-footnote">Estimates use calendar age. Elapsed useful life alone does not mean an asset is unserviceable.</p>
          </>}
    {!loading && !error && assets.length > 0 && <button type="button" className="enduser-dashboard-link" onClick={onViewAll}>View all assets ({assets.length})</button>}
  </section>;
}
