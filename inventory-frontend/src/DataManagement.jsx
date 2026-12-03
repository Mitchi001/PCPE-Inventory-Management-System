import PageTitleCard from './PageTitleCard';
import './AdminWorkspace.css';
import PaginatedTable from './PaginatedTable';
import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';
import { REFERENCE_GROUPS } from './adminPresentation';

const API_CONFIG = { withCredentials: true };

const getApiErrorMessage = (error, fallbackMessage) => {
  const responseData = error?.response?.data;
  const parts = [responseData?.message, responseData?.error].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : fallbackMessage;
};

const normalizeFundCode = (value) => String(value || '').trim().toUpperCase().replace(/\s+/g, '');

const getDataTypeLabel = (type) => {
  if (type === 'category') return 'classification';
  if (type === 'unit_of_measure') return 'unit of measure';
  if (type === 'fund') return 'fund';
  return type;
};

const getPrimaryNameLabel = (type) => {
  if (type === 'category') return 'Classification Name';
  if (type === 'article') return 'Article Name';
  if (type === 'location') return 'Location Name';
  if (type === 'unit_of_measure') return 'Unit Name';
  if (type === 'fund') return 'Fund Code';
  return 'Name';
};

const getPrimaryNamePlaceholder = (type) => {
  if (type === 'category') return 'Enter classification name...';
  if (type === 'article') return 'Enter article name...';
  if (type === 'location') return 'Enter location name...';
  if (type === 'unit_of_measure') return 'Enter unit name...';
  if (type === 'fund') return 'e.g. GF';
  return `Enter ${type} name...`;
};

