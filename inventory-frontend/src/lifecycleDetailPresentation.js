export const benchmarkLabel = asset => {
  if (asset.age_known === false || asset.life_percent == null) return 'Age needs validation';
  const percent = Number(asset.life_percent);
  if (percent > 100) return 'Benchmark exceeded';
  if (percent === 100) return 'Benchmark reached';
  if (percent >= Number(asset.warning_threshold_percent ?? 80)) return 'Approaching benchmark';
  return 'Within useful-life benchmark';
};

export const verificationLabel = asset => asset.confirmed_missing ? 'Committee recorded Not Found'
  : asset.physical_count_overdue ? 'Verification overdue'
    : asset.verification_status === 'unknown' ? 'Schedule needs validation'
      : asset.verification_due_date ? 'Within verification schedule' : 'No schedule available';

export const verificationBasis = asset => {
  if (asset.verification_baseline_source === 'acquisition_date') return 'Schedule calculated from acquisition date; no completed physical count recorded in the assessment.';
  if (asset.verification_baseline_source === 'asset_verification_date') return 'Schedule calculated from the asset’s recorded last-verification date.';
  if (asset.verification_baseline_source === 'physical_count') return 'Schedule calculated from the latest physical-count record.';
  return 'A technical inspection does not complete committee physical verification.';
};

export const reviewAction = (review, today) => {
  if (!review) return { title: 'Record a lifecycle review', detail: 'Review the evidence and record a decision with a next-review date.' };
  const due = review.next_review_date && review.next_review_date <= today;
  const completed = review.outcome === 'refer_inspection' && review.inspection_status === 'Completed';
  return {
    title: completed ? 'Record the decision after inspection' : due ? 'Complete the lifecycle follow-up' : 'Keep the scheduled lifecycle follow-up',
    detail: `${review.next_review_date ? `Follow-up ${due ? 'due' : 'scheduled'} on ${review.next_review_date}. ` : ''}${completed ? 'The linked inspection is complete.' : 'The recorded decision does not clear outstanding verification or accountability findings.'}`,
  };
};
