import test from 'node:test';
import assert from 'node:assert/strict';
import { accountPasswordStatus } from './accountPasswordStatus.js';

test('password state labels distinguish administrator issuance from the user setting a password', () => {
  assert.equal(accountPasswordStatus({ state: 'temporary', changed_at: null }).label, 'Temporary password — awaiting user change');
  assert.equal(accountPasswordStatus({ state: 'user_set', changed_at: null }).label, 'Password changed by user');
});

test('missing or unrecognized historical metadata stays unknown instead of implying a user changed it', () => {
  for (const value of [null, undefined, {}, { state: 'legacy' }, { state: 'unknown', changed_at: '2026-10-09T10:00:00+08:00' }]) {
    assert.deepEqual(accountPasswordStatus(value), { state: 'unknown', label: 'Password status unknown', changedAt: null, changedAtLabel: null });
  }
});

test('password event times are displayed in campus time independently of the host timezone', () => {
  const status = accountPasswordStatus({ state: 'user_set', changed_at: '2026-10-09T01:30:00Z' });
  assert.equal(status.changedAt, '2026-10-09T01:30:00.000Z');
  assert.match(status.changedAtLabel, /Password changed:.*Oct.*9.*2026.*9:30.*AM.*SGT/);
});

test('older offset-free SQL timestamps are interpreted in the application UTC timezone', () => {
  const status = accountPasswordStatus({ state: 'temporary', changed_at: '2026-10-09 01:30:00' });
  assert.equal(status.changedAt, '2026-10-09T01:30:00.000Z');
  assert.match(status.changedAtLabel, /Temporary password issued:.*9:30.*AM/);
});

test('invalid timestamps do not hide the known password state or render an invalid date', () => {
  for (const changedAt of ['', 'invalid', 123, null]) {
    const status = accountPasswordStatus({ state: 'temporary', changed_at: changedAt });
    assert.equal(status.state, 'temporary');
    assert.equal(status.changedAt, null);
    assert.equal(status.changedAtLabel, null);
  }
});
