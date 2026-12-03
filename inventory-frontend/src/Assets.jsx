import PageTitleCard from './PageTitleCard';
import { conditionOptions, matchesAssetCondition, assetConditionLabel } from './assetConditions';
import PaginatedTable from './PaginatedTable';
import './AssetDetailsModal.css';
import './Assets.css';
import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const DEFAULT_FUND_OPTIONS = [
  { value: 'GF', label: 'General Fund (GF)' },
  { value: 'STF', label: 'Special Trust Fund (STF)' }
];

const DATA_MANAGEMENT_API_CONFIG = { withCredentials: true };
const QUICK_ADD_TYPES = {
  classification: { label: 'Classification', type: 'classification', nameLabel: 'Classification Name' },
  article: { label: 'Article', type: 'article', nameLabel: 'Article Name' },
  supplier: { label: 'Supplier', type: 'supplier', nameLabel: 'Supplier Name' },
  office: { label: 'Office', type: 'office', nameLabel: 'Office Name' },
  location: { label: 'Location', type: 'location', nameLabel: 'Location Name' },
  unit_of_measure: { label: 'Unit of Measure', type: 'unit_of_measure', nameLabel: 'Unit Name' },
  fund: { label: 'Fund', type: 'fund', nameLabel: 'Fund Code' }
};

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

const normalizeFundCode = (value) => String(value || '').trim().toUpperCase();

const getFundOptionLabel = (fundCode) => {
  const normalized = normalizeFundCode(fundCode);
  const defaultOption = DEFAULT_FUND_OPTIONS.find((row) => row.value === normalized);
  return defaultOption?.label || normalized;
};

const mergeFundOptions = (...fundSources) => {
  const options = [...DEFAULT_FUND_OPTIONS];
  const seen = new Set(options.map((row) => row.value));

  fundSources.flat().forEach((value) => {
    const normalized = normalizeFundCode(value?.fund_code || value?.fund_source || value?.value || value);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    const labelName = String(value?.fund_name || value?.label || '').trim();
    options.push({ value: normalized, label: labelName ? `${labelName} (${normalized})` : normalized });
  });

  return options;
};

const resizeTextarea = (element) => {
  if (!element) return;
  element.style.height = 'auto';
  element.style.height = `${element.scrollHeight}px`;
};

const getDefaultUnitMeasureOption = (unitMeasures = []) =>
  unitMeasures.find((row) => String(row.unit_name || '').trim().toLowerCase() === 'unit') || unitMeasures[0] || null;

const createUnitDetails = (quantity, previousRows = [], defaults = {}) => {
  const count = isWholeNumber(quantity) ? Number(quantity) : 0;
  return Array.from({ length: count }, (_, index) => ({
    serial_number: previousRows[index]?.serial_number || '',
    office_id: previousRows[index]?.office_id ?? defaults.office_id ?? '',
    location_id: previousRows[index]?.location_id ?? defaults.location_id ?? '',
    asset_image_file: previousRows[index]?.asset_image_file || null,
    asset_image_preview: previousRows[index]?.asset_image_preview || ''
  }));
};

const createPairSide = (label, previous = {}) => ({
  component_name: previous.component_name || label,
  description: previous.description || '',
  serial_number: previous.serial_number || '',
  quantity: '1',
  asset_image_file: previous.asset_image_file || null,
  asset_image_preview: previous.asset_image_preview || ''
});

const createPairDetails = (quantity, previousRows = []) => {
  const count = isWholeNumber(quantity) ? Number(quantity) : 0;
  return Array.from({ length: count }, (_, index) => ({
    components: [
      createPairSide('Item A', previousRows[index]?.components?.[0]),
      createPairSide('Item B', previousRows[index]?.components?.[1])
    ]
  }));
};

const createSerialNumbers = (quantity, previousRows = []) => {
  const count = isWholeNumber(quantity) ? Number(quantity) : 0;
  return Array.from({ length: count }, (_, index) => previousRows[index] || '');
};

const createEmptyComponent = () => ({
  component_name: '',
  description: '',
  serial_number: '',
  quantity: '1',
  asset_image_file: null,
  asset_image_preview: ''
});

const pairComponentHasUserContent = (component, componentIndex) => {
  const defaultLabel = componentIndex === 0 ? 'Item A' : 'Item B';
  return (
    String(component.description || '').trim() !== '' ||
    String(component.serial_number || '').trim() !== '' ||
    Boolean(component.asset_image_file) ||
    String(component.component_name || '').trim() !== defaultLabel
  );
};

const getPairComponentsToSubmit = (pair) =>
  (pair.components || []).filter((component, componentIndex) => pairComponentHasUserContent(component, componentIndex));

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
  serial_numbers: [],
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
  location_assignment_type: 'unclassified',
  customize_units: false,
  unit_details: [],
  pair_details: [],
  components: [],
  registration_correction_note: '',
  condition: 'New'
});

