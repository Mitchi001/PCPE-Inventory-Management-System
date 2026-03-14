import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi } from './api';

const API_URL = LARAVEL_API_URLS.alerts;

const clampPercent = (value) => Math.max(0, Math.min(160, Number(value || 0)));

const formatMoney = (value) => {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return 'PHP 0';
  if (amount >= 1000000) return `PHP ${(amount / 1000000).toFixed(1)}M`;
  if (amount >= 1000) return `PHP ${(amount / 1000).toFixed(0)}K`;
  return `PHP ${amount.toLocaleString()}`;
};

const getUrgency = (asset) => {
  const lifePercent = Number(asset?.life_percent || 0);
  const riskLevel = String(asset?.risk_level || '');

  if (riskLevel === 'replacement_due') return 'overdue';
  if (riskLevel === 'critical_condition') return 'critical';
  if (riskLevel === 'near_eol') return 'warning';

  if (lifePercent > 100) return 'overdue';
  if (lifePercent === 100) return 'critical';
  return 'warning';
};

const urgencyLabel = { warning: 'Warning', critical: 'Critical', overdue: 'Overdue' };
const baseLevelLabel = { normal: 'Normal', warning: 'Warning', critical: 'Critical', overdue: 'Overdue' };
const levelRank = { normal: 0, warning: 1, critical: 2, overdue: 3 };
const lifecycleTone = {
  normal: { color: '#2563eb', fill: '#93c5fd' },
  warning: { color: '#b45309', fill: '#f59e0b' },
  critical: { color: '#c2410c', fill: '#f97316' },
  overdue: { color: '#b91c1c', fill: '#ef4444' }
};

const getBaseLifecycleLevel = (lifePercent) => {
  const percent = Number(lifePercent || 0);
  if (percent < 80) return 'normal';
  if (percent < 100) return 'warning';
  if (percent === 100) return 'critical';
  return 'overdue';
};

const getConditionBand = (conditionScore) => {
  const score = Number(conditionScore || 0);
  if (score >= 70) return 'Poor';
  if (score >= 40) return 'Fair';
  return 'Good';
};

const formatDateSafe = (value) => {
  if (!value) return 'N/A';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString();
};

const buildAssetSignals = (item) => {
  const signals = [
    `Condition: ${item.condition_band}`,
    `Repairs: ${Number(item.maintenance_count_12m || 0)}`,
    `Last maintenance: ${formatDateSafe(item.last_maintenance_date)}`,
    `Last count: ${formatDateSafe(item.last_physical_count_date)}`
  ];

  if (Number(item.missing_in_physical_count || 0) === 1) signals.push('Missing count');
  if (Number(item.location_mismatch_flag || 0) === 1) signals.push('Location mismatch');
  if (Number(item.condition_mismatch_flag || 0) === 1) signals.push('Count condition mismatch');
  if (Number(item.status_inconsistent_flag || 0) === 1) signals.push('Status inconsistent');

  return signals;
};

