import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const FUND_OPTIONS = [
  { value: 'GF', label: 'General Fund (GF)' },
  { value: 'STF', label: 'Special Trust Fund (STF)' }
];

const FALLBACK_UNIT_MEASURE_OPTIONS = [
  { unit_of_measure_id: 'unit', unit_name: 'unit' },
  { unit_of_measure_id: 'set', unit_name: 'set' },
  { unit_of_measure_id: 'piece', unit_name: 'piece' },
  { unit_of_measure_id: 'box', unit_name: 'box' },
  { unit_of_measure_id: 'pack', unit_name: 'pack' },
  { unit_of_measure_id: 'ream', unit_name: 'ream' },
  { unit_of_measure_id: 'pair', unit_name: 'pair' },
  { unit_of_measure_id: 'lot', unit_name: 'lot' }
];

const isWholeNumber = (value) => /^\d+$/.test(String(value || '').trim());

const resizeTextarea = (element) => {
  if (!element) return;
  element.style.height = 'auto';
  element.style.height = `${element.scrollHeight}px`;
};

const getDefaultUnitMeasureOption = (unitMeasures = []) =>
  unitMeasures.find((row) => String(row.unit_name || '').trim().toLowerCase() === 'unit') || unitMeasures[0] || null;

const createEmptyFormData = (defaultUnitMeasure = null) => ({
  asset_id: '',
  property_number: '',
  article_id: '',
  article_name: '',
  asset_name: '',
  serial_number: '',
  description: '',
  classification_id: '',
  fund_source: '',
  supplier_id: '',
  quantity: '',
  has_serial_number: false,
  asset_value: '',
  unit_of_measure_id: defaultUnitMeasure?.unit_of_measure_id ? String(defaultUnitMeasure.unit_of_measure_id) : '',
  unit_of_measure: defaultUnitMeasure?.unit_name || 'unit',
  date_acquired: '',
  po_number: '',
  invoice_number: '',
  property_prefix: '',
  delivery_id: '',
  delivery_code: '',
  asset_image: '',
  asset_image_url: '',
  asset_image_file: null,
  asset_image_preview: '',
  office_id: '',
  location_id: '',
  condition: 'New'
});

