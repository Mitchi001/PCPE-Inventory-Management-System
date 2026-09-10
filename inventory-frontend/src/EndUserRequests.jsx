import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import AssetRequestModal from './AssetRequestModal';
import { REQUEST_TYPE_META } from './assetRequestTypes';
import RequestDetailsModal from './RequestDetailsModal';
import './EndUserRequests.css';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const ALERTS_API_URL = LARAVEL_API_URLS.alerts;
const END_USERS_API_URL = LARAVEL_API_URLS.endUsers;

const STATUS_META = {
  requested: { label: 'Pending', tone: 'pending' },
  scheduled: { label: 'Scheduled', tone: 'pending' },
  for_approval: { label: 'Inspected - Awaiting Return Decision', tone: 'pending' },
  awaiting_receipt: { label: 'Approved - Awaiting Handover', tone: 'pending' },
  awaiting_assignment: { label: 'Received - Awaiting Inspector', tone: 'pending' },
  inspection: { label: 'Under Inspection', tone: 'pending' },
  inspected: { label: 'Inspection Completed', tone: 'approved' },
  disposal_review: { label: 'Disposal Review', tone: 'pending' },
  for_disposal: { label: 'Approved for Disposal', tone: 'approved' },
  disposed: { label: 'Disposed', tone: 'approved' },
  repair_assessment: { label: 'Repair Assessment', tone: 'pending' },
  ongoing: { label: 'In Progress', tone: 'pending' },
  resolved: { label: 'Approved', tone: 'approved' },
  beyond_repair: { label: 'Beyond Repair', tone: 'declined' },
  declined: { label: 'Declined', tone: 'declined' }
};

const safeDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
};

const formatDate = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const getRequestType = (maintenanceType = '') => {
  const normalized = String(maintenanceType || '').trim().toLowerCase();
  if (normalized.includes('disposal')) return 'disposal_evaluation';
  if (normalized.includes('transfer')) return 'transfer';
  if (normalized.includes('return')) return 'return';
  return 'repair';
};

const getStatusKey = (status = '') => {
  const normalized = String(status || '').trim().toLowerCase();
  return STATUS_META[normalized] ? normalized : 'requested';
};

const statusMessage = (request) => {
  if (request.status === 'for_approval') return 'Inspection is complete. Await the custodian?s return decision; keep the asset until handover is approved.';
  if (request.status === 'awaiting_receipt') return 'Bring the asset and its accessories to the Property Custodian. Accountability remains active until receipt.';
  if (request.status === 'awaiting_assignment') return 'Physical handover recorded. Waiting for an inspector.';
  if (request.status === 'inspection') return 'The received asset is being inspected.';
  if (['inspected', 'disposal_review', 'for_disposal', 'disposed', 'repair_assessment'].includes(request.status)) return STATUS_META[request.status].label;
  if (request.status === 'requested') return 'Awaiting review from Property Custodian';
  if (request.status === 'scheduled') return 'Scheduled for staff action';
  if (request.status === 'ongoing') return 'Currently being processed';
  if (request.status === 'resolved') return request.request_type === 'repair' ? 'Repair completed' : 'Request approved';
  if (request.status === 'beyond_repair') return 'Technician marked the asset beyond repair';
  if (request.status === 'declined') return 'Request was declined';
  return 'Pending review';
};

