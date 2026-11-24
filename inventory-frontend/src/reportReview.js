import { recordedNumber } from './sharedReportPresentation.js';

export function automaticOfficerSuggestion(group) {
  const suggestion = group?.accountable_officer_suggestion;
  const id = Number(suggestion?.user_id);
  if (suggestion?.state !== 'single' || !Number.isSafeInteger(id) || id <= 0 || typeof suggestion.name !== 'string') return '';
  return suggestion.name.trim();
}

export function custodianReviewIssues(report) {
  const issues = {};
  if (!report?.fields?.accountable_officer?.trim()) issues.officer = 'Confirm the officer responsible for these assets.';
  if ((report?.fields?.accountable_officer || '').length > 255) issues.officer = 'Use no more than 255 characters for the accountable officer.';
  const keys = report?.form_type === 'semi' ? ['impairment'] : ['depreciation', 'impairment'];
  for (const row of report?.rows || []) {
    const amounts = keys.map(key => row[key]);
    if (amounts.some(value => value != null && String(value).trim() !== '' && (recordedNumber(value) === null || Number(value) < 0))) {
      issues.amounts = 'Enter non-negative financial amounts, or leave unknown amounts blank.';
      break;
    }
    const cost = recordedNumber(row.asset_value);
    const cents = value => Math.round((value + Number.EPSILON) * 100);
    const deductions = amounts.reduce((sum, value) => sum + cents(recordedNumber(value) ?? 0), 0);
    if (cost !== null && deductions > cents(cost)) {
      issues.amounts = 'Depreciation and impairment together cannot exceed acquisition cost.';
      break;
    }
  }
  return issues;
}

export function reportReviewPayload(report) {
  const fields = report?.fields || {};
  const header = { accountable_officer: fields.accountable_officer?.trim() || '' };
  for (const key of ['entity', 'designation']) {
    if (fields[key]?.trim()) header[key] = fields[key].trim();
  }
  const value = amount => amount == null || String(amount).trim() === '' ? null : Number(amount);
  return {
    review_header: header,
    review_items: (report?.rows || []).map(row => ({
      asset_id: row.asset_id,
      depreciation: report?.form_type === 'semi' ? null : value(row.depreciation),
      impairment: value(row.impairment),
    })),
  };
}

export function financialBasisChanged(previous, latest) {
  return ['asset_value', 'date_acquired'].some(key => Object.hasOwn(previous, key) && Object.hasOwn(latest, key) && previous[key] != latest[key]);
}

export function preserveReviewedAmounts(previous, latest) {
  const changed = previous && financialBasisChanged(previous, latest);
  return { ...latest, depreciation: changed ? null : previous?.depreciation ?? null, impairment: changed ? null : previous?.impairment ?? null };
}