const Assets = ({ onOpenPropertyTag, initialAction = '', initialActionKey = 0 }) => {
  const [assets, setAssets] = useState([]);
  const [archivedAssets, setArchivedAssets] = useState([]);
  const [assetViewMode, setAssetViewMode] = useState('registered');
  const [filterText, setFilterText] = useState('');
  const [fundFilter, setFundFilter] = useState('');
  const [classificationFilter, setClassificationFilter] = useState('');
  const [officeFilter, setOfficeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [conditionFilter, setConditionFilter] = useState('');
  const [inspectionFilter, setInspectionFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewAsset, setViewAsset] = useState(null);
  const [qrAsset, setQrAsset] = useState(null);
  const [qrLoadError, setQrLoadError] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [deliveryItems, setDeliveryItems] = useState([]);
  const [deliverySaveConfirm, setDeliverySaveConfirm] = useState(null);
  const [deliverySaving, setDeliverySaving] = useState(false);
  const [quickAdd, setQuickAdd] = useState(null);
  const [quickAddSaving, setQuickAddSaving] = useState(false);
  const [assetImageInputKey, setAssetImageInputKey] = useState(0);
  const [fundOptions, setFundOptions] = useState(DEFAULT_FUND_OPTIONS);
  const [options, setOptions] = useState({ classifications: [], articles: [], unitMeasures: [], fundSources: [], suppliers: [], deliveries: [], offices: [], locations: [] });
  const [formData, setFormData] = useState(createEmptyFormData());
  const API_URL = LARAVEL_API_URLS.assets;

  const fetchData = useCallback(async (useCache = true) => {
    try {
      const requester = useCache ? getCachedApi : axios.get;
      const res = await requester(API_URL, { withCredentials: true });
      let nextOptions = null;
      if (res.data.assets) {
        nextOptions = {
          classifications: res.data.classifications || res.data.categories || [],
          articles: res.data.articles || [],
          unitMeasures: res.data.unit_measures || [],
          fundSources: res.data.fund_sources || [],
          suppliers: res.data.suppliers || [],
          deliveries: res.data.deliveries || [],
          offices: res.data.offices || [],
          locations: res.data.locations || []
        };
        setAssets(res.data.assets.filter((asset) => Number(asset.status_id) !== 7));
        setArchivedAssets(res.data.archived_assets || res.data.assets.filter((asset) => Number(asset.status_id) === 7));
        setFundOptions((prev) => mergeFundOptions(
          prev.map((row) => row.value),
          nextOptions.fundSources,
          (res.data.assets || []).map((asset) => asset.fund_source),
          (res.data.registration_assets || []).map((asset) => asset.fund_source)
        ));
        setOptions(nextOptions);
      }
      return nextOptions;
    } catch (error) {
      console.error('Error fetching assets:', error);
      return null;
    }
  }, [API_URL]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);
  useEffect(() => {
    const refreshAssets = () => { void fetchData(false); };
    window.addEventListener('assets:changed', refreshAssets);
    return () => window.removeEventListener('assets:changed', refreshAssets);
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
  const getApiErrorMessage = (error, fallbackMessage) => {
    const responseData = error?.response?.data;
    return [responseData?.message, responseData?.error].filter(Boolean).join(' ') || fallbackMessage;
  };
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
  const getFundLabel = (fundSource) => fundOptions.find((row) => row.value === normalizeFundCode(fundSource))?.label || getFundOptionLabel(fundSource) || '-';
  const createEmptyQuickAddForm = (type) => ({
    name: '',
    classification_code: '',
    classification_id: type === 'article' ? formData.classification_id || '' : '',
    standard_useful_life: '',
    address: '',
    contact_number: '',
    building: '',
    fund_name: '',
    office_id: type === 'location' ? formData.office_id || '' : ''
  });
  const openQuickAdd = (type) => {
    setQuickAdd({
      type,
      form: createEmptyQuickAddForm(type)
    });
  };
  const updateQuickAddForm = (updates) => {
    setQuickAdd((prev) => prev ? ({ ...prev, form: { ...prev.form, ...updates } }) : prev);
  };
  const applyQuickAddedSelection = (type, savedName, nextOptions) => {
    if (!nextOptions) return;
    const normalizedName = String(savedName || '').trim().toLowerCase();
    if (type === 'classification') {
      const row = nextOptions.classifications.find((item) => String(item.classification_name || item.category_name || '').trim().toLowerCase() === normalizedName);
      if (row) {
        setFormData((prev) => ({ ...prev, classification_id: String(row.classification_id || row.category_id), article_id: '', article_name: '', asset_name: '' }));
      }
      return;
    }
    if (type === 'article') {
      const row = nextOptions.articles.find((item) =>
        String(item.article_name || '').trim().toLowerCase() === normalizedName &&
        (!quickAdd?.form?.classification_id || String(item.classification_id || '') === String(quickAdd.form.classification_id))
      );
      if (row) {
        setFormData((prev) => ({
          ...prev,
          classification_id: String(row.classification_id || quickAdd?.form?.classification_id || prev.classification_id || ''),
          article_id: String(row.article_id),
          article_name: row.article_name || '',
          asset_name: row.article_name || ''
        }));
      }
      return;
    }
    if (type === 'supplier') {
      const row = nextOptions.suppliers.find((item) => String(item.supplier_name || '').trim().toLowerCase() === normalizedName);
      if (row) setFormData((prev) => ({ ...prev, supplier_id: String(row.supplier_id) }));
      return;
    }
    if (type === 'office') {
      const row = nextOptions.offices.find((item) => String(item.office_name || '').trim().toLowerCase() === normalizedName);
      if (row) handleOfficeChange(String(row.office_id));
      return;
    }
    if (type === 'location') {
      const row = nextOptions.locations.find((item) => String(item.location_name || item.room_name || '').trim().toLowerCase() === normalizedName);
      if (row) handleLocationChange(String(row.location_id));
      return;
    }
    if (type === 'unit_of_measure') {
      const row = nextOptions.unitMeasures.find((item) => String(item.unit_name || '').trim().toLowerCase() === normalizedName);
      if (row) handleUnitMeasureChange(String(row.unit_of_measure_id));
      return;
    }
    if (type === 'fund') {
      const fundCode = normalizeFundCode(savedName);
      if (fundCode) {
        setFundOptions((prev) => mergeFundOptions(prev.map((row) => row.value), nextOptions.fundSources, [fundCode]));
        setFormData((prev) => ({ ...prev, fund_source: fundCode }));
      }
    }
  };
  const handleQuickAddSave = async (event) => {
    event.preventDefault();
    if (!quickAdd || quickAddSaving) return;
    const form = quickAdd.form;
    const name = String(form.name || '').trim();
    if (!name) {
      showToast(`${QUICK_ADD_TYPES[quickAdd.type].nameLabel} is required.`, 'error');
      return;
    }
    if (quickAdd.type === 'article' && !form.classification_id) {
      showToast('Classification is required for a new article.', 'error');
      return;
    }
    if (quickAdd.type === 'fund') {
      const fundCode = normalizeFundCode(name);
      if (!/^[A-Z0-9-]{1,10}$/.test(fundCode)) {
        showToast('Fund code can use letters, numbers, and hyphen up to 10 characters.', 'error');
        return;
      }
    }

    setQuickAddSaving(true);
    try {
      await axios.post(LARAVEL_API_URLS.dataManagement, {
        action: 'add',
        type: QUICK_ADD_TYPES[quickAdd.type].type,
        name,
        classification_code: form.classification_code,
        classification_id: form.classification_id,
        category_code: form.classification_code,
        category_id: form.classification_id,
        standard_useful_life_years: form.standard_useful_life,
        standard_useful_life: form.standard_useful_life,
        address: form.address,
        contact_number: form.contact_number,
        building: form.building,
        office_id: form.office_id,
        fund_code: quickAdd.type === 'fund' ? normalizeFundCode(name) : undefined,
        fund_name: form.fund_name
      }, DATA_MANAGEMENT_API_CONFIG);
      invalidateApiCache(LARAVEL_API_URLS.dataManagement);
      invalidateApiCache(API_URL);
      const nextOptions = await fetchData(false);
      applyQuickAddedSelection(quickAdd.type, name, nextOptions);
      showToast(`${QUICK_ADD_TYPES[quickAdd.type].label} added`, 'success');
      setQuickAdd(null);
    } catch (error) {
      showToast(getApiErrorMessage(error, `Unable to add ${QUICK_ADD_TYPES[quickAdd.type].label.toLowerCase()}.`), 'error');
    } finally {
      setQuickAddSaving(false);
    }
  };
  const getStatusMeta = (statusId, conditionId) => {
    if (String(statusId) === '2') return { label: 'Issued', className: 'badge-issued' };
    if (String(statusId) === '4') return { label: Number(conditionId) === 5 ? 'Pending Disposal Review' : 'Maintenance / Repair Assessment', className: 'badge-maintenance' };
    if (String(statusId) === '5') return { label: 'For Disposal', className: 'badge-maintenance' };
    if (String(statusId) === '7') return { label: 'Disposed / Archived', className: 'badge-issued' };
    return { label: 'In Stock', className: 'badge-stock' };
  };
  const getRegistrationStatusMeta = (status) => {
    const normalized = String(status || '').trim().toLowerCase();
    if (normalized === 'returned for correction') {
      return { label: 'Returned for Correction', className: 'returned-for-correction' };
    }
    if (normalized === 'ready for tagging') {
      return { label: 'Ready for Tagging', className: 'ready-for-tagging' };
    }
    if (normalized === 'registered') {
      return { label: 'Registered', className: 'completed' };
    }
    return { label: 'Pending Inspection', className: 'assigned' };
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
  const hasValidQuantity = isWholeNumber(formData.quantity) && Number(formData.quantity) > 0;
  const hasSelectedUnitMeasure = Boolean(formData.unit_of_measure_id);
  const selectedUnitMeasureName = String(formData.unit_of_measure || getUnitMeasureName(formData.unit_of_measure_id, '')).trim().toLowerCase();
  const isSetUnitMeasure = selectedUnitMeasureName === 'set';
  const isPairUnitMeasure = selectedUnitMeasureName === 'pair';
  const canConfigureLineDetails = hasValidQuantity && hasSelectedUnitMeasure;

  const displayedAssets = assetViewMode === 'archive' ? archivedAssets : assets;

  const filteredAssets = displayedAssets.filter((item) => {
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
    const matchesStatus = statusFilter ? String(item.status_id || '') === String(statusFilter) : true;
    const hasActiveInspection = Boolean(item.active_inspection_status);
    const hasInspectionHistory = Boolean(item.latest_inspection_date);
    const matchesInspection = inspectionFilter === 'active'
      ? hasActiveInspection
      : (inspectionFilter === 'history' ? hasInspectionHistory : true);
    return matchesSearch && matchesFund && matchesClassification && matchesOffice && matchesStatus && matchesInspection && matchesAssetCondition(item, conditionFilter);
  });

  const resetCurrentItemFields = () => {
    setAssetImageInputKey((prev) => prev + 1);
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
      serial_numbers: [],
      asset_value: '',
      unit_of_measure_id: defaultUnitMeasure?.unit_of_measure_id ? String(defaultUnitMeasure.unit_of_measure_id) : '',
      unit_of_measure: defaultUnitMeasure?.unit_name || 'unit',
      asset_image: '',
      asset_image_url: '',
      asset_image_file: null,
      asset_image_preview: '',
      customize_units: false,
      unit_details: [],
      pair_details: [],
      components: []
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
    const nextUnitMeasureName = String(nextUnitMeasure?.unit_name || '').trim().toLowerCase();

    setFormData((prev) => ({
      ...prev,
      unit_of_measure_id: nextUnitMeasureId,
      unit_of_measure: nextUnitMeasure?.unit_name || '',
      has_serial_number: nextUnitMeasureId ? prev.has_serial_number : false,
      serial_numbers: nextUnitMeasureId && prev.has_serial_number ? createSerialNumbers(prev.quantity, prev.serial_numbers) : [],
      customize_units: false,
      unit_details: [],
      pair_details: nextUnitMeasureName === 'pair' ? createPairDetails(prev.quantity, prev.pair_details) : [],
      components: nextUnitMeasureName === 'set' ? prev.components : []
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
        location_assignment_type: item.location_assignment_type || 'unclassified',
        asset_image: item.asset_image || '',
        asset_image_url: item.asset_image_url || '',
        asset_image_file: null,
        asset_image_preview: '',
        asset_value: item.asset_value ?? '',
        unit_of_measure_id: resolvedUnitMeasure?.unit_of_measure_id ? String(resolvedUnitMeasure.unit_of_measure_id) : '',
        unit_of_measure: resolvedUnitMeasure?.unit_name || item.unit_of_measure || 'unit',
        has_serial_number: Boolean(item.serial_number || item.serial_no),
        serial_numbers: item.serial_number || item.serial_no ? [item.serial_number || item.serial_no] : [],
        date_acquired: item.date_acquired || ''
      });
      setDeliveryItems([]);
    } else {
      setFormData(createEmptyFormData(defaultUnitMeasure));
      setDeliveryItems([]);
    }
    setModalOpen(true);
  };

  useEffect(() => {
    if (!initialActionKey) return;

    if (initialAction === 'pending-inspection') {
      setAssetViewMode('registered');
      setConditionFilter(''); setFilterText(''); setFundFilter(''); setClassificationFilter(''); setOfficeFilter(''); setStatusFilter(''); setInspectionFilter('');
    }
    if (initialAction === 'condition:poor' || initialAction === 'condition:poor_or_unserviceable') {
      setAssetViewMode('registered');
      setConditionFilter(initialAction.split(':')[1]);
      setFilterText(''); setFundFilter(''); setClassificationFilter(''); setOfficeFilter(''); setStatusFilter(''); setInspectionFilter('');
    }
    if (initialAction === 'add') {
      openForm();
    }
  }, [initialAction, initialActionKey]);

  const removeDeliveryItem = (index) => setDeliveryItems((prev) => prev.filter((_, i) => i !== index));

  const handleQuantityChange = (value) => {
    if (value === '' || /^\d+$/.test(value)) {
      const nextQuantity = Number(value || 0);
      setFormData((prev) => ({
        ...prev,
        quantity: value,
        has_serial_number: nextQuantity > 0 ? prev.has_serial_number : false,
        serial_numbers: prev.has_serial_number && nextQuantity > 0 ? createSerialNumbers(value, prev.serial_numbers) : [],
        customize_units: false,
        unit_details: [],
        pair_details: String(prev.unit_of_measure || '').trim().toLowerCase() === 'pair'
          ? createPairDetails(value, prev.pair_details)
          : []
      }));
    }
  };

  const updatePairComponent = (pairIndex, componentIndex, updates) => {
    setFormData((prev) => {
      const pairDetails = createPairDetails(prev.quantity, prev.pair_details);
      const components = [...pairDetails[pairIndex].components];
      components[componentIndex] = { ...components[componentIndex], ...updates };
      pairDetails[pairIndex] = { ...pairDetails[pairIndex], components };
      return { ...prev, pair_details: pairDetails };
    });
  };

  const handlePairComponentImageChange = (pairIndex, componentIndex, file) => {
    if (!file) {
      updatePairComponent(pairIndex, componentIndex, { asset_image_file: null, asset_image_preview: '' });
      return;
    }

    updatePairComponent(pairIndex, componentIndex, {
      asset_image_file: file,
      asset_image_preview: URL.createObjectURL(file)
    });
  };

  const updateComponent = (index, updates) => {
    setFormData((prev) => {
      const components = [...prev.components];
      components[index] = { ...components[index], ...updates };
      return { ...prev, components };
    });
  };

  const addComponent = () => {
    setFormData((prev) => ({ ...prev, components: [...prev.components, createEmptyComponent()] }));
  };

  const removeComponent = (index) => {
    setFormData((prev) => ({ ...prev, components: prev.components.filter((_, idx) => idx !== index) }));
  };

  const handleComponentImageChange = (index, file) => {
    if (!file) {
      updateComponent(index, { asset_image_file: null, asset_image_preview: '' });
      return;
    }

    updateComponent(index, {
      asset_image_file: file,
      asset_image_preview: URL.createObjectURL(file)
    });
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
    serial_numbers: formData.has_serial_number ? createSerialNumbers(formData.quantity, formData.serial_numbers).map((serial) => String(serial || '').trim()) : [],
    customize_units: Boolean(formData.customize_units),
    unit_details: formData.customize_units ? createUnitDetails(formData.quantity, formData.unit_details, { office_id: formData.office_id, location_id: formData.location_id }) : [],
    pair_details: isPairUnitMeasure ? createPairDetails(formData.quantity, formData.pair_details) : [],
    components: (formData.components || []).filter((component) => String(component.component_name || component.description || component.serial_number || '').trim() !== '')
  });

  const appendDeliveryItem = (line) => {
    setDeliveryItems((prev) => [...prev, line]);
    resetCurrentItemFields();
  };

  const editDeliveryItem = (index) => {
    const line = deliveryItems[index];
    if (!line) return;

    setFormData((prev) => ({
      ...prev,
      article_id: line.article_id || '',
      article_name: line.article_name || '',
      asset_name: line.article_name || '',
      description: line.description || '',
      classification_id: line.classification_id || '',
      fund_source: line.fund_source || '',
      quantity: line.quantity || '',
      asset_value: line.asset_value || '',
      unit_of_measure_id: line.unit_of_measure_id || '',
      unit_of_measure: line.unit_of_measure || getUnitMeasureName(line.unit_of_measure_id),
      asset_image_file: line.asset_image_file || null,
      asset_image_preview: line.asset_image_preview || '',
      has_serial_number: Boolean(line.has_serial_number),
      serial_numbers: line.has_serial_number ? createSerialNumbers(line.quantity, line.serial_numbers) : [],
      customize_units: Boolean(line.customize_units),
      unit_details: line.customize_units ? createUnitDetails(line.quantity, line.unit_details, { office_id: prev.office_id, location_id: prev.location_id }) : [],
      pair_details: line.pair_details || [],
      components: line.components || []
    }));
    setAssetImageInputKey((prev) => prev + 1);
    removeDeliveryItem(index);
  };

  const handleInlineSerialValueChange = (index, value) => {
    setFormData((prev) => {
      const serialNumbers = createSerialNumbers(prev.quantity, prev.serial_numbers);
      serialNumbers[index] = value;
      return { ...prev, serial_numbers: serialNumbers };
    });
  };

  const handleAddItem = () => {
    if (!isWholeNumber(formData.quantity) || Number(formData.quantity) <= 0) {
      showToast('Quantity must be a whole number.', 'error');
      return;
    }
    if (
      !formData.classification_id ||
      !formData.article_id ||
      !formData.fund_source ||
      !formData.quantity ||
      !formData.asset_value ||
      !formData.unit_of_measure_id ||
      !String(formData.description || '').trim() ||
      !formData.date_acquired
    ) {
      showToast('Complete all required item fields before adding the item.', 'error');
      return;
    }
    if (formData.has_serial_number) {
      const serialValues = createSerialNumbers(formData.quantity, formData.serial_numbers).map((serial) => String(serial || '').trim());
      if (serialValues.some((serial) => serial === '')) {
        showToast('All serial numbers are required.', 'error');
        return;
      }
      const normalizedSerialValues = serialValues.map((serial) => serial.toLowerCase());
      if (new Set(normalizedSerialValues).size !== serialValues.length) {
        showToast('Serial numbers must be unique.', 'error');
        return;
      }
      const queuedSerialNumbers = new Set(getQueuedSerialNumbers());
      if (normalizedSerialValues.some((serial) => queuedSerialNumbers.has(serial))) {
        showToast('One of the serial numbers is already queued in this delivery.', 'error');
        return;
      }
    }
    const invalidComponent = (formData.components || []).find((component) => {
      const hasContent = String(component.component_name || component.description || component.serial_number || '').trim() !== '';
      return hasContent && (!component.component_name || !isWholeNumber(component.quantity) || Number(component.quantity) <= 0);
    });
    if (invalidComponent) {
      showToast('Each component needs a name and whole-number quantity.', 'error');
      return;
    }
    if (isPairUnitMeasure) {
      const invalidPairComponent = createPairDetails(formData.quantity, formData.pair_details)
        .flatMap((pair) => pair.components)
        .find((component, componentIndex) => {
          const hasContent = pairComponentHasUserContent(component, componentIndex % 2);
          return hasContent && !String(component.component_name || '').trim();
        });
      if (invalidPairComponent) {
        showToast('Each pair item needs a label.', 'error');
        return;
      }
    }
    const nextLine = buildDeliveryLineFromForm();
    appendDeliveryItem(nextLine);
  };

  const saveConfirmedDeliveryItems = async () => {
    if (!deliverySaveConfirm) return;
    const itemsToSubmit = deliverySaveConfirm.itemsToSubmit || [];
    setDeliverySaving(true);

    try {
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
          location_assignment_type: formData.location_assignment_type,
          supplier_id: formData.supplier_id,
          po_number: formData.po_number,
          invoice_number: formData.invoice_number
        };
        if (line.customize_units || String(line.unit_of_measure || '').trim().toLowerCase() === 'pair') {
          const quantity = Number(line.quantity || 0);
          payloadValues.unit_details = JSON.stringify(Array.from({ length: quantity }, (_, unitIndex) => {
            const unit = line.unit_details?.[unitIndex] || {};
            const pair = line.pair_details?.[unitIndex] || {};
            return {
              serial_number: unit.serial_number || '',
              office_id: unit.office_id || '',
              location_id: unit.location_id || '',
              components: String(line.unit_of_measure || '').trim().toLowerCase() === 'pair'
                ? getPairComponentsToSubmit(pair).map((component) => ({
                  component_name: component.component_name || '',
                  description: component.description || '',
                  serial_number: component.serial_number || '',
                  quantity: '1'
                }))
                : []
            };
          }));
        }
        if ((line.components || []).length > 0) {
          payloadValues.components = JSON.stringify(line.components.map((component) => ({
            component_name: component.component_name || '',
            description: component.description || '',
            serial_number: line.has_serial_number ? component.serial_number || '' : '',
            quantity: component.quantity || '1'
          })));
        }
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
        if ((line.components || []).length > 0) {
          (line.components || []).forEach((component, componentIndex) => {
            if (component.asset_image_file) {
              payload.append(`component_image_${componentIndex}`, component.asset_image_file);
            }
          });
        }
        if (line.customize_units || String(line.unit_of_measure || '').trim().toLowerCase() === 'pair') {
          (line.unit_details || []).forEach((unit, unitIndex) => {
            if (unit.asset_image_file) {
              payload.append(`unit_asset_image_${unitIndex}`, unit.asset_image_file);
            }
          });
          (line.pair_details || []).forEach((pair, pairIndex) => {
            getPairComponentsToSubmit(pair).forEach((component, componentIndex) => {
              if (component.asset_image_file) {
                payload.append(`unit_component_image_${pairIndex}_${componentIndex}`, component.asset_image_file);
              }
            });
          });
        }
        const res = await axios.post(API_URL, payload, { headers: { 'Content-Type': 'multipart/form-data' } });
        if (!deliveryId && res?.data?.delivery_id) deliveryId = Number(res.data.delivery_id);
        totalCreated += Number(res?.data?.created_count || 0);
      }
      showToast(`${totalCreated} accepted assets registered`, 'success');
      setDeliverySaveConfirm(null);
      setModalOpen(false);
      setFormData(createEmptyFormData(defaultUnitMeasure));
      setDeliveryItems([]);
      invalidateApiCache(API_URL);
      fetchData(false);
    } catch (error) {
      showToast(error?.response?.data?.message || 'Error saving asset', 'error');
    } finally {
      setDeliverySaving(false);
    }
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
        const res = await axios.post(API_URL, payload, { headers: { 'Content-Type': 'multipart/form-data' } });
        showToast(res?.data?.message || 'Asset updated', 'success');
      } else {
        let itemsToSubmit = [...deliveryItems];
        const hasCurrentLine =
          (formData.article_id || '').trim() !== '' ||
          (formData.description || '').trim() !== '' ||
          (formData.classification_id || '').trim() !== '' ||
          (formData.quantity || '').trim() !== '' ||
          (formData.asset_value || '').trim() !== '';
        if (hasCurrentLine) {
          if (
            !formData.classification_id ||
            !formData.article_id ||
            !formData.fund_source ||
            !formData.quantity ||
            !formData.asset_value ||
            !formData.unit_of_measure_id ||
            !String(formData.description || '').trim() ||
            !formData.date_acquired
          ) {
            showToast('Complete the current article fields or clear them first.', 'error');
            return;
          }
          if (!isWholeNumber(formData.quantity) || Number(formData.quantity) <= 0) {
            showToast('Quantity must be a whole number.', 'error');
            return;
          }
          const hasComponentRows = (formData.components || []).some((component) => String(component.component_name || component.description || component.serial_number || '').trim() !== '');
          const hasPairRows = (formData.pair_details || []).some((pair) => (pair.components || []).some((component, componentIndex) => pairComponentHasUserContent(component, componentIndex)));
          if (formData.has_serial_number || formData.customize_units || hasComponentRows || hasPairRows) {
            showToast('Click Add Item after completing the detailed rows for this line.', 'error');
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
        const itemCount = itemsToSubmit.reduce((total, line) => total + Number(line.quantity || 0), 0);
        setDeliverySaveConfirm({
          itemsToSubmit,
          itemCount,
          lineCount: itemsToSubmit.length,
          poNumber: formData.po_number,
          invoiceNumber: formData.invoice_number
        });
        return;
      }
      setModalOpen(false);
      setFormData(createEmptyFormData(defaultUnitMeasure));
      setDeliveryItems([]);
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
  const quickAddLabel = (label, type, required = false) => (
    <div className="asset-label-with-action">
      <span>{label}{required && <span className="text-red"> *</span>}</span>
      <button type="button" className="asset-quick-add-btn" onClick={() => openQuickAdd(type)} title={`Add new ${QUICK_ADD_TYPES[type].label}`}>
        <i className="fas fa-plus"></i>
      </button>
    </div>
  );

  return (
    <div className="app-container assets-page">
      <PageTitleCard className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-home"></i> Manage Assets</h2>
          <p className="report-subtitle">Register, classify, and maintain asset records and inventory details.</p>
        </div>
      </PageTitleCard>

      <div className="assets-view-actions">
      <div className="asset-view-tabs" role="tablist" aria-label="Asset registration views">
        <button type="button" className={assetViewMode === 'registered' ? 'active' : ''} onClick={() => { setAssetViewMode('registered'); setStatusFilter(''); setInspectionFilter(''); }}>
          <i className="fas fa-boxes"></i>
          <span>Assets</span>
          <strong>{assets.length}</strong>
        </button>
        <button type="button" className={assetViewMode === 'archive' ? 'active' : ''} onClick={() => { setAssetViewMode('archive'); setStatusFilter(''); setInspectionFilter(''); }}>
          <i className="fas fa-archive" aria-hidden="true"></i><span>Archive</span><strong>{archivedAssets.length}</strong>
        </button>
      </div>
        <button type="button" onClick={() => openForm()} className="btn btn-green assets-add-button"><i className="fas fa-plus" aria-hidden="true"></i> Add Assets</button>
      </div>

      {assetViewMode === 'archive' && <p className="report-subtitle" role="status">Disposed assets are kept here for reference. Records are read-only; inspection and disposal history remain available in Asset Disposal.</p>}
      <div className="filter-bar">
        <button className="btn-reset" onClick={() => { setFilterText(''); setFundFilter(''); setClassificationFilter(''); setOfficeFilter(''); setStatusFilter(''); setInspectionFilter(''); setConditionFilter(''); }}>
          <i className="fas fa-sync-alt"></i> Reset Filters
        </button>
        <div className="filter-inputs">
          <div className="search-wrapper">
            <i className="fas fa-search"></i>
            <input type="text" aria-label="Search assets" placeholder="Search article, prop #..." value={filterText} onChange={(e) => setFilterText(e.target.value)} />
          </div>
          <select aria-label="Fund" value={fundFilter} onChange={(e) => setFundFilter(e.target.value)}>
            <option value="">All Funds</option>
            {fundOptions.map((row) => (
              <option key={row.value} value={row.value}>
                {row.label}
              </option>
            ))}
          </select>
          <select aria-label="Classification" value={classificationFilter} onChange={(e) => setClassificationFilter(e.target.value)}>
            <option value="">All Classifications</option>
            {options.classifications.map((row) => (
              <option key={row.classification_id || row.category_id} value={row.classification_id || row.category_id}>
                {row.classification_name || row.category_name}
              </option>
            ))}
          </select>
          <select aria-label="Office" value={officeFilter} onChange={(e) => setOfficeFilter(e.target.value)}>
            <option value="">All Offices</option>
            {options.offices.map((row) => (
              <option key={row.office_id} value={row.office_id}>
                {row.office_name}
              </option>
            ))}
          </select>
          <select aria-label="Asset status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Asset Status</option>
            <option value="1">In Stock</option>
            <option value="2">Issued</option>
            <option value="4">Maintenance / Pending Disposal Review</option>
          </select>
          <select aria-label="Asset condition" value={conditionFilter} onChange={event => setConditionFilter(event.target.value)}>
            <option value="">All Conditions</option>
            {conditionOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Inspection state" value={inspectionFilter} onChange={(e) => setInspectionFilter(e.target.value)}>
            <option value="">All Inspection State</option>
            <option value="active">Active Inspection</option>
            <option value="history">Has Inspection History</option>
          </select>
        </div>
      </div>

      {conditionFilter && <p className="report-subtitle" role="status">
        Showing {conditionOptions.find(([value]) => value === conditionFilter)?.[1].toLowerCase()}-condition assets: <strong>{filteredAssets.length}</strong> matching.
        {conditionFilter === 'poor_or_unserviceable' && ' This combined view matches the dashboard total.'}
        {' '}<button className="btn-reset-light" onClick={() => setConditionFilter('')}>Clear condition filter</button>
      </p>}
      <div className="table-wrapper assets-list" role="region" aria-label="Assets table" tabIndex={0}>
        <PaginatedTable className="custom-table">
          <thead>
            <tr><th>Property Number</th><th>Article</th><th>Description</th><th>UoM</th><th>Classification</th><th>Fund</th><th>Office</th><th>Location</th><th>Status</th><th>Condition</th><th>Inspection</th><th>Action</th></tr>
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
                  {['registered', 'archive'].includes(assetViewMode) ? (
                    <span className={`badge ${getStatusMeta(item.status_id, item.condition_rate_id).className}`}>{getStatusMeta(item.status_id, item.condition_rate_id).label}</span>
                  ) : (
                    <span className={`inspection-status asset-registration-chip ${getRegistrationStatusMeta(item.registration_status).className}`}>
                      {getRegistrationStatusMeta(item.registration_status).label}
                    </span>
                  )}
                </td>
                <td>
                  <span className={`asset-condition-pill condition-${String(assetConditionLabel(item)).toLowerCase().replace(/\s+/g, '-')}`}>{assetConditionLabel(item)}</span>
                  {Number(item.status_id) === 7 && <small style={{ display: 'block', marginTop: 5 }}>Archived</small>}
                </td>
                <td>
                  {item.active_inspection_status ? (
                    <span className={`inspection-status asset-inspection-chip ${String(item.active_inspection_status || '').toLowerCase().replace(/\s+/g, '-')}`}>{item.active_inspection_status}</span>
                  ) : assetViewMode === 'returned' ? (
                    <span className="asset-inspection-muted">{item.registration_remarks || item.latest_inspection_findings || 'Needs correction'}</span>
                  ) : (
                    <span className="asset-inspection-muted">{item.latest_inspection_date ? `Last: ${item.latest_inspection_date}` : '-'}</span>
                  )}
                </td>
                <td>
                  <div className="action-buttons">
                    <button onClick={() => openViewModal(item)} className="btn-icon btn-view" title="View"><i className="fas fa-eye"></i></button>
                    {assetViewMode === 'registered' && (
                      <>
                        <button onClick={() => openQrModal(item)} className="btn-icon btn-qr" title="View QR Code"><i className="fas fa-qrcode"></i></button>
                        <button onClick={() => openForm(item)} className="btn-icon btn-edit" title="Edit"><i className="fas fa-edit"></i></button>
                      </>
                    )}
                    {assetViewMode === 'pending' && String(item.registration_status || '').toLowerCase() === 'ready for tagging' && (
                      <button onClick={() => onOpenPropertyTag?.(item.asset_id)} className="btn-icon btn-print-tag" title="Open Property Tag"><i className="fas fa-tag"></i></button>
                    )}
                    {assetViewMode === 'returned' && (
                      <button onClick={() => openForm(item)} className="btn-icon btn-edit" title="Correct and Resubmit"><i className="fas fa-edit"></i></button>
                    )}
                  </div>
                </td>
              </tr>
            )) : (
              <tr><td colSpan="12" className="text-center">No assets found.</td></tr>
            )}
          </tbody>
        </PaginatedTable>
      </div>

      {modalOpen && (
        <div className="modal-overlay">
          <div className="modal-card modal-lg asset-batch-modal">
            <div className="modal-header">
              <h3>{formData.asset_id ? 'Edit Asset' : 'Register Accepted Assets'}</h3>
              <button onClick={() => setModalOpen(false)} className="close-btn">&times;</button>
            </div>

            <form onSubmit={handleSubmit} className="modal-body">
              {formData.asset_id ? (
                <div className="asset-form-grid">
                  {String(formData.registration_status || '') === 'Returned for Correction' && (
                    <div className="inspection-clarification-note asset-correction-note">
                      <i className="fas fa-comment-dots"></i>
                      <div>
                        <strong>Inspector Remarks</strong>
                        <span>{formData.registration_remarks || formData.latest_inspection_findings || 'Please correct this asset record and resubmit.'}</span>
                      </div>
                    </div>
                  )}
                  <div className="form-section">
                    <h4>Identification</h4>
                    <div className="form-group">
                      <label>Property Number <span className="text-red">*</span></label>
                      <input className="form-control" value={formData.property_number} onChange={(e) => setFormData((prev) => ({ ...prev, property_number: e.target.value }))} required />
                    </div>
                    <div className="form-group">
                      {quickAddLabel('Classification', 'classification', true)}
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
                      {quickAddLabel('Article', 'article', true)}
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
                      {quickAddLabel('Office', 'office')}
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
                      <label>Location use</label>
                      <select className="form-control" aria-label="Location use" value={formData.location_assignment_type || 'unclassified'} onChange={e => setFormData(prev => ({ ...prev, location_assignment_type: e.target.value }))}>
                        <option value="unclassified">Not specified</option>
                        <option value="fixed">Single location</option>
                        <option value="mobile">Multiple locations</option>
                      </select>
                      <small>Choose how the asset is normally used. Office and accountable person identify responsibility.</small>
                    </div>
                    <div className="form-group asset-batch-location-field">
                      {quickAddLabel(formData.location_assignment_type === 'mobile' ? 'Home / storage location (optional)' : 'Assigned location', 'location')}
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
                      {quickAddLabel('Fund', 'fund', true)}
                      <select className="form-control" value={formData.fund_source || ''} onChange={(e) => setFormData((prev) => ({ ...prev, fund_source: e.target.value }))} required>
                        <option value="">-- Select Fund --</option>
                        {fundOptions.map((row) => <option key={row.value} value={row.value}>{row.label}</option>)}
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
                      <input type="date" className="form-control" value={formData.date_acquired} onChange={(e) => setFormData((prev) => ({ ...prev, date_acquired: e.target.value }))} />
                    </div>
                    <div className="form-group">
                      <label>Asset Value (PHP)</label>
                      <input type="number" className="form-control" value={formData.asset_value} onChange={(e) => setFormData((prev) => ({ ...prev, asset_value: e.target.value }))} />
                    </div>
                    <div className="form-group">
                      {quickAddLabel('Unit of Measure', 'unit_of_measure', true)}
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
                        key={`asset-image-${assetImageInputKey}`}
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
                  {String(formData.registration_status || '') === 'Returned for Correction' && (
                    <div className="form-section asset-form-wide">
                      <h4>Correction Note</h4>
                      <div className="form-group">
                        <label>What was corrected? <span className="text-red">*</span></label>
                        <textarea
                          className="form-control asset-description-textarea"
                          rows="3"
                          value={formData.registration_correction_note || ''}
                          onChange={(e) => setFormData((prev) => ({ ...prev, registration_correction_note: e.target.value }))}
                          placeholder="Example: Corrected serial number and updated office/location."
                          required
                        ></textarea>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="asset-batch-delivery-card">
                    <div className="asset-batch-delivery-head">
                      <div>
                        <h4>Delivery Details</h4>
                        <p>Record references from existing documents for assets already accepted outside this system.</p>
                      </div>
                    </div>

                    <div className={`asset-batch-delivery-grid ${formData.delivery_id ? 'has-existing-delivery' : ''}`}>
                      <div className="form-group">
                        <label>Delivery reference group</label>
                        <select className="form-control" value={formData.delivery_id || ''} onChange={(e) => handleDeliveryChange(e.target.value)}>
                          <option value="">-- New reference group --</option>
                          {(options.deliveries || []).map((row) => (
                            <option key={row.delivery_id} value={row.delivery_id}>
                              {(row.delivery_code || `DEL-${row.delivery_id}`)}{row.po_number ? ` | PO: ${row.po_number}` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                      {!formData.delivery_id && (
                        <div className="form-group">
                          {quickAddLabel('Supplier', 'supplier', true)}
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

                  <div className="asset-batch-workspace">
                    <div className="asset-batch-entry-card">
                      <div className="asset-batch-entry-head">
                        <div>
                          <h4>Batch Item Details</h4>
                          <p>Select the article, fund, and value for the next item in this delivery.</p>
                        </div>
                      </div>

                    <div className="asset-batch-line-grid">
                    <div className="form-group">
                      {quickAddLabel('Classification', 'classification', true)}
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
                      {quickAddLabel('Article', 'article', true)}
                      <select className="form-control" value={formData.article_id || ''} onChange={(e) => updateArticleSelection(e.target.value, formData.classification_id)}>
                        <option value="">{formData.classification_id ? '-- Select Article --' : '-- Select Article --'}</option>
                        {currentArticleOptions.map((row) => <option key={row.article_id} value={row.article_id}>{formData.classification_id ? row.article_name : `${row.article_name} - ${row.classification_name || 'Unclassified'}`}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      {quickAddLabel('Fund', 'fund', true)}
                      <select className="form-control" value={formData.fund_source || ''} onChange={(e) => setFormData((prev) => ({ ...prev, fund_source: e.target.value }))}>
                        <option value="">-- Select Fund --</option>
                        {fundOptions.map((row) => <option key={row.value} value={row.value}>{row.label}</option>)}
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
                      {quickAddLabel('Unit of Measure', 'unit_of_measure', true)}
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

                  {canConfigureLineDetails && (
                    <div className="asset-serial-toggle">
                      <label className="asset-serial-checkbox">
                        <input
                          type="checkbox"
                          checked={Boolean(formData.has_serial_number)}
                          onChange={(e) => setFormData((prev) => ({
                            ...prev,
                            has_serial_number: e.target.checked,
                            serial_numbers: e.target.checked ? createSerialNumbers(prev.quantity, prev.serial_numbers) : [],
                            components: e.target.checked
                              ? prev.components
                              : prev.components.map((component) => ({ ...component, serial_number: '' }))
                          }))}
                        />
                        <span>This asset has serial number</span>
                      </label>
                      <p>When checked, serial numbers are captured per quantity before the line is queued.</p>
                    </div>
                  )}

                  {canConfigureLineDetails && formData.has_serial_number && formData.serial_numbers.length > 0 && (
                    <div className="asset-detail-panel">
                      <div className="asset-detail-panel-header">
                        <strong>Serial Numbers</strong>
                        <span>{formData.serial_numbers.length} required</span>
                      </div>
                      <div className="asset-inline-serial-grid">
                        {formData.serial_numbers.map((value, index) => (
                          <div className="form-group" key={`inline-serial-${index}`}>
                            <label>Serial Number {index + 1}</label>
                            <input
                              className="form-control"
                              value={value}
                              onChange={(e) => handleInlineSerialValueChange(index, e.target.value)}
                              placeholder={`Enter serial number ${index + 1}`}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {canConfigureLineDetails && isPairUnitMeasure && (
                    <div className="asset-detail-panel">
                      <div className="asset-detail-panel-header">
                        <strong>Pair Details</strong>
                        <span>{formData.pair_details.length} pair{formData.pair_details.length === 1 ? '' : 's'}</span>
                      </div>
                      <div className="asset-pair-grid">
                        {formData.pair_details.map((pair, pairIndex) => (
                          <div className="asset-pair-row" key={`pair-${pairIndex}`}>
                            <span className="asset-unit-index">Pair {pairIndex + 1}</span>
                            {(pair.components || []).map((component, componentIndex) => (
                              <div className="asset-pair-side" key={`pair-${pairIndex}-side-${componentIndex}`}>
                                <input
                                  className="form-control"
                                  value={component.component_name}
                                  onChange={(e) => updatePairComponent(pairIndex, componentIndex, { component_name: e.target.value })}
                                />
                                <input
                                  className="form-control"
                                  placeholder="Serial number"
                                  value={component.serial_number}
                                  onChange={(e) => updatePairComponent(pairIndex, componentIndex, { serial_number: e.target.value })}
                                />
                                <input
                                  className="form-control"
                                  placeholder="Description"
                                  value={component.description}
                                  onChange={(e) => updatePairComponent(pairIndex, componentIndex, { description: e.target.value })}
                                />
                                <label className="asset-unit-file">
                                  <input type="file" accept="image/*" onChange={(e) => handlePairComponentImageChange(pairIndex, componentIndex, e.target.files?.[0])} />
                                  <span>{component.asset_image_preview ? 'Change picture' : 'Upload picture'}</span>
                                </label>
                                {component.asset_image_preview ? (
                                  <img className="asset-table-thumb" src={component.asset_image_preview} alt={`Pair ${pairIndex + 1} ${component.component_name}`} />
                                ) : (
                                  <span className="asset-unit-picture-note">No picture</span>
                                )}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {canConfigureLineDetails && isSetUnitMeasure && (
                    <div className="asset-detail-panel">
                      <div className="asset-detail-panel-header">
                        <strong>Set Components</strong>
                        <button type="button" className="btn btn-blue btn-small" onClick={addComponent}>Add Component</button>
                      </div>
                      {formData.components.length > 0 && (
                        <div className="asset-component-grid">
                          {formData.components.map((component, index) => (
                            <div className="asset-component-row" key={`component-${index}`}>
                              <input className="form-control" placeholder="Component name" value={component.component_name} onChange={(e) => updateComponent(index, { component_name: e.target.value })} />
                              {formData.has_serial_number && (
                                <input className="form-control" placeholder="Serial number" value={component.serial_number} onChange={(e) => updateComponent(index, { serial_number: e.target.value })} />
                              )}
                              <input className="form-control" placeholder="Description" value={component.description} onChange={(e) => updateComponent(index, { description: e.target.value })} />
                              <input className="form-control asset-component-qty" inputMode="numeric" pattern="[0-9]*" value={component.quantity} onChange={(e) => /^\d*$/.test(e.target.value) && updateComponent(index, { quantity: e.target.value })} />
                              <label className="asset-unit-file">
                                <input type="file" accept="image/*" onChange={(e) => handleComponentImageChange(index, e.target.files?.[0])} />
                                <span>{component.asset_image_preview ? 'Change picture' : 'Upload picture'}</span>
                              </label>
                              {component.asset_image_preview ? (
                                <img className="asset-table-thumb" src={component.asset_image_preview} alt={`${component.component_name || 'Component'} preview`} />
                              ) : (
                                <span className="asset-unit-picture-note">No picture</span>
                              )}
                              <button type="button" className="btn-icon btn-delete" onClick={() => removeComponent(index)} title="Remove component"><i className="fas fa-trash"></i></button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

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
                      ></textarea>
                    </div>
                    <div className="form-group">
                      {quickAddLabel('Office', 'office')}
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
                      <label>Location use</label>
                      <select className="form-control" aria-label="Location use" value={formData.location_assignment_type || 'unclassified'} onChange={e => setFormData(prev => ({ ...prev, location_assignment_type: e.target.value }))}>
                        <option value="unclassified">Not specified</option>
                        <option value="fixed">Single location</option>
                        <option value="mobile">Multiple locations</option>
                      </select>
                      <small>Choose how the asset is normally used. Office and accountable person identify responsibility.</small>
                    </div>
                    <div className="form-group">
                      {quickAddLabel(formData.location_assignment_type === 'mobile' ? 'Home / storage location (optional)' : 'Assigned location', 'location')}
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
                      <input type="date" className="form-control" value={formData.date_acquired} onChange={(e) => setFormData((prev) => ({ ...prev, date_acquired: e.target.value }))} />
                    </div>
                    <div className="form-group">
                      <label>Property Prefix</label>
                      <input className="form-control" value={formData.property_prefix || ''} onChange={(e) => setFormData((prev) => ({ ...prev, property_prefix: e.target.value }))} />
                    </div>
                    {!formData.customize_units && (
                      <div className="form-group asset-batch-picture-field">
                        <label>Item Picture</label>
                        <span className="asset-image-help">JPG, PNG, GIF, or WebP up to 5 MB</span>
                        <input
                          key={`asset-batch-image-${assetImageInputKey}`}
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
                    )}
                    <div className="asset-batch-action-group">
                      <span className="asset-batch-action-spacer" aria-hidden="true">Action</span>
                      <button type="button" className="btn btn-blue" onClick={handleAddItem}>{deliveryItems.length === 0 ? 'Add Item' : 'Add Another Item'}</button>
                    </div>
                  </div>
                  </div>

                    {deliveryItems.length > 0 && (
                      <div className="asset-batch-queue-panel">
                        {deliveryItems.map((line, idx) => (
                          <div className="asset-batch-queue-item" key={`${line.article_id}-${idx}`}>
                            {line.asset_image_preview ? (
                              <img className="asset-table-thumb" src={line.asset_image_preview} alt={`${line.article_name} preview`} />
                            ) : (
                              <div className="asset-queue-thumb-placeholder">No image</div>
                            )}
                            <div className="asset-batch-queue-copy">
                              <strong>{line.article_name}</strong>
                              <span>{line.description || '-'}</span>
                              <small>{line.asset_value}</small>
                            </div>
                            <div className="action-buttons">
                              <button type="button" className="btn-icon btn-edit" onClick={() => editDeliveryItem(idx)} title="Edit queued item"><i className="fas fa-edit"></i></button>
                              <button type="button" className="btn-icon btn-delete" onClick={() => removeDeliveryItem(idx)} title="Remove"><i className="fas fa-trash"></i></button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="modal-footer full-width">
                <button type="button" onClick={() => setModalOpen(false)} className="btn btn-gray">Cancel</button>
                <button type="submit" className="btn btn-green">{formData.asset_id ? 'Save / Register Asset' : 'Register Added Items'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deliverySaveConfirm && (
        <div className="modal-overlay confirm-overlay asset-save-confirm-overlay" onClick={() => !deliverySaving && setDeliverySaveConfirm(null)}>
          <div className="modal-card confirm-modal asset-save-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Save Added Items?</h3>
              <button type="button" className="close-btn" onClick={() => !deliverySaving && setDeliverySaveConfirm(null)} disabled={deliverySaving}>&times;</button>
            </div>
            <div className="modal-body">
              <div className="asset-save-confirm-icon">
                <i className="fas fa-boxes"></i>
              </div>
              <p className="confirm-modal-message">
                Register only assets already inspected and accepted outside this system. This saves inventory records; it does not perform acceptance.
              </p>
              <div className="asset-save-confirm-summary">
                <div>
                  <span>Item Lines</span>
                  <strong>{deliverySaveConfirm.lineCount}</strong>
                </div>
                <div>
                  <span>Total Assets</span>
                  <strong>{deliverySaveConfirm.itemCount}</strong>
                </div>
              </div>
              <div className="asset-save-confirm-docs">
                <span>PO: {deliverySaveConfirm.poNumber || '-'}</span>
                <span>Invoice: {deliverySaveConfirm.invoiceNumber || '-'}</span>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-gray" onClick={() => setDeliverySaveConfirm(null)} disabled={deliverySaving}>Review Again</button>
              <button type="button" className="btn btn-green" onClick={saveConfirmedDeliveryItems} disabled={deliverySaving}>
                {deliverySaving ? 'Saving...' : 'Confirm Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {quickAdd && (
        <div className="modal-overlay confirm-overlay asset-quick-add-overlay" onClick={() => !quickAddSaving && setQuickAdd(null)}>
          <div className="modal-card asset-quick-add-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add New {QUICK_ADD_TYPES[quickAdd.type].label}</h3>
              <button type="button" className="close-btn" onClick={() => !quickAddSaving && setQuickAdd(null)} disabled={quickAddSaving}>&times;</button>
            </div>
            <form className="modal-body" onSubmit={handleQuickAddSave}>
              <div className="form-group">
                <label>{QUICK_ADD_TYPES[quickAdd.type].nameLabel} <span className="text-red">*</span></label>
                <input
                  className="form-control"
                  value={quickAdd.form.name}
                  onChange={(e) => updateQuickAddForm({ name: e.target.value })}
                  required
                  autoFocus
                />
              </div>

              {quickAdd.type === 'classification' && (
                <>
                  <div className="form-group">
                    <label>Classification Code</label>
                    <input className="form-control" value={quickAdd.form.classification_code} onChange={(e) => updateQuickAddForm({ classification_code: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Standard Useful Life (Years)</label>
                    <input type="number" min="1" className="form-control" value={quickAdd.form.standard_useful_life} onChange={(e) => updateQuickAddForm({ standard_useful_life: e.target.value })} />
                  </div>
                </>
              )}

              {quickAdd.type === 'article' && (
                <div className="form-group">
                  <label>Classification <span className="text-red">*</span></label>
                  <select className="form-control" value={quickAdd.form.classification_id} onChange={(e) => updateQuickAddForm({ classification_id: e.target.value })} required>
                    <option value="">-- Select Classification --</option>
                    {options.classifications.map((row) => (
                      <option key={row.classification_id || row.category_id} value={row.classification_id || row.category_id}>
                        {row.classification_name || row.category_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {quickAdd.type === 'supplier' && (
                <>
                  <div className="form-group">
                    <label>Address</label>
                    <input className="form-control" value={quickAdd.form.address} onChange={(e) => updateQuickAddForm({ address: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Contact Number</label>
                    <input className="form-control" value={quickAdd.form.contact_number} onChange={(e) => updateQuickAddForm({ contact_number: e.target.value })} />
                  </div>
                </>
              )}

              {quickAdd.type === 'fund' && (
                <div className="form-group">
                  <label>Fund Name</label>
                  <input
                    className="form-control"
                    placeholder="e.g. General Fund"
                    value={quickAdd.form.fund_name}
                    onChange={(e) => updateQuickAddForm({ fund_name: e.target.value })}
                  />
                </div>
              )}

              {quickAdd.type === 'location' && (
                <>
                  <div className="form-group">
                    <label>Building</label>
                    <input className="form-control" value={quickAdd.form.building} onChange={(e) => updateQuickAddForm({ building: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Office</label>
                    <select className="form-control" value={quickAdd.form.office_id} onChange={(e) => updateQuickAddForm({ office_id: e.target.value })}>
                      <option value="">-- Unassigned Location --</option>
                      {options.offices.map((row) => (
                        <option key={row.office_id} value={row.office_id}>{row.office_name}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="modal-footer asset-quick-add-footer">
                <button type="button" className="btn btn-gray" onClick={() => setQuickAdd(null)} disabled={quickAddSaving}>Cancel</button>
                <button type="submit" className="btn btn-green" disabled={quickAddSaving}>{quickAddSaving ? 'Saving...' : 'Add'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewAsset && (
        <div className="modal-overlay" onClick={closeViewModal}>
          <div className="modal-card asset-view-modal asset-details-readable" role="dialog" aria-modal="true" aria-labelledby="asset-details-title" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="asset-view-title-block">
                <h3 id="asset-details-title">{getAssetDisplayName(viewAsset)}</h3>
                <div className="asset-view-title-meta">
                  <span>{viewAsset.property_number || '-'}</span>
                  <span className={`badge ${getStatusMeta(viewAsset.status_id, viewAsset.condition_rate_id).className}`}>{getStatusMeta(viewAsset.status_id, viewAsset.condition_rate_id).label}</span>
                  <span className={`asset-condition-pill condition-${String(viewAsset.condition_label || 'new').trim().toLowerCase().replace(/\s+/g, '-')}`}>{viewAsset.condition_label || 'New'}</span>
                </div>
              </div>
              <button type="button" onClick={closeViewModal} className="close-btn" aria-label="Close asset details">&times;</button>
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
                  <div className="asset-view-item"><span className="asset-view-label">Location use</span><strong>{{ fixed: 'Single location', mobile: 'Multiple locations' }[viewAsset.location_assignment_type] || 'Not specified'}</strong></div>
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
                  <div className="asset-view-section-title">Inspection</div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Active Assignment</span>
                    <strong>{viewAsset.active_inspection_status || '-'}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Latest Inspection</span>
                    <strong>{viewAsset.latest_inspection_date || 'Not yet inspected'}</strong>
                  </div>
                  <div className="asset-view-item">
                    <span className="asset-view-label">Observed Condition</span>
                    <strong>{viewAsset.latest_inspection_condition || 'Not recorded'}</strong>
                  </div>
                  <div className="asset-view-item asset-view-item-wide">
                    <span className="asset-view-label">Latest Findings</span>
                    <strong>{viewAsset.latest_inspection_findings || 'No inspection findings recorded.'}</strong>
                  </div>
                  {(viewAsset.components || []).length > 0 && (
                    <>
                      <div className="asset-view-section-title">Components</div>
                      <div className="asset-view-components">
                        {(viewAsset.components || []).map((component) => (
                          <div className="asset-view-component" key={component.asset_component_id}>
                            {component.component_image_url ? (
                              <img className="asset-table-thumb" src={component.component_image_url} alt={`${component.component_name} component`} />
                            ) : (
                              <span className="asset-component-image-placeholder">-</span>
                            )}
                            <strong>{component.component_name}</strong>
                            <span>Qty {component.quantity || 1}</span>
                            <small>{[component.serial_number, component.description].filter(Boolean).join(' - ') || '-'}</small>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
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
