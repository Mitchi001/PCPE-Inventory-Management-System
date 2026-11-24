const locationId = value => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

export function registeredInspectionLocations(locations) {
  if (!Array.isArray(locations)) return [];
  return [...new Map(locations.filter(location => locationId(location?.location_id) !== null)
    .map(location => [locationId(location.location_id), location])).values()];
}

export function validInspectionLocation(value, locations) {
  const id = locationId(value);
  return id !== null && registeredInspectionLocations(locations).some(location => locationId(location.location_id) === id);
}

export function defaultInspectionLocation(asset, locations) {
  return validInspectionLocation(asset?.location_id, locations) ? String(Number(asset.location_id)) : '';
}

export function inspectionLocationLabel(location) {
  const text = value => String(value || '').trim();
  const name = text(location.label) || [text(location.building), text(location.location_name) || text(location.room_name)].filter(Boolean).join(' - ') || `Location #${location.location_id}`;
  const room = text(location.room_name);
  return [name, room && !name.toLowerCase().includes(room.toLowerCase()) ? `Room: ${room}` : '', text(location.office_name) ? `Office: ${text(location.office_name)}` : ''].filter(Boolean).join(' | ');
}
