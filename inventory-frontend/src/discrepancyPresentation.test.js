import test from 'node:test';
import assert from 'node:assert/strict';
import { discrepancyLocation, discrepancyReview, formatDiscrepancyTime } from './discrepancyPresentation.js';

test('UTC scan timestamps and explicit offsets display the same Philippine time', () => {
  const expected = formatDiscrepancyTime('2026-09-28T10:28:38+08:00');
  assert.equal(formatDiscrepancyTime('2026-09-28 02:28:38'), expected);
  assert.equal(formatDiscrepancyTime('2026-09-28T02:28:38.000Z'), expected);
  assert.equal(formatDiscrepancyTime(new Date('2026-09-28T02:28:38Z')), expected);
  assert.match(expected, /10:28/);
  assert.match(expected, /PHT$/);
  assert.equal(formatDiscrepancyTime(null), 'Not recorded');
  assert.equal(formatDiscrepancyTime('invalid'), 'Not recorded');
});

test('review states handle missing and whitespace reviewer data without inventing a review', () => {
  assert.equal(discrepancyReview({}).label, 'Pending review');
  assert.equal(discrepancyReview({ discrepancy_status: ' pending ' }).pending, true);
  const reviewed = discrepancyReview({ discrepancy_status: 'confirmed', discrepancy_verified_by_name: '  ', discrepancy_remarks: '-' });
  assert.equal(reviewed.pending, false);
  assert.equal(reviewed.label, 'Verified');
  assert.equal(reviewed.reviewer, 'Not recorded');
  assert.equal(reviewed.remarks, 'No review remarks recorded.');
});

test('location presentation distinguishes an office from a room and ignores API fallback as scan evidence', () => {
  const record = { expected_location_name: 'Admin Building - QA Room', asset_office_name: 'Guidance', scanned_location_text: 'Guidance' };
  assert.equal(discrepancyLocation(record).reportedLabel, 'Reported office');
  assert.equal(discrepancyLocation(record).recorded, 'Admin Building - QA Room');
  assert.equal(discrepancyLocation({ ...record, scanned_location_text: 'Room 2' }).reportedLabel, 'Reported location');
  assert.equal(discrepancyLocation({ scanned_location_name: 'Fallback room' }).reported, 'Not recorded');
});
