import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessStaffPage, getStaffNavItems } from './access.js';

test('custodian has no standalone inspection page but retains return review', () => {
  assert.equal(canAccessStaffPage('Property Custodian', 'inspections'), false);
  assert.equal(getStaffNavItems('Property Custodian').some(item => item.page === 'inspections'), false);
  assert.equal(canAccessStaffPage('Property Custodian', 'maintenanceRequests'), true);
});
test('inspector retains assigned inspections and inspection history', () => {
  assert.equal(canAccessStaffPage('Inspector', 'inspectorAssigned'), true);
  assert.equal(canAccessStaffPage('Inspector', 'inspectorHistory'), true);
});
