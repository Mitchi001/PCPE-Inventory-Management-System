import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import {
  formatDateTime,
  InventoryConfirmModal,
  InventoryToast,
  usePanelToast
} from './inventoryPanels/InventoryPanelShared';
import { useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const ACTION_LABELS = {
  candidate: 'Recommend Candidate',
  not_candidate: 'Mark Not Candidate'
};

const STATUS_LABELS = {
  pending: 'Pending Inspector Review',
  inspector_reviewed: 'Ready for Custodian Decision',
  candidate: 'Recommended for Disposal',
  not_candidate: 'Not for Disposal'
};

const DisposalVerification = ({ userInfo, isActive = true }) => {
  const [records, setRecords] = useState([]);
  const [savingId, setSavingId] = useState(0);
  const [pendingAction, setPendingAction] = useState(null);
  const [actionRemarks, setActionRemarks] = useState('');
  const { currentSession, joinedSessionId } = useInventorySessionsData(userInfo, { enabled: isActive });
  const { toast, showToast } = usePanelToast();
  const activeSessionId = joinedSessionId || Number(currentSession?.inventory_count_session_id || 0);

  const fetchRecords = useCallback(async () => {
    if (!activeSessionId) {
      setRecords([]);
      return;
    }

    const res = await axios.get(LARAVEL_API_URLS.inventoryCounts, {
      withCredentials: true,
      params: {
        view: 'disposal',
        session_id: activeSessionId,
      },
    });
    setRecords(Array.isArray(res.data?.records) ? res.data.records : []);
  }, [activeSessionId]);

  useEffect(() => {
    if (!isActive) return;
    const timer = window.setTimeout(() => {
      void fetchRecords();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchRecords, isActive]);

  const submit = async () => {
    if (!pendingAction) return;

    const trimmedRemarks = actionRemarks.trim();
    if (!trimmedRemarks) {
      showToast('Validation remarks are required before submitting disposal verification.', 'error');
      return;
    }

    setSavingId(Number(pendingAction.inventoryCountId));
    try {
      await axios.post(LARAVEL_API_URLS.inventoryCounts, {
        action: 'verify_disposal',
        inventory_count_id: Number(pendingAction.inventoryCountId),
        status: pendingAction.status,
        validation_remarks: trimmedRemarks,
      }, {
        withCredentials: true,
      });
      await fetchRecords();
      showToast('Disposal verification updated.');
      setPendingAction(null);
      setActionRemarks('');
    } catch (error) {
      showToast(error?.response?.data?.message || 'Unable to update disposal verification.', 'error');
    } finally {
      setSavingId(0);
    }
  };

  const openActionModal = (item, status) => {
    setPendingAction({
      inventoryCountId: Number(item.inventory_count_id),
      status,
      assetName: item.asset_name || item.qr_code_string || 'Unregistered QR'
    });
    setActionRemarks(item.disposal_verification_remarks || '');
  };

  return (
    <div className="app-container">
      <InventoryToast toast={toast} />

      <div className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-recycle"></i> Disposal Verification</h2>
          <p className="report-subtitle">Review inspector-verified disposal candidates from the active physical count.</p>
        </div>
      </div>

      <table className="custom-table">
        <thead>
          <tr>
            <th>Asset</th>
            <th>Reason</th>
            <th>Verification Status</th>
            <th>Inspector Findings</th>
            <th>Validation Remarks</th>
            <th>Verified By</th>
            <th>Updated</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {!activeSessionId ? (
            <tr><td colSpan="8" style={{ textAlign: 'center', padding: '18px' }}>Open an active inventory session first.</td></tr>
          ) : records.length > 0 ? (
            records.map((item) => (
              <tr key={item.inventory_count_id}>
                <td>{item.asset_name || item.qr_code_string || 'Unregistered QR'}</td>
                <td>{item.disposal_reason || item.scan_status_label || 'Condition-based review'}</td>
                <td>{STATUS_LABELS[item.disposal_verification_status] || item.disposal_verification_status || STATUS_LABELS.pending}</td>
                <td>{item.condition_verification_remarks || '-'}</td>
                <td>{item.disposal_verification_remarks || '-'}</td>
                <td>{item.disposal_verified_by_name || '-'}</td>
                <td>{formatDateTime(item.updated_at || item.scanned_at)}</td>
                <td>
                  <div className="action-buttons">
                    <button className="btn-icon btn-edit" title="Candidate" onClick={() => openActionModal(item, 'candidate')} disabled={savingId === Number(item.inventory_count_id)}>
                      <i className="fas fa-check"></i>
                    </button>
                    <button className="btn-icon btn-delete" title="Not Candidate" onClick={() => openActionModal(item, 'not_candidate')} disabled={savingId === Number(item.inventory_count_id)}>
                      <i className="fas fa-times"></i>
                    </button>
                  </div>
                </td>
              </tr>
            ))
          ) : (
            <tr><td colSpan="8" style={{ textAlign: 'center', padding: '18px' }}>No disposal candidates pending review.</td></tr>
          )}
        </tbody>
      </table>

      <InventoryConfirmModal
        open={Boolean(pendingAction)}
        title={pendingAction ? ACTION_LABELS[pendingAction.status] : 'Update Disposal Verification'}
        message={pendingAction ? `Apply this decision to ${pendingAction.assetName}?` : ''}
        confirmLabel={savingId > 0 ? 'Saving...' : (pendingAction ? ACTION_LABELS[pendingAction.status] : 'Confirm')}
        confirmTone={pendingAction?.status === 'candidate' ? 'btn-green' : 'btn-blue'}
        confirmDisabled={savingId > 0 || !actionRemarks.trim()}
        noteLabel="Validation Remarks"
        noteValue={actionRemarks}
        onNoteChange={setActionRemarks}
        notePlaceholder="Explain why this asset should or should not be a disposal candidate."
        noteRequired
        onConfirm={submit}
        onClose={() => {
          if (savingId === 0) {
            setPendingAction(null);
            setActionRemarks('');
          }
        }}
      />
    </div>
  );
};

export default DisposalVerification;