const Assets = () => {
  const [assets, setAssets] = useState([]);
  const [filterText, setFilterText] = useState('');
  const [fundFilter, setFundFilter] = useState('');
  const [classificationFilter, setClassificationFilter] = useState('');
  const [officeFilter, setOfficeFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewAsset, setViewAsset] = useState(null);
  const [qrAsset, setQrAsset] = useState(null);
  const [qrLoadError, setQrLoadError] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [deliveryItems, setDeliveryItems] = useState([]);
  const [options, setOptions] = useState({ classifications: [], articles: [], unitMeasures: [], suppliers: [], deliveries: [], offices: [], locations: [] });
  const [formData, setFormData] = useState(createEmptyFormData());
  const [serialEntry, setSerialEntry] = useState({ open: false, line: null, values: [] });
  const API_URL = LARAVEL_API_URLS.assets;

  const fetchData = useCallback(async (useCache = true) => {
    try {
      const requester = useCache ? getCachedApi : axios.get;
      const res = await requester(API_URL, { withCredentials: true });
      if (res.data.assets) {
        setAssets(res.data.assets);
        setOptions({
          classifications: res.data.classifications || res.data.categories || [],
          articles: res.data.articles || [],
          unitMeasures: res.data.unit_measures || [],
          suppliers: res.data.suppliers || [],
          deliveries: res.data.deliveries || [],
          offices: res.data.offices || [],
          locations: res.data.locations || []
        });
      }
    } catch (error) {
      console.error('Error fetching assets:', error);
    }
  }, [API_URL]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!toast.show) return undefined;
    const timer = setTimeout(() => setToast((prev) => ({ ...prev, show: false })), 3000);
    return () => clearTimeout(timer);
  }, [toast.show]);

  useEffect(() => {
    if (!modalOpen) return;
    document.querySelectorAll('.asset-description-textarea').forEach((element) => resizeTextarea(element));
  }, [modalOpen, formData.description]);

  useEffect(() => {
    const defaultUnitMeasure = getDefaultUnitMeasureOption(options.unitMeasures);
    if (!defaultUnitMeasure) return;

    setFormData((prev) => {
      if (prev.unit_of_measure_id) return prev;

      return {
        ...prev,
        unit_of_measure_id: String(defaultUnitMeasure.unit_of_measure_id),
        unit_of_measure: defaultUnitMeasure.unit_name || 'unit'
      };
    });
  }, [options.unitMeasures]);

  const showToast = (message, type = 'success') => setToast({ show: true, message, type });
  const unitMeasureOptions = options.unitMeasures.length > 0 ? options.unitMeasures : FALLBACK_UNIT_MEASURE_OPTIONS;
  const getAssetDisplayName = (item) => item.article_name || item.asset_name || '-';
  const getUnitMeasureRow = (unitMeasureId) =>
    unitMeasureOptions.find((row) => String(row.unit_of_measure_id) === String(unitMeasureId)) || null;
  const getUnitMeasureRowByName = (unitName) =>
    unitMeasureOptions.find((row) => String(row.unit_name || '').trim().toLowerCase() === String(unitName || '').trim().toLowerCase()) || null;
  const getUnitMeasureName = (unitMeasureId, fallback = 'unit') => getUnitMeasureRow(unitMeasureId)?.unit_name || fallback;
  const getClassificationName = (id) => {
    const found = (options.classifications || []).find((row) => String(row.classification_id || row.category_id) === String(id));
    return found ? found.classification_name || found.category_name : '-';
  };
  const getArticleName = (articleId) => {
    const found = (options.articles || []).find((row) => String(row.article_id) === String(articleId));
    return found ? found.article_name : '';
  };
  const getArticleRow = (articleId) =>
    (options.articles || []).find((row) => String(row.article_id) === String(articleId)) || null;
  const getOfficeRow = (officeId) =>
    (options.offices || []).find((row) => String(row.office_id) === String(officeId)) || null;
  const getLocationRow = (locationId) =>
    (options.locations || []).find((row) => String(row.location_id) === String(locationId)) || null;
  const getLocationLabel = (location) => {
    if (!location) return '-';
    return location.location_name || [location.building, location.room_name].filter(Boolean).join(' - ') || location.room_name || location.building || '-';
  };
  const getFundLabel = (fundSource) => FUND_OPTIONS.find((row) => row.value === fundSource)?.label || '-';
  const getStatusMeta = (statusId) => {
    if (String(statusId) === '2') return { label: 'Issued', className: 'badge-issued' };
    if (String(statusId) === '4') return { label: 'Maintenance', className: 'badge-maintenance' };
    return { label: 'In Stock', className: 'badge-stock' };
  };
  const formatAssetValue = (value) => {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return '-';
    return numericValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  const getArticlesForClassification = (classificationId) =>
    (options.articles || []).filter((row) => {
      const isActive = row.is_active === undefined || Number(row.is_active) === 1;
      return isActive && (!classificationId || String(row.classification_id || '') === String(classificationId));
    });
  const getQueuedSerialNumbers = () =>
    deliveryItems.flatMap((line) => (line.serial_numbers || []).map((serial) => String(serial || '').trim().toLowerCase()));
  const selectedLocation = getLocationRow(formData.location_id);
  const effectiveOfficeId = formData.office_id || (selectedLocation?.office_id ? String(selectedLocation.office_id) : '');
  const selectedOffice = getOfficeRow(effectiveOfficeId);
  const selectedDepartmentLabel = selectedOffice?.department_name || (effectiveOfficeId ? 'Independent Office' : 'Not assigned');
  const selectableLocations = (options.locations || []).filter((row) => !effectiveOfficeId || !row.office_id || String(row.office_id) === String(effectiveOfficeId));
  const defaultUnitMeasure = getDefaultUnitMeasureOption(unitMeasureOptions);

  const filteredAssets = assets.filter((item) => {
    const searchValue = filterText.toLowerCase();
    const matchesSearch =
      String(getAssetDisplayName(item)).toLowerCase().includes(searchValue) ||
      String(item.property_number || '').toLowerCase().includes(searchValue) ||
      String(item.location_name || '').toLowerCase().includes(searchValue);
    const matchesFund = fundFilter ? String(item.fund_source || '') === String(fundFilter) : true;
    const matchesClassification = classificationFilter
      ? String(item.classification_id || item.category_id) === String(classificationFilter)
      : true;
    const matchesOffice = officeFilter ? String(item.office_id || '') === String(officeFilter) : true;
    return matchesSearch && matchesFund && matchesClassification && matchesOffice;
  });

  const resetCurrentItemFields = () => {
    setFormData((prev) => ({
      ...prev,
      article_id: '',
      article_name: '',
      asset_name: '',
      serial_number: '',
      description: '',
      classification_id: '',
      fund_source: '',
      quantity: '',
      has_serial_number: false,
      asset_value: '',
      unit_of_measure_id: defaultUnitMeasure?.unit_of_measure_id ? String(defaultUnitMeasure.unit_of_measure_id) : '',
      unit_of_measure: defaultUnitMeasure?.unit_name || 'unit',
      asset_image: '',
      asset_image_url: '',
      asset_image_file: null,
      asset_image_preview: ''
    }));
  };

  const handleAssetImageChange = (file) => {
    if (!file) {
      setFormData((prev) => ({
        ...prev,
        asset_image_file: null,
        asset_image_preview: ''
      }));
      return;
    }

    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file.', 'error');
      return;
    }

    setFormData((prev) => ({
      ...prev,
      asset_image_file: file,
      asset_image_preview: URL.createObjectURL(file)
    }));
  };

  const updateArticleSelection = (articleId, nextClassificationId = formData.classification_id) => {
    const article = getArticleRow(articleId);
    const articleName = article?.article_name || '';
    const resolvedClassificationId = String(nextClassificationId || article?.classification_id || '');
    setFormData((prev) => ({
      ...prev,
      classification_id: resolvedClassificationId,
      article_id: articleId,
      article_name: articleName,
      asset_name: articleName
    }));
  };

  const handleOfficeChange = (officeId) => {
    const nextOfficeId = String(officeId || '');
    setFormData((prev) => {
      const currentLocation = getLocationRow(prev.location_id);
      const keepLocation = !currentLocation?.office_id || !nextOfficeId || String(currentLocation.office_id) === nextOfficeId;

      return {
        ...prev,
        office_id: nextOfficeId,
        location_id: keepLocation ? prev.location_id : ''
      };
    });
  };

  const handleLocationChange = (locationId) => {
    const nextLocationId = String(locationId || '');
    const nextLocation = getLocationRow(nextLocationId);

    setFormData((prev) => ({
      ...prev,
      location_id: nextLocationId,
      office_id: nextLocation?.office_id ? String(nextLocation.office_id) : prev.office_id
    }));
  };

  const handleUnitMeasureChange = (unitMeasureId) => {
    const nextUnitMeasureId = String(unitMeasureId || '');
    const nextUnitMeasure = getUnitMeasureRow(nextUnitMeasureId);

    setFormData((prev) => ({
      ...prev,
      unit_of_measure_id: nextUnitMeasureId,
      unit_of_measure: nextUnitMeasure?.unit_name || prev.unit_of_measure || 'unit'
    }));
  };

  const openForm = (item = null) => {
    if (item) {
      const resolvedUnitMeasure =
        getUnitMeasureRow(item.unit_of_measure_id) ||
        getUnitMeasureRowByName(item.unit_of_measure) ||
        defaultUnitMeasure;

      setFormData({
        ...createEmptyFormData(defaultUnitMeasure),
        ...item,
        asset_id: item.asset_id ? String(item.asset_id) : '',
        article_id: item.article_id ? String(item.article_id) : '',
        article_name: item.article_name || item.asset_name || '',
        asset_name: item.asset_name || item.article_name || '',
        serial_number: item.serial_number || item.serial_no || '',
        classification_id: item.classification_id ? String(item.classification_id) : '',
        fund_source: item.fund_source || '',
        supplier_id: item.supplier_id ? String(item.supplier_id) : '',
        office_id: item.office_id ? String(item.office_id) : '',
        location_id: item.location_id ? String(item.location_id) : '',
        asset_image: item.asset_image || '',
        asset_image_url: item.asset_image_url || '',
        asset_image_file: null,
        asset_image_preview: '',
        asset_value: item.asset_value ?? '',
        unit_of_measure_id: resolvedUnitMeasure?.unit_of_measure_id ? String(resolvedUnitMeasure.unit_of_measure_id) : '',
        unit_of_measure: resolvedUnitMeasure?.unit_name || item.unit_of_measure || 'unit',
        has_serial_number: Boolean(item.serial_number || item.serial_no),
        date_acquired: item.date_acquired || ''
      });
      setDeliveryItems([]);
    } else {
      setFormData(createEmptyFormData(defaultUnitMeasure));
      setDeliveryItems([]);
    }
    setSerialEntry({ open: false, line: null, values: [] });
    setModalOpen(true);
  };

  const removeDeliveryItem = (index) => setDeliveryItems((prev) => prev.filter((_, i) => i !== index));

  const handleQuantityChange = (value) => {
    if (value === '' || /^\d+$/.test(value)) {
      setFormData((prev) => ({ ...prev, quantity: value }));
    }
  };

  const handleDeliveryChange = (deliveryId) => {
    if (!deliveryId) {
      setFormData((prev) => ({ ...prev, delivery_id: '', delivery_code: '' }));
      return;
    }
    const selected = (options.deliveries || []).find((row) => String(row.delivery_id) === String(deliveryId));
    if (!selected) return;
    setFormData((prev) => ({
      ...prev,
      delivery_id: String(selected.delivery_id),
      delivery_code: selected.delivery_code || '',
      supplier_id: selected.supplier_id ? String(selected.supplier_id) : '',
      po_number: selected.po_number || '',
      invoice_number: selected.invoice_number || '',
      date_acquired: selected.date_received || prev.date_acquired || ''
    }));
  };

  const buildDeliveryLineFromForm = () => ({
    article_id: formData.article_id,
    article_name: formData.article_name || getArticleName(formData.article_id),
    description: formData.description || '',
    classification_id: formData.classification_id,
    fund_source: formData.fund_source,
    quantity: formData.quantity,
    asset_value: formData.asset_value,
    unit_of_measure_id: formData.unit_of_measure_id,
    unit_of_measure: formData.unit_of_measure || getUnitMeasureName(formData.unit_of_measure_id),
    asset_image_file: formData.asset_image_file,
    asset_image_preview: formData.asset_image_preview,
    has_serial_number: Boolean(formData.has_serial_number),
    serial_numbers: []
  });

  const appendDeliveryItem = (line) => {
    setDeliveryItems((prev) => [...prev, line]);
    resetCurrentItemFields();
  };

  const closeSerialEntry = () => setSerialEntry({ open: false, line: null, values: [] });

  const openSerialEntry = (line) => {
    const quantity = Number(line.quantity || 0);
    setSerialEntry({
      open: true,
      line,
      values: Array.from({ length: quantity }, () => '')
    });
  };

  const handleSerialValueChange = (index, value) => {
    setSerialEntry((prev) => {
      const nextValues = [...prev.values];
      nextValues[index] = value;
      return { ...prev, values: nextValues };
    });
  };

  const confirmSerialEntry = () => {
    const serialValues = serialEntry.values.map((value) => String(value || '').trim());
    if (serialValues.some((value) => value === '')) {
      showToast('All serial numbers are required.', 'error');
      return;
    }

    const normalizedSerialValues = serialValues.map((value) => value.toLowerCase());
    if (new Set(normalizedSerialValues).size !== serialValues.length) {
      showToast('Serial numbers must be unique.', 'error');
      return;
    }

    const queuedSerialNumbers = new Set(getQueuedSerialNumbers());
    const duplicateQueuedSerial = normalizedSerialValues.find((value) => queuedSerialNumbers.has(value));
    if (duplicateQueuedSerial) {
      showToast('One of the serial numbers is already queued in this delivery.', 'error');
      return;
    }

    appendDeliveryItem({
      ...serialEntry.line,
      has_serial_number: true,
      serial_numbers: serialValues
    });
    closeSerialEntry();
  };

  const handleAddItem = () => {
    if (!isWholeNumber(formData.quantity) || Number(formData.quantity) <= 0) {
      showToast('Quantity must be a whole number.', 'error');
      return;
    }
    if (!formData.article_id || !formData.classification_id || !formData.quantity || !formData.asset_value) {
      showToast('Article, classification, fund, quantity, and asset value are required.', 'error');
      return;
    }
    if (!formData.fund_source) {
      showToast('Fund is required.', 'error');
      return;
    }
    const nextLine = buildDeliveryLineFromForm();
    if (nextLine.has_serial_number) {
      openSerialEntry(nextLine);
      return;
    }
    appendDeliveryItem(nextLine);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (formData.asset_id) {
        const payload = new FormData();
        Object.entries({
          action: 'save',
          ...formData,
          asset_name: formData.article_name || formData.asset_name
        }).forEach(([key, value]) => {
          if (['asset_image', 'asset_image_file', 'asset_image_preview', 'asset_image_url'].includes(key)) return;
          payload.append(key, value ?? '');
        });
        if (formData.asset_image_file) {
          payload.append('asset_image', formData.asset_image_file);
        }
        await axios.post(API_URL, payload, { headers: { 'Content-Type': 'multipart/form-data' } });
        showToast('Asset updated', 'success');
      } else {
        let itemsToSubmit = [...deliveryItems];
        const hasCurrentLine =
          (formData.article_id || '').trim() !== '' ||
          (formData.description || '').trim() !== '' ||
          (formData.classification_id || '').trim() !== '' ||
          (formData.quantity || '').trim() !== '' ||
          (formData.asset_value || '').trim() !== '';
        if (hasCurrentLine) {
          if (!formData.article_id || !formData.classification_id || !formData.quantity || !formData.asset_value) {
            showToast('Complete the current article fields or clear them first.', 'error');
            return;
          }
          if (!isWholeNumber(formData.quantity) || Number(formData.quantity) <= 0) {
            showToast('Quantity must be a whole number.', 'error');
            return;
          }
          if (!formData.fund_source) {
            showToast('Fund is required.', 'error');
            return;
          }
          if (formData.has_serial_number) {
            showToast('Click Add Item and complete the serial numbers for this line first.', 'error');
            return;
          }
          itemsToSubmit.push({
            article_id: formData.article_id,
            article_name: formData.article_name || getArticleName(formData.article_id),
            description: formData.description || '',
            classification_id: formData.classification_id,
            fund_source: formData.fund_source,
            quantity: formData.quantity,
            asset_value: formData.asset_value,
            unit_of_measure_id: formData.unit_of_measure_id,
            unit_of_measure: formData.unit_of_measure || getUnitMeasureName(formData.unit_of_measure_id),
            asset_image_file: formData.asset_image_file,
            asset_image_preview: formData.asset_image_preview,
            has_serial_number: false,
            serial_numbers: []
          });
        }
        if (itemsToSubmit.length === 0) {
          showToast('Add at least one item before saving.', 'error');
          return;
        }
        if (!formData.po_number || !formData.invoice_number) {
          showToast('PO Number and Invoice Number are required.', 'error');
          return;
        }
        let deliveryId = formData.delivery_id ? Number(formData.delivery_id) : null;
        let totalCreated = 0;
        for (let i = 0; i < itemsToSubmit.length; i += 1) {
          const line = itemsToSubmit[i];
          const payload = new FormData();
          const payloadValues = {
            action: 'receive_batch',
            article_id: line.article_id,
            asset_name: line.article_name,
            description: line.description || '',
            classification_id: line.classification_id,
            fund_source: line.fund_source,
            quantity: line.quantity,
            asset_value: line.asset_value,
            unit_of_measure_id: line.unit_of_measure_id,
            unit_of_measure: line.unit_of_measure || getUnitMeasureName(line.unit_of_measure_id),
            has_serial_number: line.has_serial_number ? 1 : 0,
            serial_numbers: line.serial_numbers || [],
            date_acquired: formData.date_acquired,
            property_prefix: formData.property_prefix,
            office_id: formData.office_id,
            location_id: formData.location_id,
            supplier_id: formData.supplier_id,
            po_number: formData.po_number,
            invoice_number: formData.invoice_number
          };
          if (deliveryId) payloadValues.delivery_id = deliveryId;
          else if (i === 0 && formData.delivery_code) payloadValues.delivery_code = formData.delivery_code;

          Object.entries(payloadValues).forEach(([key, value]) => {
            if (key === 'serial_numbers') {
              (value || []).forEach((serial) => payload.append('serial_numbers[]', serial));
              return;
            }
            payload.append(key, value ?? '');
          });
          if (line.asset_image_file) {
            payload.append('asset_image', line.asset_image_file);
          }
          const res = await axios.post(API_URL, payload, { headers: { 'Content-Type': 'multipart/form-data' } });
          if (!deliveryId && res?.data?.delivery_id) deliveryId = Number(res.data.delivery_id);
          totalCreated += Number(res?.data?.created_count || 0);
        }
        showToast(`Delivery saved: ${totalCreated} assets created`, 'success');
      }
      setModalOpen(false);
      setFormData(createEmptyFormData(defaultUnitMeasure));
      setDeliveryItems([]);
      closeSerialEntry();
      invalidateApiCache(API_URL);
      fetchData(false);
    } catch (error) {
      showToast(error?.response?.data?.message || 'Error saving asset', 'error');
    }
  };

  const openQrModal = (item) => {
    setQrLoadError(false);
    setQrAsset(item);
  };
  const openViewModal = (item) => setViewAsset(item);
  const closeViewModal = () => setViewAsset(null);
  const closeQrModal = () => {
    setQrAsset(null);
    setQrLoadError(false);
  };
  const qrValue = qrAsset ? qrAsset.qr_code_string || `BISU-${qrAsset.property_number || ''}` : '';
  const qrImageUrl = qrValue
    ? `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(qrValue)}`
    : '';
  const currentArticleOptions = getArticlesForClassification(formData.classification_id);

  return (
    <div className="app-container">
      <div className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-home"></i> Manage Assets</h2>
          <p className="report-subtitle">Register, classify, and maintain asset records and inventory details.</p>
        </div>
      </div>

      <div className="filter-bar">
        <button className="btn-reset" onClick={() => { setFilterText(''); setFundFilter(''); setClassificationFilter(''); setStatusFilter(''); }}>
          <i className="fas fa-sync-alt"></i> Reset Filters
        </button>
        <div className="filter-inputs">
          <div className="search-wrapper">
            <i className="fas fa-search"></i>
            <input type="text" placeholder="Search article, prop #..." value={filterText} onChange={(e) => setFilterText(e.target.value)} />
          </div>
          <select value={fundFilter} onChange={(e) => setFundFilter(e.target.value)}>
            <option value="">All Funds</option>
            {FUND_OPTIONS.map((row) => (
              <option key={row.value} value={row.value}>
                {row.label}
              </option>
            ))}
          </select>
          <select value={classificationFilter} onChange={(e) => setClassificationFilter(e.target.value)}>
            <option value="">All Classifications</option>
            {options.classifications.map((row) => (
              <option key={row.classification_id || row.category_id} value={row.classification_id || row.category_id}>
                {row.classification_name || row.category_name}
              </option>
            ))}
          </select>
          <select value={officeFilter} onChange={(e) => setOfficeFilter(e.target.value)}>
            <option value="">All Offices</option>
            {options.offices.map((row) => (
              <option key={row.office_id} value={row.office_id}>
                {row.office_name}
              </option>
            ))}
          </select>
          <button onClick={() => openForm()} className="btn btn-green"><i className="fas fa-plus"></i> Add New Item</button>
        </div>
      </div>

      <div className="table-wrapper">
        <table className="custom-table">
          <thead>
            <tr><th>Property Number</th><th>Article</th><th>Description</th><th>UoM</th><th>Classification</th><th>Fund</th><th>Office</th><th>Location</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody>
            {filteredAssets.length > 0 ? filteredAssets.map((item) => (
              <tr key={item.asset_id}>
                <td className="fw-bold text-dark">{item.property_number}</td>
                <td>{getAssetDisplayName(item)}</td>
                <td>{item.description || '-'}</td>
                <td>{item.unit_of_measure || 'unit'}</td>
                <td>{item.classification_name || 'General'}</td>
                <td>{getFundLabel(item.fund_source)}</td>
                <td>{item.office_name || '-'}</td>
                <td>{item.location_name || '-'}</td>
                <td>
                  <span className={`badge ${getStatusMeta(item.status_id).className}`}>{getStatusMeta(item.status_id).label}</span>
                </td>
                <td>
                  <div className="action-buttons">
                    <button onClick={() => openViewModal(item)} className="btn-icon btn-view" title="View"><i className="fas fa-eye"></i></button>
                    <button onClick={() => openQrModal(item)} className="btn-icon btn-qr" title="View QR Code"><i className="fas fa-qrcode"></i></button>
                    <button onClick={() => openForm(item)} className="btn-icon btn-edit" title="Edit"><i className="fas fa-edit"></i></button>
                  </div>
                </td>
              </tr>
            )) : (
              <tr><td colSpan="10" className="text-center">No assets found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="modal-overlay">
          <div className="modal-card modal-lg asset-batch-modal">
            <div className="modal-header">
              <h3>{formData.asset_id ? 'Edit Asset' : 'Receive New Asset Batch'}</h3>
              <button onClick={() => setModalOpen(false)} className="close-btn">&times;</button>
            </div>

            <form onSubmit={handleSubmit} className="modal-body">
              {formData.asset_id ? (
                <div className="asset-form-grid">
                  <div className="form-section">
                    <h4>Identification</h4>
                    <div className="form-group">
                      <label>Property Number <span className="text-red">*</span></label>
                      <input className="form-control" value={formData.property_number} onChange={(e) => setFormData((prev) => ({ ...prev, property_number: e.target.value }))} required />
                    </div>
                    <div className="form-group">
                      <label>Classification <span className="text-red">*</span></label>
                      <select className="form-control" value={formData.classification_id || ''} onChange={(e) => setFormData((prev) => ({ ...prev, classification_id: e.target.value, article_id: '', article_name: '', asset_name: '' }))} required>
                        <option value="">-- Select --</option>
                        {options.classifications.map((row) => (
                          <option key={row.classification_id || row.category_id} value={row.classification_id || row.category_id}>
                            {row.classification_name || row.category_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Article <span className="text-red">*</span></label>
                      <select className="form-control" value={formData.article_id || ''} onChange={(e) => updateArticleSelection(e.target.value)} disabled={!formData.classification_id} required>
                        <option value="">{formData.classification_id ? '-- Select Article --' : '-- Select Classification First --'}</option>
                        {currentArticleOptions.map((row) => <option key={row.article_id} value={row.article_id}>{row.article_name}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Description <span className="text-red">*</span></label>
                      <textarea
                        className="form-control asset-description-textarea"
                        rows="2"
                        value={formData.description}
                        onChange={(e) => {
                          setFormData((prev) => ({ ...prev, description: e.target.value }));
                          resizeTextarea(e.target);
                        }}
                        required
                      ></textarea>
                    </div>
                    <div className="form-group">
                      <label>Serial Number</label>
                      <input
                        className="form-control"
                        value={formData.serial_number || ''}
                        onChange={(e) => setFormData((prev) => ({ ...prev, serial_number: e.target.value, has_serial_number: e.target.value.trim() !== '' }))}
                        placeholder="Enter serial number if available"
                      />
                    </div>
                  </div>
                  <div className="form-section">
                    <h4>Source</h4>
                    <div className="form-group">
                      <label>Office</label>
                      <select className="form-control" value={formData.office_id || ''} onChange={(e) => handleOfficeChange(e.target.value)}>
                        <option value="">-- Select Office --</option>
                        {options.offices.map((row) => (
                          <option key={row.office_id} value={row.office_id}>
                            {row.office_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Department</label>
                      <input className="form-control" value={selectedDepartmentLabel} readOnly />
                    </div>
                    <div className="form-group asset-batch-location-field">
                      <label>Location</label>
                      <select className="form-control" value={formData.location_id || ''} onChange={(e) => handleLocationChange(e.target.value)}>
                        <option value="">{effectiveOfficeId ? '-- Select Location --' : '-- Select Campus Location --'}</option>
                        {selectableLocations.map((row) => (
                          <option key={row.location_id} value={row.location_id}>
                            {getLocationLabel(row)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Fund <span className="text-red">*</span></label>
                      <select className="form-control" value={formData.fund_source || ''} onChange={(e) => setFormData((prev) => ({ ...prev, fund_source: e.target.value }))} required>
                        <option value="">-- Select Fund --</option>
                        {FUND_OPTIONS.map((row) => <option key={row.value} value={row.value}>{row.label}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Supplier</label>
                      <select className="form-control" value={formData.supplier_id} onChange={(e) => setFormData((prev) => ({ ...prev, supplier_id: e.target.value }))}>
                        <option value="">-- Select --</option>
                        {options.suppliers.map((row) => <option key={row.supplier_id} value={row.supplier_id}>{row.supplier_name}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="form-section">
                    <h4>Acquisition</h4>
                    <div className="form-group">
                      <label>Date Acquired <span className="text-red">*</span></label>
                      <input type="date" className="form-control" value={formData.date_acquired} onChange={(e) => setFormData((prev) => ({ ...prev, date_acquired: e.target.value }))} required />
                    </div>
                    <div className="form-group">
                      <label>Asset Value (PHP)</label>
                      <input type="number" className="form-control" value={formData.asset_value} onChange={(e) => setFormData((prev) => ({ ...prev, asset_value: e.target.value }))} />
                    </div>
                    <div className="form-group">
                      <label>Unit of Measure <span className="text-red">*</span></label>
                      <select
                        className="form-control"
                        value={formData.unit_of_measure_id || ''}
                        onChange={(e) => handleUnitMeasureChange(e.target.value)}
                        required
                      >
                        <option value="">-- Select Unit --</option>
                        {unitMeasureOptions.map((row) => (
                          <option key={row.unit_of_measure_id} value={row.unit_of_measure_id}>{row.unit_name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group asset-batch-picture-field">
                      <label>Item Picture</label>
                      <span className="asset-image-help">JPG, PNG, GIF, or WebP up to 5 MB</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="form-control"
                        onChange={(e) => handleAssetImageChange(e.target.files?.[0])}
                      />
                      {(formData.asset_image_preview || formData.asset_image_url) && (
                        <div className="asset-image-preview">
                          <img src={formData.asset_image_preview || formData.asset_image_url} alt="Selected asset" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="asset-batch-delivery-card">
                    <div className="asset-batch-delivery-head">
                      <div>
                        <h4>Delivery Details</h4>
                        <p>Choose an existing delivery or enter the supplier and document numbers for a new one.</p>
                      </div>
                    </div>

                    <div className={`asset-batch-delivery-grid ${formData.delivery_id ? 'has-existing-delivery' : ''}`}>
                      <div className="form-group">
                        <label>Delivery</label>
                        <select className="form-control" value={formData.delivery_id || ''} onChange={(e) => handleDeliveryChange(e.target.value)}>
                          <option value="">-- New Delivery --</option>
                          {(options.deliveries || []).map((row) => (
                            <option key={row.delivery_id} value={row.delivery_id}>
                              {(row.delivery_code || `DEL-${row.delivery_id}`)}{row.po_number ? ` | PO: ${row.po_number}` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                      {!formData.delivery_id && (
                        <div className="form-group">
                          <label>Supplier <span className="text-red">*</span></label>
                          <select className="form-control" value={formData.supplier_id} onChange={(e) => setFormData((prev) => ({ ...prev, supplier_id: e.target.value }))} required>
                            <option value="">-- Select --</option>
                            {options.suppliers.map((row) => <option key={row.supplier_id} value={row.supplier_id}>{row.supplier_name}</option>)}
                          </select>
                        </div>
                      )}
                      <div className="form-group">
                        <label>PO Number <span className="text-red">*</span></label>
                        <input className="form-control" value={formData.po_number || ''} onChange={(e) => setFormData((prev) => ({ ...prev, po_number: e.target.value }))} disabled={!!formData.delivery_id} required={!formData.delivery_id} />
                      </div>
                      <div className="form-group">
                        <label>Invoice Number <span className="text-red">*</span></label>
                        <input className="form-control" value={formData.invoice_number || ''} onChange={(e) => setFormData((prev) => ({ ...prev, invoice_number: e.target.value }))} disabled={!!formData.delivery_id} required={!formData.delivery_id} />
                      </div>
                    </div>
                  </div>

                  <div className="asset-batch-entry-card">
                    <div className="asset-batch-entry-head">
                      <div>
                        <h4>Batch Item Details</h4>
                        <p>Select the article, fund, and value for the next item in this delivery.</p>
                      </div>
                    </div>

                    <div className="asset-batch-line-grid">
                    <div className="form-group">
                      <label>Classification <span className="text-red">*</span></label>
                      <select className="form-control" value={formData.classification_id || ''} onChange={(e) => setFormData((prev) => ({ ...prev, classification_id: e.target.value, article_id: '', article_name: '', asset_name: '' }))}>
                        <option value="">-- Select --</option>
                        {options.classifications.map((row) => (
                          <option key={row.classification_id || row.category_id} value={row.classification_id || row.category_id}>
                            {row.classification_name || row.category_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Article <span className="text-red">*</span></label>
                      <select className="form-control" value={formData.article_id || ''} onChange={(e) => updateArticleSelection(e.target.value, formData.classification_id)}>
                        <option value="">{formData.classification_id ? '-- Select Article --' : '-- Select Article --'}</option>
                        {currentArticleOptions.map((row) => <option key={row.article_id} value={row.article_id}>{formData.classification_id ? row.article_name : `${row.article_name} - ${row.classification_name || 'Unclassified'}`}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Fund <span className="text-red">*</span></label>
                      <select className="form-control" value={formData.fund_source || ''} onChange={(e) => setFormData((prev) => ({ ...prev, fund_source: e.target.value }))}>
                        <option value="">-- Select Fund --</option>
                        {FUND_OPTIONS.map((row) => <option key={row.value} value={row.value}>{row.label}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Quantity <span className="text-red">*</span></label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        className="form-control"
                        value={formData.quantity}
                        onChange={(e) => handleQuantityChange(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label>Asset Value <span className="text-red">*</span></label>
                      <input type="number" className="form-control asset-value-input" value={formData.asset_value} onChange={(e) => setFormData((prev) => ({ ...prev, asset_value: e.target.value }))} />
                    </div>
                    <div className="form-group">
                      <label>Unit of Measure <span className="text-red">*</span></label>
                      <select
                        className="form-control"
                        value={formData.unit_of_measure_id || ''}
                        onChange={(e) => handleUnitMeasureChange(e.target.value)}
                      >
                        <option value="">-- Select Unit --</option>
                        {unitMeasureOptions.map((row) => (
                          <option key={row.unit_of_measure_id} value={row.unit_of_measure_id}>{row.unit_name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="asset-serial-toggle">
                    <label className="asset-serial-checkbox">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.has_serial_number)}
                        onChange={(e) => setFormData((prev) => ({ ...prev, has_serial_number: e.target.checked }))}
                      />
                      <span>This asset has serial number</span>
                    </label>
                    <p>When checked, clicking Add Item will open a serial-number list based on the quantity.</p>
                  </div>

                  <div className="asset-batch-meta-grid">
                    <div className="form-group">
                      <label>Description <span className="text-red">*</span></label>
                      <textarea
                        className="form-control asset-description-textarea"
                        rows="2"
                        value={formData.description}
                        onChange={(e) => {
                          setFormData((prev) => ({ ...prev, description: e.target.value }));
                          resizeTextarea(e.target);
                        }}
                        required
                      ></textarea>
                    </div>
                    <div className="form-group">
                      <label>Office</label>
                      <select className="form-control" value={formData.office_id || ''} onChange={(e) => handleOfficeChange(e.target.value)}>
                        <option value="">-- Select Office --</option>
                        {options.offices.map((row) => (
                          <option key={row.office_id} value={row.office_id}>
                            {row.office_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Department</label>
                      <input className="form-control" value={selectedDepartmentLabel} readOnly />
                    </div>
                    <div className="form-group">
                      <label>Location</label>
                      <select className="form-control" value={formData.location_id || ''} onChange={(e) => handleLocationChange(e.target.value)}>
                        <option value="">{effectiveOfficeId ? '-- Select Location --' : '-- Select Campus Location --'}</option>
                        {selectableLocations.map((row) => (
                          <option key={row.location_id} value={row.location_id}>
                            {getLocationLabel(row)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Date Acquired <span className="text-red">*</span></label>
                      <input type="date" className="form-control" value={formData.date_acquired} onChange={(e) => setFormData((prev) => ({ ...prev, date_acquired: e.target.value }))} required />
                    </div>
                    <div className="form-group">
                      <label>Property Prefix</label>
                      <input className="form-control" value={formData.property_prefix || ''} onChange={(e) => setFormData((prev) => ({ ...prev, property_prefix: e.target.value }))} />
                    </div>
                    <div className="form-group asset-batch-picture-field">
                      <label>Item Picture</label>
                      <span className="asset-image-help">JPG, PNG, GIF, or WebP up to 5 MB</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="form-control"
                        onChange={(e) => handleAssetImageChange(e.target.files?.[0])}
                      />
                      {formData.asset_image_preview && (
                        <div className="asset-image-preview asset-image-preview-compact">
                          <img src={formData.asset_image_preview} alt="Selected asset" />
                        </div>
                      )}
                    </div>
                    <div className="asset-batch-action-group">
                      <span className="asset-batch-action-spacer" aria-hidden="true">Action</span>
                      <button type="button" className="btn btn-blue" onClick={handleAddItem}>{deliveryItems.length === 0 ? 'Add Item' : 'Add Another Item'}</button>
                    </div>
                  </div>
                  </div>

                  {deliveryItems.length > 0 && (
                    <div className="table-wrapper asset-batch-items-table" style={{ marginBottom: '10px' }}>
                      <table className="custom-table">
                        <thead>
                          <tr><th>Article</th><th>Description</th><th>Picture</th><th>Classification</th><th>Fund</th><th>Quantity</th><th>UoM</th><th>Serial Numbers</th><th>Asset Value</th><th>Action</th></tr>
                        </thead>
                        <tbody>
                          {deliveryItems.map((line, idx) => (
                            <tr key={`${line.article_id}-${idx}`}>
                              <td>{line.article_name}</td>
                              <td>{line.description || '-'}</td>
                              <td>
                                {line.asset_image_preview ? (
                                  <img className="asset-table-thumb" src={line.asset_image_preview} alt={`${line.article_name} preview`} />
                                ) : '-'}
                              </td>
                              <td>{getClassificationName(line.classification_id)}</td>
                              <td>{getFundLabel(line.fund_source)}</td>
                              <td>{line.quantity}</td>
                              <td>{line.unit_of_measure || 'unit'}</td>
                              <td>{line.has_serial_number ? (line.serial_numbers || []).join(', ') : '-'}</td>
                              <td>{line.asset_value}</td>
                              <td>
                                <button type="button" className="btn-icon btn-delete" onClick={() => removeDeliveryItem(idx)} title="Remove"><i className="fas fa-trash"></i></button>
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

      {serialEntry.open && (
        <div className="modal-overlay asset-serial-overlay" onClick={closeSerialEntry}>
          <div className="modal-card asset-serial-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Enter Serial Numbers</h3>
              <button onClick={closeSerialEntry} className="close-btn">&times;</button>
            </div>
            <div className="modal-body">
              <p className="asset-serial-helper">
                Enter one serial number for each <strong>{serialEntry.line?.article_name || 'asset'}</strong>.
              </p>
              <div className="asset-serial-list">
                {serialEntry.values.map((value, index) => (
                  <div className="form-group" key={`serial-${index}`}>
                    <label>Serial Number {index + 1}</label>
                    <input
                      className="form-control"
                      value={value}
                      onChange={(e) => handleSerialValueChange(index, e.target.value)}
                      placeholder={`Enter serial number ${index + 1}`}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" onClick={closeSerialEntry} className="btn btn-gray">Cancel</button>
              <button type="button" onClick={confirmSerialEntry} className="btn btn-blue">Save Serial Numbers</button>
            </div>
          </div>
        </div>
      )}

      {viewAsset && (
        <div className="modal-overlay" onClick={closeViewModal}>
          <div className="modal-card asset-view-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="asset-view-title-block">
                <h3>{getAssetDisplayName(viewAsset)}</h3>
                <div className="asset-view-title-meta">
                  <span>{viewAsset.property_number || '-'}</span>
                  <span className={`badge ${getStatusMeta(viewAsset.status_id).className}`}>{getStatusMeta(viewAsset.status_id).label}</span>
                  <span className={`asset-condition-pill condition-${String(viewAsset.condition_label || 'new').trim().toLowerCase().replace(/\s+/g, '-')}`}>{viewAsset.condition_label || 'New'}</span>
                </div>
              </div>
              <button onClick={closeViewModal} className="close-btn">&times;</button>
            </div>
            <div className="modal-body">
              <div className="asset-view-layout">
                <aside className="asset-view-photo-panel">
                  {viewAsset.asset_image_url ? (
                    <img className="asset-view-image" src={viewAsset.asset_image_url} alt={`${getAssetDisplayName(viewAsset)} asset`} />
                  ) : (
                    <div className="asset-view-image-placeholder">
                      <i className="fas fa-image"></i>
                      <span>No item picture</span>
                      <small>Add one from Edit Asset</small>
                    </div>
                  )}
                  <div className="asset-view-photo-identity">
                    <div>
                      <span>Description</span>
                      <strong>{viewAsset.description || '-'}</strong>
                    </div>
                    <div>
                      <span>Serial Number</span>
                      <strong>{viewAsset.serial_number || viewAsset.serial_no || '-'}</strong>
                    </div>
                    <div>
                      <span>Classification</span>
                      <strong>{viewAsset.classification_name || getClassificationName(viewAsset.classification_id) || '-'}</strong>
                    </div>
                  </div>
                </aside>

                <div className="asset-view-grid">
                  <div className="asset-view-section-title">Acquisition</div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Fund</span>
                    <strong>{getFundLabel(viewAsset.fund_source)}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Asset Value</span>
                    <strong>{formatAssetValue(viewAsset.asset_value)}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Unit of Measure</span>
                    <strong>{viewAsset.unit_of_measure || 'unit'}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Date Acquired</span>
                    <strong>{viewAsset.date_acquired || '-'}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Supplier</span>
                    <strong>{viewAsset.supplier_name || '-'}</strong>
                  </div>

                  <div className="asset-view-section-title">Assignment</div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Office</span>
                    <strong>{viewAsset.office_name || '-'}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Location</span>
                    <strong>{viewAsset.location_name || '-'}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Department</span>
                    <strong>{viewAsset.department_name || (viewAsset.office_id ? 'Independent Office' : '-')}</strong>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" onClick={closeViewModal} className="btn btn-gray">Close</button>
            </div>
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
                <p><strong>Article:</strong> {getAssetDisplayName(qrAsset)}</p>
                <p><strong>QR String:</strong> {qrValue || '-'}</p>
              </div>
              {!qrLoadError && qrImageUrl ? (
                <div className="qr-preview-wrap">
                  <img src={qrImageUrl} alt={`QR Code for ${qrAsset.property_number || 'asset'}`} className="qr-preview-image" onError={() => setQrLoadError(true)} />
                </div>
              ) : (
                <div className="qr-fallback">Unable to load QR image. Use this code: <strong>{qrValue}</strong></div>
              )}
            </div>
            <div className="modal-footer">
              <a className="btn btn-blue" href={qrImageUrl} target="_blank" rel="noreferrer">Open QR Image</a>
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
