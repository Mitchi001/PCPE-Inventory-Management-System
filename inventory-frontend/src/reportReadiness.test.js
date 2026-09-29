import test from 'node:test';
import assert from 'node:assert/strict';
import { pendingPhysicalRows, physicalReportReadiness } from './reportReadiness.js';

test('loading and failed requests never announce a previously ready report', () => {
  const ready = { session_id: 1, can_finalize: true, unresolved_count: 0 };
  assert.equal(physicalReportReadiness(ready, true, '').tone, 'loading');
  assert.equal(physicalReportReadiness(ready, false, 'Failed').tone, 'error');
  assert.equal(physicalReportReadiness(ready, false, '').tone, 'ready');
});
test('readiness distinguishes missing sessions, pending verification and reopened counts', () => {
  assert.match(physicalReportReadiness(null, false, '').title, /annual inventory unavailable/);
  assert.match(physicalReportReadiness({ session_id: 1, unresolved_count: 74 }, false, '').title, /74 assets/);
  const reopened = physicalReportReadiness({ session_id: 1, unresolved_count: 0, can_finalize: false }, false, '');
  assert.equal(reopened.tone, 'pending');
  assert.match(reopened.detail, /reopened/);
});
test('pending review includes unresolved and recheck rows, not verified missing assets', () => {
  const rows = ['found', 'not_found', 'recheck', 'pending', undefined].map((status, asset_id) => ({ asset_id, physical_verification_status: status }));
  assert.deepEqual(pendingPhysicalRows(rows).map(row => row.asset_id), [2, 3, 4]);
  assert.equal(rows.length, 5);
});
