import PaginatedTable from './PaginatedTable';
import { useMemo, useState } from 'react';
import axios from 'axios';
import { invalidateApiCache, LARAVEL_API_URLS } from './api';
import {
  formatDate,
  InventoryConfirmModal,
  InventoryEmptyState,
  InventoryPageHeader,
  InventoryStatusBadge,
  InventoryToast,
  usePanelToast
} from './inventoryPanels/InventoryPanelShared';
import { useInventoryCountRecords, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const ACTIONS = {
  confirmed: {
    title: 'Approve condition update',
    label: 'Approve Condition Update',
    tone: 'btn-green'
  },
  rejected: {
    title: 'Reject condition update',
    label: 'Reject Update',
    tone: 'btn-blue'
  },
  reinspection: {
    title: 'Request reinspection',
    label: 'Request Reinspection',
    tone: 'btn-gray'
  }
};

const InspectorConditionVerification = ({ userInfo, isActive = true }) => {
  const [search, setSearch] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [actionRemarks, setActionRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const { currentSession, joinedSessionId } = useInventorySessionsData(userInfo, { enabled: isActive });
  const activeSessionId = joinedSessionId || Number(currentSession?.inventory_count_session_id || 0);
  const { records, loading, error, refresh } = useInventoryCountRecords({
    sessionId: activeSessionId,
    view: 'condition',
    enabled: Boolean(activeSessionId) && isActive,
    refreshMs: 12000
  });
  const { toast, showToast } = usePanelToast();

  const filteredRecords = useMemo(() => {
    const query = String(search).trim().toLowerCase();
    return records.filter((record) => !query || [
      record.asset_name,
      record.property_number,
      record.remarks,
      record.condition_verification_remarks,
      record.recorded_condition_label,
      record.observed_condition_label
    ].some((value) => String(value || '').toLowerCase().includes(query)));
  }, [records, search]);

  const runAction = async () => {
    if (!pendingAction) return;
    const trimmedRemarks = actionRemarks.trim();
    if (!trimmedRemarks) {
      showToast('Remarks are required before submitting condition verification.', 'error');
      return;
    }

    setSaving(true);
    try {
      const response = await axios.post(
        LARAVEL_API_URLS.inventoryCounts,
        {
          action: 'verify_condition',
          inventory_count_id: Number(pendingAction.record.inventory_count_id),
          status: pendingAction.status,
          validation_remarks: trimmedRemarks
        },
        { withCredentials: true }
      );

      invalidateApiCache(LARAVEL_API_URLS.inventoryCounts);
      invalidateApiCache(LARAVEL_API_URLS.inventorySessions);
      showToast(response.data?.message || 'Condition verification updated.');
      setPendingAction(null);
      setActionRemarks('');
      await refresh();
    } catch (requestError) {
      showToast(requestError?.response?.data?.message || 'Unable to update condition verification.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app-container inventory-role-page">
      <InventoryToast toast={toast} />

      <InventoryPageHeader
        icon="fas fa-stethoscope"
        title="Condition Verification"
        subtitle="Validate condition changes reported by the physical count team and route rejected findings for reinspection."
      />

      <div className="panel inventory-toolbar-panel">
        <div className="search-input-icon inventory-search">
          <i className="fas fa-search"></i>
          <input
            type="text"
            placeholder="Search asset, property number, or remarks"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      <div className="panel inventory-panel-table">
        <div className="panel-header-row">
          <h3>Condition Verification Queue</h3>
          <InventoryStatusBadge label={activeSessionId ? 'Active Queue' : 'Waiting for Session'} tone={activeSessionId ? 'blue' : 'yellow'} />
        </div>

        {!activeSessionId && !loading ? (
          <InventoryEmptyState
            icon="fas fa-clipboard-check"
            title="No review session selected"
            description="An active or joined session is required before condition issues can be verified."
          />
        ) : (
          <div className="table-wrapper">
            <PaginatedTable className="custom-table">
              <thead>
                <tr>
                  <th>Asset Name</th>
                  <th>Property Number</th>
                  <th>Recorded Condition</th>
                  <th>Observed Condition</th>
                  <th>Clerk Remarks</th>
                  <th>Validation Remarks</th>
                  <th>Verified By</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="9" className="inventory-table-state">Loading condition issues...</td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan="9" className="inventory-table-state">{error}</td>
                  </tr>
                ) : filteredRecords.length > 0 ? (
                  filteredRecords.map((record) => (
                    <tr key={record.inventory_count_id}>
                      <td>{record.asset_name || '-'}</td>
                      <td>{record.property_number || record.qr_code_string || '-'}</td>
                      <td>{record.recorded_condition_label || '-'}</td>
                      <td>{record.observed_condition_label || '-'}</td>
                      <td>{record.remarks || '-'}</td>
                      <td>{record.condition_verification_remarks || '-'}</td>
                      <td>{record.condition_verified_by_name || '-'}</td>
                      <td>{formatDate(record.updated_at || record.scanned_at)}</td>
                      <td>
                        <div className="inventory-action-stack">
                          <button
                            type="button"
                            className="btn-mini btn-mini-green"
                            onClick={() => {
                              setActionRemarks('');
                              setPendingAction({ record, status: 'confirmed' });
                            }}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn-mini"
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
                              setPendingAction({ record, status: 'reinspection' });
                            }}
                          >
                            Reinspect
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="9" className="inventory-table-state">
                      No condition verification records are available for the selected filters.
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
        title={pendingAction ? ACTIONS[pendingAction.status]?.title || 'Confirm action' : 'Confirm action'}
        message={pendingAction
          ? `Apply "${ACTIONS[pendingAction.status]?.label}" to ${pendingAction.record.asset_name || 'this asset'}?`
          : ''}
        confirmLabel={saving ? 'Saving...' : (pendingAction ? ACTIONS[pendingAction.status]?.label || 'Confirm' : 'Confirm')}
        confirmTone={pendingAction ? ACTIONS[pendingAction.status]?.tone || 'btn-blue' : 'btn-blue'}
        confirmDisabled={saving || !actionRemarks.trim()}
        noteLabel="Validation Remarks"
        noteValue={actionRemarks}
        onNoteChange={setActionRemarks}
        notePlaceholder="Write the reason for approving, rejecting, or requesting reinspection."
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

export default InspectorConditionVerification;
