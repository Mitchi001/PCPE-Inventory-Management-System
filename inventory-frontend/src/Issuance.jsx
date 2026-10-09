import PageTitleCard from './PageTitleCard';
import './Issuance.css';
import IssuanceHistory from './IssuanceHistory';
import IssuanceAssetDetails from './IssuanceAssetDetails';
import PaginatedTable from './PaginatedTable';
import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import IssuanceFormPreview from './IssuanceFormPreview';
import IssuanceConfirmation from './IssuanceConfirmation';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const Issuance = ({ initialTab = 'issued', initialTabKey = 0, initialOverdue = false }) => {
  const [issuanceReview, setIssuanceReview] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [detailsAsset, setDetailsAsset] = useState(null);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formDocumentIds, setFormDocumentIds] = useState(null);
  const [activeTab, setActiveTab] = useState('issued'); // 'issued' or 'available'
  const [data, setData] = useState({ issued: [], available: [], users: [], offices: [], condition_rates: [], classifications: [] });
  const [search, setSearch] = useState('');
  const [classificationFilter, setClassificationFilter] = useState('');
  const [fundFilter, setFundFilter] = useState('');
  const [officeFilter, setOfficeFilter] = useState('');
  
  // Modal States
  const [modalType, setModalType] = useState(null); // 'issue', 'issue_bulk', 'transfer'
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [selectedAssetIds, setSelectedAssetIds] = useState([]);
  const [formData, setFormData] = useState({
    user_id: '',
    remarks: '',
    reference_type: 'PAR',
    accountability_reference_number: '',
    accountability_reference_number_ics: '',
    accountability_reference_number_par: '',
    accountability_reference_number_transfer: '',
    issued_condition_rate_id: ''
  });
  const [referenceLoading, setReferenceLoading] = useState({
    single: false,
    ics: false,
    par: false
  });
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

  const API_URL = LARAVEL_API_URLS.issuance;
  const searchableText = (value) => String(value ?? '').toLowerCase();
  const getReferenceTypeFromValue = (assetValue) => {
    const numericValue = parseFloat(assetValue);
    if (!Number.isFinite(numericValue)) return 'PAR';
    return numericValue < 50000 ? 'ICS' : 'PAR';
  };
  const resetFormData = () => ({
    user_id: '',
    remarks: '',
    reference_type: 'PAR',
    accountability_reference_number: '',
    accountability_reference_number_ics: '',
    accountability_reference_number_par: '',
    accountability_reference_number_transfer: '',
    issued_condition_rate_id: ''
  });

  const fetchData = useCallback(async (useCache = true) => {
    try {
      const requester = useCache ? getCachedApi : axios.get;
      const response = await requester(API_URL, { withCredentials: true });
      if (response.data) {
        setData({
          issued: Array.isArray(response.data.issued) ? response.data.issued : [],
          available: Array.isArray(response.data.available) ? response.data.available : [],
          users: Array.isArray(response.data.users) ? response.data.users : [],
          offices: Array.isArray(response.data.offices) ? response.data.offices : [],
          condition_rates: Array.isArray(response.data.condition_rates) ? response.data.condition_rates : [],
          classifications: Array.isArray(response.data.classifications) ? response.data.classifications : []
        });
      }
    } catch (error) {
      console.error("API Error:", error);
    }
  }, [API_URL]);

  useEffect(() => { void fetchData(); }, [fetchData]);
  useEffect(() => {
    if (initialTab === 'issued' || initialTab === 'available') {
      setActiveTab(initialTab);
      setOverdueOnly(initialOverdue);
    }
  }, [initialTab, initialTabKey, initialOverdue]);
  useEffect(() => {
    if (activeTab !== 'available') {
      setSelectedAssetIds([]);
    }
  }, [activeTab]);
  useEffect(() => {
    if (!toast.show) return undefined;
    const timer = setTimeout(() => {
      setToast(prev => ({ ...prev, show: false }));
    }, 3000);
    return () => clearTimeout(timer);
  }, [toast.show]);

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
  };

  const generateReference = async (referenceType, userId) => {
    if (!userId) return '';
    const response = await axios.get(API_URL, {
      withCredentials: true,
      params: {
        mode: 'generate_reference',
        reference_type: referenceType,
        user_id: userId
      }
    });
    return response.data?.accountability_reference_number || '';
  };

  const handleIssueUserChange = async (userIdRaw) => {
    const userId = String(userIdRaw || '');
    if (modalType === 'issue') {
      setFormData((prev) => ({ ...prev, user_id: userId, accountability_reference_number: '' }));
      if (!userId) return;
      setReferenceLoading((prev) => ({ ...prev, single: true }));
      try {
        const generated = await generateReference(formData.reference_type || 'PAR', userId);
        setFormData((prev) => ({ ...prev, user_id: userId, accountability_reference_number: generated }));
      } catch {
        setFormData((prev) => ({ ...prev, user_id: userId, accountability_reference_number: '' }));
      } finally {
        setReferenceLoading((prev) => ({ ...prev, single: false }));
      }
      return;
    }

    if (modalType === 'issue_bulk') {
      setFormData((prev) => ({
        ...prev,
        user_id: userId,
        accountability_reference_number_ics: '',
        accountability_reference_number_par: ''
      }));
      if (!userId) return;
      try {
        if (selectedIcsCount > 0) {
          setReferenceLoading((prev) => ({ ...prev, ics: true }));
          const icsRef = await generateReference('ICS', userId);
          setFormData((prev) => ({ ...prev, user_id: userId, accountability_reference_number_ics: icsRef }));
        }
        if (selectedParCount > 0) {
          setReferenceLoading((prev) => ({ ...prev, par: true }));
          const parRef = await generateReference('PAR', userId);
          setFormData((prev) => ({ ...prev, user_id: userId, accountability_reference_number_par: parRef }));
        }
      } catch {
        setFormData((prev) => ({
          ...prev,
          user_id: userId,
          accountability_reference_number_ics: selectedIcsCount > 0 ? '' : prev.accountability_reference_number_ics,
          accountability_reference_number_par: selectedParCount > 0 ? '' : prev.accountability_reference_number_par
        }));
      } finally {
        setReferenceLoading((prev) => ({ ...prev, ics: false, par: false }));
      }
    }
  };

  const getFundLabel = (fundSource) => {
    const normalizedFund = String(fundSource || '').toUpperCase();
    if (normalizedFund === 'GF') return 'General Fund (GF)';
    if (normalizedFund === 'STF') return 'Special Trust Fund (STF)';
    return fundSource || '-';
  };
  const formatAssetValue = (value) => {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return '-';
    return numericValue.toLocaleString(undefined, {
      style: 'currency',
      currency: 'PHP',
      minimumFractionDigits: 2
    });
  };

  // Filter Logic
  const getFilteredList = () => {
    const list = activeTab === 'issued' ? data.issued : data.available;
    if (!list) return [];

    return list.filter(item => {
      const query = searchableText(search);
      const matchSearch = searchableText(item.asset_name).includes(query) ||
                          searchableText(item.property_number).includes(query) ||
                          searchableText(item.first_name).includes(query) ||
                          searchableText(item.last_name).includes(query) ||
                          searchableText(`${item.first_name || ''} ${item.last_name || ''}`).includes(query) ||
                          searchableText(`${item.last_name || ''}, ${item.first_name || ''}`).includes(query) ||
                          searchableText(item.description || item.asset_description).includes(query) ||
                          searchableText(getFundLabel(item.fund_source)).includes(query);
      const matchClassification = classificationFilter ? String(item.classification_id || item.category_id) === String(classificationFilter) : true; 
      const matchFund = fundFilter ? String(item.fund_source || '').toUpperCase() === String(fundFilter).toUpperCase() : true;
      const matchOffice = officeFilter ? String(item.office_id || '') === String(officeFilter) : true;
      
      return matchSearch && matchClassification && matchFund && matchOffice && (!overdueOnly || activeTab !== 'issued' || Date.parse(item.date_issued) < Date.now() - 90 * 86400000);
    });
  };

  const filteredList = getFilteredList();
  const classificationById = (data.classifications || []).reduce((acc, row) => {
    acc[String(row.classification_id || row.category_id)] = row.classification_name || row.category_name;
    return acc;
  }, {});
  const conditionById = (data.condition_rates || []).reduce((acc, row) => {
    acc[String(row.condition_rate_id)] = row.condition_label;
    return acc;
  }, {});
  const getClassificationName = (item) =>
    item.classification_name || item.category_name || classificationById[String(item.classification_id || item.category_id)] || '-';
  const getConditionLabel = (conditionId) => conditionById[String(conditionId)] || '-';
  const selectedAvailableAssets = (data.available || []).filter((item) =>
    selectedAssetIds.includes(Number(item.asset_id))
  );
  const selectedIcsCount = selectedAvailableAssets.filter((item) => getReferenceTypeFromValue(item.asset_value) === 'ICS').length;
  const selectedParCount = selectedAvailableAssets.length - selectedIcsCount;
  const singleReferenceType = formData.reference_type === 'ICS' ? 'ICS' : 'PAR';
  const singleReferenceLabel = `${singleReferenceType} Reference #`;

  const toggleAssetSelection = (assetId) => {
    const normalizedId = Number(assetId);
    setSelectedAssetIds((prev) => (
      prev.includes(normalizedId) ? prev.filter((id) => id !== normalizedId) : [...prev, normalizedId]
    ));
  };

  const toggleSelectAllFiltered = () => {
    if (activeTab !== 'available') return;
    const filteredIds = filteredList.map((item) => Number(item.asset_id));
    const allSelected = filteredIds.length > 0 && filteredIds.every((id) => selectedAssetIds.includes(id));
    if (allSelected) {
      setSelectedAssetIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
      return;
    }
    setSelectedAssetIds((prev) => {
      const set = new Set(prev);
      filteredIds.forEach((id) => set.add(id));
      return Array.from(set);
    });
  };

  const openBulkIssueModal = () => {
    if (selectedAssetIds.length === 0) return;
    setSelectedAsset(null);
    setFormData({
      ...resetFormData(),
      reference_type: selectedIcsCount > 0 && selectedParCount > 0 ? 'AUTO (ICS/PAR)' : (selectedIcsCount > 0 ? 'ICS' : 'PAR')
    });
    setModalType('issue_bulk');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (modalType === 'issue') {
      if (!formData.accountability_reference_number || !formData.accountability_reference_number.trim()) {
        showToast('Accountability reference number is required.', 'error');
        return;
      }
    }
    if (modalType === 'issue_bulk') {
      if (selectedIcsCount > 0 && (!formData.accountability_reference_number_ics || !formData.accountability_reference_number_ics.trim())) {
        showToast('ICS reference number is required for selected ICS assets.', 'error');
        return;
      }
      if (selectedParCount > 0 && (!formData.accountability_reference_number_par || !formData.accountability_reference_number_par.trim())) {
        showToast('PAR reference number is required for selected PAR assets.', 'error');
        return;
      }
    }
    if (modalType === 'transfer') {
      if (!formData.accountability_reference_number_transfer || !formData.accountability_reference_number_transfer.trim()) {
        showToast('New accountability reference number is required for transfer.', 'error');
        return;
      }
    }

    const payload = {
        action: modalType,
        ...formData
      };

      if (modalType === 'issue') {
        payload.asset_id = selectedAsset.asset_id;
      } else if (modalType === 'issue_bulk') {
        payload.asset_ids = selectedAssetIds;
      } else if (modalType === 'transfer') {
        payload.asset_id = selectedAsset.asset_id;
        payload.current_user_id = selectedAsset.user_id;
        payload.new_user_id = formData.user_id;
      }

    if (modalType === 'issue' || modalType === 'issue_bulk') {
      const recipient = data.users.find(user => String(user.user_id) === String(formData.user_id));
      const assets = modalType === 'issue' ? [selectedAsset] : selectedAvailableAssets;
      setIssuanceReview({
        payload,
        recipient: recipient ? `${recipient.first_name} ${recipient.last_name}` : 'Selected recipient',
        assets: assets.map(asset => ({
          id: asset.asset_id,
          name: asset.asset_name,
          propertyNumber: asset.property_number,
          fund: getFundLabel(asset.fund_source),
          referenceType: getReferenceTypeFromValue(asset.asset_value),
          reference: modalType === 'issue' ? formData.accountability_reference_number
            : getReferenceTypeFromValue(asset.asset_value) === 'ICS' ? formData.accountability_reference_number_ics : formData.accountability_reference_number_par,
        })),
      });
      return;
    }
    await saveIssuance(payload);
  };

  const saveIssuance = async (payload) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const response = await axios.post(API_URL, payload, { withCredentials: true });
      const successMessage =
        payload.action === 'issue_bulk'
          ? `Bulk issuance successful (${response.data?.issued_total || payload.asset_ids.length} items)`
          : payload.action === 'issue'
          ? 'Issuance Successful'
          : 'Transfer Successful';
      showToast(successMessage, 'success');
      setIssuanceReview(null);
      if (response.data?.document_ids?.length) setFormDocumentIds(response.data.document_ids);
      setModalType(null);
      setSelectedAsset(null);
      setSelectedAssetIds([]);
      setFormData(resetFormData());
      invalidateApiCache(API_URL);
      fetchData(false);
    } catch (error) {
      showToast(error?.response?.data?.message || 'Action failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-container issuance-page">
      {formDocumentIds && <IssuanceFormPreview documentIds={formDocumentIds} onClose={() => setFormDocumentIds(null)} />}
      
      {showHistory && <IssuanceHistory onClose={() => setShowHistory(false)} />}
      {detailsAsset && <IssuanceAssetDetails key={detailsAsset.asset_id} assetId={detailsAsset.asset_id} onClose={() => setDetailsAsset(null)} />}
      {/* 1. HEADER */}
      <PageTitleCard className="page-header-row" style={{marginBottom: '10px'}}>
        <div>
          <h2 className="page-title"><i className="fas fa-exchange-alt"></i> Issuance</h2>
          <p className="report-subtitle">Issue, return, and transfer assets with accountability tracking.</p>
        </div>
      </PageTitleCard>

      {overdueOnly && activeTab === 'issued' && <p role="status">Showing assets issued over 90 days ago. <button className="btn-reset-light" onClick={() => setOverdueOnly(false)}>Clear age filter</button></p>}
      {/* 2. TOOLBAR (TABS + FILTERS) */}
      <div className="issuance-toolbar">
        {/* View selection */}
        <div className="tab-group">
          <button 
            className={`custom-tab ${activeTab === 'issued' ? 'active' : ''}`} 
            onClick={() => setActiveTab('issued')}
          >
            <i className="fas fa-user-check"></i> Currently Issued
          </button>
          <button 
            className={`custom-tab ${activeTab === 'available' ? 'active' : ''}`} 
            onClick={() => setActiveTab('available')}
          >
            <i className="fas fa-box-open"></i> Available for Issue
          </button>
        </div>

        {/* Filters and actions share a full-width row above the table. */}
        <div className="filter-group-right">
          <div className="issuance-filter-fields">
          <div className="search-input-icon">
            <i className="fas fa-search"></i>
            <input 
              type="text" 
              placeholder="Search..." 
              aria-label="Search issuance records"
              value={search} 
              onChange={(e) => setSearch(e.target.value)} 
            />
          </div>
          
          <select 
            className="filter-select"
            aria-label="Filter by classification"
            value={classificationFilter}
            onChange={(e) => setClassificationFilter(e.target.value)}
          >
            <option value="">All Classifications</option>
            {(data.classifications || []).map((classification) => (
              <option key={classification.classification_id || classification.category_id} value={classification.classification_id || classification.category_id}>{classification.classification_name || classification.category_name}</option>
            ))}
          </select>

          <select
            className="filter-select"
            value={fundFilter}
            aria-label="Filter by fund"
            onChange={(e) => setFundFilter(e.target.value)}
          >
            <option value="">All Funds</option>
            <option value="GF">General Fund (GF)</option>
            <option value="STF">Special Trust Fund (STF)</option>
          </select>

          <select
            className="filter-select"
            value={officeFilter}
            aria-label="Filter by office"
            onChange={(e) => setOfficeFilter(e.target.value)}
          >
            <option value="">All Offices</option>
            {(data.offices || []).map((office) => (
              <option key={office.office_id} value={office.office_id}>{office.office_name}</option>
            ))}
          </select>

          </div>
          <div className="issuance-filter-actions">
          <button 
            className="btn-reset-light"
            onClick={() => {setSearch(''); setClassificationFilter(''); setFundFilter(''); setOfficeFilter(''); setSelectedAssetIds([]);}}
          >
            <i className="fas fa-sync-alt"></i> Reset
          </button>
          <button type="button" className="btn-reset-light" aria-haspopup="dialog" onClick={() => setShowHistory(true)}>
            <i className="fas fa-history" aria-hidden="true"></i> Issuance History
          </button>
          {activeTab === 'available' && (
            <button
              className="btn btn-green"
              type="button"
              disabled={selectedAssetIds.length === 0}
              onClick={openBulkIssueModal}
              style={{ marginRight: 0, opacity: selectedAssetIds.length === 0 ? 0.6 : 1 }}
            >
              Bulk Issue ({selectedAssetIds.length})
            </button>
          )}
          </div>
        </div>
      </div>

      {/* 3. TABLE AREA */}
      <div className="table-wrapper issuance-table" role="region" aria-label="Issuance records" tabIndex={0}>
        <PaginatedTable className="custom-table">
          <thead>
            {activeTab === 'issued' ? (
              <tr>
                <th>Property #</th>
                <th>Current Holder</th>
                <th>Article</th>
                <th>Description</th>
                <th>Classification</th>
                <th>Fund</th>
                <th>Amount</th>
                <th>Date Issued</th>
                <th>Actions</th>
              </tr>
            ) : (
              <tr>
                <th style={{ width: '44px', textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    checked={filteredList.length > 0 && filteredList.every((item) => selectedAssetIds.includes(Number(item.asset_id)))}
                    onChange={toggleSelectAllFiltered}
                  />
                </th>
                <th>Property #</th>
                <th>Article</th>
                <th>Description</th>
                <th>Office</th>
                <th>Classification</th>
                <th>Fund</th>
                <th>Amount</th>
                <th>Condition</th>
                <th>Action</th>
              </tr>
            )}
          </thead>
          <tbody>
            {filteredList.length > 0 ? filteredList.map(item => (
              <tr key={item.asset_id}>
                {activeTab === 'available' && (
                  <td style={{ textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={selectedAssetIds.includes(Number(item.asset_id))}
                      onChange={() => toggleAssetSelection(item.asset_id)}
                    />
                  </td>
                )}
                <td className="fw-bold text-dark">{item.property_number}</td>
                {activeTab === 'available' && <td>{item.asset_name}</td>}
                {activeTab === 'available' && <td className="issuance-description-cell">{item.description || item.asset_description || '-'}</td>}
                
                {/* ISSUED COLUMNS */}
                {activeTab === 'issued' && (
                  <>
                    <td className="text-blue fw-bold">{item.first_name} {item.last_name}</td>
                    <td>{item.asset_name}</td>
                    <td>{item.description || item.asset_description || '-'}</td>
                    <td>{getClassificationName(item)}</td>
                    <td>{getFundLabel(item.fund_source)}</td>
                    <td>{formatAssetValue(item.asset_value)}</td>
                    <td>{item.date_issued ? new Date(item.date_issued).toLocaleDateString() : '-'}</td>
                    <td>
                      <div className="action-buttons">
                        {item.accountability_document_id && <button type="button" className="btn-icon btn-issuance-document" title={`View / Print ${item.reference_type || 'Form'}`} aria-label={`View / Print ${item.reference_type || 'Form'}`} onClick={() => setFormDocumentIds([item.accountability_document_id])}><i className="fas fa-file-alt" aria-hidden="true"></i></button>}
                        <button type="button" className="btn-icon btn-view" title="View asset details" aria-label="View asset details" aria-haspopup="dialog" onClick={() => setDetailsAsset(item)}>
                          <i className="fas fa-eye" aria-hidden="true"></i>
                        </button>
                        <button type="button" className="btn-icon btn-transfer" title="Transfer asset" aria-label="Transfer asset" onClick={() => { setSelectedAsset(item); setFormData(resetFormData()); setModalType('transfer'); }}>
                          <i className="fas fa-exchange-alt" aria-hidden="true"></i>
                        </button>
                      </div>
                    </td>
                  </>
                )}

                {/* AVAILABLE COLUMNS */}
                {activeTab === 'available' && (
                  <>
                    <td>{item.office_name || '-'}</td>
                    <td>{getClassificationName(item)}</td>
                    <td>{getFundLabel(item.fund_source)}</td>
                    <td>{formatAssetValue(item.asset_value)}</td>
                    <td><span className="badge badge-new">New</span></td>
                    <td>
                      <div className="action-buttons">
                      <button type="button" className="btn-icon btn-view" title="View asset details" aria-label="View asset details" aria-haspopup="dialog" onClick={() => setDetailsAsset(item)}>
                        <i className="fas fa-eye" aria-hidden="true"></i>
                      </button>
                      <button 
                        className="btn-pill-green" 
                        onClick={() => {
                          setSelectedAsset(item);
                          setFormData({
                            ...resetFormData(),
                            reference_type: getReferenceTypeFromValue(item.asset_value),
                            issued_condition_rate_id: item.condition_rate_id ? String(item.condition_rate_id) : ''
                          });
                          setModalType('issue');
                        }}
                      >
                        <i className="fas fa-share-square"></i> Issue
                      </button>
                      </div>
                    </td>
                  </>
                )}
              </tr>
            )) : (
              <tr>
                <td colSpan={activeTab === 'issued' ? 9 : 10} className="text-center" style={{padding:'40px', color:'#999'}}>
                  No matching records found.
                </td>
              </tr>
            )}
          </tbody>
        </PaginatedTable>
      </div>

      {/* MODAL (Reused logic) */}
      {modalType && !issuanceReview && (
        <div className="modal-overlay">
          <div className={`modal-card ${(modalType === 'issue' || modalType === 'issue_bulk') ? 'issue-modal-card' : ''}`}>
            <div className="modal-header">
               <h3>
                 {modalType === 'issue'
                   ? 'Issue Asset'
                   : modalType === 'issue_bulk'
                   ? 'Bulk Issue Assets'
                   : 'Transfer Asset'}
               </h3>
               <button onClick={() => setModalType(null)} className="close-btn">&times;</button>
            </div>
            
            <form onSubmit={handleSubmit} className="modal-body">
              {modalType === 'issue_bulk' ? (
                <p style={{marginBottom:'15px'}}>
                  <strong>Selected Assets:</strong> {selectedAssetIds.length} item(s) | ICS: {selectedIcsCount} | PAR: {selectedParCount}
                </p>
              ) : (
                <p style={{marginBottom:'15px'}}><strong>Article:</strong> {selectedAsset?.asset_name}</p>
              )}

              {(modalType === 'issue' || modalType === 'issue_bulk') ? (
                <div className="issue-form-grid">
                  <div className="form-group">
                      <label>Select User</label>
                    <select required className="form-control" value={formData.user_id} onChange={(e) => handleIssueUserChange(e.target.value)}>
                      <option value="">-- Select Person --</option>
                      {data.users.map(u => <option key={u.user_id} value={u.user_id}>{u.last_name}, {u.first_name}</option>)}
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Reference Type</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.reference_type}
                      readOnly
                    />
                  </div>

                  {modalType === 'issue' ? (
                    <div className="form-group">
                      <label>{singleReferenceLabel}</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder={
                          referenceLoading.single
                            ? `Generating ${singleReferenceType} reference...`
                            : `Auto-generated ${singleReferenceType} reference`
                        }
                        required
                        value={formData.accountability_reference_number}
                        onChange={(e) => setFormData({ ...formData, accountability_reference_number: e.target.value })}
                      />
                    </div>
                  ) : (
                    <div className="form-group">
                      <label>ICS Reference # {selectedIcsCount > 0 ? '*' : ''}</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder={selectedIcsCount > 0 ? (referenceLoading.ics ? 'Generating ICS reference...' : 'Auto-generated ICS reference') : 'No ICS asset selected'}
                        required={selectedIcsCount > 0}
                        disabled={selectedIcsCount === 0}
                        value={formData.accountability_reference_number_ics}
                        onChange={(e) => setFormData({ ...formData, accountability_reference_number_ics: e.target.value })}
                      />
                    </div>
                  )}

                  {modalType === 'issue_bulk' && (
                    <div className="form-group">
                      <label>PAR Reference # {selectedParCount > 0 ? '*' : ''}</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder={selectedParCount > 0 ? (referenceLoading.par ? 'Generating PAR reference...' : 'Auto-generated PAR reference') : 'No PAR asset selected'}
                        required={selectedParCount > 0}
                        disabled={selectedParCount === 0}
                        value={formData.accountability_reference_number_par}
                        onChange={(e) => setFormData({ ...formData, accountability_reference_number_par: e.target.value })}
                      />
                    </div>
                  )}

                  <div className="form-group">
                    <label>Issued Condition</label>
                    {modalType === 'issue' ? (
                      <>
                        <input
                          type="text"
                          className="form-control"
                          value={getConditionLabel(formData.issued_condition_rate_id || selectedAsset?.condition_rate_id)}
                          readOnly
                        />
                        <small className="text-muted">Automatically based on the asset&apos;s current condition.</small>
                      </>
                    ) : (
                      <>
                        <input
                          type="text"
                          className="form-control"
                          value="Automatic per selected asset"
                          readOnly
                        />
                        <small className="text-muted">Each selected asset keeps its current condition when issued.</small>
                      </>
                    )}
                  </div>

                  <div className="form-group issue-form-full">
                    <label>Remarks</label>
                    <textarea required className="form-control" rows="3" value={formData.remarks} onChange={(e) => setFormData({...formData, remarks: e.target.value})} />
                  </div>
                </div>
              ) : (
                <>
                  {(modalType === 'transfer') && (
                    <>
                      <div className="form-group">
                        <label>Select User</label>
                        <select required className="form-control" value={formData.user_id} onChange={(e) => setFormData({...formData, user_id: e.target.value})}>
                          <option value="">-- Select Person --</option>
                          {data.users.map(u => <option key={u.user_id} value={u.user_id}>{u.last_name}, {u.first_name}</option>)}
                        </select>
                      </div>
                      <div className="form-group">
                        <label>New Accountability Reference #</label>
                        <input
                          type="text"
                          className="form-control"
                          required
                          placeholder="Enter new ICS/PAR number"
                          value={formData.accountability_reference_number_transfer}
                          onChange={(e) => setFormData({ ...formData, accountability_reference_number_transfer: e.target.value })}
                        />
                      </div>
                    </>
                  )}

                  <div className="form-group">
                    <label>Remarks</label>
                    <textarea required className="form-control" rows="3" value={formData.remarks} onChange={(e) => setFormData({...formData, remarks: e.target.value})} />
                  </div>
                </>
              )}

              <div className="modal-footer">
                <button type="button" onClick={() => setModalType(null)} className="btn btn-gray">Cancel</button>
                <button type="submit" className="btn btn-green" disabled={submitting}>{submitting ? 'Saving...' : modalType === 'transfer' ? 'Confirm & View Form' : 'Review Issuance'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {issuanceReview && <IssuanceConfirmation
        review={issuanceReview}
        submitting={submitting}
        onBack={() => { if (!submitting) setIssuanceReview(null); }}
        onConfirm={() => saveIssuance(issuanceReview.payload)}
      />}

      {toast.show && (
        <div className={`toast-notification ${toast.type === 'error' ? 'toast-error' : 'toast-success'}`}>
          <i className={`fas ${toast.type === 'error' ? 'fa-exclamation-circle' : 'fa-check-circle'}`}></i>
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

export default Issuance;
