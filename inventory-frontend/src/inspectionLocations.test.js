import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultInspectionLocation, inspectionLocationLabel, registeredInspectionLocations, validInspectionLocation } from './inspectionLocations.js';

const locations = [
  { location_id: 3, label: 'Main Building - Storage', location_name: 'Storage', room_name: '105', office_name: 'Property Office' },
  { location_id: 4, label: 'Annex - Storage', location_name: 'Storage', room_name: '106', office_name: 'Accounting' },
];

test('inspection defaults use a valid registered assigned ID without guessing from a name', () => {
  assert.equal(defaultInspectionLocation({ location_id: '3', current_location: 'Outdated label' }, locations), '3');
  assert.equal(defaultInspectionLocation({ location_id: 99, current_location: 'Main Building - Storage' }, locations), '');
  assert.equal(defaultInspectionLocation({ current_location: 'Main Building - Storage' }, locations), '');
  assert.equal(defaultInspectionLocation({ location_id: 3 }, []), '');
});

test('invalid, missing and removed locations cannot be submitted as an observed ID', () => {
  for (const id of ['', null, undefined, 0, -1, 3.5, 'Storage', 99, Infinity]) assert.equal(validInspectionLocation(id, locations), false);
  assert.equal(validInspectionLocation('4', locations), true);
  assert.equal(validInspectionLocation(4, undefined), false);
  assert.deepEqual(registeredInspectionLocations([{location_id: 3}, {location_id: 3}, null, {location_id: 'invalid'}]), [{location_id: 3}]);
});

test('option labels distinguish room and office without changing the saved label', () => {
  assert.equal(inspectionLocationLabel(locations[0]), 'Main Building - Storage | Room: 105 | Office: Property Office');
  assert.equal(inspectionLocationLabel({ location_id: 4, label: 'Annex - Room 106', room_name: 'Room 106' }), 'Annex - Room 106');
  assert.equal(inspectionLocationLabel({ location_id: 5, building: 'Annex', room_name: 'Store Room' }), 'Annex - Store Room');
  assert.equal(locations[0].label, 'Main Building - Storage');
});
