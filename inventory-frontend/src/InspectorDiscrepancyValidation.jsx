import PaginatedTable from './PaginatedTable';
import { useMemo, useState } from 'react';
import axios from 'axios';
import { invalidateApiCache, LARAVEL_API_URLS } from './api';
import {
  formatDateTime,
  InventoryConfirmModal,
  InventoryEmptyState,
  InventoryPageHeader,
  InventoryStatusBadge,
  InventoryToast,
  usePanelToast
} from './inventoryPanels/InventoryPanelShared';
import {
  getDiscrepancyType,
  getExpectedValue,
  getObservedValue,
  useInventoryCountRecords,
  useInventorySessionsData
} from './inventoryPanels/inventoryRoleData';

const ACTION_CONFIG = {
  confirmed: {
    title: 'Verify discrepancy',
    label: 'Verify Discrepancy',
    tone: 'btn-blue'
  },
  rejected: {
    title: 'Reject discrepancy',
    label: 'Reject Discrepancy',
    tone: 'btn-green'
  },
  recheck: {
    title: 'Mark for recheck',
    label: 'Mark for Recheck',
    tone: 'btn-gray'
  }
};

const InspectorDiscrepancyValidation = ({ userInfo, isActive = true }) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [pendingAction, setPendingAction] = useState(null);
  const [actionRemarks, setActionRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const { currentSession, joinedSessionId } = useInventorySessionsData(userInfo, { enabled: isActive });
  const activeSessionId = joinedSessionId || Number(currentSession?.inventory_count_session_id || 0);
  const { records, loading, error, refresh } = useInventoryCountRecords({
    sessionId: activeSessionId,
    view: 'discrepancies',
    enabled: Boolean(activeSessionId) && isActive,
    refreshMs: 12000
  });
  const { toast, showToast } = usePanelToast();

  const filteredRecords = useMemo(() => {
    const query = String(search).trim().toLowerCase();

    return records.filter((record) => {
      const discrepancyType = getDiscrepancyType(record);
      const matchesSearch = !query || [
        record.asset_name,
        record.property_number,
        record.scanned_by_name,
        discrepancyType,
        record.discrepancy_remarks
      ].some((value) => String(value || '').toLowerCase().includes(query));

      const matchesType = typeFilter === 'all' || discrepancyType === typeFilter;
      const matchesStatus = statusFilter === 'all' || String(record.discrepancy_status || 'pending').toLowerCase() === statusFilter.toLowerCase();

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [records, search, statusFilter, typeFilter]);

  const runAction = async () => {
    if (!pendingAction) return;
    const trimmedRemarks = actionRemarks.trim();
    if (!trimmedRemarks) {
      showToast('Remarks are required before submitting validation.', 'error');
      return;
    }

    setSaving(true);
    try {
      const response = await axios.post(
        LARAVEL_API_URLS.inventoryCounts,
        {
          action: 'validate_discrepancy',
          inventory_count_id: Number(pendingAction.record.inventory_count_id),
          status: pendingAction.status,
          validation_remarks: trimmedRemarks
        },
        { withCredentials: true }
      );

      invalidateApiCache(LARAVEL_API_URLS.inventoryCounts);
      invalidateApiCache(LARAVEL_API_URLS.inventorySessions);
      showToast(response.data?.message || 'Discrepancy status updated.');
      setPendingAction(null);
      setActionRemarks('');
      await refresh();
    } catch (requestError) {
      showToast(requestError?.response?.data?.message || 'Unable to update discrepancy status.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app-container inventory-role-page">
      <InventoryToast toast={toast} />

      <InventoryPageHeader
        icon="fas fa-check-double"
        title="Discrepancy Validation"
        subtitle="Validate discrepancy items from the field team using confirmation modals and color-coded statuses."
      />

      <div className="panel inventory-toolbar-panel">
        <div className="search-input-icon inventory-search">
          <i className="fas fa-search"></i>
          <input
            type="text"
            placeholder="Search asset, property number, or clerk name"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select className="filter-select inventory-filter" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
          <option value="all">All Discrepancy Types</option>
          <option value="Location Mismatch">Location Mismatch</option>
          <option value="Condition Mismatch">Condition Mismatch</option>
          <option value="Duplicate Scan">Duplicate Scan</option>
          <option value="Missing / Unregistered">Missing / Unregistered</option>
        </select>

        <select className="filter-select inventory-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Verified</option>
          <option value="rejected">Rejected</option>
          <option value="recheck">Recheck</option>
        </select>
      </div>

      <div className="panel inventory-panel-table">
        <div className="panel-header-row">
          <h3>Validation Queue</h3>
          <InventoryStatusBadge label={activeSessionId ? 'Active Queue' : 'Waiting for Session'} tone={activeSessionId ? 'blue' : 'yellow'} />
        </div>

        {!activeSessionId && !loading ? (
          <InventoryEmptyState
            icon="fas fa-clipboard-check"
            title="No review session selected"
            description="An active or joined inventory session is required before discrepancy validation records can load."
          />
        ) : (
          <div className="table-wrapper">
            <PaginatedTable className="custom-table">
              <thead>
                <tr>
                  <th>Asset Name</th>
                  <th>Property Number</th>
                  <th>Discrepancy Type</th>
                  <th>Expected Value</th>
                  <th>Observed Value</th>
                  <th>Scanned By</th>
                  <th>Date/Time</th>
                  <th>Validation Remarks</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="9" className="inventory-table-state">Loading discrepancy queue...</td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan="9" className="inventory-table-state">{error}</td>
                  </tr>
                ) : filteredRecords.length > 0 ? (
                  filteredRecords.map((record) => {
                    const discrepancyType = getDiscrepancyType(record);

                    return (
                      <tr key={record.inventory_count_id}>
                        <td>{record.asset_name || '-'}</td>
                        <td>{record.property_number || record.qr_code_string || '-'}</td>
                        <td>{discrepancyType}</td>
                        <td>{getExpectedValue(record)}</td>
                        <td>{getObservedValue(record)}</td>
                        <td>{record.scanned_by_name || '-'}</td>
                        <td>{formatDateTime(record.scanned_at)}</td>
                        <td>{record.discrepancy_remarks || '-'}</td>
                        <td>
                          <div className="inventory-action-stack">
                            <button
                              type="button"
                              className="btn-mini"
                              onClick={() => {
                                setActionRemarks('');
                                setPendingAction({ record, status: 'confirmed' });
                              }}
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              className="btn-mini btn-mini-green"
                              onClick={() => {
                                setActionRemarks('');
                                setPendingAction({ record, status: 'rejected' });
                              }}
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              className="btn-mini btn-mini-amber"
                              onClick={() => {
                                setActionRemarks('');
                                setPendingAction({ record, status: 'recheck' });
                              }}
                            >
                              Recheck
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="9" className="inventory-table-state">
                      No discrepancy records available for the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </PaginatedTable>
          </div>
        )}
      </div>

      <InventoryConfirmModal
        open={Boolean(pendingAction)}
        title={pendingAction ? ACTION_CONFIG[pendingAction.status]?.title || 'Confirm action' : 'Confirm action'}
        message={pendingAction
          ? `Apply "${ACTION_CONFIG[pendingAction.status]?.label}" to ${pendingAction.record.asset_name || 'this asset'}?`
          : ''}
        confirmLabel={saving ? 'Saving...' : (pendingAction ? ACTION_CONFIG[pendingAction.status]?.label || 'Confirm' : 'Confirm')}
        confirmTone={pendingAction ? ACTION_CONFIG[pendingAction.status]?.tone || 'btn-blue' : 'btn-blue'}
        confirmDisabled={saving || !actionRemarks.trim()}
        noteLabel="Validation Remarks"
        noteValue={actionRemarks}
        onNoteChange={setActionRemarks}
        notePlaceholder="Explain why this discrepancy is verified, rejected, or needs recheck."
        noteRequired
        onConfirm={runAction}
        onClose={() => {
          if (!saving) {
            setPendingAction(null);
            setActionRemarks('');
          }
        }}
      />
    </div>
  );
};

export default InspectorDiscrepancyValidation;
