import { useMemo, useState } from 'react';
import {
  formatDateTime,
  InventoryEmptyState,
  InventoryPageHeader,
  InventoryStatusBadge
} from './inventoryPanels/InventoryPanelShared';
import { getConditionLabel, getConditionTone, useInventoryCountRecords, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const ClerkInventoryScannedAssets = ({ userInfo, isActive = true }) => {
  const [search, setSearch] = useState('');
  const [conditionFilter, setConditionFilter] = useState('all');
  const { joinedSessionId, joinedSession } = useInventorySessionsData(userInfo, { enabled: isActive });
  const { records, loading, error } = useInventoryCountRecords({
    sessionId: joinedSessionId,
    view: 'scans',
    enabled: Boolean(joinedSessionId) && isActive,
    refreshMs: 12000
  });

  const filteredRecords = useMemo(() => {
    const query = String(search).trim().toLowerCase();

    return records.filter((record) => {
      const matchesSearch = !query || [
        record.asset_name,
        record.property_number,
        record.scanned_location_name,
        record.remarks,
        record.qr_code_string
      ].some((value) => String(value || '').toLowerCase().includes(query));

      const conditionLabel = String(getConditionLabel(record)).toLowerCase();
      const scanStatus = String(record.scan_status_label || '').toLowerCase();
      const matchesCondition = conditionFilter === 'all'
        ? true
        : conditionFilter === 'mismatch'
          ? scanStatus.includes('mismatch') || Number(record.is_duplicate || 0) === 1
          : conditionLabel === conditionFilter;

      return matchesSearch && matchesCondition;
    });
  }, [conditionFilter, records, search]);

  return (
    <div className="app-container inventory-role-page">
      <InventoryPageHeader
        icon="fas fa-list-check"
        title="Scanned Assets"
        subtitle={joinedSession
          ? `Showing scan records for ${joinedSession.session_name}.`
          : 'Review the live list of scanned records, search by property number, and isolate condition-related findings.'}
      />

      <div className="panel inventory-toolbar-panel">
        <div className="search-input-icon inventory-search">
          <i className="fas fa-search"></i>
          <input
            type="text"
            placeholder="Search asset, property number, location, or remarks"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select className="filter-select inventory-filter" value={conditionFilter} onChange={(event) => setConditionFilter(event.target.value)}>
          <option value="all">All Conditions</option>
          <option value="new">New</option>
          <option value="good">Good</option>
          <option value="fair">Fair</option>
          <option value="poor">Poor</option>
          <option value="condemned">Condemned</option>
          <option value="mismatch">With Discrepancy</option>
        </select>
      </div>

      <div className="panel inventory-panel-table">
        <div className="table-wrapper">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Asset Name</th>
                <th>Property Number</th>
                <th>Scanned Location</th>
                <th>Observed Condition</th>
                <th>Scan Date/Time</th>
                <th>Remarks</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="inventory-table-state">Loading scanned assets...</td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="7" className="inventory-table-state">{error}</td>
                </tr>
              ) : !joinedSessionId ? (
                <tr>
                  <td colSpan="7">
                    <InventoryEmptyState
                      icon="fas fa-link"
                      title="Join a session first"
                      description="Scanned asset records will appear after you join an active inventory session."
                    />
                  </td>
                </tr>
              ) : filteredRecords.length > 0 ? (
                filteredRecords.map((record) => (
                  <tr key={record.inventory_count_id}>
                    <td>{record.asset_name || '-'}</td>
                    <td>{record.property_number || record.qr_code_string || '-'}</td>
                    <td>{record.scanned_location_name || '-'}</td>
                    <td>{getConditionLabel(record)}</td>
                    <td>{formatDateTime(record.scanned_at)}</td>
                    <td>{record.remarks || '-'}</td>
                    <td>
                      <InventoryStatusBadge
                        label={record.scan_status_label || 'Matched'}
                        tone={getConditionTone(record.scan_status_label)}
                      />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="inventory-table-state">
                    No scanned asset records match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ClerkInventoryScannedAssets;
