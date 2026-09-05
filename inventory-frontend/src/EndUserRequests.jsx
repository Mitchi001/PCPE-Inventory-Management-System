import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const ALERTS_API_URL = LARAVEL_API_URLS.alerts;
const MESSAGES_API_URL = LARAVEL_API_URLS.messages;
const END_USERS_API_URL = LARAVEL_API_URLS.endUsers;

const REQUEST_TYPE_META = {
  repair: {
    label: 'Repair',
    subtitle: 'Report a malfunction',
    icon: 'fas fa-wrench',
    maintenanceType: 'Repair',
    descriptionLabel: 'Issue Description',
    descriptionPlaceholder: 'Describe what is wrong with the asset...'
  },
  return: {
    label: 'Return',
    subtitle: 'Return to PSO',
    icon: 'fas fa-arrow-left',
    maintenanceType: 'Return Request',
    descriptionLabel: 'Return Reason',
    descriptionPlaceholder: 'Explain why you are returning this asset...'
  },
  disposal_evaluation: {
    label: 'Disposal Evaluation',
    subtitle: 'For beyond repair assets',
    icon: 'fas fa-recycle',
    maintenanceType: 'Disposal Evaluation Request',
    descriptionLabel: 'Disposal Evaluation Reason',
    descriptionPlaceholder: 'Explain why this beyond repair asset should be evaluated for disposal...'
  },
  transfer: {
    label: 'Transfer',
    subtitle: 'Re-assign to user',
    icon: 'fas fa-exchange-alt',
    maintenanceType: 'Transfer Request',
    descriptionLabel: 'Transfer Reason',
    descriptionPlaceholder: 'Explain why the asset needs to be transferred...'
  }
};

const STATUS_META = {
  requested: { label: 'Pending', tone: 'pending' },
  scheduled: { label: 'Scheduled', tone: 'pending' },
  awaiting_receipt: { label: 'Approved - Awaiting Handover', tone: 'pending' },
  awaiting_assignment: { label: 'Received - Awaiting Inspector', tone: 'pending' },
  inspection: { label: 'Under Inspection', tone: 'pending' },
  inspected: { label: 'Inspection Completed', tone: 'approved' },
  disposal_review: { label: 'Disposal Review', tone: 'pending' },
  for_disposal: { label: 'Approved for Disposal', tone: 'approved' },
  disposed: { label: 'Disposed', tone: 'approved' },
  repair_assessment: { label: 'Repair Assessment', tone: 'pending' },
  ongoing: { label: 'In Progress', tone: 'approved' },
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
  return date.toLocaleDateString();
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
  if (request.status === 'awaiting_receipt') return 'Bring the asset and its accessories to the Property Custodian. Accountability remains active until receipt.';
  if (request.status === 'awaiting_assignment') return 'Physical handover recorded. Waiting for an inspector.';
  if (request.status === 'inspection') return 'The received asset is being inspected.';
  if (['inspected', 'disposal_review', 'for_disposal', 'disposed', 'repair_assessment'].includes(request.status)) return STATUS_META[request.status].label;
  if (request.status === 'requested') return 'Awaiting review from Property Custodian';
  if (request.status === 'scheduled') return 'Scheduled for staff action';
  if (request.status === 'ongoing') return 'Currently being processed';
  if (request.status === 'resolved') return 'Request approved or completed';
  if (request.status === 'beyond_repair') return 'Technician marked the asset beyond repair';
  if (request.status === 'declined') return 'Request was declined';
  return 'Pending review';
};

const notificationTone = (item) => {
  if (item.kind === 'message') return 'info';
  if (item.status === 'declined') return 'danger';
  if (item.status === 'resolved' || item.status === 'ongoing') return 'success';
  return 'warning';
};

