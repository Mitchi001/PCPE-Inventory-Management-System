import PageTitleCard from './PageTitleCard';
import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useRef } from 'react';
import { LARAVEL_API_URLS, getCachedApi } from './api';
import './LifecycleWorkspace.css';
import LifecycleReviewDialog from './LifecycleReviewDialog';
import LifecycleReviewQueue from './LifecycleReviewQueue';
import LifecycleAssetDialog from './LifecycleAssetDialog';
import LifecycleAssetSummary from './LifecycleAssetSummary';
import { reviewState, lifecycleQueue } from './lifecycleReviewPresentation';

const API_URL = LARAVEL_API_URLS.alerts;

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

  if (lifePercent < Number(asset?.warning_threshold_percent ?? 80)) return 'normal';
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

const getBaseLifecycleLevel = (lifePercent, warning = 80) => {
  const percent = Number(lifePercent || 0);
  if (percent < warning) return 'normal';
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
  if (typeof item?.physical_count_overdue === 'boolean') return item.physical_count_overdue;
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
  if (item?.age_known === false) return { usefulLifeYears, usedPercent: null, ageYears: null, remainingYears: null, remainingYearsText: 'Needs validation' };
  // Use the same assessed percentage as the risk rules, including overdue life.
  if (hasDisplayValue(item?.life_percent) && Number.isFinite(Number(item.life_percent))) {
    const usedPercent = Math.max(0, Number(item.life_percent));
    const ageYears = usefulLifeYears * usedPercent / 100;
    const remainingYears = Math.max(0, usefulLifeYears - ageYears);
    return {
      ageYears, usefulLifeYears, usedPercent, remainingYears,
      remainingYearsText: usedPercent > 100
        ? `${(ageYears - usefulLifeYears).toFixed(1)} yrs past useful life`
        : usedPercent === 100 ? 'Useful life reached' : `${remainingYears.toFixed(1)} yrs remaining`
    };
  }
  const rawDate = String(item?.date_acquired || item?.date_added || '').trim();

  if (rawDate) {
    const acquired = new Date(rawDate);
    if (!Number.isNaN(acquired.getTime())) {
      const today = new Date();
      const ageMs = Math.max(0, today.getTime() - acquired.getTime());
      const ageYears = ageMs / (1000 * 60 * 60 * 24 * 365.25);
      const usedPercent = Math.max(0, Math.round((ageYears / usefulLifeYears) * 100));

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

const getLifecycleNote = (percent, warning = 80) => {
  if (percent === 0) return 'No useful life progress recorded yet.';
  if (percent < warning) return 'Useful life progress is still within the normal range.';
  if (percent < 100) return 'Useful life progress is approaching end-of-life.';
  if (percent === 100) return 'Useful life progress has reached the critical threshold.';
  return 'Useful life progress has exceeded the planned service life.';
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

  const primaryRule = asset?.triggered_rules?.find(rule => /^(Poor condition|Fair condition|Frequent repairs)/.test(rule));
  if (primaryRule) {
    return `Escalated by ${primaryRule.toLowerCase()}.`;
  }

  return 'Escalated by asset health flags beyond useful life progress.';
};

const getRiskReason = (asset) => {
  if (asset.assessment_status === 'needs_validation') return (asset.validation_issues || []).join('; ') || 'Incomplete records require validation';
  if (asset.accountability_review_required) return asset.accountability_alerts.join('; ');
  if (asset.urgency === 'normal') return 'Within normal range';
  const reasons = [...(asset.triggered_rules || [])];
  if (asset.base_level === 'overdue') reasons.unshift('Useful life exceeded');
  else if (asset.base_level === 'critical') reasons.unshift('Useful life reached');
  else if (asset.base_level === 'warning') reasons.unshift('Approaching end of useful life');
  return reasons.join('; ') || 'Asset health flags require review';
};

const Alerts = ({ userType }) => {
  const canManage = userType === 'Property Custodian';
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [assets, setAssets] = useState([]);
  const [ruleConfig, setRuleConfig] = useState({ version: 0, parameters: { warning_threshold_percent: 80, frequent_repair_threshold: 3, repair_window_months: 12 } });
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
  const [reviewAsset, setReviewAsset] = useState(null);
  const [reviews, setReviews] = useState({});
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState('');
  const [reviewToday, setReviewToday] = useState('');
  const narrativeSectionRef = useRef(null);

  const fetchNearEol = async ({ silent = false, autoRun = false, useCache = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const requester = useCache ? getCachedApi : axios.get;
      const res = await requester(API_URL, {
        withCredentials: true,
        params: autoRun ? { auto_run: 1 } : {}
      });
      const nextAssets = Array.isArray(res.data?.risk_assets) ? res.data.risk_assets : [];
      setAssets(nextAssets);
      setLoadError(false);
      setMessage('');
      if (res.data?.lifecycle_rules) setRuleConfig(res.data.lifecycle_rules);
      setAiNarratives(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => nextAssets.some(asset => String(asset.asset_id) === id))));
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
      setLoadError(true);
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

  const fetchReviews = async () => {
    try {
      const response = await axios.get(LARAVEL_API_URLS.lifecycleReviews, { withCredentials: true });
      setReviews(Object.fromEntries((response.data.reviews || []).map(review => [review.asset_id, review])));
      setReviewToday(response.data.today);
      setReviewsError('');
    } catch (err) { setReviewsError(err.response?.data?.message || 'Unable to load lifecycle reviews.'); }
    finally { setReviewsLoading(false); }
  };
  useEffect(() => {
    fetchReviews();
    const timer = setInterval(fetchReviews, 15000);
    return () => clearInterval(timer);
  }, []);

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
          assessment_updated_at: res.data?.assessment_updated_at,
          assessment_rule_version: res.data?.assessment_rule_version,
          narrative_context_version: res.data?.narrative_context_version,
          review_id: res.data?.review_id,
          inspection_status: res.data?.inspection_status,
          guarded_fields: narrative.guarded_fields || [],
          risk_escalation: String(narrative.risk_escalation || '').trim(),
          risk_basis: String(narrative.risk_basis || '').trim(),
          recommendation: String(narrative.recommendation || '').trim(),
          source: String(narrative.source || 'ai'),
          model: String(narrative.model || aiAssistant.model || 'gpt-5-mini'),
          generated_at: String(narrative.generated_at || '')
        }
      }));
      await Promise.all([fetchNearEol({ silent: true }), fetchReviews()]);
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
        const baseLevel = getBaseLifecycleLevel(lifePercent, Number(item.warning_threshold_percent ?? 80));
        const urgency = getUrgency(item);
        const conditionBand = item.recorded_condition || getConditionBand(item?.condition_score);
        const maintenanceCount = Number(item?.repair_count_window ?? item?.maintenance_count_12m ?? 0);
        const missingCountDue = isMissingCountDue(item, physicalCountFrequency);
        const countNotYetDue = isFirstPhysicalCountNotYetDue(item, physicalCountFrequency);
        const backendTriggeredRules = sanitizeTriggeredRules(item?.triggered_rules, missingCountDue);
        const triggeredRules = [...backendTriggeredRules];

        if (triggeredRules.length === 0) {
          if (conditionBand === 'Poor') triggeredRules.push('Poor condition');
          if (conditionBand === 'Fair' && baseLevel !== 'normal') triggeredRules.push('Fair condition on warning+ asset');
          if (maintenanceCount >= Number(item.frequent_repair_threshold ?? 3)) triggeredRules.push(`Frequent repairs (${item.frequent_repair_threshold ?? 3}+ / ${item.repair_window_months ?? 12} months)`);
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
    () => searchScopedAssets.filter((item) => urgencyFilter === 'all'
      || (urgencyFilter === 'validation' ? item.assessment_status === 'needs_validation'
        : item.urgency === urgencyFilter && !(urgencyFilter === 'normal' && item.assessment_status === 'needs_validation')))
      .sort((left, right) => levelRank[right.urgency] - levelRank[left.urgency]
        || (getUsefulLifeProgressMetrics(left).usefulLifeYears - getUsefulLifeProgressMetrics(left).ageYears)
          - (getUsefulLifeProgressMetrics(right).usefulLifeYears - getUsefulLifeProgressMetrics(right).ageYears)
        || String(left.property_number || left.asset_id).localeCompare(String(right.property_number || right.asset_id))),
    [searchScopedAssets, urgencyFilter]
  );

  const assetOverviewCounts = useMemo(
    () =>
      searchScopedAssets.reduce(
        (counts, item) => {
          const urgency = item.assessment_status === 'needs_validation' && item.urgency === 'normal' ? 'validation' : String(item?.urgency || 'normal');
          if (Object.prototype.hasOwnProperty.call(counts, urgency)) {
            counts[urgency] += 1;
          }
          return counts;
        },
        { normal: 0, warning: 0, critical: 0, overdue: 0, validation: 0 }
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
  const selectedAssetPercent = selectedAssetProgress.usedPercent || 0;
  const selectedAssetBaseLevel = getBaseLifecycleLevel(selectedAssetPercent, Number(selectedAsset?.warning_threshold_percent ?? 80));
  const selectedAssetUrgency = selectedAsset?.urgency || 'normal';
  const selectedAssetBaseTone = lifecycleTone[selectedAssetBaseLevel] || lifecycleTone.normal;
  const selectedAssetLastCountDate = selectedAsset?.last_physical_count_date;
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
  const selectedReview = selectedAsset ? reviews[selectedAsset.asset_id] : null;
  const selectedAiOutdated = Boolean(selectedAiNarrative && (
    String(selectedAiNarrative.assessment_updated_at) !== String(selectedAsset.updated_at)
    || Number(selectedAiNarrative.assessment_rule_version ?? 0) !== Number(selectedAsset.lifecycle_rule_version ?? 0)
    || selectedAiNarrative.narrative_context_version !== selectedAsset.narrative_context_version
    || (!reviewsLoading && !reviewsError && (Number(selectedAiNarrative.review_id || 0) !== Number(selectedReview?.review_id || 0)
      || (selectedAiNarrative.inspection_status || null) !== (selectedReview?.inspection_status || null)))
  ));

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

  const clearAssetFilters = () => {
    setAssetSearch('');
    setUrgencyFilter('all');
    setClassificationFilter('all');
    setOfficeFilter('all');
  };
  const openRiskFilter = (urgency) => {
    clearAssetFilters();
    setUrgencyFilter(urgency);
    setActiveTab('assets');
  };
  const openReviewTab = (tab) => {
    clearAssetFilters();
    setActiveTab(tab);
  };
  const hasFilters = Boolean(assetSearch || urgencyFilter !== 'all' || classificationFilter !== 'all' || officeFilter !== 'all');
  const allNormal = normalizedAssets.length > 0 && normalizedAssets.every(item => item.urgency === 'normal' && !item.accountability_review_required && item.assessment_status !== 'needs_validation');
  const followUpAssets = normalizedAssets.filter(item => reviews[item.asset_id]);
  const reviewQueues = { needs: [], awaiting: [], monitoring: [] };
  normalizedAssets.forEach(item => {
    const queue = lifecycleQueue(item, reviews[item.asset_id], reviewToday);
    if (queue) reviewQueues[queue].push(item);
  });
  const dueReviews = followUpAssets.filter(item => ['overdue', 'due_today'].includes(reviewState(reviews[item.asset_id], reviewToday)));

  return (
    <div className="app-container near-eol-page">
      <PageTitleCard className="near-eol-header">
        <div>
          <h1><i className="fas fa-exclamation-triangle" aria-hidden="true"></i> Asset Life Cycle</h1>
          <p>Monitor useful life, understand risk, and prioritize assets for review.</p>
        </div>
        <button type="button" className="lifecycle-help-button" aria-expanded={showLifecycleRules}
          aria-controls="near-eol-rule-logic" onClick={() => setShowLifecycleRules(current => !current)}>
          <i className="fas fa-info-circle" aria-hidden="true"></i> How risk is calculated
        </button>
      </PageTitleCard>

      {message && (
        <div className={`alert-message ${messageType}`} style={{ marginBottom: '12px' }}>
          <span>{message}</span>
        </div>
      )}

      <div className="near-eol-kpi-grid">
        {['warning', 'critical', 'overdue'].map(urgency => (
          <button type="button" key={urgency} className={`near-eol-kpi ${urgency}`}
            disabled={loading} aria-pressed={activeTab === 'assets' && urgencyFilter === urgency}
            onClick={() => openRiskFilter(urgency)}>
            <span>{urgencyLabel[urgency]}</span>
            <strong>{loading ? '—' : stats[urgency]}</strong>
            <small>View {urgency} assets <span aria-hidden="true">→</span></small>
          </button>
        ))}
        <article className="near-eol-kpi value">
          <span>Flagged Acquisition Cost</span>
          <strong title={`PHP ${stats.est_replacement_value.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`}>{loading ? '—' : formatMoney(stats.est_replacement_value)}</strong>
          <small>Warning, critical &amp; overdue assets</small>
        </article>
        <button type="button" className="near-eol-kpi extension" disabled={loading}
          aria-pressed={activeTab === 'needs'} onClick={() => openReviewTab('needs')}>
          <span>Needs review</span>
          <strong>{loading || reviewsLoading || reviewsError ? '—' : reviewQueues.needs.length}</strong>
          <small>Initial decisions &amp; follow-ups →</small>
        </button>
        <button type="button" className="near-eol-kpi replacement" disabled={loading}
          aria-pressed={activeTab === 'awaiting'} onClick={() => openReviewTab('awaiting')}>
          <span>Awaiting inspection</span>
          <strong>{loading || reviewsLoading || reviewsError ? '—' : reviewQueues.awaiting.length}</strong>
          <small>View assigned inspections →</small>
        </button>
      </div>

      <section className="near-eol-panel lifecycle-rules-panel" hidden={!showLifecycleRules}>
        {showLifecycleRules && (
          <div className="near-eol-rule-grid" id="near-eol-rule-logic">
            <article className="near-eol-rule-card">
              <h4>Base Life-Used Status</h4>
              <p>Rule version {ruleConfig.version}: Normal below {ruleConfig.parameters.warning_threshold_percent}% | Warning: {ruleConfig.parameters.warning_threshold_percent} to 99% | Critical: 100% | Overdue: above 100%. Frequent repairs: {ruleConfig.parameters.frequent_repair_threshold}+ in {ruleConfig.parameters.repair_window_months} months.</p>
            </article>
            <article className="near-eol-rule-card">
              <h4>Escalation Rules</h4>
              <p>Recorded condition and frequent completed repairs can increase physical lifecycle risk. Accountability discrepancies and overdue or missing verification require separate action without increasing that rating.</p>
            </article>
            <article className="near-eol-rule-card">
              <h4>Final Risk Levels</h4>
              <p>Normal, Warning, Critical, Overdue (capped at Overdue)</p>
            </article>
          </div>
        )}
      </section>

      {!loading && !loadError && allNormal && (
        <div className="lifecycle-healthy-summary" role="status">
          <i className="fas fa-check-circle" aria-hidden="true"></i>
          All {normalizedAssets.length} assets are currently rated Normal.
        </div>
      )}

      {!reviewsError && dueReviews.length > 0 && <div className="lifecycle-review-due-banner" role="status">
        <span>{dueReviews.length} lifecycle follow-up{dueReviews.length === 1 ? '' : 's'} due. Record the next review to update the follow-up date.</span>
        <button type="button" onClick={() => openReviewTab('needs')}>View reviews due</button>
      </div>}
      {reviewsError && <div className="lifecycle-review-error" role="alert">{reviewsError} <button type="button" onClick={fetchReviews}>Retry reviews</button></div>}

      <section className="near-eol-panel">
        <div className="near-eol-tab-row">
          <div className="near-eol-tabs">
            <button type="button" className={activeTab === 'assets' ? 'active' : ''} onClick={() => setActiveTab('assets')}>
              Assets ({searchScopedAssets.length} total)
            </button>
            <button type="button" className={activeTab === 'needs' ? 'active' : ''} onClick={() => openReviewTab('needs')}>
              Needs review ({reviewsLoading || reviewsError ? '—' : reviewQueues.needs.length})
            </button>
            <button type="button" className={activeTab === 'awaiting' ? 'active' : ''} onClick={() => openReviewTab('awaiting')}>
              Awaiting inspection ({reviewsLoading || reviewsError ? '—' : reviewQueues.awaiting.length})
            </button>
            <button type="button" className={activeTab === 'monitoring' ? 'active' : ''} onClick={() => openReviewTab('monitoring')}>
              Monitoring / Follow-ups ({reviewsLoading || reviewsError ? '—' : reviewQueues.monitoring.length})
            </button>
          </div>
          <div className="near-eol-tab-summary" aria-label="Current asset risk summary">
            <span className="near-eol-mini-pill normal">{assetOverviewCounts.normal} Normal</span>
            {assetOverviewCounts.validation > 0 && <span className="near-eol-mini-pill warning">{assetOverviewCounts.validation} Needs validation</span>}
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
              <div className="enduser-assets-workspace near-eol-assets-workspace">
                <div className="enduser-assets-list-panel near-eol-assets-list-panel">
                  <div className="near-eol-filter-row near-eol-filter-row-panel">
                    <input
                      type="search"
                      aria-label="Search assets"
                      placeholder="Search name or property number..."
                      value={assetSearch}
                      onChange={(e) => setAssetSearch(e.target.value)}
                    />
                    <select aria-label="Filter by risk" value={urgencyFilter} onChange={(e) => setUrgencyFilter(e.target.value)}>
                      <option value="all">All Risk Levels</option>
                      <option value="normal">Normal</option>
                      <option value="validation">Needs validation</option>
                      <option value="warning">Warning</option>
                      <option value="critical">Critical</option>
                      <option value="overdue">Overdue</option>
                    </select>
                    <select aria-label="Filter by classification" value={classificationFilter} onChange={(e) => setClassificationFilter(e.target.value)}>
                      <option value="all">All Classifications</option>
                      {classifications.map((classification) => (
                        <option key={classification.value} value={classification.value}>{classification.label}</option>
                      ))}
                    </select>
                    <select aria-label="Filter by office" value={officeFilter} onChange={(e) => setOfficeFilter(e.target.value)}>
                      <option value="all">All Offices</option>
                      {offices.map((office) => (
                        <option key={office.value} value={office.value}>{office.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="lifecycle-results-toolbar">
                    <span role="status">Showing {filteredAssets.length} of {normalizedAssets.length} assets</span>
                    <span>Highest risk first · Nearest end of useful life next</span>
                    {hasFilters && <button type="button" onClick={clearAssetFilters}>Clear filters</button>}
                  </div>
                  <div className="lifecycle-table-scroll" role="region" aria-label="Asset lifecycle table" tabIndex={0}>
                    <table className="lifecycle-table">
                      <caption className="lifecycle-sr-only">Asset risk, useful life progress, and estimated remaining life. Ordered by highest risk, then nearest end of useful life.</caption>
                      <thead><tr>
                        <th scope="col">Asset / Property No.</th>
                        <th scope="col">Office</th>
                        <th scope="col">Risk / Reason</th>
                        <th scope="col">Life Used</th>
                        <th scope="col">Remaining Life <small>Estimated</small></th>
                        <th scope="col">Action</th>
                      </tr></thead>
                      <tbody>
                    {filteredAssets.length > 0 ? (
                      filteredAssets.map((item) => {
                        const progressMetrics = getUsefulLifeProgressMetrics(item);
                        const percent = progressMetrics.usedPercent;
                        const urgency = item.urgency;
                        const baseLevel = item.base_level || 'normal';
                        const isSelected = Number(selectedAssetId) === Number(item.asset_id);

                        return (
                          <tr key={item.asset_id} className={isSelected ? 'selected' : ''}>
                            <td>
                              <strong>{item.asset_name || 'Unnamed Asset'}</strong>
                              <small>{item.property_number || `Asset #${item.asset_id}`}</small>
                              <small>{item.classification_name || item.category_name || 'Unclassified'}</small>
                            </td>
                            <td>{item.office_name || 'Unassigned Office'}</td>
                            <td>
                              <span className={`near-eol-pill ${urgency}`}>{item.assessment_status === 'needs_validation' && urgency === 'normal' ? 'Needs validation' : urgencyLabel[urgency]}</span>
                              <small className="lifecycle-risk-reason">{getRiskReason(item)}</small>
                            </td>
                            <td>
                              <span className="lifecycle-percent">{percent === null ? 'Unknown' : `${Math.round(percent)}%`}</span>
                              {percent !== null && <div className="lifecycle-progress" role="progressbar" aria-label={`${item.asset_name || 'Asset'} useful life used`}
                                aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, percent)} aria-valuetext={`${Math.round(percent)}% of useful life used`}>
                                <span style={{ width: `${Math.min(100, percent)}%`, background: lifecycleTone[baseLevel].fill }} />
                              </div>}
                            </td>
                            <td>{progressMetrics.remainingYearsText}<small>{progressMetrics.usefulLifeYears}-year useful life</small></td>
                            <td><button type="button" className="lifecycle-review-button" id={`lifecycle-review-${item.asset_id}`}
                              aria-label={`View details for ${item.asset_name || 'asset'} ${item.property_number || item.asset_id}`}
                              aria-expanded={isSelected} aria-controls={isSelected ? 'lifecycle-asset-detail' : undefined}
                              aria-haspopup="dialog"
                              onClick={() => setSelectedAssetId(isSelected ? null : item.asset_id)}>View details</button>
                              {canManage && (item.urgency !== 'normal' || item.accountability_review_required || item.assessment_status === 'needs_validation' || reviews[item.asset_id]) && <button type="button" className="lifecycle-review-button" onClick={() => setReviewAsset(item)}>{reviews[item.asset_id] ? 'View review' : 'Record review'}</button>}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr><td colSpan={6} className="lifecycle-empty">
                        {loadError ? 'Asset data is unavailable. Please refresh to try again.' : normalizedAssets.length === 0 ? 'No assets available for lifecycle assessment.' : 'No assets match your current filters.'}
                        {hasFilters && <button type="button" onClick={clearAssetFilters}>Clear filters</button>}
                      </td></tr>
                    )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {selectedAsset && (
                  <LifecycleAssetDialog onClose={() => setSelectedAssetId(null)} returnFocusId={`lifecycle-review-${selectedAssetId}`}>
                    <div className="detail-head near-eol-inline-detail-head">
                      <div>
                        <h2 id="lifecycle-asset-title">{selectedAsset.asset_name || 'Unnamed Asset'}</h2>
                        <p id="lifecycle-asset-subtitle">
                          {selectedAsset.property_number || `Asset #${selectedAsset.asset_id}`} • {selectedAsset.classification_name || selectedAsset.category_name || 'Unclassified'}
                        </p>
                      </div>
                      <div className="detail-head-actions">
                        <span className={`near-eol-pill ${selectedAssetUrgency}`}>Lifecycle rating: {selectedAsset.assessment_status === 'needs_validation' && selectedAssetUrgency === 'normal' ? 'Needs validation' : urgencyLabel[selectedAssetUrgency]}</span>
                        <button type="button" className="lifecycle-detail-close" aria-label="Close asset details" autoFocus onClick={() => setSelectedAssetId(null)}>
                          Close
                        </button>
                      </div>
                    </div>

                    <div className="near-eol-detail-body near-eol-inline-detail-body" tabIndex={0} role="region" aria-label="Lifecycle detail content">
                      <LifecycleAssetSummary asset={selectedAsset} review={selectedReview} today={reviewToday} reviewsLoading={reviewsLoading} reviewsError={reviewsError} onReview={canManage ? () => { setSelectedAssetId(null); setReviewAsset(selectedAsset); } : undefined} supportingDetails={(
                      <div className="lifecycle-detail-columns">
                      <div className="lifecycle-detail-facts">
                      <section className="near-eol-detail-hero">
                        {selectedAsset.assessment_status === 'needs_validation' && <div className="lifecycle-ai-outdated" role="status"><strong>Needs validation</strong><p>{selectedAsset.validation_issues.join('; ')}. Risk is provisional until these records are verified.</p></div>}
                        <div className="near-eol-detail-hero-top">
                          <div>
                            <h3>Useful-life progress</h3>
                          </div>
                        </div>

                        <div className="near-eol-age-summary">
                          <div className="near-eol-age-summary-head">
                            <span className="near-eol-age-summary-title">Useful Life Progress</span>
                            <strong style={{ color: selectedAssetBaseTone.color }}>
                              {selectedAsset.age_known === false ? 'Unknown age - needs validation' : `${Math.round(selectedAssetPercent)}% used - ${selectedAssetProgress.remainingYearsText}`}
                            </strong>
                          </div>
                          {selectedAsset.age_known !== false && <div className="near-eol-progress">
                            <span style={{ width: `${Math.min(selectedAssetPercent, 100)}%`, background: selectedAssetBaseTone.fill }}></span>
                          </div>}
                          <p className="near-eol-lifecycle-note">{selectedAsset.age_known === false ? 'Validate the acquisition date before calculating age or remaining benchmark life.' : getLifecycleNote(selectedAssetPercent, Number(selectedAsset?.warning_threshold_percent ?? 80))}</p>
                        </div>

                        <p className="near-eol-lifecycle-note">Exceeding the service-life benchmark prompts review; it does not automatically mean the asset is unserviceable.</p>

                        <details className="near-eol-detail-lifecycle lifecycle-evidence-details">
                          <summary>View assessment evidence</summary>
                          {selectedAsset.rule_evidence?.length > 0 && <dl className="lifecycle-rule-evidence">{selectedAsset.rule_evidence.map((rule, index) => <div key={index}><dt>{rule.category}: {rule.rule}</dt><dd>{rule.detail}</dd></div>)}</dl>}
                          <p className="near-eol-lifecycle-note">{selectedAssetAppliedRiskFactors.length ? selectedAssetAppliedRiskFactors.join('; ') : 'No additional risk factors recorded.'}</p>
                          <p className="near-eol-lifecycle-note">Base lifecycle: {selectedAsset.age_known === false ? 'Unknown' : baseLevelLabel[selectedAssetBaseLevel] || 'Normal'}. {selectedAsset.assessment_status === 'needs_validation' ? 'Provisional risk' : 'Final risk'}: {urgencyLabel[selectedAssetUrgency]}.</p>
                          <p className="near-eol-lifecycle-note">{selectedAsset.assessment_status === 'needs_validation' ? 'Validate the flagged records before relying on this rating.' : buildEscalationSummary(selectedAsset)}</p>
                        </details>
                      </section>

                      <details className="lifecycle-additional-info"><summary>Additional asset information</summary>
                      <div className="near-eol-detail-grid">
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Office</span>
                          <p>{selectedAsset.office_name || 'Unassigned Office'}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Lifecycle rule version</span>
                          <p>{selectedAsset.lifecycle_rule_version ?? 0}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Asset Age</span>
                          <p>{hasDisplayValue(selectedAsset.age_years) ? `${selectedAsset.age_years} years` : 'N/A'}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Completed Repairs in {selectedAsset.repair_window_months ?? 12} Months</span>
                          <p>{Number(selectedAsset.repair_count_window ?? selectedAsset.maintenance_count_12m ?? 0)}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Last Count</span>
                          <p>{selectedAssetLastCountDate ? formatDateSafe(selectedAssetLastCountDate) : 'No physical count recorded'}</p>
                          {!selectedAsset.last_physical_count_date && selectedAsset.date_added && (
                            <small>{selectedAsset.ui_missing_in_physical_count
                              ? 'Verification is overdue based on the date added; that date is not a completed count.'
                              : `The date added is used only to schedule the first ${physicalCountFrequency.toLowerCase()} count.`}</small>
                          )}
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Date acquired</span>
                          <p>{formatDateSafe(selectedAsset.date_added)}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Last Maintenance</span>
                          <p>{formatDateSafe(selectedAsset.last_maintenance_date)}</p>
                        </div>
                        <div className="near-eol-detail-block">
                          <span className="near-eol-detail-label">Useful-life benchmark year</span>
                          <p>{selectedAsset.predicted_replacement_year || 'N/A'}</p>
                        </div>
                      </div></details>
                      </div>


                      </div>
                      )}>
                      <section className="lifecycle-ai-section" ref={narrativeSectionRef} aria-label="AI explanation">
                        <h4>Optional AI explanation</h4>
                        {canManage && (
                          <button
                            type="button"
                            className="btn btn-gray near-eol-ai-btn"
                            onClick={() => generateAiNarrative(selectedAsset.asset_id)}
                            disabled={selectedAiLoading || !aiAssistant.enabled}
                            title={!aiAssistant.enabled ? 'AI explanations are not configured yet.' : undefined}
                          >
                            <i className={`fas ${selectedAiNarrative ? 'fa-sync-alt' : 'fa-robot'}`}></i>{' '}
                            {selectedAiLoading
                              ? 'Generating...'
                              : selectedAiNarrative
                                ? 'Regenerate action explanation'
                                : 'Explain these actions with AI'}
                          </button>
                        )}
                      {selectedAiNarrative ? (
                        <div className="near-eol-ai-narrative-card">
                          <span className="near-eol-section-label">Explanation of these actions</span>
                          {selectedAiNarrative.guarded_fields?.length > 0 && <details className="lifecycle-explanation-check"><summary>Explanation checked against recorded evidence</summary><p>Unsupported statements were replaced with recorded evidence in: {selectedAiNarrative.guarded_fields.map(field => ({ risk_escalation: 'Current assessment', risk_basis: 'Action explanation', recommendation: 'Next action' }[field] || field)).join(', ')}.</p></details>}
                          <p className="near-eol-lifecycle-note">Generated: {selectedAiNarrative.generated_at ? new Date(selectedAiNarrative.generated_at).toLocaleString() : 'Time unavailable'}. Based on records available at generation.</p>
                          <p className="near-eol-lifecycle-note">The rule-based checklist above determines the required actions. AI explains the recorded evidence.</p>
                          {selectedAiOutdated && <p className="lifecycle-ai-outdated" role="status">Outdated explanation: supporting records have changed. Regenerate to use the latest evidence.</p>}
                          {selectedAiError && <small className="near-eol-ai-narrative-error">{selectedAiError}</small>}
                          <p className="lifecycle-action-explanation-text">{selectedRiskBasisText}</p>
                          <details className="lifecycle-explanation-context"><summary>View assessment and follow-up context</summary>
                            <div className="near-eol-ai-narrative-item"><strong>Current assessment</strong><p>{selectedRiskEscalationText}</p></div>
                            <div className="near-eol-ai-narrative-item"><strong>Next action</strong><p>{selectedRecommendationText}</p></div>
                          </details>
                        </div>
                      ) : (
                        <div className="near-eol-ai-placeholder">

                          <p>{!aiAssistant.enabled
                            ? 'AI explanations are not configured yet.'
                            : canManage
                              ? 'The checklist is ready to use. Generate an optional explanation of why these actions are needed.'
                              : 'A Property Custodian can explain these actions with AI.'}</p>
                          {selectedAiError && <small className="near-eol-ai-narrative-error">{selectedAiError}</small>}
                        </div>
                      )}

                      </section>
                      </LifecycleAssetSummary>

                    </div>
                  </LifecycleAssetDialog>
                )}
              </div>
            )}
          </>
        )}

        {['needs', 'awaiting', 'monitoring'].includes(activeTab) && !loading && (
          <LifecycleReviewQueue key={activeTab}
            assets={reviewQueues[activeTab]}
            reviews={reviews} today={reviewToday} onReview={setReviewAsset}
            loading={reviewsLoading} error={reviewsError} onRetry={fetchReviews} />
        )}

      </section>
      {reviewAsset && <LifecycleReviewDialog key={reviewAsset.asset_id} asset={reviewAsset} onClose={() => setReviewAsset(null)}
        onSaved={review => {
          setReviews(previous => ({ ...previous, [review.asset_id]: review }));
          fetchReviews();
        }} />}
    </div>
  );
};

export default Alerts;
