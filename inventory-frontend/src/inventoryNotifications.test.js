import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInventoryNotifications } from './inventoryNotifications.js';
import { sortNotifications } from './notificationOrder.js';
import { notificationTime } from './notificationPresentation.js';

const inventory = { inventory_count_session_id: 10, inventory_year: 2026, scope_type: 'all', status_id: 13, session_name: 'Inventory 2026', started_at: '2026-12-01 01:00:00' };
const finding = { inventory_count_id: 1, inventory_count_session_id: 10, asset_name: 'Laptop', property_number: 'TEST-1', scan_status_label: 'Condition Mismatch', discrepancy_status: 'pending', scanned_at: '2026-12-01 02:00:00' };

test('one finding event replaces overlapping scan notices and the feed is not capped at five', () => {
  const records = Array.from({ length: 20 }, (_, i) => ({ ...finding, inventory_count_id: i + 1 }));
  const items = buildInventoryNotifications({ records: [...records, { ...finding, inventory_count_id: 21, scan_status_label: 'Matched' }], discrepancies: records, sessions: [inventory], joinedSession: inventory });
  assert.equal(items.length, 21);
  assert.equal(items.filter(item => item.id.startsWith('inventory-')).length, 1);
  assert.equal(items.filter(item => item.target.options.recordId === 1).length, 1);
  assert.equal(items.some(item => item.id.startsWith('record-')), false);
});

test('recheck requests sort before routine unread updates and open their own finding and inventory', () => {
  const items = buildInventoryNotifications({ discrepancies: [finding, { ...finding, inventory_count_id: 2, discrepancy_status: 'reinspection', scanned_at: '2026-11-01 00:00:00', updated_at: '2026-11-02 00:00:00' }], sessions: [inventory] });
  const first = sortNotifications(items)[0];
  assert.equal(first.title, 'Recheck requested');
  assert.deepEqual(first.target, { page: 'discrepancyPreview', options: { issue: 'all', status: 'all', sessionId: 10, recordId: 2 } });
  assert.equal(sortNotifications(items, [first.id])[0].title, 'Finding awaiting inspector review');
});

test('polling preserves event identity while meaningful review updates become unread again', () => {
  const build = record => buildInventoryNotifications({ discrepancies: [record] })[0];
  assert.equal(build(finding).id, build({ ...finding, updated_at: '2026-12-02 00:00:00' }).id);
  const recheck = { ...finding, discrepancy_status: 'recheck', discrepancy_remarks: 'Confirm location', updated_at: '2026-12-02 00:00:00' };
  assert.notEqual(build(finding).id, build(recheck).id);
  assert.equal(build(recheck).id, build({ ...recheck }).id);
  assert.notEqual(build(recheck).id, build({ ...recheck, discrepancy_remarks: 'Confirm condition' }).id);
});

test('session notices describe paused and completed inventories truthfully', () => {
  const items = buildInventoryNotifications({ sessions: [inventory, { ...inventory, inventory_count_session_id: 11, status_id: 16 }, { ...inventory, inventory_count_session_id: 12, status_id: 14 }, { ...inventory, inventory_count_session_id: 13, scope_type: 'office' }] });
  assert.equal(items.length, 3);
  assert.equal(sortNotifications(items)[0].title, 'Inventory paused');
  assert.ok(items.find(item => item.title === 'Inventory completed').body.includes('recorded results'));
  assert.equal(items[0].target.options.year, 2026);
});

test('notification times treat offsetless database timestamps as UTC and provide a Philippine tooltip', () => {
  const now = Date.parse('2026-12-01T02:10:00Z');
  const time = notificationTime('2026-12-01 02:00:00', now);
  assert.equal(time.label, '10 minutes ago');
  assert.equal(time.full, 'Dec 1, 2026, 10:00 AM PHT');
  assert.deepEqual(time, notificationTime('2026-12-01T10:00:00+08:00', now));
  assert.equal(notificationTime('bad', now).label, 'Date not recorded');
  assert.equal(notificationTime('2026-12-01T02:11:00Z', now).label, 'Just now');
});
