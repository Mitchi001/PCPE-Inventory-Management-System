import { useState, useEffect } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const Assets = () => {
  const [assets, setAssets] = useState([]);
  const [filterText, setFilterText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false); // Modal State
  const [qrAsset, setQrAsset] = useState(null);
  const [qrLoadError, setQrLoadError] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [deliveryItems, setDeliveryItems] = useState([]);
  
  const [options, setOptions] = useState({ categories: [], classifications: [], suppliers: [], deliveries: [] });
  const [formData, setFormData] = useState({
    asset_id: '', property_number: '', asset_name: '', description: '',
    asset_classification_id: '', supplier_id: '', quantity: '', asset_value: '', date_acquired: '', po_number: '', invoice_number: '', property_prefix: '', delivery_id: '', delivery_code: '', condition: 'New'
  });

  const API_URL = LARAVEL_API_URLS.assets;

  const fetchData = async (useCache = true) => {
    try {
      const requester = useCache ? getCachedApi : axios.get;
      const res = await requester(API_URL, { withCredentials: true });
      if (res.data.assets) {
        setAssets(res.data.assets);
        setOptions({
          categories: res.data.categories || [],
          classifications: res.data.classifications || [],
          suppliers: res.data.suppliers || [],
          deliveries: res.data.deliveries || []
        });
      }
    } catch (error) { console.error("Error fetching assets:", error); }
  };

  useEffect(() => { fetchData(); }, []);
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

  const filteredAssets = assets.filter(item => {
    const matchesSearch = item.asset_name.toLowerCase().includes(filterText.toLowerCase()) || item.property_number.toLowerCase().includes(filterText.toLowerCase());
    const matchesCategory = categoryFilter ? item.asset_classification_id === categoryFilter : true;
    const matchesStatus = statusFilter ? item.status_id === statusFilter : true; 
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const isEdit = !!formData.asset_id;
      if (isEdit) {
        await axios.post(API_URL, { action: 'save', ...formData });
        showToast('Asset Updated', 'success');
      } else {
        let itemsToSubmit = [...deliveryItems];

        const hasCurrentLine =
          (formData.asset_name || '').trim() !== '' ||
          (formData.description || '').trim() !== '' ||
          (formData.asset_classification_id || '') !== '' ||
          (formData.quantity || '') !== '' ||
          (formData.asset_value || '') !== '';

        if (hasCurrentLine) {
          if (!formData.asset_name || !formData.asset_classification_id || !formData.quantity || !formData.asset_value) {
            showToast('Complete the current item fields or clear them first.', 'error');
            return;
          }
          itemsToSubmit.push({
            asset_name: formData.asset_name,
            description: formData.description || '',
            asset_classification_id: formData.asset_classification_id,
            quantity: formData.quantity,
            asset_value: formData.asset_value
          });
        }

        if (itemsToSubmit.length === 0) {
          showToast('Add at least one item before saving.', 'error');
          return;
        }

        let deliveryId = formData.delivery_id ? Number(formData.delivery_id) : null;
        let totalCreated = 0;

        for (let i = 0; i < itemsToSubmit.length; i++) {
          const line = itemsToSubmit[i];
          const payload = {
            action: 'receive_batch',
            asset_name: line.asset_name,
            description: line.description || '',
            asset_classification_id: line.asset_classification_id,
            quantity: line.quantity,
            asset_value: line.asset_value,
            date_acquired: formData.date_acquired,
            property_prefix: formData.property_prefix,
            supplier_id: formData.supplier_id,
            po_number: formData.po_number,
            invoice_number: formData.invoice_number
          };

          if (deliveryId) {
            payload.delivery_id = deliveryId;
          } else if (i === 0) {
            if (formData.delivery_code) payload.delivery_code = formData.delivery_code;
          }

          const res = await axios.post(API_URL, payload);
          if (!deliveryId && res?.data?.delivery_id) {
            deliveryId = Number(res.data.delivery_id);
          }
          totalCreated += Number(res?.data?.created_count || 0);
        }

        showToast(`Delivery saved: ${totalCreated} assets created`, 'success');
      }
      setModalOpen(false);
      invalidateApiCache(API_URL);
      fetchData(false);
      setDeliveryItems([]);
    } catch (error) {
      const message = error?.response?.data?.message || 'Error saving asset';
      showToast(message, 'error');
    }
  };

  const openForm = (item = null) => {
    if (item) {
      setFormData(item);
      setDeliveryItems([]);
    } else {
      setFormData({ asset_id: '', property_number: '', asset_name: '', description: '', asset_classification_id: '', supplier_id: '', quantity: '', asset_value: '', date_acquired: '', po_number: '', invoice_number: '', property_prefix: '', delivery_id: '', delivery_code: '', condition: 'New' });
      setDeliveryItems([]);
    }
    setModalOpen(true);
  };

  const resetCurrentItemFields = () => {
    setFormData({
      ...formData,
      asset_name: '',
      description: '',
      asset_classification_id: '',
      quantity: '',
      asset_value: ''
    });
  };

  const getClassificationName = (id) => {
    const found = (options.classifications || []).find(c => String(c.asset_classification_id) === String(id));
    return found ? found.classification_name : '-';
  };

  const getCategoryNameByClassification = (id) => {
    const found = (options.classifications || []).find(c => String(c.asset_classification_id) === String(id));
    return found?.category_name || '-';
  };

  const handleAddItem = () => {
    if (!formData.asset_name || !formData.asset_classification_id || !formData.quantity || !formData.asset_value) {
      showToast('Asset name, classification, quantity, and asset value are required.', 'error');
      return;
    }

    const line = {
      asset_name: formData.asset_name.trim(),
      description: formData.description || '',
      asset_classification_id: formData.asset_classification_id,
      quantity: formData.quantity,
      asset_value: formData.asset_value
    };

    setDeliveryItems([...deliveryItems, line]);
    resetCurrentItemFields();
  };

  const removeDeliveryItem = (index) => {
    setDeliveryItems(deliveryItems.filter((_, i) => i !== index));
  };

  const handleDeliveryChange = (deliveryId) => {
    if (!deliveryId) {
      setFormData({
        ...formData,
        delivery_id: '',
        delivery_code: '',
      });
      return;
    }

    const selected = (options.deliveries || []).find(d => String(d.delivery_id) === String(deliveryId));
    if (!selected) return;

    setFormData({
      ...formData,
      delivery_id: String(selected.delivery_id),
      delivery_code: selected.delivery_code || '',
      supplier_id: selected.supplier_id ? String(selected.supplier_id) : '',
      po_number: selected.po_number || '',
      invoice_number: selected.invoice_number || '',
      date_acquired: selected.date_received || formData.date_acquired || ''
    });
  };

  const openQrModal = (item) => {
    setQrLoadError(false);
    setQrAsset(item);
  };

  const closeQrModal = () => {
    setQrAsset(null);
    setQrLoadError(false);
  };

  const qrValue = qrAsset ? (qrAsset.qr_code_string || `BISU-${qrAsset.property_number || ''}`) : '';
  const qrImageUrl = qrValue
    ? `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(qrValue)}`
    : '';

  return (
    <div className="app-container">
      {/* HEADER */}
      <div className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-home"></i> Manage Assets</h2>
          <p className="report-subtitle">Register, classify, and maintain asset records and inventory details.</p>
        </div>
      </div>

      {/* FILTERS */}
      <div className="filter-bar">
        <button className="btn-reset" onClick={() => {setFilterText(''); setCategoryFilter(''); setStatusFilter('')}}><i className="fas fa-sync-alt"></i> Reset Filters</button>
        <div className="filter-inputs">
          <div className="search-wrapper"><i className="fas fa-search"></i><input type="text" placeholder="Search item, prop #..." value={filterText} onChange={(e) => setFilterText(e.target.value)}/></div>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}><option value="">All Classification</option>{options.classifications.map(c => <option key={c.asset_classification_id} value={c.asset_classification_id}>{c.classification_name}</option>)}</select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="">All Statuses</option><option value="1">In Stock</option><option value="2">Issued</option><option value="4">Maintenance</option></select>
          <button onClick={() => openForm()} className="btn btn-green"><i className="fas fa-plus"></i> Add New Item</button>
        </div>
      </div>

      {/* TABLE */}
      <div className="table-wrapper">
        <table className="custom-table">
          <thead>
            <tr><th>Property Number</th><th>Item</th><th>Description</th><th>Classification</th><th>Condition</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody>
            {filteredAssets.length > 0 ? filteredAssets.map(item => (
              <tr key={item.asset_id}>
                <td className="fw-bold text-dark">{item.property_number}</td>
                <td>{item.asset_name}</td>
                <td>{item.description || '-'}</td>
                <td>{item.classification_name || 'General'}</td>
                <td><span className="badge badge-condition">New</span></td>
                <td>
                  {item.status_id == 1 && <span className="badge badge-stock">In Stock</span>}
                  {item.status_id == 2 && <span className="badge badge-issued">Issued</span>}
                  {item.status_id == 4 && <span className="badge badge-maintenance">Maintenance</span>}
                </td>
                <td>
                  <div className="action-buttons">
                    <button onClick={() => openQrModal(item)} className="btn-icon btn-qr" title="View QR Code"><i className="fas fa-qrcode"></i></button>
                    <button onClick={() => openForm(item)} className="btn-icon btn-edit" title="Edit"><i className="fas fa-edit"></i></button>
                    <button className="btn-icon btn-history" title="History"><i className="fas fa-history"></i></button>
                  </div>
                </td>
              </tr>
            )) : (<tr><td colSpan="7" className="text-center">No assets found.</td></tr>)}
          </tbody>
        </table>
      </div>

      {/* --- LARGE MODAL FOR ADD/EDIT ASSET --- */}
      {modalOpen && (
        <div className="modal-overlay">
            <div className="modal-card modal-lg"> {/* Added modal-lg class for wider width */}
                <div className="modal-header">
                    <h3>{formData.asset_id ? 'Edit Asset' : 'Receive New Asset Batch'}</h3>
                    <button onClick={() => setModalOpen(false)} className="close-btn">&times;</button>
                    {!formData.asset_id && (
                      <div style={{ width: '100%', display: 'grid', gridTemplateColumns: formData.delivery_id ? '2fr 1fr 1fr' : '1fr 1fr 1fr 1fr', gap: '10px', marginTop: '10px' }}>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label>Delivery</label>
                          <select className="form-control" value={formData.delivery_id || ''} onChange={e => handleDeliveryChange(e.target.value)}>
                            <option value="">-- New Delivery --</option>
                            {(options.deliveries || []).map(d => (
                              <option key={d.delivery_id} value={d.delivery_id}>
                                {(d.delivery_code || `DEL-${d.delivery_id}`)} {d.po_number ? `| PO: ${d.po_number}` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                        {!formData.delivery_id && (
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label>Supplier <span className="text-red">*</span></label>
                            <select className="form-control" value={formData.supplier_id} onChange={e => setFormData({...formData, supplier_id: e.target.value})} required>
                              <option value="">-- Select --</option>
                              {options.suppliers.map(s => <option key={s.supplier_id} value={s.supplier_id}>{s.supplier_name}</option>)}
                            </select>
                          </div>
                        )}
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label>PO Number</label>
                          <input className="form-control" value={formData.po_number || ''} onChange={e => setFormData({...formData, po_number: e.target.value})} disabled={!!formData.delivery_id} />
                        </div>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label>Invoice Number</label>
                          <input className="form-control" value={formData.invoice_number || ''} onChange={e => setFormData({...formData, invoice_number: e.target.value})} disabled={!!formData.delivery_id} />
                        </div>
                      </div>
                    )}
                </div>
                
                <form onSubmit={handleSubmit} className="modal-body">
                  {formData.asset_id ? (
                      <div className="asset-form-grid">
                      <div className="form-section">
                          <h4>Identification</h4>
                          <div className="form-group">
                              <label>Property Number <span className="text-red">*</span></label>
                              <input className="form-control" value={formData.property_number} onChange={e => setFormData({...formData, property_number: e.target.value})} required />
                          </div>
                          <div className="form-group">
                              <label>Asset Name <span className="text-red">*</span></label>
                              <input className="form-control" value={formData.asset_name} onChange={e => setFormData({...formData, asset_name: e.target.value})} required />
                          </div>
                          <div className="form-group">
                              <label>Description</label>
                              <textarea className="form-control" rows="2" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})}></textarea>
                          </div>
                      </div>
                      <div className="form-section">
                          <h4>Classification</h4>
                          <div className="form-group">
                              <label>Classification <span className="text-red">*</span></label>
                              <select className="form-control" value={formData.asset_classification_id} onChange={e => setFormData({...formData, asset_classification_id: e.target.value})} required>
                                <option value="">-- Select --</option>
                                {options.classifications.map(c => <option key={c.asset_classification_id} value={c.asset_classification_id}>{c.classification_name}</option>)}
                              </select>
                          </div>
                          <div className="form-group">
                              <label>Supplier</label>
                              <select className="form-control" value={formData.supplier_id} onChange={e => setFormData({...formData, supplier_id: e.target.value})}>
                                <option value="">-- Select --</option>
                                {options.suppliers.map(s => <option key={s.supplier_id} value={s.supplier_id}>{s.supplier_name}</option>)}
                              </select>
                          </div>
                      </div>
                      <div className="form-section">
                          <h4>Acquisition</h4>
                          <div className="form-group">
                              <label>Date Acquired</label>
                              <input type="date" className="form-control" value={formData.date_acquired} onChange={e => setFormData({...formData, date_acquired: e.target.value})} />
                          </div>
                          <div className="form-group">
                              <label>Asset Value (PHP)</label>
                              <input type="number" className="form-control" value={formData.asset_value} onChange={e => setFormData({...formData, asset_value: e.target.value})} />
                          </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 2fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                        <div className="form-group">
                          <label>Asset Name <span className="text-red">*</span></label>
                          <input className="form-control" value={formData.asset_name} onChange={e => setFormData({...formData, asset_name: e.target.value})} />
                        </div>
                        <div className="form-group">
                          <label>Description</label>
                          <input className="form-control" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} />
                        </div>
                        <div className="form-group">
                          <label>Classification <span className="text-red">*</span></label>
                          <select className="form-control" value={formData.asset_classification_id} onChange={e => setFormData({...formData, asset_classification_id: e.target.value})}>
                            <option value="">-- Select --</option>
                            {options.classifications.map(c => <option key={c.asset_classification_id} value={c.asset_classification_id}>{c.classification_name}</option>)}
                          </select>
                          <div style={{ marginTop: '6px', fontSize: '12px', color: '#666' }}>
                            Category: <strong>{getCategoryNameByClassification(formData.asset_classification_id)}</strong>
                          </div>
                        </div>
                        <div className="form-group">
                          <label>Quantity <span className="text-red">*</span></label>
                          <input type="number" min="1" className="form-control" value={formData.quantity} onChange={e => setFormData({...formData, quantity: e.target.value})} />
                        </div>
                        <div className="form-group">
                          <label>Asset Value <span className="text-red">*</span></label>
                          <input type="number" className="form-control" value={formData.asset_value} onChange={e => setFormData({...formData, asset_value: e.target.value})} />
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '12px', alignItems: 'end', marginBottom: '12px' }}>
                        <div className="form-group">
                          <label>Date Acquired</label>
                          <input type="date" className="form-control" value={formData.date_acquired} onChange={e => setFormData({...formData, date_acquired: e.target.value})} />
                        </div>
                        <div className="form-group">
                          <label>Property Prefix</label>
                          <input className="form-control" value={formData.property_prefix || ''} onChange={e => setFormData({...formData, property_prefix: e.target.value})} />
                        </div>
                        <button type="button" className="btn btn-blue" onClick={handleAddItem}>
                          {deliveryItems.length === 0 ? 'Add Item' : 'Add Another Item'}
                        </button>
                      </div>

                      {deliveryItems.length > 0 && (
                        <div className="table-wrapper" style={{ marginBottom: '10px' }}>
                          <table className="custom-table">
                            <thead>
                              <tr>
                                <th>Asset Name</th>
                                <th>Description</th>
                                <th>Classification</th>
                                <th>Quantity</th>
                                <th>Asset Value</th>
                                <th>Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {deliveryItems.map((line, idx) => (
                                <tr key={`${line.asset_name}-${idx}`}>
                                  <td>{line.asset_name}</td>
                                  <td>{line.description || '-'}</td>
                                  <td>{getClassificationName(line.asset_classification_id)}</td>
                                  <td>{line.quantity}</td>
                                  <td>{line.asset_value}</td>
                                  <td>
                                    <button type="button" className="btn-icon btn-delete" onClick={() => removeDeliveryItem(idx)} title="Remove">
                                      <i className="fas fa-trash"></i>
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                  
                  <div className="modal-footer full-width">
                      <button type="button" onClick={() => setModalOpen(false)} className="btn btn-gray">Cancel</button>
                      <button type="submit" className="btn btn-green">{formData.asset_id ? 'Save Asset' : 'Save Delivery Items'}</button>
                  </div>
                </form>
            </div>
        </div>
      )}

      {qrAsset && (
        <div className="modal-overlay" onClick={closeQrModal}>
          <div className="modal-card qr-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Asset QR Code</h3>
              <button onClick={closeQrModal} className="close-btn">&times;</button>
            </div>
            <div className="modal-body">
              <div className="qr-meta">
                <p><strong>Property Number:</strong> {qrAsset.property_number || '-'}</p>
                <p><strong>Asset Name:</strong> {qrAsset.asset_name || '-'}</p>
                <p><strong>QR String:</strong> {qrValue || '-'}</p>
              </div>

              {!qrLoadError && qrImageUrl ? (
                <div className="qr-preview-wrap">
                  <img
                    src={qrImageUrl}
                    alt={`QR Code for ${qrAsset.property_number || 'asset'}`}
                    className="qr-preview-image"
                    onError={() => setQrLoadError(true)}
                  />
                </div>
              ) : (
                <div className="qr-fallback">
                  Unable to load QR image. Use this code: <strong>{qrValue}</strong>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <a
                className="btn btn-blue"
                href={qrImageUrl}
                target="_blank"
                rel="noreferrer"
              >
                Open QR Image
              </a>
              <button type="button" onClick={closeQrModal} className="btn btn-gray">Close</button>
            </div>
          </div>
        </div>
      )}

      {toast.show && (
        <div className={`toast-notification ${toast.type === 'error' ? 'toast-error' : 'toast-success'}`}>
          <i className={`fas ${toast.type === 'error' ? 'fa-exclamation-circle' : 'fa-check-circle'}`}></i>
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

export default Assets;
