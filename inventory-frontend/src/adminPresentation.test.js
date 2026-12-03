import test from 'node:test';
import assert from 'node:assert/strict';
import { accountCounts, matchesAccount, permissionSignature, groupPermissions, auditSummary, auditValue, formatAuditTime, REFERENCE_GROUPS } from './adminPresentation.js';
import { STAFF_NAV_ITEMS } from './access.js';

const users = [
  { first_name: 'Carla', last_name: 'Inventory', username: 'clerk', user_type_id: 4, status_id: 16, password_status: { state: 'temporary' } },
  { first_name: 'Ana', last_name: 'Inspector', username: 'inspector', user_type_id: 7, status_id: 16, password_status: { state: 'user_set' } },
  { first_name: 'Old', last_name: 'Account', username: 'old', user_type_id: 4, status_id: 17 },
];
test('account counts keep unknown password history separate from temporary credentials', () => {
  assert.deepEqual(accountCounts(users), { active: 2, inactive: 1, temporary: 1 });
  assert.deepEqual(accountCounts([]), { active: 0, inactive: 0, temporary: 0 });
});
test('account search, role, status and password filters compose', () => {
  assert.equal(users.filter(user => matchesAccount(user, { search: ' CARLA ', role: '4', status: '16', password: 'temporary' })).length, 1);
  assert.equal(matchesAccount(users[0], { role: '7' }), false);
  assert.equal(matchesAccount(users[2], { password: 'temporary' }), false);
  assert.equal(matchesAccount(users[2], { password: 'unknown' }), true);
});
test('permission grouping preserves every role page and draft identity ignores order and duplicates', () => {
  const groups = groupPermissions(STAFF_NAV_ITEMS['Clerk Inventory']);
  assert.ok(groups.find(group => group.label === 'Inventory').pages.some(item => item.page === 'discrepancyPreview'));
  const pages = groups.flatMap(group => group.pages.map(item => item.page));
  assert.equal(pages.length, new Set(pages).size);
  assert.equal(permissionSignature(['reports', 'assets', 'reports']), permissionSignature(['assets', 'reports']));
  assert.notEqual(permissionSignature(['assets']), permissionSignature([]));
});
test('audit changes use API role names and clearly label unknown historical IDs', () => {
  const record = { details: JSON.stringify({ access_changes: { user_type_id: { before: 4, after: 7 }, status_id: { before: 16, after: 17 } } }) };
  assert.equal(auditSummary(record, { 4: 'Clerk Inventory', 7: 'Inspector' }), 'Role changed: Clerk Inventory → Inspector · Account status changed: Active → Inactive');
  assert.equal(auditValue('user_type_id', 91, {}), 'Unknown role (ID 91)');
  assert.equal(auditSummary({ details: 'Legacy text' }), '');
});
test('audit timestamps use Philippine time regardless of the host and retain explicit offsets', () => {
  assert.equal(formatAuditTime('2026-11-30 16:01:59'), 'Dec 1, 2026, 12:01 AM PHT');
  assert.equal(formatAuditTime('2026-12-01T00:01:59+08:00'), formatAuditTime('2026-11-30 16:01:59'));
  assert.equal(formatAuditTime('bad'), 'Not recorded');
});
test('reference groups retain all eight categories exactly once', () => {
  const categories = REFERENCE_GROUPS.flatMap(group => group.types);
  assert.equal(categories.length, 8);
  assert.equal(new Set(categories).size, 8);
});
