import PaginatedTable from './PaginatedTable';
import { useMemo } from 'react';
import {
  formatDateTime,
  InventoryEmptyState,
  InventoryPageHeader,
  InventoryStatusBadge
} from './inventoryPanels/InventoryPanelShared';
import { useInventoryCountRecords, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const InspectorReports = ({ userInfo, isActive = true }) => {
  const { currentSession, joinedSessionId } = useInventorySessionsData(userInfo, { enabled: isActive, refreshMs: 15000 });
  const activeSessionId = joinedSessionId || Number(currentSession?.inventory_count_session_id || 0);

  const discrepancyQueue = useInventoryCountRecords({
    sessionId: activeSessionId,
    view: 'discrepancies',
    enabled: Boolean(activeSessionId) && isActive,
    refreshMs: 15000
  });
  const conditionQueue = useInventoryCountRecords({
    sessionId: activeSessionId,
    view: 'condition',
    enabled: Boolean(activeSessionId) && isActive,
    refreshMs: 15000
  });
  const disposalQueue = useInventoryCountRecords({
    sessionId: activeSessionId,
    view: 'disposal',
    enabled: Boolean(activeSessionId) && isActive,
    refreshMs: 15000
  });

  const discrepancyDecisions = useMemo(
    () => discrepancyQueue.records.filter((record) => String(record.discrepancy_status || 'pending').toLowerCase() !== 'pending'),
    [discrepancyQueue.records]
  );
  const conditionDecisions = useMemo(
    () => conditionQueue.records.filter((record) => String(record.condition_verification_status || 'pending').toLowerCase() !== 'pending'),
    [conditionQueue.records]
  );
  const disposalDecisions = useMemo(
    () => disposalQueue.records.filter((record) => !['', 'pending'].includes(String(record.disposal_verification_status || '').toLowerCase())),
    [disposalQueue.records]
  );

  const latestAuditRows = useMemo(() => {
    const rows = [
      ...discrepancyDecisions.map((record) => ({
        id: `discrepancy-${record.inventory_count_id}`,
        type: 'Discrepancy',
        asset: record.asset_name || record.property_number || record.qr_code_string || '-',
        status: record.discrepancy_status || '-',
        remarks: record.discrepancy_remarks || '-',
        verifiedBy: record.discrepancy_verified_by_name || '-',
        date: record.updated_at || record.scanned_at || ''
      })),
      ...conditionDecisions.map((record) => ({
        id: `condition-${record.inventory_count_id}`,
        type: 'Condition',
        asset: record.asset_name || record.property_number || record.qr_code_string || '-',
        status: record.condition_verification_status || '-',
        remarks: record.condition_verification_remarks || '-',
        verifiedBy: record.condition_verified_by_name || '-',
        date: record.updated_at || record.scanned_at || ''
      })),
      ...disposalDecisions.map((record) => ({
        id: `disposal-${record.inventory_count_id}`,
        type: 'Disposal',
        asset: record.asset_name || record.property_number || record.qr_code_string || '-',
        status: record.disposal_verification_status || '-',
        remarks: record.disposal_verification_remarks || '-',
        verifiedBy: record.disposal_verified_by_name || '-',
        date: record.updated_at || record.scanned_at || ''
      }))
    ];

    return rows
      .sort((left, right) => String(right.date || '').localeCompare(String(left.date || '')))
      .slice(0, 15);
  }, [conditionDecisions, discrepancyDecisions, disposalDecisions]);

  const anyLoading = discrepancyQueue.loading || conditionQueue.loading || disposalQueue.loading;

  return (
    <div className="app-container inventory-role-page">
      <InventoryPageHeader
        icon="fas fa-file-alt"
        title="Reports"
        subtitle="Validation summaries and audit trail for discrepancy, condition, and disposal review."
      />

      {!activeSessionId && !anyLoading ? (
        <div className="panel">
          <InventoryEmptyState
            icon="fas fa-link"
            title="No active review session"
            description="Open an active inventory session to view live validation metrics and audit trail."
          />
        </div>
      ) : null}

      <div className="inventory-report-grid">
        <article className="panel inventory-report-card">
          <div className="inventory-report-head">
            <div>
              <span className="inventory-eyebrow">Validation Report</span>
              <h3>Validated Discrepancy Summary</h3>
            </div>
            <InventoryStatusBadge label={anyLoading ? 'Loading' : 'Live'} tone={anyLoading ? 'yellow' : 'green'} />
          </div>
          <p>Total discrepancy decisions completed in the selected session.</p>
          <strong className="inventory-report-metric">{anyLoading ? 'Loading...' : discrepancyDecisions.length}</strong>
        </article>

        <article className="panel inventory-report-card">
          <div className="inventory-report-head">
            <div>
              <span className="inventory-eyebrow">Validation Report</span>
              <h3>Condition Verification Summary</h3>
            </div>
            <InventoryStatusBadge label={anyLoading ? 'Loading' : 'Live'} tone={anyLoading ? 'yellow' : 'blue'} />
          </div>
          <p>Count of approved, rejected, and reinspection updates with stored validation remarks.</p>
          <strong className="inventory-report-metric">{anyLoading ? 'Loading...' : conditionDecisions.length}</strong>
        </article>

        <article className="panel inventory-report-card">
          <div className="inventory-report-head">
            <div>
              <span className="inventory-eyebrow">Validation Report</span>
              <h3>Disposal Verification Summary</h3>
            </div>
            <InventoryStatusBadge label={anyLoading ? 'Loading' : 'Live'} tone={anyLoading ? 'yellow' : 'red'} />
          </div>
          <p>Disposal candidate decisions and decision notes captured during session review.</p>
          <strong className="inventory-report-metric">{anyLoading ? 'Loading...' : disposalDecisions.length}</strong>
        </article>
      </div>

      <div className="panel inventory-panel-table" style={{ marginTop: '16px' }}>
        <div className="panel-header-row">
          <h3>Latest Validation Audit Trail</h3>
          <InventoryStatusBadge label={activeSessionId ? 'Session Scope' : 'No Session'} tone={activeSessionId ? 'blue' : 'yellow'} />
        </div>

        <div className="table-wrapper">
          <PaginatedTable className="custom-table">
            <thead>
              <tr>
                <th>Decision Type</th>
                <th>Asset</th>
                <th>Status</th>
                <th>Validation Remarks</th>
                <th>Verified By</th>
                <th>Date/Time</th>
              </tr>
            </thead>
            <tbody>
              {anyLoading ? (
                <tr>
                  <td colSpan="6" className="inventory-table-state">Loading validation audit trail...</td>
                </tr>
              ) : latestAuditRows.length > 0 ? (
                latestAuditRows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.type}</td>
                    <td>{row.asset}</td>
                    <td>{row.status}</td>
                    <td>{row.remarks}</td>
                    <td>{row.verifiedBy}</td>
                    <td>{formatDateTime(row.date)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="inventory-table-state">No completed validation decisions found for this session yet.</td>
                </tr>
              )}
            </tbody>
          </PaginatedTable>
        </div>
      </div>
    </div>
  );
};

export default InspectorReports;
