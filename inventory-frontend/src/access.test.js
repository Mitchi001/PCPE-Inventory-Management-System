import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessStaffPage, getStaffNavItems } from './access.js';

test('technician navigation uses Work, Calendar and History with role restrictions', () => {
  const items = getStaffNavItems('Technician').find(item => item.page === 'maintenance').children;
  assert.deepEqual(items.map(item => item.label), ['Work', 'Calendar', 'History']);
  assert.equal(canAccessStaffPage('Technician', 'maintenanceHistory'), true);
  assert.equal(canAccessStaffPage('Technician', 'maintenanceHistory', ['maintenanceHistory']), false);
  assert.equal(canAccessStaffPage('Inspector', 'maintenanceHistory'), false);
  assert.equal(canAccessStaffPage('Technician', 'maintenanceWorkload'), false);
  assert.equal(canAccessStaffPage('Head Technician - IT', 'maintenanceAssigned'), true);
});

test('clerk inventory navigation combines the workspace and sessions and preserves restrictions', () => {
  const group = getStaffNavItems('Clerk Inventory').find(item => item.page === 'physicalCountGroup');
  assert.equal(group.children.filter(item => ['inventorySessions', 'clerkInventorySessions'].includes(item.page)).length, 1);
  assert.equal(group.children.find(item => item.page === 'inventorySessions').label, 'Physical Inventory');
  for (const page of ['inventorySessions', 'clerkInventorySessions']) {
    assert.equal(canAccessStaffPage('Clerk Inventory', page), true);
    assert.equal(canAccessStaffPage('Inspector', page), false);
    for (const disabled of ['inventorySessions', 'clerkInventorySessions']) {
      assert.equal(canAccessStaffPage('Clerk Inventory', page, [disabled]), false);
      assert.equal(getStaffNavItems('Clerk Inventory', [disabled]).find(item => item.page === 'physicalCountGroup').children.some(item => item.page === 'inventorySessions'), false);
    }
  }
});

test('clerk notifications remain accessible from the bell without a sidebar entry', () => {
  assert.equal(getStaffNavItems('Clerk Inventory').some(item => item.page === 'notifications'), false);
  assert.equal(canAccessStaffPage('Clerk Inventory', 'notifications'), true);
  assert.equal(canAccessStaffPage('Clerk Inventory', 'notifications', ['notifications']), false);
  assert.equal(canAccessStaffPage('Inspector', 'notifications'), false);
});

test('clerks and custodians can open the unserviceable list while respecting disabled features', () => {
  for (const role of ['Clerk Inventory', 'Property Custodian']) {
    assert.equal(getStaffNavItems(role).find(item => item.page === 'disposalVerification')?.label, 'Unserviceable Property');
    assert.equal(canAccessStaffPage(role, 'disposalVerification'), true);
    assert.equal(canAccessStaffPage(role, 'disposalVerification', ['disposalVerification']), false);
  }
  assert.equal(canAccessStaffPage('Technician', 'disposalVerification'), false);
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