const EndUserRequests = ({ userInfo, requestTarget, isActive = true }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('success');
  const [showModal, setShowModal] = useState(false);
  const [revisionSource, setRevisionSource] = useState(null);
  const [requestTypeFilter, setRequestTypeFilter] = useState('');
  const [requestStatusFilter, setRequestStatusFilter] = useState('');
  const [requestSearch, setRequestSearch] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [maintenanceLogs, setMaintenanceLogs] = useState([]);
  const [requestAssets, setRequestAssets] = useState([]);
  const [recipientOptions, setRecipientOptions] = useState([]);
  const [formErrors, setFormErrors] = useState({});
  const [requestForm, setRequestForm] = useState({
    request_type: 'repair',
    asset_id: '',
    target_user_id: '',
    description: ''
  });

  const fetchPanelData = useCallback(async ({ useCache = true } = {}) => {
    setLoading(true);
    try {
      const requester = useCache ? getCachedApi : axios.get;
      const [alertsResponse, endUsersResponse] = await Promise.all([
        requester(ALERTS_API_URL, {
          withCredentials: true,
          params: { action: 'maintenance_logs', limit: 200 }
        }),
        requester(END_USERS_API_URL, { withCredentials: true })
      ]);

      setMaintenanceLogs(Array.isArray(alertsResponse.data?.maintenance_logs) ? alertsResponse.data.maintenance_logs : []);
      setRequestAssets(Array.isArray(alertsResponse.data?.maintenance_assets) ? alertsResponse.data.maintenance_assets : []);

      const currentUserId = Number(userInfo?.user_id || 0);
      const endUsers = Array.isArray(endUsersResponse.data?.end_users) ? endUsersResponse.data.end_users : [];
      setRecipientOptions(
        endUsers.filter((user) => Number(user.user_id) !== currentUserId)
      );
    } catch (error) {
      setMessageType('error');
      setMessage(error?.response?.data?.message || 'Failed to load requests.');
    } finally {
      setLoading(false);
    }
  }, [userInfo?.user_id]);

  useEffect(() => {
    fetchPanelData({ useCache: true });
  }, [fetchPanelData]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setMessage(''), 3000);
    return () => window.clearTimeout(timer);
  }, [message]);

  const requests = useMemo(() => {
    const currentUserId = Number(userInfo?.user_id || 0);
    return maintenanceLogs
      .filter((log) => Number(log.requested_by_user_id || 0) === currentUserId)
      .map((log) => {
        const requestType = getRequestType(log.maintenance_type);
        let status = getStatusKey(log.maintenance_status);
        if (['return', 'disposal_evaluation'].includes(requestType) && log.return_workflow_status) {
          const disposalStages = { inspector_reviewed: 'disposal_review', candidate: 'for_disposal', disposed: 'disposed', not_candidate: 'repair_assessment' };
          status = disposalStages[log.return_disposal_status] || ({ for_approval: 'for_approval', declined: 'declined', approved: 'awaiting_receipt', awaiting_assignment: 'awaiting_assignment', inspection: 'inspection', completed: 'inspected' }[log.return_workflow_status]) || status;
        }
        const assetLabel = log.asset_name || `Asset #${log.asset_id}`;
        const propertyNumber = log.property_number || '-';
        const transferTarget = String(log.remarks || '').match(/Transfer To:\s*(.+)$/im)?.[1] || '';

        return {
          ...log,
          request_type: requestType,
          status,
          status_label: status === 'resolved' && requestType === 'repair' ? 'Completed' : STATUS_META[status].label,
          request_number: `REQ-${log.maintenance_log_id}`,
          status_tone: STATUS_META[status].tone,
          request_label: REQUEST_TYPE_META[requestType].label,
          icon: REQUEST_TYPE_META[requestType].icon,
          asset_label: assetLabel,
          property_number: propertyNumber,
          created_sort: safeDate(log.created_at || log.maintenance_date),
          transfer_target: transferTarget
        };
      })
      .sort((left, right) => String(right.created_sort).localeCompare(String(left.created_sort)));
  }, [maintenanceLogs, userInfo?.user_id]);

  const filteredRequests = useMemo(() => {
    const query = requestSearch.trim().toLowerCase();
    return requests.filter((request) => {
      const typeMatch = !requestTypeFilter || request.request_type === requestTypeFilter;
      const statusMatch = !requestStatusFilter || request.status === requestStatusFilter;
      if (!typeMatch || !statusMatch) return false;
      if (!query) return true;

      const searchBlob = [
        request.request_number,
        request.request_label,
        request.asset_label,
        request.property_number,
        request.fault_type,
        request.remarks,
        request.transfer_target
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchBlob.includes(query);
    });
  }, [requests, requestSearch, requestStatusFilter, requestTypeFilter]);

  const selectedRequest = requests.find(request => Number(request.maintenance_log_id) === Number(selectedRequestId));
  const totalRequests = requests.length;
  const pendingReviewCount = requests.filter((request) => STATUS_META[request.status].tone === 'pending' || ['for_disposal', 'repair_assessment'].includes(request.status)).length;
  const completedOrApprovedCount = requests.filter((request) => ['resolved', 'inspected', 'disposed', 'awaiting_receipt', 'for_disposal'].includes(request.status)).length;
  useEffect(() => {
    if (!requestTarget?.id) return;
    setRequestSearch('');
    setRequestTypeFilter('');
    setRequestStatusFilter('');
    setSelectedRequestId(requestTarget.id);
    void fetchPanelData({ useCache: false });
  }, [requestTarget, fetchPanelData]);

  const submitRequest = async () => {
    const errors = {};
    if (!requestForm.asset_id) errors.asset_id = 'Please choose an asset.';
    if (!requestForm.description.trim()) errors.description = 'Please enter a request reason.';
    if (requestForm.request_type === 'transfer' && !requestForm.target_user_id) {
      errors.target_user_id = 'Please select who will receive the asset.';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setSaving(true);
    setFormErrors({});

    const selectedRecipient = recipientOptions.find((user) => Number(user.user_id) === Number(requestForm.target_user_id));
    const selectedMeta = REQUEST_TYPE_META[requestForm.request_type];
    const remarks = [];
    if (revisionSource) remarks.push(`Resubmission of request REQ-${revisionSource.maintenance_log_id}`);

    if (requestForm.request_type === 'transfer' && selectedRecipient) {
      remarks.push(`Transfer To: ${[selectedRecipient.first_name, selectedRecipient.last_name].filter(Boolean).join(' ').trim()} (#${selectedRecipient.user_id})`);
    }

    try {
      await axios.post(
        ALERTS_API_URL,
        {
          action: 'add_maintenance_log',
          asset_id: Number(requestForm.asset_id),
          maintenance_type: selectedMeta.maintenanceType,
          fault_type: requestForm.description.trim(),
          maintenance_status: 'requested',
          remarks: remarks.join('\n')
        },
        { withCredentials: true }
      );

      invalidateApiCache(ALERTS_API_URL);
      setShowModal(false);
      setRevisionSource(null);
      setRequestForm({
        request_type: 'repair',
        asset_id: '',
        target_user_id: '',
        description: ''
      });
      setMessageType('success');
      setMessage('Request submitted successfully.');
      await fetchPanelData({ useCache: false });
    } catch (error) {
      setMessageType('error');
      setMessage(error?.response?.data?.message || 'Failed to submit request.');
      setFormErrors(error?.response?.data?.errors || {});
    } finally {
      setSaving(false);
    }
  };

  const submitFollowUpRequest = async (request, requestType) => {
    const selectedMeta = REQUEST_TYPE_META[requestType];
    if (!selectedMeta || !request?.asset_id) return;

    setSaving(true);
    setMessage('');
    try {
      await axios.post(
        ALERTS_API_URL,
        {
          action: 'add_maintenance_log',
          asset_id: Number(request.asset_id),
          maintenance_type: selectedMeta.maintenanceType,
          fault_type: requestType === 'return'
            ? 'Return requested after technician marked the asset beyond repair.'
            : 'Disposal evaluation requested for an asset marked beyond repair.',
          maintenance_status: 'requested',
          remarks: `Related maintenance log: #${request.maintenance_log_id}`
        },
        { withCredentials: true }
      );

      invalidateApiCache(ALERTS_API_URL);
      setMessageType('success');
      setMessage(`${selectedMeta.label} request submitted.`);
      await fetchPanelData({ useCache: false });
    } catch (error) {
      setMessageType('error');
      setMessage(error?.response?.data?.message || `Failed to submit ${selectedMeta.label.toLowerCase()} request.`);
    } finally {
      setSaving(false);
    }
  };

  const reviseRequest = (request) => {
    setRevisionSource(request);
    setRequestForm({
      request_type: request.request_type,
      asset_id: String(request.asset_id),
      target_user_id: String(request.remarks || '').match(/Transfer To:.*\(#(\d+)\)/)?.[1] || '',
      description: request.fault_type || ''
    });
    setFormErrors({});
    setMessage('');
    setSelectedRequestId(null);
    setShowModal(true);
  };



  return (
    <div className="enduser-assets-page enduser-requests-page">
      <div className="enduser-overview-heading">
        <h2>My Requests</h2>
        <p>Submit and track requests for your assigned assets</p>
      </div>

      {message && (
        <div className={`alert-message ${messageType}`} style={{ marginBottom: '16px' }}>
          <span>{message}</span>
        </div>
      )}

      <div className="enduser-overview-stat-grid enduser-request-stat-grid">
        <div className="enduser-overview-stat-card">
          <div className="enduser-overview-stat-copy">
            <p>Total Requests</p>
            <h3>{totalRequests}</h3>
          </div>
          <div className="enduser-overview-stat-icon blue">
            <i className="fas fa-clipboard-list"></i>
          </div>
        </div>
        <div className="enduser-overview-stat-card">
          <div className="enduser-overview-stat-copy">
            <p>Pending / In Progress</p>
            <h3>{pendingReviewCount}</h3>
          </div>
          <div className="enduser-overview-stat-icon slate">
            <i className="far fa-clock"></i>
          </div>
        </div>
        <div className="enduser-overview-stat-card">
          <div className="enduser-overview-stat-copy">
            <p>Completed / Approved</p>
            <h3>{completedOrApprovedCount}</h3>
          </div>
          <div className="enduser-overview-stat-icon green">
            <i className="far fa-check-circle"></i>
          </div>
        </div>
      </div>

      <div className="enduser-requests-shell">
        <div className="enduser-requests-toolbar">
          <div className="enduser-requests-filters">
              <div className="search-input-icon enduser-requests-search">
                <i className="fas fa-search"></i>
                <input
                  type="text"
                  placeholder="Search requests or assets..."
                  aria-label="Search requests or assets"
                  value={requestSearch}
                  onChange={(event) => setRequestSearch(event.target.value)}
                />
              </div>
              <select
                className="enduser-documents-type-select"
                value={requestTypeFilter}
                aria-label="Request type"
                onChange={(event) => setRequestTypeFilter(event.target.value)}
              >
                <option value="">All Types</option>
                <option value="repair">Repair</option>
                <option value="disposal_evaluation">Disposal Evaluation</option>
                <option value="return">Return</option>
                <option value="transfer">Transfer</option>
              </select>
              <select
                className="enduser-documents-type-select"
                value={requestStatusFilter}
                aria-label="Request status"
                onChange={(event) => setRequestStatusFilter(event.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="requested">Pending</option>
                <option value="scheduled">Scheduled</option>
                {Object.entries(STATUS_META).filter(([key]) => ['for_approval', 'awaiting_receipt', 'awaiting_assignment', 'inspection', 'inspected', 'disposal_review', 'for_disposal', 'disposed', 'repair_assessment'].includes(key)).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
                <option value="ongoing">In Progress</option>
                <option value="resolved">Approved / Completed</option>
                <option value="beyond_repair">Beyond Repair</option>
                <option value="declined">Declined</option>
              </select>
          </div>
          <div className="enduser-requests-toolbar-buttons">
              <button type="button" className="btn btn-gray" onClick={() => fetchPanelData({ useCache: false })} disabled={loading}>
                <i className={`fas ${loading ? 'fa-spinner fa-spin' : 'fa-sync-alt'}`} aria-hidden="true"></i> Refresh
              </button>
              <button type="button" className="btn btn-navy enduser-request-create-btn" onClick={() => { setRevisionSource(null); setRequestForm({ request_type: 'repair', asset_id: '', target_user_id: '', description: '' }); setFormErrors({}); setMessage(''); setShowModal(true); }}>
                <i className="fas fa-plus"></i> New Request
              </button>
          </div>
        </div>

        <div className="enduser-request-quick-filters" role="group" aria-label="Quick request filters">
          <button type="button" aria-pressed={requestStatusFilter === ''} onClick={() => setRequestStatusFilter('')}>All ({requests.length})</button>
          <button type="button" aria-pressed={requestStatusFilter === 'declined'} onClick={() => setRequestStatusFilter('declined')}>Declined ({requests.filter(request => request.status === 'declined').length})</button>
        </div>
        <div className="enduser-requests-content">
          {loading ? (
            <div className="enduser-assets-empty"><i className="fas fa-spinner fa-spin"></i> Loading...</div>
          ) : (
            filteredRequests.length > 0 ? (
              <div className="enduser-assets-list enduser-request-list">
                {filteredRequests.map((request) => {
                  return (
                    <article id={`enduser-request-${request.maintenance_log_id}`} key={request.maintenance_log_id} className="enduser-request-item">
                      <button
                        type="button"
                        className="enduser-asset-item enduser-request-summary"
                        aria-haspopup="dialog"
                        aria-label={`View details for ${request.request_number}: ${request.request_label} request for ${request.asset_label} (${request.property_number})`}
                        onClick={() => setSelectedRequestId(request.maintenance_log_id)}
                      >
                        <span className={`item-icon enduser-request-icon ${request.request_type}`}>
                          <i className={request.icon}></i>
                        </span>
                        <span className="item-main enduser-request-main">
                        <span className="enduser-request-headline">
                            <strong className="enduser-card-title">{request.request_label} Request</strong>
                            <span className={`enduser-request-status ${request.status_tone}`}>{request.status_label}</span>
                          </span>
                          <small className="enduser-request-titleline">{request.asset_label} &middot; {request.property_number}</small>
                          <small className="enduser-request-date">{request.request_number} &middot; Submitted {formatDate(request.created_at || request.maintenance_date)}</small>
                        </span>
                        <span className="btn btn-primary enduser-request-view-details">
                          <i className="fas fa-eye" aria-hidden="true"></i> View Details
                        </span>
                      </button>

                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="enduser-assets-empty">
                {requestSearch || requestTypeFilter || requestStatusFilter ? 'No requests match your filters.' : 'No requests submitted yet.'}
              </div>
            )
          )}
        </div>
      </div>

      {isActive && selectedRequest && (
        <RequestDetailsModal request={selectedRequest} statusMessage={statusMessage(selectedRequest)} saving={saving} message={message} messageType={messageType}
          onClose={() => setSelectedRequestId(null)} onFollowUp={submitFollowUpRequest}
          onRevise={reviseRequest} />
      )}

      {showModal && <AssetRequestModal form={requestForm} setForm={setRequestForm}
        revisionSource={revisionSource}
        assets={requestAssets} recipients={recipientOptions} errors={formErrors} saving={saving}
        eligibleDisposalIds={requests.filter(request => request.status === 'beyond_repair' && requests.find(latest => Number(latest.asset_id) === Number(request.asset_id)) === request).map(request => Number(request.asset_id))}
        message={messageType === 'error' ? message : ''}
        onClose={() => !saving && setShowModal(false)} onSubmit={submitRequest} />}

    </div>
  );
};

export default EndUserRequests;
