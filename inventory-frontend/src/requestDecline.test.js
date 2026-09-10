import test from 'node:test';
import assert from 'node:assert/strict';
import { getDeclineDetails, visibleRequestRemarks } from './requestDecline.js';

test('reads multiline decline reasons without losing request history', () => {
  const details = { reason: 'Add the serial number.\nInclude the accessories.', by: 'User #7', at: '2026-09-09T10:00:00+08:00' };
  const remarks = `Transfer To: Example (#2)\nResubmission of request REQ-12\n[Decline] ${JSON.stringify(details)}`;
  assert.deepEqual(getDeclineDetails(remarks), details);
  assert.equal(visibleRequestRemarks(remarks), 'Transfer To: Example (#2)\nResubmission of request REQ-12');
});

test('older or malformed records have no fabricated decline details', () => {
  for (const remarks of [null, '', 'Original requester description', '[Decline] invalid', '[Decline] null']) {
    assert.equal(getDeclineDetails(remarks), null);
  }
});

test('uses the latest recorded decline', () => {
  assert.equal(getDeclineDetails('[Decline] {"reason":"First"}\n[Decline] {"reason":"Latest"}').reason, 'Latest');
});
