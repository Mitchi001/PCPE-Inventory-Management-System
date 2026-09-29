export const conditionOptions = [
  ['new', 'New'], ['good', 'Good'], ['fair', 'Fair'], ['poor', 'Poor'], ['unserviceable', 'Unserviceable'], ['poor_or_unserviceable', 'Poor / Unserviceable'],
];

export function matchesAssetCondition(asset, condition) {
  const id = Number(asset.condition_rate_id);
  if (!condition) return true;
  if (condition === 'unserviceable') return id === 5;
  if (condition === 'poor') return id === 4;
  if (condition === 'poor_or_unserviceable') return [4, 5].includes(id);
  if (condition === 'condemned') return Number(asset.status_id) === 5;
  if (condition === 'new') return asset.condition_rate_id == null || id === 1;
  return id === ({ good: 2, fair: 3 })[condition];
}

export function assetConditionLabel(asset) {
  if (Number(asset.condition_rate_id) === 5) return 'Unserviceable';
  return asset.condition_label || ({ 1: 'New', 2: 'Good', 3: 'Fair', 4: 'Poor', 5: 'Unserviceable' })[asset.condition_rate_id] || 'Not recorded';
}
