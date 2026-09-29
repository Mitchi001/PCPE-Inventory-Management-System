import { discrepancyReviewState } from './discrepancyReviewState.js';

const text = value => String(value ?? '').trim();
export const discrepancyValue = (value, fallback = 'Not recorded') => {
  const result = text(value);
  return result && result !== '-' ? result : fallback;
};

// Inventory count timestamps are written by Laravel in UTC without an offset.
// Explicit offsets and Date objects already represent an instant; preserve them.
export function formatDiscrepancyTime(value) {
  if (!value) return 'Not recorded';
  let source = value;
  if (typeof value === 'string') {
    source = value.trim();
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(source)) {
      source = `${source.replace(' ', 'T')}Z`;
    }
  }
  const date = new Date(source);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return `${new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(date)} PHT`;
}

export function discrepancyReview(record = {}) {
  const state = discrepancyReviewState(record);
  const pending = state.status === 'pending';
  return {
    pending,
    label: pending ? 'Pending review' : state.label,
    tone: state.tone,
    reviewer: discrepancyValue(record.discrepancy_verified_by_name),
    remarks: discrepancyValue(record.discrepancy_remarks, 'No review remarks recorded.'),
  };
}

export function discrepancyLocation(record = {}) {
  // scanned_location_name falls back to the asset's recorded location in the API.
  // Only scanned_location_text is evidence of a location actually reported.
  const reported = discrepancyValue(record.scanned_location_text);
  const office = discrepancyValue(record.asset_office_name);
  return {
    recorded: discrepancyValue(record.expected_location_name),
    office,
    reported,
    reportedLabel: reported !== 'Not recorded' && office !== 'Not recorded' && reported.toLowerCase() === office.toLowerCase()
      ? 'Reported office' : 'Reported location',
  };
}
