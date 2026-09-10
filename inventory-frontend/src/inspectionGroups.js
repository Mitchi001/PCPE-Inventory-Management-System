export function groupInspectionAssignments(assignments) {
  const groups = new Map();
  for (const item of assignments) {
    const scope = String(item.inspection_scope || '').toLowerCase();
    const isReturn = scope === 'return' || String(item.reason_for_inspection || '').toLowerCase().includes('returned asset');
    const delivery = item.delivery_id || item.delivery_code;
    const groupable = !isReturn && delivery && (scope === 'delivery' || Number(item.group_asset_count) > 0);
    const key = JSON.stringify(groupable
      ? ['delivery', String(delivery), String(item.po_number || '').trim(), String(item.supplier_id || item.supplier_name || '')]
      : ['assignment', item.inspection_assignment_id]);
    if (!groups.has(key)) groups.set(key, { key, grouped: Boolean(groupable), first: item, assignments: [], assetCount: 0 });
    const group = groups.get(key);
    group.assignments.push(item);
    group.assetCount += Math.max(1, Number(item.group_asset_count) || 0);
  }
  return [...groups.values()];
}
