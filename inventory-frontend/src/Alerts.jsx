import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useRef } from 'react';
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

  if (riskLevel === 'normal') return 'normal';
  if (riskLevel === 'replacement_due') return 'overdue';
  if (riskLevel === 'critical_condition') return 'critical';
  if (riskLevel === 'near_eol') return 'warning';

  if (lifePercent < 80) return 'normal';
  if (lifePercent > 100) return 'overdue';
  if (lifePercent === 100) return 'critical';
  return 'warning';
};

const urgencyLabel = { normal: 'Normal', warning: 'Warning', critical: 'Critical', overdue: 'Overdue' };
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
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString();
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString();
};

const getEffectiveLastCountDate = (item) =>
  item?.effective_last_count_date || item?.last_physical_count_date || item?.date_added || '';

const parseDateValue = (value) => {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getPhysicalCountIntervalMonths = (frequency) =>
  String(frequency || '').trim().toLowerCase() === 'semi-annual' ? 6 : 12;

const isMissingCountDue = (item, physicalCountFrequency = 'Annual') => {
  const missingFlag = Number(item?.missing_in_physical_count || 0) === 1;
  if (!missingFlag) return false;

  const actualLastCountRaw = String(item?.last_physical_count_date || '').trim();
  if (actualLastCountRaw) return true;

  const baselineDate = parseDateValue(item?.date_added || item?.date_acquired);
  if (!baselineDate) return true;

  const dueDate = new Date(baselineDate.getTime());
  dueDate.setMonth(dueDate.getMonth() + getPhysicalCountIntervalMonths(physicalCountFrequency));

  return new Date() >= dueDate;
};

const isFirstPhysicalCountNotYetDue = (item, physicalCountFrequency = 'Annual') =>
  Number(item?.missing_in_physical_count || 0) === 1 &&
  !String(item?.last_physical_count_date || '').trim() &&
  !isMissingCountDue(item, physicalCountFrequency);

const sanitizeTriggeredRules = (rules, missingCountDue) =>
  (Array.isArray(rules) ? rules : []).filter((rule) => {
    const text = String(rule || '').trim().toLowerCase();
    const isMissingPhysicalCountRule = text.includes('missing') && text.includes('physical count');
    const isScheduleBasedMaintenanceRule =
      text.includes('maintenance delay') ||
      text.includes('overdue maintenance') ||
      text.includes('maintenance overdue') ||
      text.includes('missing maintenance record');

    if (isScheduleBasedMaintenanceRule) return false;
    if (!missingCountDue && isMissingPhysicalCountRule) return false;
    return true;
  });

const hasDisplayValue = (value) => value !== null && value !== undefined && String(value).trim() !== '';
const normalizeClassificationKey = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
const normalizeOfficeKey = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();

const getUsefulLifeProgressMetrics = (item) => {
  const usefulLifeYears = Math.max(1, Number(item?.useful_life_years || 5));
  const rawDate = String(item?.date_added || item?.date_acquired || '').trim();

  if (rawDate) {
    const acquired = new Date(rawDate);
    if (!Number.isNaN(acquired.getTime())) {
      const today = new Date();
      const ageMs = Math.max(0, today.getTime() - acquired.getTime());
      const ageYears = ageMs / (1000 * 60 * 60 * 24 * 365.25);
      const usedPercent = Math.max(0, Math.min(100, Math.round((ageYears / usefulLifeYears) * 100)));

      return {
        ageYears,
        usefulLifeYears,
        usedPercent,
        remainingYears: Math.max(0, usefulLifeYears - ageYears),
        remainingYearsText: `${Math.max(0, usefulLifeYears - ageYears).toFixed(1)} yrs remaining`
      };
    }
  }

  const fallbackAgeYears = Math.max(0, Number(item?.age_years || 0));
  const fallbackPercent = Math.max(0, Math.min(100, Math.round((fallbackAgeYears / usefulLifeYears) * 100)));

  return {
    ageYears: fallbackAgeYears,
    usefulLifeYears,
    usedPercent: fallbackPercent,
    remainingYears: Math.max(0, usefulLifeYears - fallbackAgeYears),
    remainingYearsText: `${Math.max(0, usefulLifeYears - fallbackAgeYears).toFixed(1)} yrs remaining`
  };
};

const getLifecycleNote = (percent) => {
  if (percent === 0) return 'No useful life progress recorded yet.';
  if (percent < 80) return 'Useful life progress is still within the normal range.';
  if (percent < 100) return 'Useful life progress is approaching end-of-life.';
  if (percent === 100) return 'Useful life progress has reached the critical threshold.';
  return 'Useful life progress has exceeded the planned service life.';
};

const getAppliedRiskFactors = (item, physicalCountFrequency = 'Annual') => {
  const factors = [];
  const conditionBand = String(item?.condition_band || '');
  const maintenanceCount = Number(item?.maintenance_count_12m || 0);
  const hasPhysicalCountIssue =
    isMissingCountDue(item, physicalCountFrequency) ||
    Number(item?.location_mismatch_flag || 0) === 1 ||
    Number(item?.condition_mismatch_flag || 0) === 1;

  if (conditionBand === 'Fair' || conditionBand === 'Poor') {
    factors.push('Condition concern');
  }

  if (maintenanceCount >= 3) {
    factors.push('Frequent repairs');
  }

  if (hasPhysicalCountIssue) {
    factors.push('Physical count issue');
  }

  if (Number(item?.status_inconsistent_flag || 0) === 1) {
    factors.push('Status inconsistency');
  }

  return factors;
};

const getRiskAdjustmentRate = (urgency) => {
  if (urgency === 'overdue') return 0.4;
  if (urgency === 'critical') return 0.25;
  if (urgency === 'warning') return 0.1;
  return 0;
};

const getRiskAdjustedLifeMetrics = (item) => {
  const progressMetrics = getUsefulLifeProgressMetrics(item);
  const usefulLifeYears = progressMetrics.usefulLifeYears;
  const ageYears = progressMetrics.ageYears;
  const urgency = String(item?.urgency || getUrgency(item));
  const adjustmentRate = getRiskAdjustmentRate(urgency);
  const adjustedUsefulLifeYears = Math.max(1, usefulLifeYears * (1 - adjustmentRate));
  const adjustedUsedPercent = Math.max(0, Math.min(160, Math.round((ageYears / adjustedUsefulLifeYears) * 100)));
  const adjustedRemainingYears = Math.max(0, adjustedUsefulLifeYears - ageYears);

  return {
    adjustedUsefulLifeYears,
    adjustedUsedPercent,
    adjustedRemainingYears,
    deductedYears: Math.max(0, usefulLifeYears - adjustedUsefulLifeYears),
    adjustmentRate
  };
};

const buildAssetSignals = (item, physicalCountFrequency = 'Annual') => {
  const signals = [
    `Condition: ${item.condition_band}`,
    `Repairs: ${Number(item.maintenance_count_12m || 0)}`,
    `Last maintenance: ${formatDateSafe(item.last_maintenance_date)}`,
    `Last count: ${formatDateSafe(getEffectiveLastCountDate(item))}`
  ];

  if (isMissingCountDue(item, physicalCountFrequency)) {
    signals.push('Missing count');
  } else if (isFirstPhysicalCountNotYetDue(item, physicalCountFrequency)) {
    signals.push(`First ${String(physicalCountFrequency || 'Annual').toLowerCase()} count not yet due`);
  }
  if (Number(item.location_mismatch_flag || 0) === 1) signals.push('Location mismatch');
  if (Number(item.condition_mismatch_flag || 0) === 1) signals.push('Count condition mismatch');
  if (Number(item.status_inconsistent_flag || 0) === 1) signals.push('Status inconsistent');

  return signals;
};

const buildFallbackRiskEscalation = (baseLevel, urgency) => {
  if ((levelRank[urgency] ?? 0) > (levelRank[baseLevel] ?? 0)) {
    return `Escalated from ${baseLevelLabel[baseLevel] || 'Normal'} to ${urgencyLabel[urgency] || 'Warning'} because of asset health flags, not useful life progress alone.`;
  }

  return `The asset remains at ${urgencyLabel[urgency] || 'Warning'} based on the current rule-based lifecycle assessment.`;
};

const buildFallbackRiskBasis = (asset) =>
  asset?.triggered_rules?.length ? asset.triggered_rules.join('; ') : 'No escalation rules triggered.';

const buildEscalationSummary = (asset) => {
  if (!asset) return 'No escalation rules triggered.';
  if (asset.urgency === asset.base_level) {
    return 'Final risk matches the base lifecycle assessment.';
  }

  const primaryRule = asset?.triggered_rules?.[0];
  if (primaryRule) {
    return `Escalated by ${primaryRule.toLowerCase()}.`;
  }

  return 'Escalated by asset health flags beyond useful life progress.';
};

const Alerts = ({ userType }) => {
  const canManage = userType === 'Property Custodian';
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
  const [classificationFilter, setClassificationFilter] = useState('all');
  const [officeFilter, setOfficeFilter] = useState('all');
  const [selectedAssetId, setSelectedAssetId] = useState(null);
  const [physicalCountFrequency, setPhysicalCountFrequency] = useState('Annual');
  const [aiAssistant, setAiAssistant] = useState({
    enabled: false,
    provider: 'OpenAI',
    model: 'gpt-5-mini',
    mode: 'supplementary'
  });
  const [aiNarratives, setAiNarratives] = useState({});
  const [aiLoadingByAsset, setAiLoadingByAsset] = useState({});
  const [aiErrorByAsset, setAiErrorByAsset] = useState({});
  const [pendingNarrativeScrollAssetId, setPendingNarrativeScrollAssetId] = useState(null);
  const [showLifecycleRules, setShowLifecycleRules] = useState(false);
  const narrativeSectionRef = useRef(null);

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
      setPhysicalCountFrequency(
        String(res.data?.physical_count_frequency || '').trim() === 'Semi-Annual' ? 'Semi-Annual' : 'Annual'
      );
      setAiAssistant({
        enabled: Boolean(res.data?.ai_assistant?.enabled),
        provider: String(res.data?.ai_assistant?.provider || 'OpenAI'),
        model: String(res.data?.ai_assistant?.model || 'gpt-5-mini'),
        mode: String(res.data?.ai_assistant?.mode || 'supplementary')
      });
    } catch (err) {
      setMessageType('error');
      setMessage(err?.response?.data?.message || 'Failed to load Asset Life Cycle data.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchNearEol({ autoRun: canManage, useCache: true });
    const timer = setInterval(() => fetchNearEol({ silent: true }), 15000);
    return () => clearInterval(timer);
  }, [canManage]);

  const generateAiNarrative = async (assetId) => {
    if (!assetId) return;

    setPendingNarrativeScrollAssetId(assetId);
    setAiLoadingByAsset((prev) => ({ ...prev, [assetId]: true }));
    setAiErrorByAsset((prev) => ({ ...prev, [assetId]: '' }));

    try {
      const res = await axios.post(
        API_URL,
        {
          action: 'generate_ai_risk_narrative',
          asset_id: assetId
        },
        { withCredentials: true }
      );

      const narrative = res.data?.narrative || {};
      setAiNarratives((prev) => ({
        ...prev,
        [assetId]: {
          risk_escalation: String(narrative.risk_escalation || '').trim(),
          risk_basis: String(narrative.risk_basis || '').trim(),
          recommendation: String(narrative.recommendation || '').trim(),
          source: String(narrative.source || 'ai'),
          model: String(narrative.model || aiAssistant.model || 'gpt-5-mini'),
          generated_at: String(narrative.generated_at || '')
        }
      }));
    } catch (err) {
      setAiErrorByAsset((prev) => ({
        ...prev,
        [assetId]: err?.response?.data?.message || 'The AI provider could not generate a narrative right now.'
      }));
    } finally {
      setAiLoadingByAsset((prev) => ({ ...prev, [assetId]: false }));
    }
  };

  const classifications = useMemo(() => {
    const unique = new Map();
    assets.forEach((item) => {
      const label = String(item?.classification_name || item?.category_name || '').trim();
      const key = normalizeClassificationKey(label);
      if (key && !unique.has(key)) {
        unique.set(key, label);
      }
    });
    return Array.from(unique.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((left, right) => left.label.localeCompare(right.label));
  }, [assets]);

  const offices = useMemo(() => {
    const unique = new Map();
    assets.forEach((item) => {
      const officeId = String(item?.office_id || '').trim();
      const officeLabel = String(item?.office_name || '').trim();

      if (officeId && officeLabel && !unique.has(officeId)) {
        unique.set(officeId, { value: officeId, label: officeLabel });
        return;
      }

      if (!officeId && !officeLabel && !unique.has('unassigned')) {
        unique.set('unassigned', { value: 'unassigned', label: 'Unassigned Office' });
      }
    });

    return Array.from(unique.values()).sort((left, right) => left.label.localeCompare(right.label));
  }, [assets]);

  const normalizedAssets = useMemo(
    () =>
      assets.map((item) => {
        const lifePercent = Number(item?.life_percent || 0);
        const baseLevel = getBaseLifecycleLevel(lifePercent);
        const urgency = getUrgency(item);
        const conditionBand = getConditionBand(item?.condition_score);
        const maintenanceCount = Number(item?.maintenance_count_12m || 0);
        const missingCountDue = isMissingCountDue(item, physicalCountFrequency);
        const countNotYetDue = isFirstPhysicalCountNotYetDue(item, physicalCountFrequency);
        const backendTriggeredRules = sanitizeTriggeredRules(item?.triggered_rules, missingCountDue);
        const triggeredRules = [...backendTriggeredRules];

        if (triggeredRules.length === 0) {
          if (conditionBand === 'Poor') triggeredRules.push('Poor condition');
          if (conditionBand === 'Fair' && baseLevel !== 'normal') triggeredRules.push('Fair condition on warning+ asset');
          if (maintenanceCount >= 3) triggeredRules.push('Frequent repairs (3+ / 12 months)');
        }

        return {
          ...item,
          urgency,
          base_level: baseLevel,
          condition_band: conditionBand,
          count_not_yet_due: countNotYetDue,
          ui_missing_in_physical_count: missingCountDue ? 1 : 0,
          triggered_rules: triggeredRules,
          life_percent: lifePercent
        };
      }),
    [assets, physicalCountFrequency]
  );

  const searchScopedAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return normalizedAssets.filter((item) => {
      const classification = normalizeClassificationKey(item?.classification_name || item?.category_name);
      const officeId = String(item?.office_id || '').trim();
      const officeName = normalizeOfficeKey(item?.office_name);
      const isClassificationMatch = classificationFilter === 'all' || classification === classificationFilter;
      const isOfficeMatch =
        officeFilter === 'all' ||
        (officeFilter === 'unassigned' ? !officeId && officeName === '' : officeId === officeFilter);
      const searchable = `${item.asset_name || ''} ${item.property_number || ''} ${item.classification_name || ''} ${item.category_name || ''} ${item.office_name || ''}`.toLowerCase();
      const isSearchMatch = q.length === 0 || searchable.includes(q);
      return isClassificationMatch && isOfficeMatch && isSearchMatch;
    });
  }, [normalizedAssets, assetSearch, classificationFilter, officeFilter]);

  const filteredAssets = useMemo(
    () => searchScopedAssets.filter((item) => urgencyFilter === 'all' || item.urgency === urgencyFilter),
    [searchScopedAssets, urgencyFilter]
  );

  const assetOverviewCounts = useMemo(
    () =>
      searchScopedAssets.reduce(
        (counts, item) => {
          const urgency = String(item?.urgency || 'normal');
          if (Object.prototype.hasOwnProperty.call(counts, urgency)) {
            counts[urgency] += 1;
          }
          return counts;
        },
        { normal: 0, warning: 0, critical: 0, overdue: 0 }
      ),
    [searchScopedAssets]
  );

  useEffect(() => {
    if (classificationFilter === 'all') return;
    const existsInOptions = classifications.some((classification) => classification.value === classificationFilter);
    if (!existsInOptions) {
      setClassificationFilter('all');
    }
  }, [classifications, classificationFilter]);

  useEffect(() => {
    if (officeFilter === 'all') return;
    const existsInOptions = offices.some((office) => office.value === officeFilter);
    if (!existsInOptions) {
      setOfficeFilter('all');
    }
  }, [offices, officeFilter]);

  const lifeExtensions = useMemo(
    () => searchScopedAssets.filter((item) => item.urgency === 'warning' && item.base_level === 'warning'),
    [searchScopedAssets]
  );

  const replacementRequests = useMemo(
    () => searchScopedAssets.filter((item) => item.urgency === 'critical' || item.urgency === 'overdue'),
    [searchScopedAssets]
  );

  const selectedAsset = useMemo(
    () => filteredAssets.find((item) => Number(item.asset_id) === Number(selectedAssetId)) || null,
    [filteredAssets, selectedAssetId]
  );

  const selectedAssetProgress = selectedAsset ? getUsefulLifeProgressMetrics(selectedAsset) : {
    ageYears: 0,
    usefulLifeYears: 5,
    usedPercent: 0,
    remainingYears: 5,
    remainingYearsText: '5.0 yrs remaining'
  };
  const selectedAssetPercent = clampPercent(selectedAssetProgress.usedPercent || 0);
  const selectedAssetBaseLevel = getBaseLifecycleLevel(selectedAssetPercent);
  const selectedAssetUrgency = selectedAsset?.urgency || 'normal';
  const selectedAssetBaseTone = lifecycleTone[selectedAssetBaseLevel] || lifecycleTone.normal;
  const selectedAssetSignals = selectedAsset ? buildAssetSignals(selectedAsset, physicalCountFrequency) : [];
  const selectedAssetLastCountDate = getEffectiveLastCountDate(selectedAsset);
  const selectedAssetAppliedFactorGroups = selectedAsset ? getAppliedRiskFactors(selectedAsset, physicalCountFrequency) : [];
  const selectedAssetAppliedRiskFactors = Array.isArray(selectedAsset?.triggered_rules) ? selectedAsset.triggered_rules : [];
  const selectedAiNarrative = selectedAsset ? aiNarratives[selectedAsset.asset_id] || null : null;
  const selectedAiLoading = selectedAsset ? Boolean(aiLoadingByAsset[selectedAsset.asset_id]) : false;
  const selectedAiError = selectedAsset ? aiErrorByAsset[selectedAsset.asset_id] || '' : '';
  const selectedRiskEscalationText = selectedAiNarrative?.risk_escalation || buildFallbackRiskEscalation(selectedAssetBaseLevel, selectedAssetUrgency);
  const selectedRiskBasisText = selectedAiNarrative?.risk_basis || buildFallbackRiskBasis(selectedAsset);
  const selectedRecommendationText =
    selectedAiNarrative?.recommendation ||
    selectedAsset?.recommendation ||
    'No recommendation available.';
  const selectedAssetRiskAdjustedLife = selectedAsset ? getRiskAdjustedLifeMetrics(selectedAsset) : {
    adjustedUsefulLifeYears: 1,
    adjustedUsedPercent: 0,
    adjustedRemainingYears: 0,
    deductedYears: 0,
    adjustmentRate: 0
  };

  useEffect(() => {
    if (selectedAssetId === null) return;
    const existsInFilteredList = filteredAssets.some((item) => Number(item.asset_id) === Number(selectedAssetId));
    if (!existsInFilteredList) {
      setSelectedAssetId(null);
    }
  }, [filteredAssets, selectedAssetId]);

  useEffect(() => {
    if (!selectedAsset || !pendingNarrativeScrollAssetId) return;
    if (Number(selectedAsset.asset_id) !== Number(pendingNarrativeScrollAssetId)) return;
    if (selectedAiLoading) return;

    const target = narrativeSectionRef.current;
    if (target) {
      window.requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    setPendingNarrativeScrollAssetId(null);
  }, [selectedAsset, pendingNarrativeScrollAssetId, selectedAiLoading, selectedAiNarrative, selectedAiError]);

  return (
    <div className="app-container near-eol-page">
      <div className="near-eol-header">
        <h1><i className="fas fa-exclamation-triangle"></i> Asset Life Cycle</h1>
        <p>Base lifecycle comes from useful life progress, then final risk can escalate because of condition, repairs, count issues, and status inconsistencies.</p>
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
          <small>final rule-based risk level</small>
        </article>
        <article className="near-eol-kpi critical">
          <span>Critical</span>
          <strong>{stats.critical}</strong>
          <small>final rule-based risk level</small>
        </article>
        <article className="near-eol-kpi overdue">
          <span>Overdue</span>
          <strong>{stats.overdue}</strong>
          <small>final rule-based risk level</small>
        </article>
        <article className="near-eol-kpi value">
          <span>Est. Replacement Value</span>
          <strong>{formatMoney(stats.est_replacement_value)}</strong>
          <small>total acquisition cost</small>
        </article>
        <article className="near-eol-kpi extension">
          <span>Pending Extensions</span>
          <strong>{stats.pending_extensions}</strong>
          <small>warning-risk assets under review</small>
        </article>
        <article className="near-eol-kpi replacement">
          <span>Pending Replacements</span>
          <strong>{stats.pending_replacements}</strong>
          <small>critical and overdue assets under review</small>
        </article>
      </div>

      <section className="near-eol-panel">
        <div className="near-eol-panel-header">
          <div className="near-eol-panel-title-row">
            <h3><i className="fas fa-cog"></i> Rule-Based Life-Used Logic</h3>
            <button
              type="button"
              className="near-eol-info-toggle"
              aria-label={`${showLifecycleRules ? 'Hide' : 'Show'} rule-based life-used logic`}
              aria-expanded={showLifecycleRules}
              aria-controls="near-eol-rule-logic"
              title={`${showLifecycleRules ? 'Hide' : 'Show'} rule-based life-used logic`}
              onClick={() => setShowLifecycleRules((current) => !current)}
            >
              <i className="fas fa-info"></i>
            </button>
          </div>
          {showLifecycleRules && (
            <p>Base lifecycle starts with useful life progress. Final risk is then escalated only when supporting condition, repair, physical-count, or status signals are present.</p>
          )}
        </div>
        {showLifecycleRules && (
          <div className="near-eol-rule-grid" id="near-eol-rule-logic">
            <article className="near-eol-rule-card">
              <h4>Base Life-Used Status</h4>
              <p>Normal: &lt;80% | Warning: 80-99% | Critical: =100% | Overdue: &gt;100%</p>
            </article>
            <article className="near-eol-rule-card">
              <h4>Escalation Rules</h4>
              <p>Poor/fair condition, frequent repairs, physical-count mismatch/missing, and issuance-status inconsistency raise concern and trigger inspection alerts.</p>
            </article>
            <article className="near-eol-rule-card">
              <h4>Final Risk Levels</h4>
              <p>Normal, Warning, Critical, Overdue (capped at Overdue)</p>
            </article>
          </div>
        )}
      </section>

      <section className="near-eol-panel">
        <div className="near-eol-tab-row">
          <div className="near-eol-tabs">
            <button type="button" className={activeTab === 'assets' ? 'active' : ''} onClick={() => setActiveTab('assets')}>
              Assets ({searchScopedAssets.length} total)
            </button>
            <button type="button" className={activeTab === 'extensions' ? 'active' : ''} onClick={() => setActiveTab('extensions')}>
              Life Extensions ({lifeExtensions.length})
            </button>
            <button type="button" className={activeTab === 'requests' ? 'active' : ''} onClick={() => setActiveTab('requests')}>
              Replacement Requests ({replacementRequests.length})
            </button>
          </div>
          <div className="near-eol-tab-summary" aria-label="Current asset risk summary">
            <span className="near-eol-mini-pill normal">{assetOverviewCounts.normal} Normal</span>
            <span className="near-eol-mini-pill warning">{assetOverviewCounts.warning} Warning</span>
            <span className="near-eol-mini-pill critical">{assetOverviewCounts.critical} Critical</span>
            <span className="near-eol-mini-pill overdue">{assetOverviewCounts.overdue} Overdue</span>
          </div>
        </div>

        {activeTab === 'assets' && (
          <>
            {loading ? (
              <p className="faculty-empty">Loading asset life cycle data...</p>
            ) : (
              <div className={`enduser-assets-workspace near-eol-assets-workspace ${selectedAsset ? 'split' : ''}`}>
                <div className="enduser-assets-list-panel near-eol-assets-list-panel">
                  <div className="near-eol-filter-row near-eol-filter-row-panel">
                    <input
                      type="search"
                      placeholder="Search asset..."
                      value={assetSearch}
                      onChange={(e) => setAssetSearch(e.target.value)}
                    />
                    <select value={urgencyFilter} onChange={(e) => setUrgencyFilter(e.target.value)}>
                      <option value="all">All Urgency</option>
                      <option value="normal">Normal</option>
                      <option value="warning">Warning</option>
                      <option value="critical">Critical</option>
                      <option value="overdue">Overdue</option>
                    </select>
                    <select value={classificationFilter} onChange={(e) => setClassificationFilter(e.target.value)}>
                      <option value="all">All Classifications</option>
                      {classifications.map((classification) => (
                        <option key={classification.value} value={classification.value}>{classification.label}</option>
                      ))}
                    </select>
                    <select value={officeFilter} onChange={(e) => setOfficeFilter(e.target.value)}>
                      <option value="all">All Offices</option>
                      {offices.map((office) => (
                        <option key={office.value} value={office.value}>{office.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="near-eol-asset-list">
                    {filteredAssets.length > 0 ? (
                      filteredAssets.map((item) => {
                        const progressMetrics = getUsefulLifeProgressMetrics(item);
                        const percent = clampPercent(progressMetrics.usedPercent);
                        const urgency = item.urgency;
                        const baseLevel = item.base_level || 'normal';
                        const isSelected = Number(selectedAssetId) === Number(item.asset_id);

                        return (
                          <button
                            type="button"
                            className={`near-eol-asset-item ${urgency} ${isSelected ? 'selected' : ''}`}
                            key={`${item.asset_id}-${item.updated_at || ''}`}
                            onClick={() => setSelectedAssetId(isSelected ? null : item.asset_id)}
                          >
                            <span className="near-eol-asset-icon"><i className="fas fa-cube"></i></span>
                            <span className="near-eol-asset-main">
                              <strong>{item.asset_name || 'Unnamed Asset'}</strong>
                              <small>{item.property_number || `Asset #${item.asset_id}`}</small>
                              <span className="near-eol-asset-meta">
                                <span className={`near-eol-pill ${urgency}`}>{urgencyLabel[urgency]}</span>
                                <span className="near-eol-asset-percent">
                                  Base lifecycle: {baseLevelLabel[baseLevel] || 'Normal'} · {Math.round(percent)}% used
                                </span>
                              </span>
                              <span className="near-eol-asset-submeta">
                                {item.classification_name || item.category_name || 'Unclassified'}
                                {' · '}
                                {item.office_name || 'Unassigned Office'}
                              </span>
                            </span>
                            <span className="near-eol-asset-arrow"><i className="fas fa-chevron-right"></i></span>
                          </button>
                        );
                      })
                    ) : (
                      <p className="faculty-empty">No assets match your current filters.</p>
                    )}
                  </div>
                </div>

                {selectedAsset && (
                  <div className="enduser-assets-detail-panel near-eol-assets-detail-panel">
                    <div className="detail-head near-eol-inline-detail-head">
                      <div>
                        <h3>{selectedAsset.asset_name || 'Unnamed Asset'}</h3>
                        <p>
                          {selectedAsset.property_number || `Asset #${selectedAsset.asset_id}`} • {selectedAsset.classification_name || selectedAsset.category_name || 'Unclassified'}
                        </p>
                      </div>
                      <div className="detail-head-actions">
                        {aiAssistant.enabled && (
                          <button
                            type="button"
                            className="btn btn-gray near-eol-ai-btn"
                            onClick={() => generateAiNarrative(selectedAsset.asset_id)}
                            disabled={selectedAiLoading}
                          >
                            <i className={`fas ${selectedAiNarrative ? 'fa-sync-alt' : 'fa-robot'}`}></i>{' '}
                            {selectedAiLoading
                              ? 'Generating...'
                              : selectedAiNarrative
                                ? 'Regenerate AI Explanation'
                                : 'Generate AI Explanation'}
                          </button>
                        )}
                        <span className={`near-eol-pill ${selectedAssetUrgency}`}>{urgencyLabel[selectedAssetUrgency]}</span>
                        <button type="button" className="detail-close" onClick={() => setSelectedAssetId(null)}>
                          <i className="fas fa-times"></i>
                        </button>
                      </div>
                    </div>

                    <div className="near-eol-detail-body near-eol-inline-detail-body">
                      <section className="near-eol-detail-hero">
                        <div className="near-eol-detail-hero-top">
                          <div>
                            <span className="near-eol-section-label">Current Condition</span>
                            <h4>Asset Health Overview</h4>
                          </div>
                          <span className={`near-eol-pill ${selectedAssetUrgency}`}>{urgencyLabel[selectedAssetUrgency]}</span>
                        </div>

                        <div className="near-eol-age-summary">
                          <div className="near-eol-age-summary-head">
                            <span className="near-eol-age-summary-title">Useful Life Progress</span>
                            <strong style={{ color: selectedAssetBaseTone.color }}>
                              {Math.round(selectedAssetPercent)}% used · {selectedAssetProgress.remainingYearsText}
                            </strong>
                          </div>
                          <div className="near-eol-progress">
                            <span style={{ width: `${Math.min(selectedAssetPercent, 100)}%`, background: selectedAssetBaseTone.fill }}></span>
                          </div>
                          <p className="near-eol-lifecycle-note">{getLifecycleNote(selectedAssetPercent)}</p>
                        </div>

                        <div className="near-eol-age-summary near-eol-risk-summary">
                          <div className="near-eol-age-summary-head">
                            <span className="near-eol-age-summary-title">Risk-Adjusted Useful Life</span>
                            <strong className="near-eol-risk-summary-value">
                              {selectedAssetRiskAdjustedLife.adjustedUsedPercent}% used · {selectedAssetRiskAdjustedLife.adjustedRemainingYears.toFixed(1)} yrs remaining
                            </strong>
                          </div>
                          <div className="near-eol-progress near-eol-risk-progress">
                            <span style={{ width: `${Math.min(selectedAssetRiskAdjustedLife.adjustedUsedPercent, 100)}%` }}></span>
                          </div>
                          <p className="near-eol-lifecycle-note">
                            {selectedAssetAppliedFactorGroups.length > 0
                              ? `${Math.round(selectedAssetRiskAdjustedLife.adjustmentRate * 100)}% useful life deduction based on current risk level.`
                              : 'No risk-based deduction applied.'}
                          </p>
                        </div>

                        <div className="near-eol-metric-grid">
                          <div className="near-eol-metric-card">
                            <span className="near-eol-metric-label">Standard Useful Life</span>
                            <strong>{hasDisplayValue(selectedAsset.useful_life_years) ? `${selectedAsset.useful_life_years} years` : 'N/A'}</strong>
                            <small>Configured useful life benchmark for this asset.</small>
                          </div>
                          <div className="near-eol-metric-card">
                            <span className="near-eol-metric-label">Applied Risk Factors</span>
                            <strong>{selectedAssetAppliedRiskFactors.length}</strong>
                            <small>
                              {selectedAssetAppliedRiskFactors.length > 0
                                ? selectedAssetAppliedRiskFactors.join('; ')
                                : 'No additional risk factors applied.'}
                            </small>
                          </div>
                          <div className="near-eol-metric-card">
                            <span className="near-eol-metric-label">Risk Life Deduction</span>
                            <strong>{selectedAssetRiskAdjustedLife.deductedYears.toFixed(1)} years</strong>
                            <small>{Math.round(selectedAssetRiskAdjustedLife.adjustmentRate * 100)}% deduction based on the current risk level.</small>
                          </div>
                        </div>

                        <div className="near-eol-detail-lifecycle">
                          <span className="near-eol-section-label">Final Risk Assessment</span>
                          <div className="near-eol-status-flow">
                            <span className={`near-eol-mini-pill ${selectedAssetBaseLevel}`}>{baseLevelLabel[selectedAssetBaseLevel] || 'Normal'}</span>
                            <i className="fas fa-arrow-right"></i>
                            <span className={`near-eol-mini-pill ${selectedAssetUrgency} strong`}>{urgencyLabel[selectedAssetUrgency]}</span>
                          </div>
                          <p className="near-eol-lifecycle-note">{buildEscalationSummary(selectedAsset)}</p>
                        </div>
                      </section>

                      <div className="near-eol-detail-signals">
                        {selectedAssetSignals.map((signal) => (
                          <span className="near-eol-signal-chip" key={`detail-${selectedAsset.asset_id}-${signal}`}>{signal}</span>
                        ))}
                      </div>

                      {selectedAiNarrative ? (
                        <div className="near-eol-ai-narrative-card" ref={narrativeSectionRef}>
                          <span className="near-eol-section-label">AI-Assisted Risk Narrative</span>
                          {selectedAiError && <small className="near-eol-ai-narrative-error">{selectedAiError}</small>}
                          <div className="near-eol-ai-narrative-list">
                            <div className="near-eol-ai-narrative-item">
                              <strong>Escalation</strong>
                              <p>{selectedRiskEscalationText}</p>
                            </div>
                            <div className="near-eol-ai-narrative-item">
                              <strong>Basis</strong>
                              <p>{selectedRiskBasisText}</p>
                            </div>
                            <div className="near-eol-ai-narrative-item">
                              <strong>Recommendation</strong>
                              <p>{selectedRecommendationText}</p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="near-eol-ai-placeholder" ref={narrativeSectionRef}>
                          <span className="near-eol-section-label">Risk Narrative</span>
                          <p>Generate an AI explanation to view the risk escalation, basis, and recommendation for this asset.</p>
                          {selectedAiError && <small className="near-eol-ai-narrative-error">{selectedAiError}</small>}
                        </div>
                      )}

                      <div className="near-eol-detail-grid">
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Condition Band</span>
                          <p>{selectedAsset.condition_band || 'N/A'}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Office</span>
                          <p>{selectedAsset.office_name || 'Unassigned Office'}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Useful Life</span>
                          <p>{hasDisplayValue(selectedAsset.useful_life_years) ? `${selectedAsset.useful_life_years} years` : 'N/A'}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Asset Age</span>
                          <p>{hasDisplayValue(selectedAsset.age_years) ? `${selectedAsset.age_years} years` : 'N/A'}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Maintenance in 12 Months</span>
                          <p>{Number(selectedAsset.maintenance_count_12m || 0)}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Last Count</span>
                          <p>{formatDateSafe(selectedAssetLastCountDate)}</p>
                          {!selectedAsset.last_physical_count_date && selectedAsset.date_added && selectedAsset.count_not_yet_due && (
                            <small>Using the date added until the first {physicalCountFrequency.toLowerCase()} count is due.</small>
                          )}
                          {!selectedAsset.last_physical_count_date && selectedAsset.date_added && !selectedAsset.count_not_yet_due && (
                            <small>Using the date added because this asset has no physical count yet.</small>
                          )}
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Date Added</span>
                          <p>{formatDateSafe(selectedAsset.date_added)}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Last Maintenance</span>
                          <p>{formatDateSafe(selectedAsset.last_maintenance_date)}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Replacement Target Year</span>
                          <p>{selectedAsset.predicted_replacement_year || 'N/A'}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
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
                    {item.property_number || `Asset #${item.asset_id}`} - Base lifecycle warning at {Math.round(item.life_percent || 0)}% useful life progress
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