const DataManagement = ({ isActive = true }) => {
  const [referenceTab, setReferenceTab] = useState('department');
  const [search, setSearch] = useState('');
  const categories = { department: 'Departments', office: 'Offices / Units', location: 'Locations', category: 'Asset Classifications', article: 'Articles', unit_of_measure: 'Units of Measure', fund: 'Funds', supplier: 'Suppliers' };
  const referenceGroup = REFERENCE_GROUPS.find(group => group.types.includes(referenceTab));
  const [data, setData] = useState({
    department: [],
    office: [],
    location: [],
    category: [],
    article: [],
    supplier: [],
    unit_of_measure: [],
    fund: [],
    user: []
  });
  
  const [classifications, setClassifications] = useState([]);
  
  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [activeType, setActiveType] = useState(''); // 'department', 'office', etc.
  const [editingId, setEditingId] = useState(null);
  const [feedback, setFeedback] = useState({ text: '', type: '' });
  const [newItem, setNewItem] = useState({
    name: '',
    classification_code: '',
    classification_id: '',
    department_id: '',
    department_head: '',
    department_head_display: '',
    head_of_office: '',
    head_of_office_display: '',
    office_id: '',
    standard_useful_life: '',
    building: '',
    address: '',
    contact_number: '',
    fund_name: '',
    technician_specialization: ''
  });
  const feedbackTimerRef = useRef(null);

  const API_URL = LARAVEL_API_URLS.dataManagement;

  const refreshAllData = useCallback(async (useCache = true) => {
    const types = ['department', 'office', 'location', 'category', 'article', 'supplier', 'unit_of_measure', 'fund', 'user'];
    const requester = useCache ? getCachedApi : axios.get;
    const results = await Promise.all(
      types.map(async (type) => {
        try {
          const res = await requester(API_URL, {
            ...API_CONFIG,
            params: { type }
          });
          return [type, Array.isArray(res.data) ? res.data : []];
        } catch {
          return [type, []];
        }
      })
    );
    const newData = Object.fromEntries(results);

    setData(newData);

    if (newData.category) setClassifications(newData.category);
  }, [API_URL]);

  useEffect(() => {
    if (!isActive) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      void refreshAllData(false);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [isActive, refreshAllData]);

  useEffect(() => () => {
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
  }, []);

  const showFeedback = (text, type = 'success') => {
    setFeedback({ text, type });
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback({ text: '', type: '' });
    }, 2500);
  };

  const openAddModal = (type) => {
    setActiveType(type);
    setEditingId(null);
      setNewItem({
        name: '',
        classification_code: '',
        classification_id: '',
        department_id: '',
        department_head: '',
        department_head_display: '',
        head_of_office: '',
        head_of_office_display: '',
        office_id: '',
        standard_useful_life: '',
        building: '',
        address: '',
        contact_number: '',
        fund_name: '',
        technician_specialization: ''
      });
    setModalOpen(true);
  };

  const getUserDisplay = (userId, firstName, lastName) => {
    if (!userId) return '';
    if (firstName || lastName) {
      return `${lastName || ''}, ${firstName || ''} (ID:${userId})`.trim();
    }
    const found = data.user.find(u => String(u.user_id) === String(userId));
    return found ? `${found.last_name || ''}, ${found.first_name || ''} (ID:${found.user_id})` : '';
  };

  const parseUserIdFromDisplay = (value) => {
    const match = String(value || '').match(/\(ID:\s*(\d+)\)$/i);
    return match ? match[1] : '';
  };

  const getLocationAssignmentLabel = (item) => {
    if (!item) return 'Unassigned';
    return item.department_name || item.office_name || 'Unassigned';
  };

  const getLocationAssignmentOptionLabel = (item) => {
    if (!item) return 'Unassigned';
    if (item.department_name && item.office_name) {
      return `${item.department_name} (${item.office_name})`;
    }
    return item.department_name || item.office_name || 'Unassigned';
  };

  const canDeleteItem = (item) => item?.can_delete !== false;

  const getDeleteButtonTitle = (item) => (
    canDeleteItem(item)
      ? 'Delete'
      : (item?.delete_block_reason || 'This record cannot be deleted yet.')
  );

  const openEditModal = (type, item) => {
    setActiveType(type);

    if (type === 'department') {
      setEditingId(item.department_id);
      setNewItem({
        name: item.department_name || '',
        classification_code: '',
        classification_id: '',
        department_id: '',
        department_head: item.department_head || '',
        department_head_display: getUserDisplay(item.department_head, item.first_name, item.last_name),
        head_of_office: '',
        head_of_office_display: '',
        office_id: '',
        standard_useful_life: '',
        building: '',
        address: '',
        contact_number: '',
        fund_name: '',
        technician_specialization: ''
      });
    } else if (type === 'office') {
      setEditingId(item.office_id);
      setNewItem({
        name: item.office_name || '',
        classification_code: '',
        classification_id: '',
        department_id: item.department_id || '',
        department_head: '',
        department_head_display: '',
        head_of_office: item.head_of_office || '',
        head_of_office_display: getUserDisplay(item.head_of_office, item.first_name, item.last_name),
        office_id: '',
        standard_useful_life: '',
        building: '',
        address: '',
        contact_number: '',
        fund_name: '',
        technician_specialization: ''
      });
    } else if (type === 'location') {
      setEditingId(item.location_id);
      setNewItem({
        name: item.location_name || item.room_name || '',
        classification_code: '',
        classification_id: '',
        department_id: '',
        department_head: '',
        department_head_display: '',
        head_of_office: '',
        head_of_office_display: '',
        office_id: item.office_id || '',
        standard_useful_life: '',
        building: item.building || '',
        address: '',
        contact_number: '',
        fund_name: '',
        technician_specialization: ''
      });
    } else if (type === 'category') {
      setEditingId(item.category_id);
      setNewItem({
        name: item.classification_name || item.category_name || '',
        classification_code: item.classification_code || item.category_code || '',
        classification_id: '',
        department_id: '',
        department_head: '',
        department_head_display: '',
        head_of_office: '',
        head_of_office_display: '',
        office_id: '',
        standard_useful_life: item.standard_useful_life_years || '',
        building: '',
        address: '',
        contact_number: '',
        fund_name: '',
        technician_specialization: ''
      });
    } else if (type === 'article') {
      setEditingId(item.article_id);
      setNewItem({
        name: item.article_name || '',
        classification_code: '',
        classification_id: item.classification_id || '',
        department_id: '',
        department_head: '',
        department_head_display: '',
        head_of_office: '',
        head_of_office_display: '',
        office_id: '',
        standard_useful_life: '',
        building: '',
        address: '',
        contact_number: '',
        fund_name: '',
        technician_specialization: ''
      });
    } else if (type === 'supplier') {
      setEditingId(item.supplier_id);
      setNewItem({
        name: item.supplier_name || '',
        classification_code: '',
        classification_id: '',
        department_id: '',
        department_head: '',
        department_head_display: '',
        head_of_office: '',
        head_of_office_display: '',
        office_id: '',
        standard_useful_life: '',
        building: '',
        address: item.address || '',
        contact_number: item.contact_number || '',
        fund_name: '',
        technician_specialization: ''
      });
    } else if (type === 'unit_of_measure') {
      setEditingId(item.unit_of_measure_id);
      setNewItem({
        name: item.unit_name || '',
        classification_code: '',
        classification_id: '',
        department_id: '',
        department_head: '',
        department_head_display: '',
        head_of_office: '',
        head_of_office_display: '',
        office_id: '',
        standard_useful_life: '',
        building: '',
        address: '',
        contact_number: '',
        fund_name: '',
        technician_specialization: ''
      });
    } else if (type === 'fund') {
      setEditingId(item.fund_source_id);
      setNewItem({
        name: item.fund_code || '',
        classification_code: '',
        classification_id: '',
        department_id: '',
        department_head: '',
        department_head_display: '',
        head_of_office: '',
        head_of_office_display: '',
        office_id: '',
        standard_useful_life: '',
        building: '',
        address: '',
        contact_number: '',
        fund_name: item.fund_name || '',
        technician_specialization: ''
      });
    }

    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if(!newItem.name) return;
    if(activeType === 'article' && !newItem.classification_id) {
      showFeedback('Classification is required for an article.', 'error');
      return;
    }
    if(activeType === 'fund') {
      const fundCode = normalizeFundCode(newItem.name);
      if(!/^[A-Z0-9-]{1,10}$/.test(fundCode)) {
        showFeedback('Fund code can use letters, numbers, and hyphen up to 10 characters.', 'error');
        return;
      }
    }

    try {
      const normalizedName = activeType === 'fund' ? normalizeFundCode(newItem.name) : newItem.name;
      const response = await axios.post(API_URL, { 
        action: editingId ? 'update' : 'add', 
        type: activeType, 
        id: editingId,
        name: normalizedName, 
        classification_code: newItem.classification_code,
        classification_id: newItem.classification_id,
        category_code: newItem.classification_code,
        category_id: newItem.classification_id,
        department_id: newItem.department_id,
        department_head: newItem.department_head,
        head_of_office: newItem.head_of_office,
        office_id: newItem.office_id,
        standard_useful_life_years: newItem.standard_useful_life,
        standard_useful_life: newItem.standard_useful_life,
        building: newItem.building,
        address: newItem.address,
        contact_number: newItem.contact_number,
        fund_code: activeType === 'fund' ? normalizedName : undefined,
        fund_name: newItem.fund_name,
        technician_specialization: newItem.technician_specialization
      }, API_CONFIG);
      setModalOpen(false);
      setEditingId(null);
      invalidateApiCache(API_URL);
      await refreshAllData(false); // Reload tables
      showFeedback(response?.data?.message || (editingId ? 'Updated successfully.' : 'Added successfully.'), 'success');
    } catch (error) {
      showFeedback(getApiErrorMessage(error, 'Unable to save item. Please try again.'), 'error');
    }
  };

  const handleDelete = async (id, type) => {
    if(!confirm('Are you sure you want to delete this?')) return;
    try {
      await axios.post(API_URL, { action: 'delete', type: type, id: id }, API_CONFIG);
      invalidateApiCache(API_URL);
      await refreshAllData(false);
      showFeedback('Deleted successfully.', 'success');
    } catch (error) {
      showFeedback(getApiErrorMessage(error, 'Delete failed'), 'error');
    }
  };

  const handleToggleArticleStatus = async (article) => {
    const isActive = article?.is_active === undefined || Number(article.is_active) === 1;
    const confirmationMessage = isActive
      ? 'Archive this article? Archived articles will no longer appear in asset selection.'
      : 'Restore this article? It will appear again in asset selection.';

    if (!window.confirm(confirmationMessage)) {
      return;
    }

    try {
      await axios.post(API_URL, {
        action: 'toggle_active',
        type: 'article',
        id: article.article_id,
        is_active: isActive ? 0 : 1,
      }, API_CONFIG);
      invalidateApiCache(API_URL);
      await refreshAllData(false);
      showFeedback(isActive ? 'Article archived successfully.' : 'Article restored successfully.', 'success');
    } catch (error) {
      showFeedback(getApiErrorMessage(error, 'Unable to update article status.'), 'error');
    }
  };

  return (
    <div className="app-container admin-reference-page">
      <PageTitleCard className="page-header-row">
        <h2 className="page-title"><i className="fas fa-database"></i> Reference Data</h2>
      </PageTitleCard>
      {feedback.text && (
        <div className={`alert-message ${feedback.type}`} style={{ marginBottom: '12px' }}>
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="admin-category-tabs admin-reference-groups" role="group" aria-label="Reference data groups">{REFERENCE_GROUPS.map(group => <button type="button" key={group.label} aria-pressed={referenceGroup === group} onClick={() => { setReferenceTab(group.types[0]); setSearch(''); }}>{group.label}</button>)}</div>
      <div className="admin-reference-category-picker"><label>Category<select aria-label="Reference category" value={referenceTab} onChange={event => { setReferenceTab(event.target.value); setSearch(''); }}>{referenceGroup.types.map(key => <option key={key} value={key}>{categories[key]} ({data[key].length})</option>)}</select></label></div>
      <div className="admin-filter-toolbar admin-reference-toolbar">
        <button type="button" className="btn btn-green" onClick={() => openAddModal(referenceTab)}>
          <i className="fas fa-plus" aria-hidden="true"></i> Add
        </button>
        <label>Search {categories[referenceTab]}<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search records..." /></label>
        <button type="button" className="btn btn-gray" onClick={() => setSearch('')}>Clear search</button>
      </div>
      {!data[referenceTab].some(item => Object.values(item).some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))) && <p role="status">No records match this category and search.</p>}
      <div className="dm-grid-layout">
        
        {/* 1. DEPARTMENTS */}
        <div className="dm-card" hidden={referenceTab !== 'department'}>
            <div className="dm-header">
                <h3>Departments</h3>
            </div>
            <div className="dm-scroll-area">
                <PaginatedTable className="dm-table">
                    <thead><tr><th>Department Name</th><th>Head</th><th>Action</th></tr></thead>
                    <tbody>
                        {data.department.filter(item => Object.values(item).some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))).map(item => (
                            <tr key={item.department_id}>
                                <td>{item.department_name}</td>
                                <td>{(item.first_name || item.last_name) ? `${item.first_name || ''} ${item.last_name || ''}`.trim() : '--'}</td>
                                <td>
                                    <button className="btn-action-icon edit" type="button" title="Edit department" aria-label="Edit department" onClick={() => openEditModal('department', item)}><i className="fas fa-edit"></i></button>
                                    <button className="btn-action-icon delete" type="button" disabled={!canDeleteItem(item)} title={getDeleteButtonTitle(item)} onClick={() => handleDelete(item.department_id, 'department')}><i className="fas fa-trash"></i></button>{!canDeleteItem(item) && <small className="admin-secondary">{getDeleteButtonTitle(item)}</small>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </PaginatedTable>
            </div>
        </div>

        {/* 2. OFFICES */}
        <div className="dm-card" hidden={referenceTab !== 'office'}>
            <div className="dm-header">
                <h3>Offices / Units</h3>
            </div>
            <div className="dm-scroll-area">
                <PaginatedTable className="dm-table">
                    <thead><tr><th>Office Name</th><th>Head</th><th>Department</th><th>Action</th></tr></thead>
                    <tbody>
                         {data.office.filter(item => Object.values(item).some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))).map(item => (
                            <tr key={item.office_id}>
                                <td>{item.office_name}</td>
                                <td>{(item.first_name || item.last_name) ? `${item.first_name || ''} ${item.last_name || ''}`.trim() : '--'}</td>
                                <td className="text-blue">{item.department_name || 'Independent'}</td>
                                <td>
                                    <button className="btn-action-icon edit" type="button" title="Edit office" aria-label="Edit office" onClick={() => openEditModal('office', item)}><i className="fas fa-edit"></i></button>
                                    <button className="btn-action-icon delete" type="button" disabled={!canDeleteItem(item)} title={getDeleteButtonTitle(item)} onClick={() => handleDelete(item.office_id, 'office')}><i className="fas fa-trash"></i></button>{!canDeleteItem(item) && <small className="admin-secondary">{getDeleteButtonTitle(item)}</small>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </PaginatedTable>
            </div>
        </div>

        {/* 3. LOCATIONS */}
        <div className="dm-card" hidden={referenceTab !== 'location'}>
            <div className="dm-header">
                <h3>Locations</h3>
            </div>
            <div className="dm-scroll-area">
                <PaginatedTable className="dm-table">
                    <thead><tr><th>Location</th><th>Building</th><th>Department / Office</th><th>Action</th></tr></thead>
                    <tbody>
                        {data.location.filter(item => Object.values(item).some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))).map(item => (
                            <tr key={item.location_id}>
                                <td>{item.location_name || item.room_name}</td>
                                <td>{item.building || '--'}</td>
                                <td className="text-blue">{getLocationAssignmentLabel(item)}</td>
                                <td>
                                    <button className="btn-action-icon edit" type="button" title="Edit location" aria-label="Edit location" onClick={() => openEditModal('location', item)}><i className="fas fa-edit"></i></button>
                                    <button className="btn-action-icon delete" type="button" disabled={!canDeleteItem(item)} title={getDeleteButtonTitle(item)} onClick={() => handleDelete(item.location_id, 'location')}><i className="fas fa-trash"></i></button>{!canDeleteItem(item) && <small className="admin-secondary">{getDeleteButtonTitle(item)}</small>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </PaginatedTable>
            </div>
        </div>

        {/* 4. ASSET CLASSIFICATIONS */}
        <div className="dm-card" hidden={referenceTab !== 'category'}>
            <div className="dm-header">
                <h3>Asset Classifications</h3>
            </div>
            <div className="dm-scroll-area">
                <PaginatedTable className="dm-table">
                    <thead><tr><th>Classification</th><th>Code</th><th>Useful Life</th><th>Action</th></tr></thead>
                    <tbody>
                        {data.category.filter(item => Object.values(item).some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))).map(item => (
                            <tr key={item.classification_id || item.category_id}>
                                <td>{item.classification_name || item.category_name}</td>
                                <td>{item.classification_code || item.category_code || '-'}</td>
                                <td>{item.standard_useful_life_years ? `${item.standard_useful_life_years} yrs` : '-'}</td>
                                <td>
                                    <button className="btn-action-icon edit" type="button" title="Edit classification" aria-label="Edit classification" onClick={() => openEditModal('category', item)}><i className="fas fa-edit"></i></button>
                                    <button className="btn-action-icon delete" type="button" disabled={!canDeleteItem(item)} title={getDeleteButtonTitle(item)} onClick={() => handleDelete(item.classification_id || item.category_id, 'category')}><i className="fas fa-trash"></i></button>{!canDeleteItem(item) && <small className="admin-secondary">{getDeleteButtonTitle(item)}</small>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </PaginatedTable>
            </div>
        </div>

        {/* 5. ARTICLES */}
        <div className="dm-card" hidden={referenceTab !== 'article'}>
            <div className="dm-header">
                <h3>Articles</h3>
            </div>
            <div className="dm-scroll-area">
                <PaginatedTable className="dm-table">
                    <thead><tr><th>Article</th><th>Classification</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                        {data.article.filter(item => Object.values(item).some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))).map(item => (
                            <tr key={item.article_id} className={Number(item.is_active) === 0 ? 'dm-row-inactive' : ''}>
                                <td>{item.article_name}</td>
                                <td>{item.classification_name || '-'}</td>
                                <td>
                                  <span className={`dm-status-badge ${Number(item.is_active) === 0 ? 'inactive' : 'active'}`}>
                                    {Number(item.is_active) === 0 ? 'Archived' : 'Active'}
                                  </span>
                                </td>
                                <td>
                                    <button className="btn-action-icon edit" type="button" title="Edit article" aria-label="Edit article" onClick={() => openEditModal('article', item)}><i className="fas fa-edit"></i></button>
                                    {!canDeleteItem(item) ? (
                                      <button
                                        className={`btn-action-icon ${Number(item.is_active) === 0 ? 'restore' : 'archive'}`}
                                        type="button"
                                        title={Number(item.is_active) === 0 ? 'Restore article' : (item?.delete_block_reason || 'Archive article')}
                                        onClick={() => handleToggleArticleStatus(item)}
                                      >
                                        <i className={`fas ${Number(item.is_active) === 0 ? 'fa-rotate-left' : 'fa-box-archive'}`}></i>
                                      </button>
                                    ) : (
                                      <button className="btn-action-icon delete" type="button" disabled={!canDeleteItem(item)} title={getDeleteButtonTitle(item)} onClick={() => handleDelete(item.article_id, 'article')}><i className="fas fa-trash"></i></button>
                                    )}
                                    {!canDeleteItem(item) && <small className="admin-secondary">{getDeleteButtonTitle(item)}</small>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </PaginatedTable>
            </div>
        </div>

        {/* 6. UNIT OF MEASURE */}
        <div className="dm-card" hidden={referenceTab !== 'unit_of_measure'}>
            <div className="dm-header">
                <h3>Unit of Measure</h3>
            </div>
            <div className="dm-scroll-area">
                <PaginatedTable className="dm-table">
                    <thead><tr><th>Unit Name</th><th>Action</th></tr></thead>
                    <tbody>
                        {data.unit_of_measure.filter(item => Object.values(item).some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))).map(item => (
                            <tr key={item.unit_of_measure_id}>
                                <td>{item.unit_name}</td>
                                <td>
                                    <button className="btn-action-icon edit" type="button" title="Edit unit of measure" aria-label="Edit unit of measure" onClick={() => openEditModal('unit_of_measure', item)}><i className="fas fa-edit"></i></button>
                                    <button className="btn-action-icon delete" type="button" disabled={!canDeleteItem(item)} title={getDeleteButtonTitle(item)} onClick={() => handleDelete(item.unit_of_measure_id, 'unit_of_measure')}><i className="fas fa-trash"></i></button>{!canDeleteItem(item) && <small className="admin-secondary">{getDeleteButtonTitle(item)}</small>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </PaginatedTable>
            </div>
        </div>

        {/* 7. FUNDS */}
        <div className="dm-card" hidden={referenceTab !== 'fund'}>
            <div className="dm-header">
                <h3>Funds</h3>
            </div>
            <div className="dm-scroll-area">
                <PaginatedTable className="dm-table">
                    <thead><tr><th>Code</th><th>Fund Name</th><th>Used</th><th>Action</th></tr></thead>
                    <tbody>
                        {data.fund.filter(item => Object.values(item).some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))).map(item => (
                            <tr key={item.fund_source_id}>
                                <td><strong>{item.fund_code}</strong></td>
                                <td>{item.fund_name || '-'}</td>
                                <td>{item.usage_count || 0}</td>
                                <td>
                                    <button className="btn-action-icon edit" type="button" title="Edit fund" aria-label="Edit fund" onClick={() => openEditModal('fund', item)}><i className="fas fa-edit"></i></button>
                                    <button className="btn-action-icon delete" type="button" disabled={!canDeleteItem(item)} title={getDeleteButtonTitle(item)} onClick={() => handleDelete(item.fund_source_id, 'fund')}><i className="fas fa-trash"></i></button>{!canDeleteItem(item) && <small className="admin-secondary">{getDeleteButtonTitle(item)}</small>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </PaginatedTable>
            </div>
        </div>

        {/* 8. REGISTERED SUPPLIERS */}
        <div className="dm-card" hidden={referenceTab !== 'supplier'}>
            <div className="dm-header">
                <h3>Registered Suppliers</h3>
            </div>
            <div className="dm-scroll-area">
                <PaginatedTable className="dm-table">
                    <thead><tr><th>Supplier Name</th><th>Address</th><th>Contact</th><th>Action</th></tr></thead>
                    <tbody>
                        {data.supplier.filter(item => Object.values(item).some(value => String(value ?? '').toLowerCase().includes(search.trim().toLowerCase()))).map(item => (
                            <tr key={item.supplier_id}>
                                <td>{item.supplier_name}</td>
                                <td>{item.address || '-'}</td>
                                <td>{item.contact_number || '-'}</td>
                                <td>
                                    <button className="btn-action-icon edit" type="button" title="Edit supplier" aria-label="Edit supplier" onClick={() => openEditModal('supplier', item)}><i className="fas fa-edit"></i></button>
                                    <button className="btn-action-icon delete" type="button" disabled={!canDeleteItem(item)} title={getDeleteButtonTitle(item)} onClick={() => handleDelete(item.supplier_id, 'supplier')}><i className="fas fa-trash"></i></button>{!canDeleteItem(item) && <small className="admin-secondary">{getDeleteButtonTitle(item)}</small>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </PaginatedTable>
            </div>
        </div>

      </div>

      {/* --- REUSABLE ADD MODAL --- */}
      {modalOpen && (
        <div className="modal-overlay">
            <div className="modal-card">
                <div className="modal-header">
                    {/* Dynamic Title */}
                    <h3 style={{textTransform: 'capitalize'}}>{editingId ? `Edit ${getDataTypeLabel(activeType)}` : `Add New ${getDataTypeLabel(activeType)}`}</h3>
                    <button onClick={() => setModalOpen(false)} className="close-btn">&times;</button>
                </div>
                <form onSubmit={handleSave} className="modal-body">
                    
                    <div className="form-group">
                        <label>{getPrimaryNameLabel(activeType)} <span className="text-red">*</span></label>
                        <input 
                            type="text" 
                            className="form-control" 
                            placeholder={getPrimaryNamePlaceholder(activeType)} 
                            value={newItem.name} 
                            onChange={e => setNewItem({...newItem, name: activeType === 'fund' ? normalizeFundCode(e.target.value) : e.target.value})} 
                            required 
                            autoFocus 
                        />
                    </div>

                    {activeType === 'fund' && (
                        <div className="form-group">
                            <label>Fund Name</label>
                            <input
                                type="text"
                                className="form-control"
                                placeholder="e.g. General Fund"
                                value={newItem.fund_name}
                                onChange={e => setNewItem({...newItem, fund_name: e.target.value})}
                            />
                        </div>
                    )}

                    {activeType === 'category' && (
                        <>
                            <div className="form-group">
                                <label>Classification Code</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="e.g. ICT"
                                    value={newItem.classification_code}
                                    onChange={e => setNewItem({...newItem, classification_code: e.target.value})}
                                />
                            </div>
                            <div className="form-group">
                                <label>Standard Useful Life (Years)</label>
                                <input
                                    type="number"
                                    className="form-control"
                                    min="1"
                                    value={newItem.standard_useful_life}
                                    onChange={e => setNewItem({...newItem, standard_useful_life: e.target.value})}
                                />
                            </div>
                        </>
                    )}

                    {activeType === 'article' && (
                        <div className="form-group">
                            <label>Classification <span className="text-red">*</span></label>
                            <select
                                className="form-control"
                                value={newItem.classification_id}
                                onChange={e => setNewItem({...newItem, classification_id: e.target.value})}
                                required
                            >
                                <option value="">-- Select Classification --</option>
                                {classifications.map(item => (
                                    <option key={item.classification_id || item.category_id} value={item.classification_id || item.category_id}>
                                        {item.classification_name || item.category_name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    {activeType === 'office' && (
                        <>
                            <div className="form-group">
                                <label>Head of Office (Optional)</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    list="office-head-list"
                                    placeholder="Type name to see recommendations..."
                                    value={newItem.head_of_office_display}
                                    onChange={e => {
                                        const display = e.target.value;
                                        setNewItem({
                                            ...newItem,
                                            head_of_office_display: display,
                                            head_of_office: parseUserIdFromDisplay(display)
                                        });
                                    }}
                                />
                                <datalist id="office-head-list">
                                    {data.user.map(u => (
                                        <option key={u.user_id} value={`${u.last_name || ''}, ${u.first_name || ''} (ID:${u.user_id})`} />
                                    ))}
                                </datalist>
                            </div>
                            <div className="form-group">
                                <label>Department (Optional)</label>
                                <select
                                    className="form-control"
                                    value={newItem.department_id}
                                    onChange={e => setNewItem({...newItem, department_id: e.target.value})}
                                >
                                    <option value="">-- Independent Office --</option>
                                    {data.department.map(d => (
                                        <option key={d.department_id} value={d.department_id}>{d.department_name}</option>
                                    ))}
                                </select>
                            </div>
                        </>
                    )}

                    {activeType === 'location' && (
                        <>
                            <div className="form-group">
                                <label>Building</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="e.g. Main Building"
                                    value={newItem.building}
                                    onChange={e => setNewItem({...newItem, building: e.target.value})}
                                />
                            </div>
                            <div className="form-group">
                                <label>Department / Office (Optional)</label>
                                <select
                                    className="form-control"
                                    value={newItem.office_id}
                                    onChange={e => setNewItem({...newItem, office_id: e.target.value})}
                                >
                                    <option value="">-- Unassigned Location --</option>
                                    {data.office.map(item => (
                                        <option key={item.office_id} value={item.office_id}>
                                            {getLocationAssignmentOptionLabel(item)}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </>
                    )}

                    {activeType === 'department' && (
                        <div className="form-group">
                            <label>Department Head (Optional)</label>
                            <input
                                type="text"
                                className="form-control"
                                list="department-head-list"
                                placeholder="Type name to see recommendations..."
                                value={newItem.department_head_display}
                                onChange={e => {
                                    const display = e.target.value;
                                    setNewItem({
                                        ...newItem,
                                        department_head_display: display,
                                        department_head: parseUserIdFromDisplay(display)
                                    });
                                }}
                            />
                            <datalist id="department-head-list">
                                {data.user.map(u => (
                                    <option key={u.user_id} value={`${u.last_name || ''}, ${u.first_name || ''} (ID:${u.user_id})`} />
                                ))}
                            </datalist>
                        </div>
                    )}

                    {activeType === 'supplier' && (
                        <>
                            <div className="form-group">
                                <label>Address</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Supplier address"
                                    value={newItem.address}
                                    onChange={e => setNewItem({...newItem, address: e.target.value})}
                                />
                            </div>
                            <div className="form-group">
                                <label>Contact Number</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Supplier contact number"
                                    value={newItem.contact_number}
                                    onChange={e => setNewItem({...newItem, contact_number: e.target.value})}
                                />
                            </div>
                        </>
                    )}

                    <div className="modal-footer">
                        <button type="button" onClick={() => setModalOpen(false)} className="btn btn-gray">Cancel</button>
                        <button type="submit" className="btn btn-green">{editingId ? 'Update' : 'Save'}</button>
                    </div>
                </form>
            </div>
        </div>
      )}

    </div>
  );
};

export default DataManagement;
