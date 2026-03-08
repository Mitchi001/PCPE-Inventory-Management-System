import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';

const API_URL = 'http://localhost/PCPE-Inventory-Management-System/api/alerts.php';

const clampPercent = (value) => Math.max(0, Math.min(160, Number(value || 0)));

const formatMoney = (value) => {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return 'PHP 0';
  if (amount >= 1000000) return `PHP ${(amount / 1000000).toFixed(1)}M`;
  if (amount >= 1000) return `PHP ${(amount / 1000).toFixed(0)}K`;
  return `PHP ${amount.toLocaleString()}`;
};

const getUrgency = (asset, thresholds) => {
  const lifePercent = Number(asset?.life_percent || 0);
  const riskScore = Number(asset?.risk_score || 0);
  const riskLevel = String(asset?.risk_level || '');

  if (riskLevel === 'replacement_due') return 'overdue';
  if (riskLevel === 'critical_condition') return 'critical';
  if (riskLevel === 'near_eol') return 'warning';

  if (riskScore >= Number(thresholds.overdue || 85) || lifePercent >= 100) return 'overdue';
  if (riskScore >= Number(thresholds.critical || 65)) return 'critical';
  return 'warning';
};

const urgencyLabel = { warning: 'Warning', critical: 'Critical', overdue: 'Overdue' };

const Alerts = ({ userType }) => {
  const canManage = userType === 'Admin' || userType === 'Property Custodian';
  const [loading, setLoading] = useState(true);
  const [assets, setAssets] = useState([]);
  const [thresholds, setThresholds] = useState({ warning: 40, critical: 65, overdue: 85 });
  const [draftThresholds, setDraftThresholds] = useState({ warning: 40, critical: 65, overdue: 85 });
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
  const [savingThresholds, setSavingThresholds] = useState(false);
  const [activeTab, setActiveTab] = useState('assets');
  const [assetSearch, setAssetSearch] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const fetchNearEol = async ({ silent = false, autoRun = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await axios.get(API_URL, {
        withCredentials: true,
        params: autoRun ? { auto_run: 1 } : {}
      });
      const nextThresholds = {
        warning: Number(res.data?.thresholds?.warning || 40),
        critical: Number(res.data?.thresholds?.critical || 65),
        overdue: Number(res.data?.thresholds?.overdue || 85)
      };
      setThresholds(nextThresholds);
      setDraftThresholds(nextThresholds);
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
    fetchNearEol({ autoRun: canManage });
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
      assets.map((item) => ({
        ...item,
        urgency: getUrgency(item, thresholds),
        life_percent: Number(item?.life_percent || 0)
      })),
    [assets, thresholds]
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

  const applyThresholds = async () => {
    const warning = Number(draftThresholds.warning || 0);
    const critical = Number(draftThresholds.critical || 0);
    const overdue = Number(draftThresholds.overdue || 0);
    if (!(warning < critical && critical < overdue)) {
      setMessageType('error');
      setMessage('Thresholds must be in ascending order (Warning < Critical < Overdue).');
      return;
    }

    setSavingThresholds(true);
    try {
      const res = await axios.post(
        API_URL,
        { action: 'update_thresholds', thresholds: { warning, critical, overdue } },
        { withCredentials: true }
      );
      const next = {
        warning: Number(res.data?.thresholds?.warning || warning),
        critical: Number(res.data?.thresholds?.critical || critical),
        overdue: Number(res.data?.thresholds?.overdue || overdue)
      };
      setThresholds(next);
      setDraftThresholds(next);
      setMessageType('success');
      setMessage(res.data?.message || 'Thresholds updated.');
      fetchNearEol({ silent: true });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to update thresholds.');
    } finally {
      setSavingThresholds(false);
    }
  };

  const handleCancelThresholds = () => setDraftThresholds({ ...thresholds });

  return (
    <div className="app-container near-eol-page">
      <div className="near-eol-header">
        <h1><i className="fas fa-exclamation-triangle"></i> Near End-of-Life</h1>
        <p>Monitor asset lifecycle, manage extensions, replacements, and disposal planning.</p>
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
          <small>&gt;={thresholds.warning}%</small>
        </article>
        <article className="near-eol-kpi critical">
          <span>Critical</span>
          <strong>{stats.critical}</strong>
          <small>&gt;={thresholds.critical}%</small>
        </article>
        <article className="near-eol-kpi overdue">
          <span>Overdue</span>
          <strong>{stats.overdue}</strong>
          <small>&gt;={thresholds.overdue}%</small>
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
          <h3><i className="fas fa-cog"></i> Risk Threshold Settings</h3>
          <p>
            Warning Score &gt;={thresholds.warning}% - Critical Score &gt;={thresholds.critical}% - Overdue Score &gt;={thresholds.overdue}%
          </p>
        </div>
        <div className="near-eol-threshold-row">
          <label>
            <span>Warning Risk Score (%)</span>
            <input
              type="number"
              min="1"
              max="100"
              value={draftThresholds.warning}
              onChange={(e) => setDraftThresholds((prev) => ({ ...prev, warning: Number(e.target.value || 0) }))}
              disabled={!canManage || savingThresholds}
            />
          </label>
          <label>
            <span>Critical Risk Score (%)</span>
            <input
              type="number"
              min="1"
              max="100"
              value={draftThresholds.critical}
              onChange={(e) => setDraftThresholds((prev) => ({ ...prev, critical: Number(e.target.value || 0) }))}
              disabled={!canManage || savingThresholds}
            />
          </label>
          <label>
            <span>Overdue Risk Score (%)</span>
            <input
              type="number"
              min="1"
              max="100"
              value={draftThresholds.overdue}
              onChange={(e) => setDraftThresholds((prev) => ({ ...prev, overdue: Number(e.target.value || 0) }))}
              disabled={!canManage || savingThresholds}
            />
          </label>
          <button type="button" className="btn btn-blue" onClick={applyThresholds} disabled={!canManage || savingThresholds}>
            {savingThresholds ? 'Applying...' : 'Apply'}
          </button>
          <button type="button" className="btn-reset-light" onClick={handleCancelThresholds} disabled={!canManage || savingThresholds}>
            Cancel
          </button>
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
                  return (
                    <article className={`near-eol-item ${urgency}`} key={`${item.asset_id}-${item.updated_at || ''}`}>
                      <div className="near-eol-item-head">
                        <h4>{item.asset_name || 'Unnamed Asset'}</h4>
                        <span className={`near-eol-pill ${urgency}`}>{urgencyLabel[urgency]}</span>
                      </div>
                      <p>
                        {item.property_number || `Asset #${item.asset_id}`} - {item.classification_name || 'Unclassified'}
                      </p>
                      <div className="near-eol-progress">
                        <span style={{ width: `${Math.min(percent, 100)}%` }}></span>
                      </div>
                      <div className="near-eol-item-foot">
                        <small>{item.category_name || 'Uncategorized'} | Score {Math.round(Number(item.risk_score || 0))}</small>
                        <strong>{Math.round(percent)}%</strong>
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
