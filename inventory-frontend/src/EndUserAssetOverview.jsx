import AssetPhoto from './AssetPhoto';

export default function EndUserAssetOverview({ asset, formatMoney, formatDate, lifeMetrics, riskMetrics, conditionLabel, conditionTone, lastCountDate, activeTab, tabs, accountability }) {
  const field = (label, value) => <div className="asset-overview-field"><span>{label}</span><p>{value || '-'}</p></div>;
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
      <section className="asset-overview-section" aria-label="Current Condition">
        <h4>Current Condition</h4>
        <div className="asset-overview-lifecycle">
          <span className={`enduser-condition-pill ${conditionTone}`}><span className="dot" />{conditionLabel}</span>
          <div className="condition-meter">
            <div className="condition-meter-head"><span>Useful Life Progress</span><span>{lifeMetrics.usedPercent}% used &middot; {lifeMetrics.remainingYearsText}</span></div>
            <div className="condition-meter-track"><span style={{ width: `${Math.min(100, Math.max(0, lifeMetrics.usedPercent))}%` }} /></div>
          </div>
          <div className="condition-meter risk-adjusted">
            <div className="condition-meter-head"><span>Risk-Adjusted Useful Life</span><span>{riskMetrics.adjustedUsedPercent}% used &middot; {riskMetrics.adjustedRemainingYearsText}</span></div>
            <div className="condition-meter-track risk-adjusted"><span style={{ width: `${Math.min(100, Math.max(0, riskMetrics.adjustedUsedPercent))}%` }} /></div>
            <small className="condition-meter-note">{Math.round(riskMetrics.adjustmentRate * 100)}% useful life deduction based on current risk level.</small>
          </div>
          <div className="enduser-condition-signals">
            <span className="enduser-condition-signal">Repairs: {Math.max(0, Number(asset.maintenance_count_12m || 0))}</span>
            <span className="enduser-condition-signal">Last maintenance: {formatDate(asset.last_maintenance_date)}</span>
            <span className="enduser-condition-signal">Last count: {formatDate(lastCountDate)}</span>
          </div>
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
