export const reviewOutcomes = {
  continue_monitoring: 'Continue monitoring',
  refer_inspection: 'Refer for inspection',
  recommend_replacement: 'Recommend replacement assessment',
};

export const reviewState = (review, today) => !review ? 'pending'
  : review.next_review_date < today ? 'overdue'
    : review.next_review_date === today ? 'due_today' : 'scheduled';

export const reviewStateLabels = {
  pending: 'Review pending', overdue: 'Follow-up overdue', due_today: 'Follow-up due today', scheduled: 'Follow-up scheduled',
};

export const lifecycleQueue = (asset, review, today) => {
  if (asset.assessment_status === 'needs_validation' || asset.accountability_review_required) return 'needs';
  if (!review) return asset.urgency === 'normal' ? null : 'needs';
  if (['overdue', 'due_today'].includes(reviewState(review, today))) return 'needs';
  if (review.outcome === 'refer_inspection' && ['Pending', 'Assigned', 'In Progress', 'Returned for Clarification'].includes(review.inspection_status)) return 'awaiting';
  if (review.outcome !== 'continue_monitoring') return 'needs';
  const ranks = { normal: 0, warning: 1, critical: 2, overdue: 3, near_eol: 1, critical_condition: 2, replacement_due: 3 };
  if (ranks[asset.urgency] > ranks[review.risk_level] || ['overdue', 'due_today'].includes(reviewState(review, today))) return 'needs';
  return 'monitoring';
};

export const reviewNextAction = (asset, review, today) => {
  if (asset.assessment_status === 'needs_validation') return 'Validate incomplete asset records';
  if (asset.accountability_review_required) return 'Resolve accountability / verification findings';
  if (!review) return 'Record initial review';
  if (['overdue', 'due_today'].includes(reviewState(review, today))) return reviewStateLabels[reviewState(review, today)];
  if (review.inspection_status === 'Completed' && review.outcome === 'refer_inspection') return 'Inspection completed — record decision';
  if (lifecycleQueue(asset, review, today) === 'awaiting') return review.inspection_status === 'Returned for Clarification' ? 'Inspector clarification pending' : 'Awaiting inspection';
  if (review.outcome === 'refer_inspection') return 'Review inspection referral';
  if (['overdue', 'due_today'].includes(reviewState(review, today))) return reviewStateLabels[reviewState(review, today)];
  if (review.outcome === 'recommend_replacement') return 'Replacement assessment recommended';
  return lifecycleQueue(asset, review, today) === 'needs' ? 'Risk increased — review needed' : 'Follow-up scheduled';
};

export const reviewRiskLabel = {
  normal: 'Normal', near_eol: 'Warning', critical_condition: 'Critical', replacement_due: 'Overdue',
};

// getRandomValues also works on LAN HTTP deployments where randomUUID is unavailable.
export const reviewSubmissionKey = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};
