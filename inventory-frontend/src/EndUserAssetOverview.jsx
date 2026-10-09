import AssetPhoto from './AssetPhoto';
import { serviceLifeEstimate, lifecycleAssessment } from './endUserLifecyclePresentation';

export default function EndUserAssetOverview({ asset, formatMoney, formatDate, conditionLabel, conditionTone, activeTab, tabs, accountability }) {
  const field = (label, value) => <div className="asset-overview-field"><span>{label}</span><p>{value || '-'}</p></div>;
  const estimate = serviceLifeEstimate(asset);
  const assessment = lifecycleAssessment(asset, estimate);
  return <div className="asset-overview-columns">
    <aside className="asset-overview-identity">
      <div className="asset-overview-photo"><AssetPhoto key={`${asset.asset_id}-${asset.asset_image_url || ''}`} src={asset.asset_image_url} name={asset.asset_name || 'Asset'} /></div>
      {field('Description', asset.description)}
      {field('Serial Number', asset.serial_number)}
      {field('Unit Value', formatMoney(asset.asset_value))}
      {field('Classification', asset.classification_name || asset.category_name)}
    </aside>
    <div className="asset-overview-tab-workspace">
      {tabs}
      <div className="asset-overview-tab-panels">
      <div className="asset-overview-tab-panel" id="asset-panel-details" role="tabpanel" aria-labelledby="asset-tab-details" hidden={activeTab !== 'details'}>
      <div className="asset-overview-sections">
      <section className="asset-overview-section" aria-label="Acquisition">
        <h4>Acquisition</h4>
        <div className="asset-overview-fields">
          {field('Fund', asset.fund_source)}
          {field('Unit of Measure', asset.unit_of_measure)}
          {field('Date Acquired', formatDate(asset.date_acquired))}
          {field('Supplier', asset.supplier_name)}
        </div>
      </section>
      <section className="asset-overview-section" aria-label="Condition and service life">
        <h4>Condition and service life</h4>
        <div className="asset-overview-lifecycle">
          <div className="asset-recorded-condition">
            <h5>Recorded condition</h5>
            <span className={`enduser-condition-pill ${conditionLabel === 'Unknown' ? 'unknown' : conditionTone}`}><span className="dot" aria-hidden="true" />{conditionLabel}</span>
            <p className="asset-lifecycle-note">From the asset register. Condition assessment date not recorded.</p>
          </div>
          <div className="asset-service-life">
            <h5>Estimated service life</h5>
            {estimate.available ? <>
              <div className="asset-service-life-summary"><strong>{estimate.summary}</strong><span>{estimate.elapsedPercent}% elapsed</span></div>
              <div className="condition-meter-track" role="progressbar" aria-label="Expected service life elapsed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={estimate.progressPercent} aria-valuetext={`${estimate.elapsedPercent}% of expected service life elapsed`}>
                <span style={{ width: `${estimate.progressPercent}%` }} />
              </div>
              <p className="asset-lifecycle-note">Based on a {estimate.usefulLifeYears}-year useful life from the acquisition date. Calendar age does not measure wear; actual serviceability may differ.</p>
            </> : <p className="asset-lifecycle-unavailable">{estimate.message}</p>}
          </div>
          <div className="asset-lifecycle-assessment">
            <div className="asset-lifecycle-assessment-head"><h5>Lifecycle assessment</h5><span className={`asset-lifecycle-status ${assessment.tone}`}>{assessment.label}</span></div>
            <div className="asset-lifecycle-reasons"><span>Recorded findings</span>
              {assessment.reasons.length ? <ul>{assessment.reasons.map((reason, index) => <li key={`${index}-${reason}`}>{reason}</li>)}</ul> : <p>{assessment.reasonFallback}</p>}
            </div>
            <p className="asset-lifecycle-next-step"><strong>Next step</strong>{assessment.nextStep}</p>
          </div>
          <dl className="asset-condition-history">
            <div><dt>Repairs recorded (12 months)</dt><dd>{asset.maintenance_count_12m == null ? 'Not available' : asset.maintenance_count_12m}</dd></div>
            <div><dt>Last maintenance</dt><dd>{formatDate(asset.last_maintenance_date)}</dd></div>
            <div><dt>Last inventory check</dt><dd>{formatDate(asset.last_physical_count_date)}</dd></div>
          </dl>
        </div>
      </section>
      </div>
      </div>
      <div className="asset-overview-tab-panel" id="asset-panel-accountability" role="tabpanel" aria-labelledby="asset-tab-accountability" hidden={activeTab !== 'accountability'}>
        {accountability}
      </div>
      </div>
    </div>
  </div>;
}
