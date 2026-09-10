import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessStaffPage, getStaffNavItems } from './access.js';

test('clerk notifications remain accessible from the bell without a sidebar entry', () => {
  assert.equal(getStaffNavItems('Clerk Inventory').some(item => item.page === 'notifications'), false);
  assert.equal(canAccessStaffPage('Clerk Inventory', 'notifications'), true);
  assert.equal(canAccessStaffPage('Clerk Inventory', 'notifications', ['notifications']), false);
  assert.equal(canAccessStaffPage('Inspector', 'notifications'), false);
});

test('custodian has no standalone inspection page but retains return review', () => {
  assert.equal(canAccessStaffPage('Property Custodian', 'inspections'), false);
  assert.equal(getStaffNavItems('Property Custodian').some(item => item.page === 'inspections'), false);
  assert.equal(canAccessStaffPage('Property Custodian', 'maintenanceRequests'), true);
});
test('inspector retains assigned inspections and inspection history', () => {
  assert.equal(canAccessStaffPage('Inspector', 'inspectorAssigned'), true);
  assert.equal(canAccessStaffPage('Inspector', 'inspectorHistory'), true);
});

test('inspector has one inventory review entry and legacy condition access follows its restrictions', () => {
  const nav = getStaffNavItems('Inspector');
  assert.equal(nav.filter(item => item.page === 'discrepancyValidation').length, 1);
  assert.equal(nav.find(item => item.page === 'discrepancyValidation').label, 'Inventory Review');
  assert.equal(nav.some(item => item.page === 'conditionVerification'), false);
  assert.equal(nav.some(item => item.page === 'physicalCountReview'), false);
  assert.equal(canAccessStaffPage('Inspector', 'physicalCountReview'), true);
  assert.equal(canAccessStaffPage('Inspector', 'physicalCountReview', ['discrepancyValidation']), false);
  assert.equal(canAccessStaffPage('Inspector', 'discrepancyValidation', ['physicalCountReview']), false);
  assert.equal(canAccessStaffPage('Inspector', 'conditionVerification'), true);
  assert.equal(canAccessStaffPage('Inspector', 'conditionVerification', ['discrepancyValidation']), false);
  assert.equal(canAccessStaffPage('Inspector', 'discrepancyValidation', ['conditionVerification']), false);
});
