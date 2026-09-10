import { discrepancyReviewState } from './discrepancyReviewState.js';

export const buildInventoryReviewRows = records => records.flatMap(record => {
  const missing = record.asset_id === null;
  const duplicate = Number(record.is_duplicate) === 1;
  const location = Number(record.is_location_match) === 0;
  const condition = !missing && Number(record.is_condition_match) === 0;
  const hasOther = missing || duplicate || location;
  const rows = [];
  const add = (kind, type, expected, observed, status, remarks, reviewer) => rows.push({
    ...record, key: `${record.inventory_count_id}:${kind}`, issue_type: kind, type, expected, observed,
    review: discrepancyReviewState({ discrepancy_status: status }), review_remarks: remarks, reviewer
  });
  if (hasOther) {
    const type = missing ? 'Missing / Unregistered' : [duplicate ? 'Duplicate Scan' : '', location ? 'Location Mismatch' : ''].filter(Boolean).join(' / ');
    add('discrepancy', type,
      missing ? 'Registered asset' : [duplicate ? 'Single scan record' : '', location ? record.expected_location_name || '-' : ''].filter(Boolean).join(' / '),
      missing ? record.qr_code_string : [duplicate ? 'Repeated scan' : '', location ? record.scanned_location_name || '-' : ''].filter(Boolean).join(' / '),
      record.discrepancy_status, record.discrepancy_remarks, record.discrepancy_verified_by_name);
  }
  if (condition) {
    const conditionStatus = String(record.condition_verification_status || 'pending').trim().toLowerCase();
    const legacy = !hasOther && conditionStatus === 'pending' && !discrepancyReviewState(record).needsReview;
    add('condition', 'Condition Mismatch', record.recorded_condition_label, record.observed_condition_label,
      legacy ? record.discrepancy_status : conditionStatus,
      legacy ? record.discrepancy_remarks : record.condition_verification_remarks,
      legacy ? record.discrepancy_verified_by_name : record.condition_verified_by_name);
  }
  // Final disposal ends active review work, but preserve actual past decisions.
  // The original scan/finding remains stored as inventory history.
  const disposed = Number(record.asset_status_id) === 7
    || String(record.disposal_verification_status || '').trim().toLowerCase() === 'disposed';
  return disposed ? rows.filter(row => !row.review.needsReview) : rows;
});
