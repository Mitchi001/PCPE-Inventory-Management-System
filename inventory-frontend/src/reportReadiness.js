export function physicalReportReadiness(meta, loading, error) {
  if (loading) return { tone: 'loading', title: 'Checking report readiness', detail: 'Updating the report and inventory verification status.' };
  if (error) return { tone: 'error', title: 'Report unavailable', detail: error };
  if (!meta?.session_id) return { tone: 'pending', title: 'Draft — annual inventory unavailable', detail: 'No annual inventory could be selected automatically for this year. Assign an annual inventory to the year in inventory management, then refresh verification.' };
  if (meta.can_finalize) return { tone: 'ready', title: 'Ready for final export', detail: 'Physical verification is complete. Final exports save a report version; they do not certify discrepancy clearance.' };
  if (Number(meta.unresolved_count) > 0) return { tone: 'pending', title: `Draft — ${Number(meta.unresolved_count).toLocaleString()} assets awaiting verification`, detail: 'The assigned inventory clerk must resolve pending verifications and rechecks before final export.' };
  return { tone: 'pending', title: 'Draft — final export unavailable', detail: 'Verification results alone are not sufficient. Complete any reopened inventory count and refresh verification.' };
}

export const pendingPhysicalRows = rows => rows.filter(row => !['found', 'not_found'].includes(row.physical_verification_status));