const Alerts = ({ userType }) => {
  const canManage = userType === 'Admin' || userType === 'Property Custodian';
  const [loading, setLoading] = useState(true);
  const [assets, setAssets] = useState([]);
  const [stats, setStats] = useState({
    warning: 0,
    critical: 0,
    overdue: 0,
    est_replacement_value: 0,
    pending_extensions: 0,
    pending_replacements: 0
  });
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [activeTab, setActiveTab] = useState('assets');
  const [assetSearch, setAssetSearch] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const fetchNearEol = async ({ silent = false, autoRun = false, useCache = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const requester = useCache ? getCachedApi : axios.get;
      const res = await requester(API_URL, {
        withCredentials: true,
        params: autoRun ? { auto_run: 1 } : {}
      });
      setAssets(Array.isArray(res.data?.risk_assets) ? res.data.risk_assets : []);
      setStats({
        warning: Number(res.data?.near_eol_stats?.warning || 0),
        critical: Number(res.data?.near_eol_stats?.critical || 0),
        overdue: Number(res.data?.near_eol_stats?.overdue || 0),
        est_replacement_value: Number(res.data?.near_eol_stats?.est_replacement_value || 0),
        pending_extensions: Number(res.data?.near_eol_stats?.pending_extensions || 0),
        pending_replacements: Number(res.data?.near_eol_stats?.pending_replacements || 0)
      });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to load Near-End-of-Life data.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchNearEol({ autoRun: canManage, useCache: true });
    const timer = setInterval(() => fetchNearEol({ silent: true }), 15000);
    return () => clearInterval(timer);
  }, [canManage]);

  const categories = useMemo(() => {
    const unique = new Set();
    assets.forEach((item) => {
      const value = String(item?.category_name || '').trim();
      if (value) unique.add(value);
    });
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [assets]);

  const normalizedAssets = useMemo(
    () =>
      assets.map((item) => {
        const lifePercent = Number(item?.life_percent || 0);
        const baseLevel = getBaseLifecycleLevel(lifePercent);
        const urgency = getUrgency(item);
        const conditionBand = getConditionBand(item?.condition_score);
        const maintenanceCount = Number(item?.maintenance_count_12m || 0);
        const lastMaintenanceDate = String(item?.last_maintenance_date || '');
        const backendTriggeredRules = Array.isArray(item?.triggered_rules) ? item.triggered_rules : [];
        const triggeredRules = [...backendTriggeredRules];

        if (triggeredRules.length === 0) {
          if (conditionBand === 'Poor') triggeredRules.push('Poor condition');
          if (conditionBand === 'Fair' && baseLevel !== 'normal') triggeredRules.push('Fair condition on warning+ asset');
          if (maintenanceCount >= 3) triggeredRules.push('Frequent repairs (3+ / 12 months)');
          if (baseLevel !== 'normal' && !lastMaintenanceDate) triggeredRules.push('Maintenance delay / missing maintenance record');
        }

        return {
          ...item,
          urgency,
          base_level: baseLevel,
          condition_band: conditionBand,
          triggered_rules: triggeredRules,
          life_percent: lifePercent
        };
      }),
    [assets]
  );

  const filteredAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return normalizedAssets.filter((item) => {
      const isUrgencyMatch = urgencyFilter === 'all' || item.urgency === urgencyFilter;
      const cat = String(item?.category_name || '').trim();
      const isCategoryMatch = categoryFilter === 'all' || cat === categoryFilter;
      const searchable = `${item.asset_name || ''} ${item.property_number || ''} ${item.classification_name || ''} ${item.category_name || ''}`.toLowerCase();
      const isSearchMatch = q.length === 0 || searchable.includes(q);
      return isUrgencyMatch && isCategoryMatch && isSearchMatch;
    });
  }, [normalizedAssets, assetSearch, urgencyFilter, categoryFilter]);

  const lifeExtensions = useMemo(
    () => normalizedAssets.filter((item) => item.urgency === 'warning'),
    [normalizedAssets]
  );

  const replacementRequests = useMemo(
    () => normalizedAssets.filter((item) => item.urgency !== 'warning'),
    [normalizedAssets]
  );

  return (
    <div className="app-container near-eol-page">
      <div className="near-eol-header">
        <h1><i className="fas fa-exclamation-triangle"></i> Near End-of-Life</h1>
        <p>Rule-based lifecycle monitoring for extension planning and replacement prioritization.</p>
      </div>

      {message && (
        <div className={`alert-message ${messageType}`} style={{ marginBottom: '12px' }}>
          <span>{message}</span>
        </div>
      )}

      <div className="near-eol-kpi-grid">
        <article className="near-eol-kpi warning">
          <span>Warning</span>
          <strong>{stats.warning}</strong>
          <small>Lifecycle 80% to 99%</small>
        </article>
        <article className="near-eol-kpi critical">
          <span>Critical</span>
          <strong>{stats.critical}</strong>
          <small>Lifecycle = 100%</small>
        </article>
        <article className="near-eol-kpi overdue">
          <span>Overdue</span>
          <strong>{stats.overdue}</strong>
          <small>Lifecycle &gt; 100%</small>
        </article>
        <article className="near-eol-kpi value">
          <span>Est. Replacement Value</span>
          <strong>{formatMoney(stats.est_replacement_value)}</strong>
          <small>total acquisition cost</small>
        </article>
        <article className="near-eol-kpi extension">
          <span>Pending Extensions</span>
          <strong>{stats.pending_extensions}</strong>
          <small>awaiting approval</small>
        </article>
        <article className="near-eol-kpi replacement">
          <span>Pending Replacements</span>
          <strong>{stats.pending_replacements}</strong>
          <small>in progress</small>
        </article>
      </div>

      <section className="near-eol-panel">
        <div className="near-eol-panel-header">
          <h3><i className="fas fa-cog"></i> Rule-Based Lifecycle Logic</h3>
          <p>Final risk is computed from lifecycle usage, then escalated by condition, repair frequency, and maintenance delay.</p>
        </div>
        <div className="near-eol-rule-grid">
          <article className="near-eol-rule-card">
            <h4>Base Lifecycle Status</h4>
            <p>Normal: &lt;80% | Warning: 80-99% | Critical: =100% | Overdue: &gt;100%</p>
          </article>
          <article className="near-eol-rule-card">
            <h4>Escalation Rules</h4>
            <p>Poor/fair condition, frequent repairs, overdue maintenance, physical-count mismatch/missing, and issuance-status inconsistency raise risk and trigger inspection alerts.</p>
          </article>
          <article className="near-eol-rule-card">
            <h4>Final Risk Levels</h4>
            <p>Normal, Warning, Critical, Overdue (capped at Overdue)</p>
          </article>
        </div>
      </section>

      <section className="near-eol-panel">
        <div className="near-eol-tab-row">
          <div className="near-eol-tabs">
            <button type="button" className={activeTab === 'assets' ? 'active' : ''} onClick={() => setActiveTab('assets')}>
              Assets ({normalizedAssets.length})
            </button>
            <button type="button" className={activeTab === 'extensions' ? 'active' : ''} onClick={() => setActiveTab('extensions')}>
              Life Extensions ({lifeExtensions.length})
            </button>
            <button type="button" className={activeTab === 'requests' ? 'active' : ''} onClick={() => setActiveTab('requests')}>
              Replacement Requests ({replacementRequests.length})
            </button>
          </div>
          <button type="button" className="btn btn-navy" onClick={() => window.print()}>
            <i className="fas fa-print"></i> Print Report
          </button>
        </div>

        {activeTab === 'assets' && (
          <>
            <div className="near-eol-filter-row">
              <input
                type="search"
                placeholder="Search asset..."
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
              />
              <select value={urgencyFilter} onChange={(e) => setUrgencyFilter(e.target.value)}>
                <option value="all">All Urgency</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
                <option value="overdue">Overdue</option>
              </select>
              <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="all">All Categories</option>
                {categories.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </div>

            {loading ? (
              <p className="faculty-empty">Loading near-end-of-life assets...</p>
            ) : filteredAssets.length > 0 ? (
              <div className="near-eol-list">
                {filteredAssets.map((item) => {
                  const percent = clampPercent(item.life_percent);
                  const urgency = item.urgency;
                  const baseLevel = item.base_level || 'normal';
                  const baseTone = lifecycleTone[baseLevel] || lifecycleTone.normal;
                  const isEscalated = (levelRank[urgency] ?? 0) > (levelRank[baseLevel] ?? 0);
                  const assetSignals = buildAssetSignals(item);
                  return (
                    <article className={`near-eol-item ${urgency}`} key={`${item.asset_id}-${item.updated_at || ''}`}>
                      <div className="near-eol-item-head">
                        <div className="near-eol-item-title">
                          <h4>{item.asset_name || 'Unnamed Asset'}</h4>
                          <p className="near-eol-item-subtitle">
                            {item.property_number || `Asset #${item.asset_id}`} • {item.classification_name || 'Unclassified'} • {item.category_name || 'Uncategorized'}
                          </p>
                        </div>
                        <span className={`near-eol-pill ${urgency}`}>{urgencyLabel[urgency]}</span>
                      </div>

                      <div className="near-eol-lifecycle-card">
                        <div className="near-eol-lifecycle-head">
                          <div>
                            <span className="near-eol-section-label">Lifecycle Usage</span>
                            <div className="near-eol-status-flow">
                              <span className={`near-eol-mini-pill ${baseLevel}`}>{baseLevelLabel[baseLevel] || 'Normal'}</span>
                              <i className="fas fa-arrow-right"></i>
                              <span className={`near-eol-mini-pill ${urgency} strong`}>{urgencyLabel[urgency]}</span>
                            </div>
                          </div>
                          <strong style={{ color: baseTone.color }}>{Math.round(percent)}%</strong>
                        </div>
                        <div className="near-eol-progress">
                          <span style={{ width: `${Math.min(percent, 100)}%`, background: baseTone.fill }}></span>
                        </div>
                        <p className="near-eol-lifecycle-note">
                          {percent === 0
                            ? 'No lifecycle usage recorded yet.'
                            : percent < 80
                              ? 'Lifecycle is still within the normal range.'
                              : percent < 100
                                ? 'Lifecycle is approaching end-of-life.'
                                : percent === 100
                                  ? 'Lifecycle has reached the critical threshold.'
                                  : 'Lifecycle has exceeded the planned service life.'}
                        </p>
                      </div>

                      <div className="near-eol-signal-group">
                        {assetSignals.map((signal) => (
                          <span className="near-eol-signal-chip" key={`${item.asset_id}-${signal}`}>{signal}</span>
                        ))}
                      </div>

                      {isEscalated && (
                        <div className="near-eol-escalation-box">
                          <span className="near-eol-section-label">Escalated Because</span>
                          <p>
                            Escalated from {baseLevelLabel[baseLevel] || 'Normal'} to {urgencyLabel[urgency]} because of asset health flags, not lifecycle usage alone.
                          </p>
                        </div>
                      )}
                      <div className="near-eol-rule-meta">
                        <span className="near-eol-section-label">Triggered Rules</span>
                        <p>{item.triggered_rules?.length ? item.triggered_rules.join('; ') : 'No escalation rules triggered.'}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="faculty-empty">No assets match your current filters.</p>
            )}
          </>
        )}

        {activeTab === 'extensions' && (
          <div className="near-eol-list">
            {lifeExtensions.length > 0 ? (
              lifeExtensions.map((item) => (
                <article className="near-eol-item warning" key={`ext-${item.asset_id}`}>
                  <div className="near-eol-item-head">
                    <h4>{item.asset_name || 'Unnamed Asset'}</h4>
                    <span className="near-eol-pill warning">Suggested Extension</span>
                  </div>
                  <p>
                    {item.property_number || `Asset #${item.asset_id}`} - Current {Math.round(item.life_percent || 0)}% life used
                  </p>
                  <small>{item.recommendation || 'Monitor and evaluate extension feasibility.'}</small>
                </article>
              ))
            ) : (
              <p className="faculty-empty">No life extension candidates at the moment.</p>
            )}
          </div>
        )}

        {activeTab === 'requests' && (
          <div className="near-eol-list">
            {replacementRequests.length > 0 ? (
              replacementRequests.map((item) => (
                <article className={`near-eol-item ${item.urgency}`} key={`req-${item.asset_id}`}>
                  <div className="near-eol-item-head">
                    <h4>{item.asset_name || 'Unnamed Asset'}</h4>
                    <span className={`near-eol-pill ${item.urgency}`}>{item.urgency === 'overdue' ? 'Priority Request' : 'Planned Request'}</span>
                  </div>
                  <p>
                    {item.property_number || `Asset #${item.asset_id}`} - Target year {item.predicted_replacement_year || 'N/A'}
                  </p>
                  <small>{item.recommendation || 'Replacement planning in progress.'}</small>
                </article>
              ))
            ) : (
              <p className="faculty-empty">No replacement requests in progress.</p>
            )}
          </div>
        )}

      </section>
    </div>
  );
};

export default Alerts;
