export const normalizeDisposalAssetIds = (ids) => [...new Set(
  (Array.isArray(ids) ? ids : []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0)
)];

export const isCommitteeDisposalRecord = (record) => record?.source_type === 'inventory_physical_verification'
  || (record?.source_type === 'disposal_case' && record.case_source === 'inventory_verification');

export const matchesDisposalReportScope = (record, scope) => {
  if (!scope) return true;
  if (Array.isArray(scope.recordKeys)) {
    const key = record.record_key || `${record.source_type || 'inventory_count'}:${record.disposal_case_id || record.inventory_count_id || 0}`;
    return scope.recordKeys.includes(key);
  }
  return normalizeDisposalAssetIds(scope.assetIds).includes(Number(record.asset_id));
};

export const disposalCompletionReadiness = (record) => {
  const readiness = record?.disposal_readiness;
  if (!readiness || typeof readiness.can_complete !== 'boolean') {
    return { can_complete: false, blockers: [{ code: 'readiness_unavailable', message: 'Refresh asset records to check completion requirements.' }] };
  }
  const blockers = Array.isArray(readiness.blockers) ? readiness.blockers : [];
  if (!readiness.can_complete && !blockers.length) {
    return { can_complete: false, blockers: [{ code: 'readiness_unavailable', message: 'Refresh asset records to check completion requirements.' }] };
  }
  return { can_complete: readiness.can_complete && blockers.length === 0, blockers };
};

export const disposalNextStep = (record) => {
  switch (record?.disposal_verification_status || 'pending') {
    case 'inspector_reviewed': return { owner: 'Property Custodian', action: 'Review findings and record disposal approval', detail: 'The supporting unserviceable report must be finalized before recording the approved disposal method. Complete its inspection review and lock the report first.' };
    case 'candidate': return { owner: 'Property Custodian', action: disposalCompletionReadiness(record).can_complete ? 'Record completed disposal' : 'Resolve completion requirements', detail: 'Approval keeps this asset For Disposal. Archive it only after the disposal actually takes place.' };
    case 'not_candidate': return { owner: 'Property Custodian / Technician', action: 'Follow up the repair assessment', detail: 'The asset remains unavailable for issuance while the repair assessment is pending.' };
    case 'disposed': return { owner: 'Property Custodian', action: 'Disposal complete — view history', detail: 'The asset is archived and this record is read-only.' };
    default: return { owner: 'Inspector', action: 'Complete the assigned inspection', detail: 'Inspection findings are required before the custodian can decide on disposal.' };
  }
};

export const completionChecklist = (record) => {
  const readiness = disposalCompletionReadiness(record);
  if (readiness.blockers.some(({ code }) => code === 'readiness_unavailable')) return [];
  const blocked = new Set(readiness.blockers.map(({ code }) => code));
  return [
    ['Asset available for disposal', ['missing_asset', 'already_disposed']],
    ['Disposal approval recorded', ['stage_not_approved', 'asset_not_approved']],
    ['Asset received and accountability cleared', ['active_issuance']],
    ['Transfers and inspections closed', ['open_transfer', 'active_inspection']],
    ['Approved method and linked report recorded', ['missing_plan']],
    ['Linked report meets approval requirements', ['report_not_finalized', 'report_plan_changed']],
  ].map(([label, codes]) => ({ label, complete: !codes.some((code) => blocked.has(code)) }));
};
