import PageTitleCard from './PageTitleCard';
import { buildEndUserRequests, openRequestsByAsset, requestCategory, requestNextAction as statusMessage, REQUEST_STATUS_META as STATUS_META, formatRequestDate as formatDate } from './endUserRequestPresentation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import AssetRequestModal from './AssetRequestModal';
import { REQUEST_TYPE_META } from './assetRequestTypes';
import RequestDetailsModal from './RequestDetailsModal';
import './EndUserRequests.css';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const ALERTS_API_URL = LARAVEL_API_URLS.alerts;
const END_USERS_API_URL = LARAVEL_API_URLS.endUsers;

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
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [maintenanceLogs, setMaintenanceLogs] = useState([]);
  const [transferRequests, setTransferRequests] = useState([]);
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
      const [alertsResponse, endUsersResponse, transfersResponse, assetsResponse] = await Promise.all([
        requester(ALERTS_API_URL, {
          withCredentials: true,
          params: { action: 'maintenance_logs', limit: 200 }
        }),
        requester(END_USERS_API_URL, { withCredentials: true }),
        requester(LARAVEL_API_URLS.transferRequests, { withCredentials: true }),
        requester(LARAVEL_API_URLS.issuance, { withCredentials: true, params: { end_user_id: userInfo?.user_id } })
      ]);

      setMaintenanceLogs(Array.isArray(alertsResponse.data?.maintenance_logs) ? alertsResponse.data.maintenance_logs : []);
      setTransferRequests(transfersResponse.data?.transfer_requests || []);
      setRequestAssets((Array.isArray(assetsResponse.data) ? assetsResponse.data : []).filter(asset => Number(asset.status_id) === 2));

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
    if (isActive) fetchPanelData({ useCache: false });
  }, [fetchPanelData, isActive]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setMessage(''), 3000);
    return () => window.clearTimeout(timer);
  }, [message]);

  const requests = useMemo(() => buildEndUserRequests(maintenanceLogs, transferRequests, userInfo?.user_id), [maintenanceLogs, transferRequests, userInfo?.user_id]);

  const filteredRequests = useMemo(() => {
    const query = requestSearch.trim().toLowerCase();
    return requests.filter((request) => {
      const typeMatch = !requestTypeFilter || request.request_type === requestTypeFilter;
      const statusMatch = !requestStatusFilter || request.status === requestStatusFilter;
      if (!typeMatch || !statusMatch || (categoryFilter && requestCategory(request) !== categoryFilter)) return false;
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
  }, [requests, requestSearch, requestStatusFilter, requestTypeFilter, categoryFilter]);

  const selectedRequest = requests.find(request => request.request_key === String(selectedRequestId));
  const openByAsset = openRequestsByAsset(requests);
  const eligibleAssets = requestAssets.filter(asset => !openByAsset[asset.asset_id]);
  const totalRequests = requests.length;
  const pendingReviewCount = requests.filter(request => requestCategory(request) === 'open').length;
  const completedOrApprovedCount = requests.filter(request => requestCategory(request) === 'completed').length;
  const closedCount = requests.filter(request => requestCategory(request) === 'closed').length;
  useEffect(() => {
    if (!requestTarget) return;
    setCategoryFilter(requestTarget.category || '');
    setRequestSearch('');
    setRequestTypeFilter('');
    setRequestStatusFilter('');
    setSelectedRequestId(requestTarget.id || null);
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

    const selectedMeta = REQUEST_TYPE_META[requestForm.request_type];
    const remarks = [];
    if (revisionSource) remarks.push(`Resubmission of request REQ-${revisionSource.maintenance_log_id}`);


    try {
      await axios.post(
        requestForm.request_type === 'transfer' ? LARAVEL_API_URLS.transferRequests : ALERTS_API_URL,
        requestForm.request_type === 'transfer' ? {
          action: 'create', asset_id: Number(requestForm.asset_id),
          proposed_recipient_id: Number(requestForm.target_user_id), reason: requestForm.description.trim()
        } : {
          action: 'add_maintenance_log',
          asset_id: Number(requestForm.asset_id),
          maintenance_type: selectedMeta.maintenanceType,
          fault_type: requestForm.description.trim(),
          maintenance_status: 'requested',
          remarks: remarks.join('\n')
        },
        { withCredentials: true }
      );

      invalidateApiCache();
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

  const cancelTransfer = async request => {
    setSaving(true);
    try {
      await axios.post(LARAVEL_API_URLS.transferRequests, { action: 'cancel', transfer_request_id: request.transfer_request_id }, { withCredentials: true });
      invalidateApiCache();
      await fetchPanelData({ useCache: false });
      setMessageType('success'); setMessage('Transfer request cancelled.');
    } catch (error) { setMessageType('error'); setMessage(error.response?.data?.message || 'Unable to cancel request.'); }
    finally { setSaving(false); }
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
            : 'Asset reported as unserviceable after being marked beyond repair; inspection and review requested.',
          maintenance_status: 'requested',
          remarks: `Related maintenance log: #${request.maintenance_log_id}`
        },
        { withCredentials: true }
      );

      invalidateApiCache();
      setMessageType('success');
      setMessage(`${selectedMeta.requestTitle || `${selectedMeta.label} request`} submitted.`);
      await fetchPanelData({ useCache: false });
    } catch (error) {
      setMessageType('error');
      setMessage(error?.response?.data?.message || `Failed to submit ${selectedMeta.requestTitle?.toLowerCase() || `${selectedMeta.label.toLowerCase()} request`}.`);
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
      <PageTitleCard className="enduser-overview-heading"><div>
        <h2>My Requests</h2>
        <p>Submit and track requests for your assigned assets</p>
      </div></PageTitleCard>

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
            <p>Open Requests</p>
            <h3>{pendingReviewCount}</h3>
          </div>
          <div className="enduser-overview-stat-icon slate">
            <i className="far fa-clock"></i>
          </div>
        </div>
        <div className="enduser-overview-stat-card">
          <div className="enduser-overview-stat-copy">
            <p>Completed Requests</p>
            <h3>{completedOrApprovedCount}</h3>
          </div>
          <div className="enduser-overview-stat-icon green">
            <i className="far fa-check-circle"></i>
          </div>
        </div>
        <div className="enduser-overview-stat-card"><div className="enduser-overview-stat-copy"><p>Declined / Cancelled</p><h3>{closedCount}</h3></div><div className="enduser-overview-stat-icon slate"><i className="fas fa-ban" aria-hidden="true" /></div></div>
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
                <option value="disposal_evaluation">{REQUEST_TYPE_META.disposal_evaluation.label}</option>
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
                {Object.entries(STATUS_META).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
              </select>
          </div>
          <div className="enduser-requests-toolbar-buttons">
              <button type="button" className="btn btn-gray" onClick={() => { setRequestSearch(''); setRequestTypeFilter(''); setRequestStatusFilter(''); setCategoryFilter(''); }}>Clear filters</button>
              <button type="button" className="btn btn-gray" onClick={() => fetchPanelData({ useCache: false })} disabled={loading}>
                <i className={`fas ${loading ? 'fa-spinner fa-spin' : 'fa-sync-alt'}`} aria-hidden="true"></i> Refresh
              </button>
              <button type="button" className="btn btn-navy enduser-request-create-btn" onClick={() => { setRevisionSource(null); setRequestForm({ request_type: 'repair', asset_id: '', target_user_id: '', description: '' }); setFormErrors({}); setMessage(''); setShowModal(true); }}>
                <i className="fas fa-plus"></i> New Request
              </button>
          </div>
        </div>

        <div className="enduser-request-quick-filters" role="group" aria-label="Quick request filters">
          {[['', 'All', totalRequests], ['open', 'Open', pendingReviewCount], ['completed', 'Completed', completedOrApprovedCount], ['closed', 'Declined / Cancelled', closedCount]].map(([value, label, count]) => <button key={value} type="button" aria-pressed={categoryFilter === value} onClick={() => { setCategoryFilter(value); setRequestStatusFilter(''); }}>{label} ({count})</button>)}
        </div>
        <div className="enduser-requests-content">
          {loading ? (
            <div className="enduser-assets-empty"><i className="fas fa-spinner fa-spin"></i> Loading...</div>
          ) : (
            filteredRequests.length > 0 ? (
              <div className="enduser-assets-list enduser-request-list">
                {filteredRequests.map((request) => {
                  return (
                    <article id={`enduser-request-${request.request_key}`} key={request.request_key} className="enduser-request-item">
                      <button
                        type="button"
                        className="enduser-asset-item enduser-request-summary"
                        aria-haspopup="dialog"
                        aria-label={`View details for ${request.request_number}: ${request.request_title || `${request.request_label} Request`} for ${request.asset_label} (${request.property_number})`}
                        onClick={() => setSelectedRequestId(request.request_key)}
                      >
                        <span className={`item-icon enduser-request-icon ${request.request_type}`}>
                          <i className={request.icon}></i>
                        </span>
                        <span className="item-main enduser-request-main">
                        <span className="enduser-request-headline">
                            <strong className="enduser-card-title">{request.request_title || `${request.request_label} Request`}</strong>
                            <span className={`enduser-request-status ${request.status_tone}`}>{request.status_label}</span>
                          </span>
                          <small className="enduser-request-titleline">{request.asset_label} &middot; {request.property_number}</small>
                          <small className="enduser-request-next-action">{statusMessage(request)}</small>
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
                {requestSearch || requestTypeFilter || requestStatusFilter || categoryFilter ? 'No requests match your filters.' : 'No requests submitted yet.'}
              </div>
            )
          )}
        </div>
      </div>

      {isActive && selectedRequest && (
        <RequestDetailsModal onCancelTransfer={cancelTransfer} request={selectedRequest} statusMessage={statusMessage(selectedRequest)} saving={saving} message={message} messageType={messageType}
          onClose={() => setSelectedRequestId(null)} onFollowUp={submitFollowUpRequest}
          onRevise={reviseRequest} />
      )}

      {showModal && <AssetRequestModal form={requestForm} setForm={setRequestForm}
        revisionSource={revisionSource}
        assets={eligibleAssets} recipients={recipientOptions} errors={formErrors} saving={saving}
        warning={!eligibleAssets.length ? 'No assigned assets are available for a new request. View your open requests to track their progress.' : ''}
        message={messageType === 'error' ? message : ''}
        onClose={() => !saving && setShowModal(false)} onSubmit={submitRequest} />}

    </div>
  );
};

export default EndUserRequests;
