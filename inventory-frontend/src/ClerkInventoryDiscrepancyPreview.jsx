import {
  InventoryPageHeader,
  InventoryStatusBadge,
  InventorySummaryCards
} from './inventoryPanels/InventoryPanelShared';
import { getConditionLabel, getDiscrepancyType, useInventoryCountRecords, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const ClerkInventoryDiscrepancyPreview = ({ userInfo, isActive = true }) => {
  const { joinedSessionId } = useInventorySessionsData(userInfo, { enabled: isActive });
  const { records, loading, error } = useInventoryCountRecords({
    sessionId: joinedSessionId,
    view: 'discrepancies',
    enabled: Boolean(joinedSessionId) && isActive,
    refreshMs: 15000
  });

  const unregisteredOrDuplicate = records.filter((record) => {
    const type = getDiscrepancyType(record);
    return type === 'Missing / Unregistered' || type === 'Duplicate Scan';
  });
  const locationMismatches = records.filter((record) => Number(record.is_location_match) === 0);
  const conditionMismatches = records.filter((record) => Number(record.is_condition_match) === 0);

  const cards = [
    {
      key: 'missing-assets',
      title: 'Unregistered / Duplicate',
      value: unregisteredOrDuplicate.length,
      caption: 'Unregistered or duplicate scan records',
      icon: 'fas fa-box-open',
      tone: 'orange',
      percent: unregisteredOrDuplicate.length > 0 ? 58 : 20
    },
    {
      key: 'location-mismatches',
      title: 'Location Mismatches',
      value: locationMismatches.length,
      caption: 'Observed location differs from expected',
      icon: 'fas fa-map-marker-alt',
      tone: 'blue',
      percent: locationMismatches.length > 0 ? 62 : 20
    },
    {
      key: 'condition-mismatches',
      title: 'Condition Mismatches',
      value: conditionMismatches.length,
      caption: 'Observed condition differs from recorded',
      icon: 'fas fa-tools',
      tone: 'green',
      percent: conditionMismatches.length > 0 ? 64 : 20
    }
  ];

  const sections = [
    {
      title: 'Unregistered / Duplicate',
      badgeLabel: 'View Only',
      badgeTone: 'yellow',
      rows: unregisteredOrDuplicate,
      empty: 'No missing or duplicate scan findings in this session.'
    },
    {
      title: 'Location Mismatches',
      badgeLabel: 'Needs Review',
      badgeTone: 'yellow',
      rows: locationMismatches,
      empty: 'No location mismatches found.'
    },
    {
      title: 'Condition Mismatches',
      badgeLabel: 'Needs Review',
      badgeTone: 'red',
      rows: conditionMismatches,
      empty: 'No condition mismatches found.'
    }
  ];

  return (
    <div className="app-container inventory-role-page">
      <InventoryPageHeader
        icon="fas fa-search"
        title="Discrepancy Preview"
        subtitle="View-only summary for the Clerk Inventory role before findings move into property custodian review."
      />

      <InventorySummaryCards cards={cards} />

      <div className="inventory-role-grid">
        {sections.map((section) => (
          <div className="panel inventory-panel-table" key={section.title}>
            <div className="panel-header-row">
              <h3>{section.title}</h3>
              <InventoryStatusBadge label={section.badgeLabel} tone={section.badgeTone} />
            </div>

            <div className="table-wrapper">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th>Property Number</th>
                    <th>Expected</th>
                    <th>Observed</th>
                    <th>Scanned By</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="6" className="inventory-table-state">Loading discrepancy preview...</td>
                    </tr>
                  ) : error ? (
                    <tr>
                      <td colSpan="6" className="inventory-table-state">{error}</td>
                    </tr>
                  ) : section.rows.length > 0 ? (
                    section.rows.map((record) => (
                      <tr key={record.inventory_count_id}>
                        <td>{record.asset_name || '-'}</td>
                        <td>{record.property_number || record.qr_code_string || '-'}</td>
                        <td>{section.title === 'Location Mismatches' ? (record.expected_location_name || '-') : (record.recorded_condition_label || record.property_number || '-')}</td>
                        <td>{section.title === 'Location Mismatches' ? (record.scanned_location_name || '-') : (getConditionLabel(record) || record.qr_code_string || '-')}</td>
                        <td>{record.scanned_by_name || '-'}</td>
                        <td>
                          <InventoryStatusBadge
                            label={record.scan_status_label || 'Needs Review'}
                            tone={section.badgeTone}
                          />
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" className="inventory-table-state">{section.empty}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ClerkInventoryDiscrepancyPreview;
