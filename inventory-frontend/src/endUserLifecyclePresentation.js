// Calendar dates are compared without time-of-day or timezone offsets.
const calendarDate = value => {
  const raw = String(value || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || raw.startsWith('0000')) return null;
  const date = new Date(`${raw}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === raw ? date : null;
};

export function serviceLifeEstimate(asset, today = new Date()) {
  const acquired = calendarDate(asset.date_acquired);
  const current = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const usefulLifeYears = Number(asset.useful_life_years);
  if (!acquired || acquired > current || asset.age_known === false) {
    return { available: false, message: !asset.date_acquired
      ? 'Unable to estimate — acquisition date needed.'
      : 'Unable to estimate — acquisition date needs validation.' };
  }
  if (!Number.isFinite(usefulLifeYears) || usefulLifeYears <= 0) {
    return { available: false, message: 'Unable to estimate — useful life needs validation.' };
  }
  const ageYears = (current - acquired) / (1000 * 60 * 60 * 24 * 365.25);
  const elapsedPercent = Math.round(ageYears / usefulLifeYears * 100);
  const remainingYears = usefulLifeYears - ageYears;
  return {
    available: true,
    usefulLifeYears,
    elapsedPercent,
    progressPercent: Math.min(100, elapsedPercent),
    summary: remainingYears <= 0
      ? 'Expected service life reached'
      : remainingYears < 0.1 ? 'Less than 0.1 years remaining' : `About ${remainingYears.toFixed(1)} years remaining`,
  };
}

const riskLabels = {
  normal: { label: 'Normal', tone: 'normal' },
  near_eol: { label: 'Warning', tone: 'warning' },
  critical_condition: { label: 'Critical', tone: 'critical' },
  replacement_due: { label: 'Overdue', tone: 'critical' },
};

export function lifecycleAssessment(asset, estimate) {
  let rules = asset.triggered_rules ?? asset.triggered_rules_json;
  if (typeof rules === 'string') {
    try { rules = JSON.parse(rules); } catch { rules = null; }
  }
  const reasons = Array.isArray(rules) ? rules.filter(rule => typeof rule === 'string' && rule.trim()) : [];
  const needsValidation = !estimate.available || asset.assessment_status === 'needs_validation'
    || ![1, 2, 3, 4, 5].includes(Number(asset.current_condition_id))
    || reasons.some(reason => /requires validation/i.test(reason));
  const risk = riskLabels[asset.risk_level];
  const recommendation = typeof asset.recommendation === 'string' ? asset.recommendation.trim() : '';
  return {
    ...(needsValidation ? { label: 'Needs validation', tone: 'warning' }
      : risk || { label: 'Not available', tone: 'unknown' }),
    reasons,
    reasonFallback: needsValidation
      ? 'The acquisition date, useful life, or recorded condition needs validation.'
      : risk?.label === 'Normal' && Array.isArray(rules)
        ? 'No lifecycle or record-review flags in the recorded assessment.'
        : 'Assessment reasons are not available.',
    nextStep: needsValidation
      ? 'Ask the property custodian to validate incomplete asset records before relying on this assessment.'
      : recommendation || 'Contact the property custodian for a lifecycle assessment and next steps.',
  };
}