const EndUserRequests = ({ userInfo, issuedAssets = [] }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('success');
  const [activePanel, setActivePanel] = useState('requests');
  const [showModal, setShowModal] = useState(false);
  const [requestTypeFilter, setRequestTypeFilter] = useState('');
  const [requestStatusFilter, setRequestStatusFilter] = useState('');
  const [requestSearch, setRequestSearch] = useState('');
  const [expandedRequestId, setExpandedRequestId] = useState(null);
  const [maintenanceLogs, setMaintenanceLogs] = useState([]);
  const [requestAssets, setRequestAssets] = useState([]);
  const [messageContacts, setMessageContacts] = useState([]);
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
      const [alertsResponse, messagesResponse, endUsersResponse] = await Promise.all([
        requester(ALERTS_API_URL, {
          withCredentials: true,
          params: { action: 'maintenance_logs', limit: 200 }
        }),
        requester(MESSAGES_API_URL, { withCredentials: true }),
        requester(END_USERS_API_URL, { withCredentials: true })
      ]);

      setMaintenanceLogs(Array.isArray(alertsResponse.data?.maintenance_logs) ? alertsResponse.data.maintenance_logs : []);
      setRequestAssets(Array.isArray(alertsResponse.data?.maintenance_assets) ? alertsResponse.data.maintenance_assets : []);
      setMessageContacts(Array.isArray(messagesResponse.data?.users) ? messagesResponse.data.users : []);

      const currentUserId = Number(userInfo?.user_id || 0);
      const endUsers = Array.isArray(endUsersResponse.data?.end_users) ? endUsersResponse.data.end_users : [];
      setRecipientOptions(
        endUsers.filter((user) => Number(user.user_id) !== currentUserId)
      );
    } catch (error) {
      setMessageType('error');
      setMessage(error?.response?.data?.message || 'Failed to load requests and notifications.');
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
          status = disposalStages[log.return_disposal_status] || ({ approved: 'awaiting_receipt', awaiting_assignment: 'awaiting_assignment', inspection: 'inspection', completed: 'inspected' }[log.return_workflow_status]) || status;
        }
        const assetLabel = log.asset_name || `Asset #${log.asset_id}`;
        const propertyNumber = log.property_number || '-';
        const transferTarget = String(log.remarks || '').match(/Transfer To:\s*(.+)$/im)?.[1] || '';

        return {
          ...log,
          request_type: requestType,
          status,
          status_label: STATUS_META[status].label,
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

  const notifications = useMemo(() => {
    const requestNotifications = requests.map((request) => {
      const titleByType = {
        repair: 'Repair Request Update',
        disposal_evaluation: 'Disposal Evaluation Update',
        return: 'Return Request Update',
        transfer: 'Transfer Request Update'
      };
      const bodyByStatus = {
        requested: `Your ${request.request_label.toLowerCase()} for ${request.asset_label} is pending review.`,
        scheduled: `${request.asset_label} has been scheduled for staff review.`,
        ongoing: `${request.asset_label} is currently being processed by the Property Custodian.`,
        resolved: `${request.asset_label} request has been approved or completed.`,
        beyond_repair: `${request.asset_label} was marked beyond repair. You may request return or disposal evaluation.`,
        declined: `${request.asset_label} request was declined.`
      };

      return {
        id: `request-${request.maintenance_log_id}`,
        kind: 'request',
        title: titleByType[request.request_type] || 'Request Update',
        body: bodyByStatus[request.status] || `${request.asset_label} has a new update.`,
        tag: request.request_label,
        date: request.created_at || request.maintenance_date,
        status: request.status
      };
    });

    const messageNotifications = messageContacts
      .filter((contact) => Number(contact.unread_count || 0) > 0)
      .map((contact) => ({
        id: `message-${contact.user_id}`,
        kind: 'message',
        title: 'Unread Message',
        body: `${contact.unread_count} unread message(s) from ${(contact.full_name || '').trim() || 'a contact'}.`,
        tag: 'Message',
        date: contact.last_message_at || '',
        status: 'requested'
      }));

    const assignmentNotifications = issuedAssets
      .filter((asset) => Number(asset.status_id || 0) === 2)
      .slice(0, 5)
      .map((asset) => ({
        id: `asset-${asset.issuance_id || asset.asset_id}`,
        kind: 'assignment',
        title: 'Asset Assigned to You',
        body: `${asset.asset_name || 'Asset'} (${asset.property_number || '-'}) is under your accountability${asset.accountability_reference_number ? ` via ${asset.accountability_reference_number}` : ''}.`,
        tag: 'Assignment',
        date: asset.date_issued,
        status: 'resolved'
      }));

    return [...messageNotifications, ...requestNotifications, ...assignmentNotifications]
      .sort((left, right) => String(safeDate(right.date)).localeCompare(String(safeDate(left.date))));
  }, [issuedAssets, messageContacts, requests]);

  const totalRequests = requests.length;
  const pendingReviewCount = requests.filter((request) => ['requested', 'scheduled'].includes(request.status)).length;
  const beyondRepairCount = requests.filter((request) => request.status === 'beyond_repair').length;
  const unreadNotifications = messageContacts.reduce((sum, contact) => sum + Number(contact.unread_count || 0), 0);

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
      setRequestForm({
        request_type: 'repair',
        asset_id: '',
        target_user_id: '',
        description: ''
      });
      setMessageType('success');
      setMessage('Request submitted successfully.');
      await fetchPanelData({ useCache: false });
      setActivePanel('requests');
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
      setActivePanel('requests');
    } catch (error) {
      setMessageType('error');
      setMessage(error?.response?.data?.message || `Failed to submit ${selectedMeta.label.toLowerCase()} request.`);
    } finally {
      setSaving(false);
    }
  };

  const currentRequestMeta = REQUEST_TYPE_META[requestForm.request_type];

  return (
    <div className="enduser-assets-page enduser-requests-page">
      <div className="enduser-overview-heading">
        <h2>Requests & Notifications</h2>
        <p>Submit requests and track updates for your assigned assets</p>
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
            <p>Pending Review</p>
            <h3>{pendingReviewCount}</h3>
          </div>
          <div className="enduser-overview-stat-icon slate">
            <i className="far fa-clock"></i>
          </div>
        </div>
        <div className="enduser-overview-stat-card">
          <div className="enduser-overview-stat-copy">
            <p>Beyond Repair</p>
            <h3>{beyondRepairCount}</h3>
          </div>
          <div className="enduser-overview-stat-icon green">
            <i className="far fa-check-circle"></i>
          </div>
        </div>
        <div className="enduser-overview-stat-card">
          <div className="enduser-overview-stat-copy">
            <p>Unread Notifications</p>
            <h3>{unreadNotifications}</h3>
          </div>
          <div className="enduser-overview-stat-icon danger">
            <i className="far fa-bell"></i>
          </div>
        </div>
      </div>

      <div className="enduser-requests-shell">
        <div className="enduser-requests-toolbar">
          <div className="enduser-documents-tab-shell enduser-requests-tab-shell">
            <div className="tab-group">
              <button
                type="button"
                className={`custom-tab ${activePanel === 'requests' ? 'active' : ''}`}
                onClick={() => setActivePanel('requests')}
              >
                <i className="fas fa-clipboard-list"></i>
                My Requests ({totalRequests})
              </button>
              <button
                type="button"
                className={`custom-tab ${activePanel === 'notifications' ? 'active' : ''}`}
                onClick={() => setActivePanel('notifications')}
              >
                <i className="far fa-bell"></i>
                Notifications
              </button>
            </div>
          </div>

          <div className="enduser-requests-actions">
            {activePanel === 'notifications' && (
              <button
                type="button"
                className="btn btn-gray enduser-request-refresh-btn"
                onClick={() => fetchPanelData({ useCache: false })}
                disabled={loading}
              >
                <i className={`fas ${loading ? 'fa-spinner fa-spin' : 'fa-sync-alt'}`}></i> Refresh
              </button>
            )}
            {activePanel === 'requests' && (
              <>
              <button
                type="button"
                className="btn btn-gray enduser-request-refresh-btn"
                onClick={() => fetchPanelData({ useCache: false })}
                disabled={loading}
              >
                <i className={`fas ${loading ? 'fa-spinner fa-spin' : 'fa-sync-alt'}`}></i> Refresh
              </button>
              <div className="search-input-icon enduser-requests-search">
                <i className="fas fa-search"></i>
                <input
                  type="text"
                  placeholder="Search..."
                  value={requestSearch}
                  onChange={(event) => setRequestSearch(event.target.value)}
                />
              </div>
              <select
                className="enduser-documents-type-select"
                value={requestTypeFilter}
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
                onChange={(event) => setRequestStatusFilter(event.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="requested">Pending</option>
                <option value="scheduled">Scheduled</option>
                {Object.entries(STATUS_META).filter(([key]) => ['awaiting_receipt', 'awaiting_assignment', 'inspection', 'inspected', 'disposal_review', 'for_disposal', 'disposed', 'repair_assessment'].includes(key)).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
                <option value="ongoing">In Progress</option>
                <option value="resolved">Approved</option>
                <option value="beyond_repair">Beyond Repair</option>
                <option value="declined">Declined</option>
              </select>
              <button type="button" className="btn btn-navy enduser-request-create-btn" onClick={() => setShowModal(true)}>
                <i className="fas fa-plus"></i> New Request
              </button>
              </>
            )}
          </div>
        </div>

        <div className="enduser-requests-content">
          {loading ? (
            <div className="enduser-assets-empty"><i className="fas fa-spinner fa-spin"></i> Loading...</div>
          ) : activePanel === 'requests' ? (
            filteredRequests.length > 0 ? (
              <div className="enduser-assets-list enduser-request-list">
                {filteredRequests.map((request) => {
                  const expanded = Number(expandedRequestId) === Number(request.maintenance_log_id);
                  return (
                    <article key={request.maintenance_log_id} className={`enduser-request-item ${expanded ? 'expanded' : ''}`}>
                      <button
                        type="button"
                        className={`enduser-asset-item enduser-request-summary ${expanded ? 'selected' : ''}`}
                        onClick={() => setExpandedRequestId(expanded ? null : request.maintenance_log_id)}
                      >
                        <span className={`item-icon enduser-request-icon ${request.request_type}`}>
                          <i className={request.icon}></i>
                        </span>
                        <span className="item-main enduser-request-main">
                        <span className="enduser-request-headline">
                            <strong className="enduser-card-title">{request.request_label} Request</strong>
                            <span className={`enduser-request-status ${request.status_tone}`}>{request.status_label}</span>
                          </span>
                          <small className="enduser-request-titleline">{request.asset_label} · {request.property_number}</small>
                          <small className="enduser-request-date">{formatDate(request.created_at || request.maintenance_date)}</small>
                          <small>{formatDate(request.created_at || request.maintenance_date)} · {statusMessage(request)}</small>
                        </span>
                        <span className={`enduser-request-expand ${expanded ? 'open' : ''}`}>
                          <i className={`fas ${expanded ? 'fa-chevron-up' : 'fa-chevron-down'}`}></i>
                        </span>
                      </button>

                      {expanded && (
                        <div className="enduser-request-body">
                          <div className="enduser-request-detail-box">
                            <span className="label">Your Reason / Description</span>
                            <p>{request.fault_type || '-'}</p>
                            {request.transfer_target && (
                              <p className="enduser-request-note">Transfer To: {request.transfer_target}</p>
                            )}
                            <div className="enduser-request-inline-status">
                              <i className="far fa-clock"></i>
                              <span>{statusMessage(request)}</span>
                            </div>
                            {request.request_type === 'repair' && request.status === 'beyond_repair' ? (
                              <div className="enduser-request-followup-actions">
                                <button
                                  type="button"
                                  className="btn btn-navy"
                                  onClick={() => submitFollowUpRequest(request, 'disposal_evaluation')}
                                  disabled={saving}
                                >
                                  <i className="fas fa-recycle"></i> Request Disposal Evaluation
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-gray"
                                  onClick={() => submitFollowUpRequest(request, 'return')}
                                  disabled={saving}
                                >
                                  <i className="fas fa-arrow-left"></i> Request Return
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="enduser-assets-empty">
                {requestSearch || requestTypeFilter || requestStatusFilter ? 'No requests match your filters.' : 'No requests submitted yet.'}
              </div>
            )
          ) : notifications.length > 0 ? (
            <div className="enduser-assets-list enduser-notification-list">
              {notifications.map((item) => (
                <article key={item.id} className={`enduser-notification-item ${notificationTone(item)}`}>
                  <div className={`enduser-asset-item enduser-notification-card ${notificationTone(item)}`}>
                    <span className={`item-icon enduser-notification-icon ${notificationTone(item)}`}>
                      <i className={item.kind === 'message' ? 'far fa-envelope' : item.kind === 'assignment' ? 'fas fa-cube' : 'far fa-bell'}></i>
                    </span>
                    <div className="item-main enduser-notification-copy">
                      <div className="enduser-notification-main">
                        <strong className="enduser-card-title">{item.title}</strong>
                        <small className="enduser-request-titleline">{item.body}</small>
                        <span className="enduser-notification-tag">{item.tag}</span>
                      </div>
                    </div>
                    <small className="enduser-request-date enduser-notification-date">{formatDate(item.date)}</small>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="enduser-assets-empty">No notifications yet.</div>
          )}
        </div>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => !saving && setShowModal(false)}>
          <div className="modal-card enduser-request-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>New Asset Request</h3>
                <p className="enduser-request-modal-subtitle">Submit a return, transfer, repair, or disposal evaluation request</p>
              </div>
              <button onClick={() => !saving && setShowModal(false)} className="close-btn">&times;</button>
            </div>

            <div className="modal-body enduser-request-modal-body">
              <div className="form-group">
                <label>Request Type <span className="text-red">*</span></label>
                <div className="enduser-request-type-grid">
                  {Object.entries(REQUEST_TYPE_META).map(([key, meta]) => (
                    <button
                      key={key}
                      type="button"
                      className={`enduser-request-type-card ${requestForm.request_type === key ? 'active' : ''}`}
                      onClick={() => setRequestForm((prev) => ({ ...prev, request_type: key, target_user_id: key === 'transfer' ? prev.target_user_id : '' }))}
                      disabled={saving}
                    >
                      <i className={meta.icon}></i>
                      <strong>{meta.label}</strong>
                      <span>{meta.subtitle}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label>Select Asset <span className="text-red">*</span></label>
                <select
                  className="form-control"
                  value={requestForm.asset_id}
                  onChange={(event) => setRequestForm((prev) => ({ ...prev, asset_id: event.target.value }))}
                  disabled={saving}
                >
                  <option value="">- Choose asset -</option>
                  {requestAssets.map((asset) => (
                    <option key={asset.asset_id} value={asset.asset_id}>
                      {(asset.asset_name || 'Unnamed Asset')} - {asset.property_number || `Asset #${asset.asset_id}`}
                    </option>
                  ))}
                </select>
                {formErrors.asset_id ? <small className="maint-field-error">{formErrors.asset_id}</small> : null}
              </div>

              {requestForm.request_type === 'transfer' && (
                <div className="form-group">
                  <label>Transfer To <span className="text-red">*</span></label>
                  <select
                    className="form-control"
                    value={requestForm.target_user_id}
                    onChange={(event) => setRequestForm((prev) => ({ ...prev, target_user_id: event.target.value }))}
                    disabled={saving}
                  >
                    <option value="">- Select recipient -</option>
                    {recipientOptions.map((user) => (
                      <option key={user.user_id} value={user.user_id}>
                        {[user.first_name, user.last_name].filter(Boolean).join(' ')} ({user.username})
                      </option>
                    ))}
                  </select>
                  {formErrors.target_user_id ? <small className="maint-field-error">{formErrors.target_user_id}</small> : null}
                </div>
              )}

              <div className="form-group">
                <label>{currentRequestMeta.descriptionLabel} <span className="text-red">*</span></label>
                <textarea
                  className="form-control"
                  rows="5"
                  placeholder={currentRequestMeta.descriptionPlaceholder}
                  value={requestForm.description}
                  onChange={(event) => setRequestForm((prev) => ({ ...prev, description: event.target.value }))}
                  disabled={saving}
                />
                {formErrors.description || formErrors.fault_type ? (
                  <small className="maint-field-error">{formErrors.description || formErrors.fault_type}</small>
                ) : null}
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-gray" onClick={() => !saving && setShowModal(false)} disabled={saving}>
                Cancel
              </button>
              <button type="button" className="btn btn-navy" onClick={submitRequest} disabled={saving}>
                {saving ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EndUserRequests;
