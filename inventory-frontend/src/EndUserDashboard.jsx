import PaginatedTable from './PaginatedTable';
import EndUserAssetOverview from './EndUserAssetOverview';
import { useState, useEffect, useImperativeHandle, forwardRef, useMemo, useCallback, useRef } from 'react';
import axios from 'axios';
import AssetRequestModal from './AssetRequestModal';
import { REQUEST_TYPE_META } from './assetRequestTypes';
import EndUserRequests from './EndUserRequests';
import EndUserNotifications from './EndUserNotifications';
import { LARAVEL_API_URLS } from './api';
import './EndUserAssetsTable.css';

const END_USER_NAV_ITEMS = [
  { page: 'overview', label: 'Dashboard', icon: 'fas fa-th-large' },
  { page: 'assets', label: 'My Assets', icon: 'fas fa-boxes' },
  { page: 'requests', label: 'My Requests', icon: 'fas fa-clipboard-list' },
  { page: 'notifications', label: 'Notifications', icon: 'far fa-bell' },
  { page: 'profile', label: 'Profile & Settings', icon: 'fas fa-cog', footer: true }
];

const EndUserDashboard = forwardRef(({ userInfo, onLogout, onProfileUpdate, notificationItems = [], notificationLoading, seenNotificationIds = [], onMarkNotificationsRead, onOpenNotification, onRefreshNotifications }, ref) => {
  const [requestTarget, setRequestTarget] = useState(null);
  const [issuedAssets, setIssuedAssets] = useState([]);
  const [assetRequestStatusByAssetId, setAssetRequestStatusByAssetId] = useState({});
  const [recipientOptions, setRecipientOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profileTab, setProfileTab] = useState('profile');
  const [formData, setFormData] = useState({
    first_name: '',
    middle_name: '',
    last_name: '',
    username: '',
    position: '',
    contact_number: '',
    email: '',
    user_type: ''
  });
  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: ''
  });
  const [profilePicture, setProfilePicture] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('/default-avatar.png');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);
  const [assetSearch, setAssetSearch] = useState('');
  const [assetListTab, setAssetListTab] = useState('active');
  const [selectedAssetId, setSelectedAssetId] = useState(null);
  const assetDetailsRef = useRef(null);
  const [assetDetailsTab, setAssetDetailsTab] = useState('details');
  useEffect(() => { setAssetDetailsTab('details'); }, [selectedAssetId]);
  const assetViewButtonRef = useRef(null);
  const [documentSearch, setDocumentSearch] = useState('');
  const [documentListTab, setDocumentListTab] = useState('active');
  const [documentTypeFilter, setDocumentTypeFilter] = useState('');
  const [selectedDocumentId, setSelectedDocumentId] = useState(null);
  const [mountedTabs, setMountedTabs] = useState(() => new Set(['overview']));
  const [assetRequestModalOpen, setAssetRequestModalOpen] = useState(false);
  const returnToAssetDetailsRef = useRef(false);
  const [assetRequestSaving, setAssetRequestSaving] = useState(false);
  const [assetRequestForm, setAssetRequestForm] = useState({
    request_type: 'repair',
    target_user_id: '',
    description: ''
  });
  const [assetRequestErrors, setAssetRequestErrors] = useState({});

  const API_URL = LARAVEL_API_URLS.settings;
  const disabledPageSet = useMemo(
    () => new Set(Array.isArray(userInfo?.disabled_pages) ? userInfo.disabled_pages.map((page) => String(page)) : []),
    [userInfo?.disabled_pages]
  );
  const availableNavItems = useMemo(
    () => END_USER_NAV_ITEMS.filter((item) => !disabledPageSet.has(item.page)),
    [disabledPageSet]
  );
  const availablePageSet = useMemo(
    () => new Set(availableNavItems.map((item) => item.page)),
    [availableNavItems]
  );
  const primaryNavItems = availableNavItems.filter((item) => !item.footer);
  const profileNavItem = availableNavItems.find((item) => item.page === 'profile');
  const canOpenTab = useCallback((page) => availablePageSet.has(page), [availablePageSet]);
  const openTab = useCallback((page) => {
    if (canOpenTab(page)) {
      setActiveTab(page);
    }
  }, [canOpenTab]);
  const toConditionId = (value) => Number(value || 0);
  const getConditionLabel = (value) => {
    const id = toConditionId(value);
    if (id === 1) return 'New';
    if (id === 2) return 'Good';
    if (id === 3) return 'Fair';
    if (id === 4) return 'Aging';
    if (id === 5) return 'Unserviceable';
    return 'Unknown';
  };
  const getCurrentConditionLabel = (asset) => asset.current_condition_label || getConditionLabel(asset.current_condition_id);
  const getAssetStatusLabel = (asset) => Number(asset.asset_status_id) === 7
    ? 'Disposed / Archived'
    : asset.asset_status_label || 'Unknown';

  useImperativeHandle(ref, () => ({
    openProfileTab: () => {
      openTab('profile');
    },
    openAssetsTab: () => {
      openTab('assets');
    },
    openRequestsTab: (id) => {
      setRequestTarget(id ? { id } : null);
      openTab('requests');
    },
    openNotificationsTab: () => openTab('notifications')
  }), [openTab]);

  useEffect(() => {
    if (canOpenTab(activeTab)) return;
    setActiveTab(availableNavItems[0]?.page || 'overview');
  }, [activeTab, availableNavItems, canOpenTab]);

  useEffect(() => {
    setMountedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  const fetchAssetWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      const endUserId = userInfo?.end_user_id || userInfo?.user_id;
      if (!endUserId) {
        setIssuedAssets([]);
        setAssetRequestStatusByAssetId({});
        return;
      }
      const [issuanceResponse, maintenanceResponse, endUsersResponse] = await Promise.all([
        axios.get(
          `${LARAVEL_API_URLS.issuance}?end_user_id=${endUserId}`,
          { withCredentials: true }
        ),
        axios.get(LARAVEL_API_URLS.alerts, {
          withCredentials: true,
          params: { action: 'maintenance_logs', limit: 200 }
        }),
        axios.get(LARAVEL_API_URLS.endUsers, { withCredentials: true })
      ]);

      if (issuanceResponse.data && Array.isArray(issuanceResponse.data)) {
        setIssuedAssets(issuanceResponse.data);
      }

      const maintenanceLogs = Array.isArray(maintenanceResponse.data?.maintenance_logs) ? maintenanceResponse.data.maintenance_logs : [];
      const currentUserId = Number(userInfo?.user_id || 0);
      const latestStatusByAsset = maintenanceLogs
        .filter((log) => Number(log.requested_by_user_id || 0) === currentUserId)
        .sort((left, right) => {
          const leftDate = String(left.created_at || left.maintenance_date || '');
          const rightDate = String(right.created_at || right.maintenance_date || '');
          return rightDate.localeCompare(leftDate);
        })
        .reduce((acc, log) => {
          const assetId = Number(log.asset_id || 0);
          if (!assetId || acc[assetId]) return acc;
          acc[assetId] = String(log.maintenance_status || '').trim().toLowerCase();
          return acc;
        }, {});

      setAssetRequestStatusByAssetId(latestStatusByAsset);

      const endUsers = Array.isArray(endUsersResponse.data?.end_users) ? endUsersResponse.data.end_users : [];
      setRecipientOptions(endUsers.filter((user) => Number(user.user_id) !== currentUserId));
    } catch (error) {
      console.error('Error fetching issued assets:', error);
    } finally {
      setLoading(false);
    }
  }, [userInfo?.end_user_id, userInfo?.user_id]);

  useEffect(() => {
    if (userInfo?.user_id || userInfo?.end_user_id) {
      void fetchAssetWorkspace();
    }
  }, [fetchAssetWorkspace, userInfo?.user_id, userInfo?.end_user_id]);

  // Initialize form data when userInfo changes
  useEffect(() => {
    if (userInfo) {
      setFormData({
        first_name: userInfo.first_name || '',
        middle_name: userInfo.middle_name || '',
        last_name: userInfo.last_name || '',
        username: userInfo.username || '',
        position: userInfo.position || '',
        contact_number: userInfo.contact_number || '',
        email: userInfo.email || '',
        user_type: userInfo.user_type || ''
      });
      if (userInfo.profile_picture) {
        setPreviewUrl(userInfo.profile_picture);
      }
    }
  }, [userInfo]);

  const handleProfilePictureChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setProfilePicture(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewUrl(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (!profilePicture) {
      setMessageType('error');
      setMessage('Please select a profile picture first.');
      return;
    }
    setProfileLoading(true);
    setMessage('');

    try {
      const data = new FormData();
      data.append('action', 'update_profile_picture');
      data.append('profile_picture', profilePicture);

      const response = await axios.post(API_URL, data, {
        headers: { 'Content-Type': 'multipart/form-data' },
        withCredentials: true
      });

      setMessageType('success');
      setMessage(response.data.message || 'Profile updated successfully!');

      if (response.data.profile_picture) {
        setPreviewUrl(response.data.profile_picture);
      }
      setProfilePicture(null);
      
      // Update App.jsx state with the new profile picture
      if (onProfileUpdate && response.data.profile_picture) {
        onProfileUpdate({
          first_name: formData.first_name || userInfo?.first_name || '',
          last_name: formData.last_name || userInfo?.last_name || '',
          username: formData.username || userInfo?.username || '',
          profile_picture: response.data.profile_picture
        });
      }

      setTimeout(() => {
        setMessage('');
      }, 3000);
    } catch (error) {
      setMessageType('error');
      setMessage(error.response?.data?.message || 'Error updating profile');
      console.error(error);
    } finally {
      setProfileLoading(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setProfileLoading(true);
    setMessage('');

    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setMessageType('error');
      setMessage('Passwords do not match!');
      setProfileLoading(false);
      return;
    }

    if (passwordForm.new_password.length < 6) {
      setMessageType('error');
      setMessage('Password must be at least 6 characters long!');
      setProfileLoading(false);
      return;
    }

    try {
      const response = await axios.post(API_URL, {
        action: 'change_password',
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password
      }, {
        withCredentials: true
      });

      setMessageType('success');
      setMessage(response.data.message || 'Password changed successfully!');
      setPasswordForm({
        current_password: '',
        new_password: '',
        confirm_password: ''
      });

      setTimeout(() => {
        setMessage('');
      }, 3000);
    } catch (error) {
      setMessageType('error');
      setMessage(error.response?.data?.message || 'Error changing password');
      console.error(error);
    } finally {
      setProfileLoading(false);
    }
  };

  const activeIssuedAssets = issuedAssets.filter((asset) => Number(asset.status_id || 2) === 2);
  const returnedIssuedAssets = issuedAssets.filter((asset) => Number(asset.status_id) === 3);
  const selectedListAssets = assetListTab === 'returned' ? returnedIssuedAssets : activeIssuedAssets;

  const filteredIssuedAssets = selectedListAssets.filter((asset) => {
    const query = assetSearch.trim().toLowerCase();
    if (!query) return true;

    const searchable = [
      asset.property_number,
      asset.asset_name,
      asset.description,
      asset.classification_name,
      asset.remarks,
      asset.accountability_reference_number,
      asset.supplier_name
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return searchable.includes(query);
  });

  const selectedAsset = filteredIssuedAssets.find((asset) => Number(asset.issuance_id || asset.asset_id) === Number(selectedAssetId)) || null;
  const assetDetailsOpen = Boolean(selectedAsset) && activeTab === 'assets' && !assetRequestModalOpen;
  useEffect(() => {
    const dialog = assetDetailsRef.current;
    if (!assetDetailsOpen || !dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    dialog.focus({ preventScroll: true });
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      assetViewButtonRef.current?.focus({ preventScroll: true });
    };
  }, [assetDetailsOpen]);
  const pendingRequestStatuses = ['requested', 'scheduled', 'ongoing'];
  const pendingRequestCount = Object.values(assetRequestStatusByAssetId).filter((status) =>
    pendingRequestStatuses.includes(String(status || '').trim().toLowerCase())
  ).length;
  useEffect(() => {
    const existsInList = filteredIssuedAssets.some((asset) => Number(asset.issuance_id || asset.asset_id) === Number(selectedAssetId));
    if (!existsInList) {
      setSelectedAssetId(null);
    }
  }, [filteredIssuedAssets, selectedAssetId]);

  useEffect(() => {
    setSelectedAssetId(null);
  }, [assetListTab]);

  const formatDate = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleDateString();
  };

  const selectedAssetRequestStatus = selectedAsset ? assetRequestStatusByAssetId[Number(selectedAsset.asset_id || 0)] || '' : '';
  const hasPendingAssetRequest = pendingRequestStatuses.includes(selectedAssetRequestStatus);

  const openAssetRequestModal = (asset = selectedAsset) => {
    returnToAssetDetailsRef.current = assetDetailsOpen;
    const targetAsset = asset && (asset.asset_id || asset.issuance_id) ? asset : selectedAsset;

    if (targetAsset) {
      setAssetListTab('active');
      setSelectedAssetId(targetAsset.issuance_id || targetAsset.asset_id);
    }
    setAssetRequestErrors({});
    setAssetRequestForm({
      request_type: 'repair',
      target_user_id: '',
      description: ''
    });
    setAssetRequestModalOpen(true);
  };

  const closeAssetRequestModal = () => {
    if (assetRequestSaving) return;
    if (!returnToAssetDetailsRef.current) setSelectedAssetId(null);
    setAssetRequestModalOpen(false);
  };

  const submitAssetRequest = async () => {
    if (!selectedAsset) return;

    const errors = {};
    if (!assetRequestForm.description.trim()) errors.description = 'Please enter a request reason.';
    if (assetRequestForm.request_type === 'transfer' && !assetRequestForm.target_user_id) {
      errors.target_user_id = 'Please select who will receive the asset.';
    }

    if (Object.keys(errors).length > 0) {
      setAssetRequestErrors(errors);
      return;
    }

    setAssetRequestSaving(true);
    setAssetRequestErrors({});

    const selectedRecipient = recipientOptions.find((user) => Number(user.user_id) === Number(assetRequestForm.target_user_id));
    const selectedMeta = REQUEST_TYPE_META[assetRequestForm.request_type];
    const remarks = [];

    if (assetRequestForm.request_type === 'transfer' && selectedRecipient) {
      remarks.push(`Transfer To: ${[selectedRecipient.first_name, selectedRecipient.last_name].filter(Boolean).join(' ').trim()} (#${selectedRecipient.user_id})`);
    }

    try {
      await axios.post(
        LARAVEL_API_URLS.alerts,
        {
          action: 'add_maintenance_log',
          asset_id: Number(selectedAsset.asset_id),
          maintenance_type: selectedMeta.maintenanceType,
          fault_type: assetRequestForm.description.trim(),
          maintenance_status: 'requested',
          remarks: remarks.join('\n')
        },
        { withCredentials: true }
      );

      setMessageType('success');
      setMessage('Request submitted successfully.');
      if (!returnToAssetDetailsRef.current) setSelectedAssetId(null);
      setAssetRequestModalOpen(false);
      await fetchAssetWorkspace();
      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      setAssetRequestErrors(error?.response?.data?.errors || {});
      setMessageType('error');
      setMessage(error?.response?.data?.message || 'Failed to submit request.');
    } finally {
      setAssetRequestSaving(false);
    }
  };

  const formatMoney = (value) => {
    const amount = Number(value || 0);
    if (!Number.isFinite(amount)) return 'PHP 0';
    return `PHP ${amount.toLocaleString()}`;
  };

  const getEffectiveLastCountDate = (asset) =>
    asset?.effective_last_count_date || asset?.last_physical_count_date || asset?.date_added || asset?.date_acquired || '';

  const getLifeMetrics = (asset) => {
    const usefulLifeYears = Math.max(1, Number(asset?.useful_life_years || 5));
    if (!asset?.date_acquired) {
      return {
        usefulLifeYears,
        ageYears: 0,
        usedPercent: 0,
        remainingYearsText: `${usefulLifeYears.toFixed(1)} yrs remaining`
      };
    }

    const acquired = new Date(asset.date_acquired);
    if (Number.isNaN(acquired.getTime())) {
      return {
        usefulLifeYears,
        ageYears: 0,
        usedPercent: 0,
        remainingYearsText: `${usefulLifeYears.toFixed(1)} yrs remaining`
      };
    }

    const today = new Date();
    const ageMs = Math.max(0, today.getTime() - acquired.getTime());
    const ageYears = ageMs / (1000 * 60 * 60 * 24 * 365.25);
    const usedPercentRaw = (ageYears / usefulLifeYears) * 100;
    const usedPercent = Math.max(0, Math.min(100, Math.round(usedPercentRaw)));
    const remainingYears = Math.max(0, usefulLifeYears - ageYears);

    return {
      usefulLifeYears,
      ageYears,
      usedPercent,
      remainingYearsText: `${remainingYears.toFixed(1)} yrs remaining`
    };
  };

  const getRiskAdjustmentRate = (riskLevel) => {
    const normalized = String(riskLevel || '').trim().toLowerCase();
    if (normalized === 'replacement_due') return 0.4;
    if (normalized === 'critical_condition') return 0.25;
    if (normalized === 'near_eol') return 0.1;
    return 0;
  };

  const getRiskAdjustedLifeMetrics = (asset) => {
    const base = getLifeMetrics(asset);
    const adjustmentRate = getRiskAdjustmentRate(asset?.risk_level);
    const adjustedUsefulLifeYears = Math.max(1, base.usefulLifeYears * (1 - adjustmentRate));
    const adjustedUsedPercent = Math.max(0, Math.min(160, Math.round((base.ageYears / adjustedUsefulLifeYears) * 100)));
    const adjustedRemainingYears = Math.max(0, adjustedUsefulLifeYears - base.ageYears);

    return {
      adjustedUsedPercent,
      adjustedRemainingYearsText: `${adjustedRemainingYears.toFixed(1)} yrs remaining`,
      adjustedUsefulLifeYears,
      deductedYears: Math.max(0, base.usefulLifeYears - adjustedUsefulLifeYears),
      adjustmentRate
    };
  };
  const selectedAssetLifeMetrics = selectedAsset
    ? getLifeMetrics(selectedAsset)
    : { usefulLifeYears: 5, ageYears: 0, usedPercent: 0, remainingYearsText: '0.0 yrs remaining' };
  const selectedAssetRiskAdjustedMetrics = selectedAsset
    ? getRiskAdjustedLifeMetrics(selectedAsset)
    : {
        adjustedUsedPercent: 0,
        adjustedRemainingYearsText: '0.0 yrs remaining',
        adjustedUsefulLifeYears: 5,
        deductedYears: 0,
        adjustmentRate: 0
      };
  const fullName = `${userInfo?.first_name || ''} ${userInfo?.last_name || ''}`.trim() || userInfo?.username || 'User';
  const firstName = userInfo?.first_name || fullName;
  const roleLabel = userInfo?.user_type || 'End User';
  const userPosition = userInfo?.position || '';
  const userOffice = userInfo?.department || userInfo?.office || '';
  const normalizedPosition = userPosition.trim().toLowerCase();
  const normalizedOffice = userOffice.trim().toLowerCase();
  const welcomeSubtitle = normalizedPosition && normalizedOffice && normalizedPosition !== normalizedOffice
    ? `${userPosition} | ${userOffice}`
    : '';
  const welcomeSummary = activeIssuedAssets.length > 0
    ? `You currently have ${activeIssuedAssets.length} issued asset${activeIssuedAssets.length === 1 ? '' : 's'}. ${pendingRequestCount > 0 ? `${pendingRequestCount} request${pendingRequestCount === 1 ? ' is' : 's are'} waiting for action.` : 'No pending requests right now.'}`
    : 'No assets are currently issued to your account.';
  const returnedCount = returnedIssuedAssets.length;
  const activeAssetValue = activeIssuedAssets.reduce((sum, asset) => sum + Number(asset.asset_value || 0), 0);
  const accountabilityDocuments = useMemo(() => {
    const groups = new Map();

    issuedAssets.forEach((asset) => {
      const key = asset.accountability_document_id || asset.accountability_reference_number || `${asset.reference_type || 'DOC'}-${asset.issuance_id || asset.asset_id}`;
      const existing = groups.get(key);

      if (!existing) {
        groups.set(key, {
          key,
          accountability_document_id: asset.accountability_document_id || null,
          accountability_reference_number: asset.accountability_reference_number || `Document ${key}`,
          reference_type: asset.reference_type || 'PAR',
          date_issued: asset.date_issued || null,
          date_returned: asset.date_returned || null,
          remarks: asset.remarks || '',
          issued_by_name: `${asset.issued_by_first_name || ''} ${asset.issued_by_last_name || ''}`.trim(),
          total_value: Number(asset.asset_value || 0),
          assets: [asset],
          asset_count: 1,
          hasActiveAsset: Number(asset.status_id || 2) !== 3
        });
        return;
      }

      existing.assets.push(asset);
      existing.asset_count += 1;
      existing.total_value += Number(asset.asset_value || 0);
      existing.date_issued = existing.date_issued || asset.date_issued || null;
      existing.date_returned = asset.date_returned || existing.date_returned || null;
      existing.remarks = existing.remarks || asset.remarks || '';
      existing.issued_by_name = existing.issued_by_name || `${asset.issued_by_first_name || ''} ${asset.issued_by_last_name || ''}`.trim();
      existing.hasActiveAsset = existing.hasActiveAsset || Number(asset.status_id || 2) !== 3;
    });

    return Array.from(groups.values())
      .map((doc) => ({
        ...doc,
        document_status: doc.hasActiveAsset ? 'Active' : 'History',
        assets: [...doc.assets].sort((left, right) => String(left.asset_name || '').localeCompare(String(right.asset_name || '')))
      }))
      .sort((left, right) => {
        const leftDate = left.date_issued ? new Date(left.date_issued).getTime() : 0;
        const rightDate = right.date_issued ? new Date(right.date_issued).getTime() : 0;
        return rightDate - leftDate;
      });
  }, [issuedAssets]);
  const activeDocuments = accountabilityDocuments.filter((doc) => doc.document_status === 'Active');
  const historyDocuments = accountabilityDocuments.filter((doc) => doc.document_status === 'History');
  const documentTypes = [...new Set(accountabilityDocuments.map((doc) => doc.reference_type).filter(Boolean))];
  const selectedDocumentPool = documentListTab === 'history' ? historyDocuments : activeDocuments;
  const filteredDocuments = selectedDocumentPool.filter((doc) => {
    const query = documentSearch.trim().toLowerCase();
    const matchesType = !documentTypeFilter || doc.reference_type === documentTypeFilter;
    if (!matchesType) return false;
    if (!query) return true;

    const searchBlob = [
      doc.accountability_reference_number,
      doc.reference_type,
      doc.remarks,
      doc.issued_by_name,
      ...doc.assets.flatMap((asset) => [asset.asset_name, asset.property_number, asset.description, asset.classification_name || asset.category_name])
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return searchBlob.includes(query);
  });
  const selectedDocument = filteredDocuments.find((doc) => String(doc.key) === String(selectedDocumentId)) || null;
  const activeDocumentValue = activeDocuments.reduce((sum, doc) => sum + Number(doc.total_value || 0), 0);
  const overviewCards = [
    {
      key: 'assigned',
      title: 'Assets Assigned',
      value: activeIssuedAssets.length,
      icon: 'fas fa-cube',
      tone: 'blue'
    },
    {
      key: 'amount',
      title: 'Total Assigned Amount',
      value: formatMoney(activeAssetValue),
      icon: 'fas fa-dollar-sign',
      tone: 'green'
    },
    {
      key: 'pending-requests',
      title: 'Pending Requests',
      value: pendingRequestCount,
      icon: 'far fa-bell',
      tone: 'orange'
    },
    {
      key: 'returned',
      title: 'Returned',
      value: returnedCount,
      icon: 'far fa-check-circle',
      tone: 'slate'
    }
  ];

  useEffect(() => {
    const existsInList = filteredDocuments.some((doc) => String(doc.key) === String(selectedDocumentId));
    if (!existsInList) {
      setSelectedDocumentId(null);
    }
  }, [filteredDocuments, selectedDocumentId]);

  useEffect(() => {
    setSelectedDocumentId(null);
  }, [documentListTab]);

  const formatDateYmd = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const downloadDocumentSummary = (documentRow) => {
    if (!documentRow) return;

    const lines = [
      `Reference Number: ${documentRow.accountability_reference_number || '-'}`,
      `Document Type: ${documentRow.reference_type || '-'}`,
      `Status: ${documentRow.document_status || '-'}`,
      `Date Issued: ${formatDateYmd(documentRow.date_issued)}`,
      `Issued By: ${documentRow.issued_by_name || '-'}`,
      `Total Value: ${formatMoney(documentRow.total_value)}`,
      '',
      'Included Assets:',
      ...documentRow.assets.map((asset) => `- ${asset.asset_name || '-'} | ${asset.property_number || '-'} | ${formatMoney(asset.asset_value)}`)
    ];

    const blob = new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${documentRow.accountability_reference_number || 'accountability-document'}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  };
  return (
    <div className="dashboard-layout">
      {/* SIDEBAR */}
      <div className={`enduser-sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <button
          type="button"
          className="enduser-sidebar-toggle-btn"
          onClick={() => setSidebarCollapsed((prev) => !prev)}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <i className={`fas ${sidebarCollapsed ? 'fa-chevron-right' : 'fa-chevron-left'}`}></i>
        </button>

        <div className="enduser-signed-in-card">
          <span className="enduser-signed-label">SIGNED IN AS</span>
          <h4>{fullName}</h4>
          <span className="enduser-signed-role">{roleLabel}</span>
        </div>

        <ul className="enduser-nav-menu">
          {primaryNavItems.map((item) => (
            <li key={item.page}>
              <button
                className={activeTab === item.page ? 'active' : ''}
                onClick={() => openTab(item.page)}
                title={item.label}
              >
                <i className={item.icon}></i> <span className="enduser-nav-text">{item.label}{item.page === 'notifications' && notificationItems.some(item => !seenNotificationIds.includes(item.id)) ? ` (${notificationItems.filter(item => !seenNotificationIds.includes(item.id)).length})` : ''}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="enduser-sidebar-footer">
          {profileNavItem && (
            <button
              className={activeTab === profileNavItem.page ? 'active' : ''}
              onClick={() => openTab(profileNavItem.page)}
              title={profileNavItem.label}
            >
              <i className={profileNavItem.icon}></i> <span className="enduser-nav-text">{profileNavItem.label}</span>
            </button>
          )}
          <button className="logout-btn" onClick={onLogout} title="Logout">
            <i className="fas fa-sign-out-alt"></i> <span className="enduser-nav-text">Logout</span>
          </button>
        </div>
      </div>

      {/* CONTENT AREA */}
      <div className="content-area">
        {/* End User Overview */}
        {activeTab === 'overview' && (
          <div className="dashboard-container enduser-overview-dashboard">
            <div className="enduser-overview-heading">
              <h2>Dashboard</h2>
              <p>Overview of your campus assets and activities</p>
            </div>

            <div className="enduser-overview-welcome">
              <div>
                <h1>Welcome, {firstName}!</h1>
                <p>{welcomeSummary}</p>
                {welcomeSubtitle && <span>{welcomeSubtitle}</span>}
              </div>
              <div className="enduser-overview-quick-actions" aria-label="End user quick actions">
                <button type="button" onClick={() => openTab('assets')}>
                  <i className="fas fa-boxes"></i> My Assets
                </button>
                <button type="button" onClick={() => openTab('requests')}>
                  <i className="far fa-bell"></i> Requests
                </button>
              </div>
            </div>

            <div className="enduser-overview-stat-grid">
              {overviewCards.map((card) => (
                <div className={`enduser-overview-stat-card${card.key === 'amount' ? ' enduser-overview-amount-card' : ''}`} key={card.key}>
                  <div className="enduser-overview-stat-copy">
                    <p>{card.title}</p>
                    <h3>{card.value}</h3>
                  </div>
                  <div className={`enduser-overview-stat-icon ${card.tone}`}>
                    <i className={card.icon}></i>
                  </div>
                </div>
              ))}
            </div>
            <div className="enduser-overview-assets-panel">
              <div className="enduser-overview-assets-header">
                <h2>My Assigned Assets</h2>
              </div>
              {loading ? (
                <div className="enduser-overview-loading">
                  <i className="fas fa-spinner fa-spin"></i> Loading...
                </div>
              ) : (
                <div className="enduser-overview-table-wrap">
                  <PaginatedTable className="enduser-overview-table">
                    <thead>
                      <tr>
                        <th>Property No.</th>
                        <th>Article</th>
                        <th>Description</th>
                        <th className="enduser-overview-amount">Amount</th>
                        <th>Office / Location</th>
                        <th>Condition</th>
                        <th>Date Issued</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeIssuedAssets.length > 0 ? (
                        activeIssuedAssets.map((asset) => {
                          const conditionId = toConditionId(asset.current_condition_id);
                          const conditionLabel = getCurrentConditionLabel(asset);
                          const conditionTone = conditionId <= 2 ? 'good' : conditionId === 3 ? 'fair' : 'poor';
                          const requestStatus = assetRequestStatusByAssetId[Number(asset.asset_id || 0)] || '';
                          const hasActiveRequest = pendingRequestStatuses.includes(requestStatus);

                          return (
                            <tr key={asset.asset_id}>
                              <td className="property-cell">{asset.property_number || '-'}</td>
                              <td>{asset.asset_name || '-'}</td>
                              <td className="enduser-overview-description">
                                {asset.description?.length > 120 ? (
                                  <details>
                                    <summary>
                                      <span className="asset-description-preview">{asset.description.slice(0, 120)}…</span>
                                      <span className="asset-description-full">{asset.description}</span>{' '}
                                      <span className="asset-description-more">View more</span>
                                      <span className="asset-description-less">View less</span>
                                    </summary>
                                  </details>
                                ) : (asset.description || '-')}
                              </td>
                              <td className="enduser-overview-amount">{formatMoney(asset.asset_value)}</td>
                              <td>{asset.office_name || asset.location_name || '-'}</td>
                              <td>
                                <span className={`enduser-condition-pill ${conditionTone}`}>
                                  <span className="dot"></span>
                                  {conditionLabel}
                                </span>
                              </td>
                              <td>{formatDate(asset.date_issued)}</td>
                              <td>
                                <button
                                  type="button"
                                  className="enduser-table-action"
                                  onClick={() => openAssetRequestModal(asset)}
                                  disabled={hasActiveRequest}
                                >
                                  <i className={hasActiveRequest ? 'fas fa-clock' : 'fas fa-wrench'}></i>
                                  {hasActiveRequest ? 'Pending' : 'Request'}
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={8} className="enduser-overview-empty">No assets issued yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </PaginatedTable>
                </div>
              )}
            </div>
          </div>
        )}

      {/* My Assets Tab */}
      {activeTab === 'assets' && (
        <div className="enduser-assets-page">
          <div className="enduser-overview-heading">
            <h2><i className="fas fa-boxes"></i> My Assets</h2>
            <p>View and manage assets assigned to you</p>
          </div>

          <div className="enduser-assets-summary">
            <div className="enduser-assets-summary-card">
              <span className="icon blue"><i className="fas fa-cube"></i></span>
              <div>
                <p>Assets Under Accountability</p>
                <h3>{activeIssuedAssets.length}</h3>
              </div>
            </div>
            <div className="enduser-assets-summary-card">
              <span className="icon green"><i className="fas fa-dollar-sign"></i></span>
              <div>
                <p>Total Accountability Value</p>
                <h3>{formatMoney(activeAssetValue)}</h3>
              </div>
            </div>
            <div className="enduser-assets-summary-card">
              <span className="icon gray"><i className="fas fa-history"></i></span>
              <div>
                <p>Previously Returned</p>
                <h3>{returnedIssuedAssets.length}</h3>
              </div>
            </div>
          </div>

          <div className="enduser-assets-workspace enduser-assets-table-workspace">
            <div className="enduser-assets-list-panel">
              <div className="enduser-documents-panel-head enduser-assets-panel-head">
                <div className="enduser-documents-tab-shell enduser-assets-tab-shell">
                  <div className="tab-group">
                    <button
                      type="button"
                      className={`custom-tab ${assetListTab === 'active' ? 'active' : ''}`}
                      onClick={() => setAssetListTab('active')}
                    >
                      <i className="fas fa-clipboard-list"></i>
                      Active ({activeIssuedAssets.length})
                    </button>
                    <button
                      type="button"
                      className={`custom-tab ${assetListTab === 'returned' ? 'active' : ''}`}
                      onClick={() => setAssetListTab('returned')}
                    >
                      <i className="fas fa-history"></i>
                      Returned ({returnedIssuedAssets.length})
                    </button>
                  </div>
                </div>
                <div className="issuance-toolbar enduser-assets-toolbar enduser-assets-search-row">
                  <div className="search-input-icon enduser-assets-search">
                    <i className="fas fa-search"></i>
                    <input
                      type="text"
                      placeholder="Search assets..."
                      value={assetSearch}
                      onChange={(e) => setAssetSearch(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="enduser-assets-table-scroll">
                <PaginatedTable className={`enduser-overview-table enduser-assets-table ${assetListTab === 'returned' ? 'enduser-returned-assets-table' : ''}`} loading={loading} aria-label={`${assetListTab === 'returned' ? 'Returned' : 'Active'} assets`}>
                  <thead>
                    <tr>
                      <th scope="col">Asset Name</th>
                      <th scope="col">Description</th>
                      <th scope="col">Amount</th>
                      <th scope="col">{assetListTab === 'returned' ? 'Date Returned' : 'Date Issued'}</th>
                      {assetListTab === 'returned' && <th scope="col">Status</th>}
                      {assetListTab === 'returned' && <th scope="col">Current Condition</th>}
                      <th scope="col">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={assetListTab === 'returned' ? 7 : 5} className="enduser-assets-empty"><i className="fas fa-spinner fa-spin" aria-hidden="true"></i> Loading...</td></tr>
                    ) : filteredIssuedAssets.length === 0 ? (
                      <tr><td colSpan={assetListTab === 'returned' ? 7 : 5} className="enduser-assets-empty">
                        {assetSearch ? 'No matching assets found.' : `No ${assetListTab} assets found.`}
                      </td></tr>
                    ) : filteredIssuedAssets.map((asset) => {
                      const assetId = asset.issuance_id || asset.asset_id;
                      const isSelected = Number(assetId) === Number(selectedAssetId);
                      const hasActiveRequest = pendingRequestStatuses.includes(assetRequestStatusByAssetId[Number(asset.asset_id || 0)] || '');
                      return (
                        <tr key={assetId} className={isSelected ? 'selected' : ''}>
                          <td><strong>{asset.asset_name || '-'}</strong><small className="enduser-asset-property-number">{asset.property_number || '-'}</small></td>
                          <td className="enduser-asset-description">{asset.description || '-'}</td>
                          <td className="enduser-asset-amount">{formatMoney(asset.asset_value)}</td>
                          <td className="enduser-asset-issued-date">{formatDate(assetListTab === 'returned' ? asset.date_returned : asset.date_issued)}</td>
                          {assetListTab === 'returned' && (
                            <td><span className="enduser-request-pill">{getAssetStatusLabel(asset)}</span></td>
                          )}
                          {assetListTab === 'returned' && (
                            <td><span className={`enduser-condition-pill ${[1, 2].includes(toConditionId(asset.current_condition_id)) ? 'good' : toConditionId(asset.current_condition_id) === 3 ? 'fair' : 'poor'}`}>
                              <span className="dot" aria-hidden="true"></span>
                              {getCurrentConditionLabel(asset)}
                            </span></td>
                          )}
                          <td>
                            <div className="enduser-asset-row-actions">
                            <button type="button" className="btn btn-primary enduser-asset-view-button"
                              aria-label={`View details for ${asset.asset_name || 'asset'} (${asset.property_number || assetId})`}
                              aria-expanded={isSelected}
                              aria-haspopup="dialog"
                              onClick={(event) => {
                                assetViewButtonRef.current = event.currentTarget;
                                setSelectedAssetId(assetId);
                              }}>
                              <i className="fas fa-eye" aria-hidden="true"></i> View Details
                            </button>
                            {Number(asset.status_id || 0) === 2 && (
                              <button type="button" className="btn btn-warning enduser-asset-request-btn"
                                aria-label={`${hasActiveRequest ? 'Request pending' : 'Request for'} ${asset.asset_name || 'asset'} (${asset.property_number || assetId})`}
                                aria-haspopup="dialog"
                                disabled={hasActiveRequest}
                                onClick={(event) => {
                                  assetViewButtonRef.current = event.currentTarget;
                                  openAssetRequestModal(asset);
                                }}>
                                <i className={hasActiveRequest ? 'fas fa-clock' : 'fas fa-wrench'} aria-hidden="true"></i> {hasActiveRequest ? 'Pending' : 'Request'}
                              </button>
                            )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </PaginatedTable>
              </div>
            </div>

            {selectedAsset && (
              <dialog className="enduser-assets-detail-panel enduser-asset-details-modal" ref={assetDetailsRef} tabIndex={-1}
                aria-labelledby="enduser-asset-details-title"
                onCancel={(event) => {
                  event.preventDefault();
                  setSelectedAssetId(null);
                }}
                onClick={(event) => {
                  if (event.target !== event.currentTarget) return;
                  const bounds = event.currentTarget.getBoundingClientRect();
                  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
                    setSelectedAssetId(null);
                  }
                }}>
                <div className="detail-head">
                  <div className="enduser-asset-heading">
                    <div>
                    <h3 id="enduser-asset-details-title">{selectedAsset.asset_name || '-'}</h3>
                    <p>{selectedAsset.property_number || '-'}</p>
                    <div className="asset-overview-badges">
                      <span className="enduser-status-pill">{getAssetStatusLabel(selectedAsset)}</span>
                      <span className={`enduser-condition-pill ${toConditionId(selectedAsset.current_condition_id) <= 2 ? 'good' : toConditionId(selectedAsset.current_condition_id) === 3 ? 'fair' : 'poor'}`}>{getCurrentConditionLabel(selectedAsset)}</span>
                    </div>
                    </div>
                  </div>
                  <div className="detail-head-actions">
                    {Number(selectedAsset.status_id || 0) === 2 && (
                      <button
                        type="button"
                        className="btn btn-warning enduser-asset-request-btn"
                        onClick={() => openAssetRequestModal(selectedAsset)}
                      >
                        <i className="fas fa-wrench"></i> Request
                      </button>
                    )}
                    <button type="button" className="detail-close" aria-label="Close asset details" onClick={() => {
                      setSelectedAssetId(null);
                    }}>
                      <i className="fas fa-times"></i>
                    </button>
                  </div>
                </div>

                  <EndUserAssetOverview asset={selectedAsset} formatDate={formatDate} formatMoney={formatMoney}
                    lifeMetrics={selectedAssetLifeMetrics} riskMetrics={selectedAssetRiskAdjustedMetrics}
                    conditionLabel={getCurrentConditionLabel(selectedAsset)}
                    conditionTone={toConditionId(selectedAsset.current_condition_id) <= 2 ? 'good' : toConditionId(selectedAsset.current_condition_id) === 3 ? 'fair' : 'poor'}
                    lastCountDate={getEffectiveLastCountDate(selectedAsset)}
                    activeTab={assetDetailsTab}
                    tabs={<>
                <div className="asset-detail-tabs" role="tablist" aria-label="Asset details sections">
                  {['details', 'accountability'].map(tab => <button key={tab} type="button" role="tab" id={`asset-tab-${tab}`} aria-controls={`asset-panel-${tab}`} aria-selected={assetDetailsTab === tab} tabIndex={assetDetailsTab === tab ? 0 : -1}
                    onClick={() => setAssetDetailsTab(tab)} onKeyDown={event => {
                      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                      event.preventDefault();
                      const next = event.key === 'Home' ? 'details' : event.key === 'End' ? 'accountability' : tab === 'details' ? 'accountability' : 'details';
                      setAssetDetailsTab(next);
                      document.getElementById(`asset-tab-${next}`)?.focus();
                    }}>{tab === 'details' ? 'Asset Details' : 'Accountability'}</button>)}
                </div>
                    </>}
                    accountability={<>
                <div className="detail-doc-card">
                  <h4><i className="fas fa-check-circle"></i> Accountability Document</h4>
                  <div className="detail-grid">
                    <div className="detail-block">
                      <span className="label">Reference No.</span>
                      <p>{selectedAsset.accountability_reference_number || '-'}</p>
                    </div>
                    <div className="detail-block">
                      <span className="label">Type</span>
                      <p>{selectedAsset.reference_type || '-'}</p>
                    </div>
                    <div className="detail-block">
                      <span className="label">Date Issued</span>
                      <p>{formatDate(selectedAsset.date_issued)}</p>
                    </div>
                    <div className="detail-block">
                      <span className="label">Issued By</span>
                      <p>{`${selectedAsset.issued_by_first_name || ''} ${selectedAsset.issued_by_last_name || ''}`.trim() || '-'}</p>
                    </div>
                  </div>
                </div>

                <div className="detail-history-card">
                  <h4><i className="fas fa-history"></i> Asset Accountability History</h4>
                  <div className="detail-history-line">
                    <span className="history-dot"></span>
                    <div className="detail-history-item">
                      <div className="detail-history-top">
                        <strong>{selectedAsset.accountability_reference_number || '-'}</strong>
                        <span className={`history-status ${Number(selectedAsset.status_id) === 3 ? 'returned' : 'active'}`}>
                          <span className="dot"></span>
                          {Number(selectedAsset.status_id) === 3 ? 'Returned' : 'Active'}
                        </span>
                      </div>
                      <p>Issued to: <strong>{fullName}</strong></p>
                      <p>Condition at issuance: <strong>{getConditionLabel(selectedAsset.issued_condition_id)}</strong></p>
                      {Number(selectedAsset.status_id) === 3 && (
                        <p>Condition at return: <strong>{getConditionLabel(selectedAsset.returned_condition_id)}</strong></p>
                      )}
                      <p className="history-date-range">
                        {formatDate(selectedAsset.date_issued)} - {selectedAsset.date_returned ? formatDate(selectedAsset.date_returned) : 'Present'}
                      </p>
                      {selectedAsset.remarks && (
                        <p className="history-remark">"{selectedAsset.remarks}"</p>
                      )}
                    </div>
                  </div>
                </div>
                    </>} />
              </dialog>
            )}
          </div>
        </div>
      )}

      {assetRequestModalOpen && selectedAsset && <AssetRequestModal
        form={assetRequestForm} setForm={setAssetRequestForm} selectedAsset={selectedAsset}
        recipients={recipientOptions} errors={assetRequestErrors} saving={assetRequestSaving}
        eligibleDisposalIds={Object.entries(assetRequestStatusByAssetId).filter(([, status]) => status === 'beyond_repair').map(([id]) => Number(id))}
        warning={hasPendingAssetRequest ? 'A pending request already exists for this asset.' : ''}
        message={messageType === 'error' ? message : ''}
        onClose={closeAssetRequestModal} onSubmit={submitAssetRequest} />}

      {activeTab === 'documents' && (
        <div className="enduser-assets-page enduser-documents-page">
          <div className="enduser-overview-heading">
            <h2><i className="fas fa-folder-open"></i> My Documents</h2>
            <p>Access and review your accountability documents</p>
          </div>

          <div className="enduser-assets-summary">
            <div className="enduser-assets-summary-card">
              <span className="icon blue"><i className="far fa-file-alt"></i></span>
              <div>
                <p>Active Documents</p>
                <h3>{activeDocuments.length}</h3>
              </div>
            </div>
            <div className="enduser-assets-summary-card">
              <span className="icon green"><i className="fas fa-dollar-sign"></i></span>
              <div>
                <p>Total Accountability Value</p>
                <h3>{formatMoney(activeDocumentValue)}</h3>
              </div>
            </div>
            <div className="enduser-assets-summary-card">
              <span className="icon gray"><i className="fas fa-check-circle"></i></span>
              <div>
                <p>Returned / Closed Docs</p>
                <h3>{historyDocuments.length}</h3>
              </div>
            </div>
          </div>

          <div className={`enduser-assets-workspace ${selectedDocument ? 'split' : ''}`}>
            <div className="enduser-assets-list-panel">
              <div className="enduser-documents-panel-head">
                <div className="enduser-documents-tab-shell">
                  <div className="tab-group">
                    <button
                      type="button"
                      className={`custom-tab ${documentListTab === 'active' ? 'active' : ''}`}
                      onClick={() => setDocumentListTab('active')}
                    >
                      <i className="fas fa-file-alt"></i>
                      Active ({activeDocuments.length})
                    </button>
                    <button
                      type="button"
                      className={`custom-tab ${documentListTab === 'history' ? 'active' : ''}`}
                      onClick={() => setDocumentListTab('history')}
                    >
                      <i className="fas fa-history"></i>
                      History ({historyDocuments.length})
                    </button>
                  </div>
                </div>
                <div className={`issuance-toolbar enduser-assets-toolbar enduser-documents-toolbar ${selectedDocument ? 'split-layout' : ''}`}>
                  <div className="search-input-icon enduser-documents-search">
                    <i className="fas fa-search"></i>
                    <input
                      type="text"
                      placeholder="Search by reference..."
                      value={documentSearch}
                      onChange={(e) => setDocumentSearch(e.target.value)}
                    />
                  </div>
                  <select
                    className="enduser-documents-type-select"
                    value={documentTypeFilter}
                    onChange={(e) => setDocumentTypeFilter(e.target.value)}
                  >
                    <option value="">All Types</option>
                    {documentTypes.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </div>
              </div>
              {loading ? (
                <div className="enduser-assets-empty"><i className="fas fa-spinner fa-spin"></i> Loading...</div>
              ) : filteredDocuments.length === 0 ? (
                <div className="enduser-assets-empty">
                  {documentSearch || documentTypeFilter ? 'No matching documents found.' : `No ${documentListTab} documents found.`}
                </div>
              ) : (
                <div className="enduser-assets-list enduser-documents-list">
                  {filteredDocuments.map((doc) => {
                    const isSelected = String(doc.key) === String(selectedDocumentId);
                    return (
                      <button
                        key={doc.key}
                        type="button"
                        className={`enduser-asset-item enduser-document-item ${isSelected ? 'selected' : ''}`}
                        onClick={() => setSelectedDocumentId(isSelected ? null : doc.key)}
                      >
                        <span className="item-icon"><i className="far fa-file-alt"></i></span>
                        <span className="item-main">
                          <strong>{doc.accountability_reference_number || '-'}</strong>
                          <small>{formatDateYmd(doc.date_issued)} · {doc.asset_count} item(s) · {formatMoney(doc.total_value)}</small>
                          <span className="item-meta-row">
                            <span className={`enduser-doc-type-pill ${(doc.reference_type || '').toLowerCase()}`}>
                              <span className="dot"></span>
                              {doc.reference_type || '-'}
                            </span>
                            <span className={`enduser-status-pill ${doc.document_status === 'History' ? 'returned' : ''}`}>
                              <span className="dot"></span>
                              {doc.document_status}
                            </span>
                          </span>
                        </span>
                        <span className="item-arrow"><i className="fas fa-chevron-right"></i></span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedDocument && (
              <div className="enduser-assets-detail-panel enduser-document-detail-panel">
                <div className="detail-head">
                  <div>
                    <h3>{selectedDocument.accountability_reference_number || '-'}</h3>
                    <p>Accountability Document</p>
                  </div>
                  <div className="detail-head-actions">
                    <button
                      type="button"
                      className="enduser-doc-action-btn"
                      onClick={() => window.print()}
                    >
                      <i className="fas fa-print"></i> Print {selectedDocument.reference_type || 'Document'}
                    </button>
                    <button type="button" className="detail-close" onClick={() => setSelectedDocumentId(null)}>
                      <i className="fas fa-times"></i>
                    </button>
                  </div>
                </div>

                <div className="detail-grid">
                  <div className="detail-block">
                    <span className="label">Document Type</span>
                    <p>
                      <span className={`enduser-doc-type-pill ${(selectedDocument.reference_type || '').toLowerCase()}`}>
                        <span className="dot"></span>
                        {selectedDocument.reference_type || '-'}
                      </span>
                    </p>
                  </div>
                  <div className="detail-block">
                    <span className="label">Status</span>
                    <p>
                      <span className={`enduser-status-pill ${selectedDocument.document_status === 'History' ? 'returned' : ''}`}>
                        <span className="dot"></span>
                        {selectedDocument.document_status}
                      </span>
                    </p>
                  </div>
                  <div className="detail-block"><span className="label">Date Issued</span><p>{formatDateYmd(selectedDocument.date_issued)}</p></div>
                  <div className="detail-block"><span className="label">Issued By</span><p>{selectedDocument.issued_by_name || '-'}</p></div>
                </div>

                <div className="detail-block">
                  <span className="label">Remarks</span>
                  <p>{selectedDocument.remarks || 'No remarks recorded for this document.'}</p>
                </div>

                <div className="enduser-doc-assets-head">
                  <span className="label">Included Assets ({selectedDocument.assets.length})</span>
                </div>

                <div className="enduser-doc-assets-card">
                  <div className="enduser-doc-assets-list">
                    {selectedDocument.assets.map((asset) => {
                      const conditionId = toConditionId(asset.condition_id);
                      const conditionTone = conditionId <= 2 ? 'good' : conditionId === 3 ? 'fair' : 'poor';
                      return (
                        <div className="enduser-doc-asset-row" key={asset.issuance_id || asset.asset_id}>
                          <div className="enduser-doc-asset-main">
                            <strong>{asset.asset_name || '-'}</strong>
                            <small>{asset.property_number || '-'}</small>
                            <p>{asset.description || 'No additional asset details.'}</p>
                            <div className="enduser-doc-asset-meta">
                              <span>{`S/N: ${asset.serial_no || asset.serial_number || '-'}`}</span>
                              <span>{`Location: ${asset.location || '-'}`}</span>
                            </div>
                          </div>
                          <div className="enduser-doc-asset-side">
                            <strong>{formatMoney(asset.asset_value)}</strong>
                            <span className={`enduser-condition-pill ${conditionTone}`}>
                              <span className="dot"></span>
                              {getConditionLabel(asset.condition_id)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="enduser-doc-total-row">
                    <span>Total Value</span>
                    <strong>{formatMoney(selectedDocument.total_value)}</strong>
                  </div>
                </div>

                <div className="enduser-doc-note">
                  <i className="far fa-file-alt"></i>
                  <span>
                    {selectedDocument.reference_type === 'ICS'
                      ? 'ICS documents cover semi-expendable assets under your accountability until they are formally returned or transferred.'
                      : 'PAR documents confirm your accountability for non-expendable assets until they are formally returned or transferred.'}
                  </span>
                </div>

                <button
                  type="button"
                  className="enduser-doc-export-btn"
                  onClick={() => downloadDocumentSummary(selectedDocument)}
                >
                  <i className="fas fa-download"></i> Export Document
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'notifications' && <EndUserNotifications onRefresh={onRefreshNotifications} items={notificationItems} loading={notificationLoading} seenIds={seenNotificationIds} onMarkRead={onMarkNotificationsRead} onOpen={onOpenNotification} />}

      {mountedTabs.has('requests') && (
        <div style={{ display: activeTab === 'requests' ? 'block' : 'none' }}>
          <EndUserRequests isActive={activeTab === 'requests'} userInfo={userInfo} requestTarget={requestTarget} />
        </div>
      )}

      {/* Profile Tab */}
      {activeTab === 'profile' && (
        <div className="app-container settings-layout-container">
          <div className="page-header-row" style={{ marginBottom: '10px' }}>
            <h2 className="page-title"><i className="fas fa-user-circle"></i> My Profile</h2>
          </div>
          <div className="settings-wrapper">
            <div className="settings-tabs" role="tablist" aria-label="My Profile Sections">
              <button 
                type="button"
                role="tab"
                aria-selected={profileTab === 'profile'}
                className={`settings-tab ${profileTab === 'profile' ? 'active' : ''}`}
                onClick={() => setProfileTab('profile')}
              >
                <i className="fas fa-user-circle"></i> Profile
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={profileTab === 'password'}
                className={`settings-tab ${profileTab === 'password' ? 'active' : ''}`}
                onClick={() => setProfileTab('password')}
              >
                <i className="fas fa-lock"></i> Change Password
              </button>
            </div>

            {/* CONTENT PANELS */}
            <div className="settings-content">
              
              {message && (
                <div className={`alert-message ${messageType}`}>
                  {messageType === 'success' ? <i className="fas fa-check-circle"></i> : <i className="fas fa-exclamation-circle"></i>}
                  <span>{message}</span>
                </div>
              )}

              {/* --- PROFILE SETTINGS PANEL --- */}
              {profileTab === 'profile' && (
                <div className="settings-panel fade-in">
                  <div className="panel-header">
                    <h3>Profile Information</h3>
                    <p>View your personal details and profile picture.</p>
                  </div>

                  <form onSubmit={handleProfileSubmit}>
                    {/* Profile Picture Section */}
                    <div className="profile-picture-section">
                      <div className="profile-pic-wrapper">
                        {previewUrl ? (
                          <img src={previewUrl} alt="Profile" className="profile-pic-large" />
                        ) : (
                          <div className="profile-pic-placeholder">
                            <i className="fas fa-user"></i>
                          </div>
                        )}
                        <label htmlFor="profile-pic-input" className="pic-upload-overlay">
                          <i className="fas fa-camera"></i>
                          <span>Change Photo</span>
                        </label>
                        <input
                          id="profile-pic-input"
                          type="file"
                          accept="image/*"
                          onChange={handleProfilePictureChange}
                          style={{ display: 'none' }}
                        />
                      </div>
                      <p className="pic-hint">JPG, PNG, or GIF. Max 2MB.</p>

                      {/* Save Button - Only Shows When Picture Is Selected */}
                      {profilePicture && (
                        <div className="pic-save-section">
                          <button 
                            type="button"
                            className="btn btn-blue btn-save-picture"
                            disabled={profileLoading}
                            onClick={handleProfileSubmit}
                          >
                            {profileLoading ? <><i className="fas fa-spinner fa-spin"></i> Saving...</> : <>Save Profile Picture</>}
                          </button>
                          <p className="save-hint">Click to save your new profile picture</p>
                        </div>
                      )}
                    </div>

                    {/* Name Information - READ ONLY */}
                    <div className="info-section">
                      <h4>Personal Information</h4>
                      <div className="form-row-split">
                        <div className="form-group">
                          <label>First Name</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.first_name}
                            disabled
                          />
                        </div>
                        <div className="form-group">
                          <label>Middle Name</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.middle_name || ''}
                            disabled
                          />
                        </div>
                      </div>

                      <div className="form-row-split">
                        <div className="form-group">
                          <label>Last Name</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.last_name}
                            disabled
                          />
                        </div>
                        <div className="form-group">
                          <label>Username</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.username}
                            disabled
                          />
                        </div>
                      </div>

                      <div className="form-row-split">
                        <div className="form-group">
                          <label>Position</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.position || 'N/A'}
                            disabled
                          />
                        </div>
                        <div className="form-group">
                          <label>Designated Role</label>
                          <input 
                            type="text"
                            className="form-control" 
                            value={formData.user_type || ''}
                            disabled
                          />
                        </div>
                      </div>

                      <div className="form-row-split">
                        <div className="form-group">
                          <label>Contact Number</label>
                          <input 
                            type="tel"
                            className="form-control" 
                            value={formData.contact_number || 'N/A'}
                            disabled
                          />
                        </div>
                        <div className="form-group">
                          <label>Email</label>
                          <input 
                            type="email"
                            className="form-control" 
                            value={formData.email || 'N/A'}
                            disabled
                          />
                        </div>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {/* --- SECURITY PANEL --- */}
              {profileTab === 'password' && (
                <div className="settings-panel fade-in">
                  <div className="panel-header">
                    <h3>Change Password</h3>
                    <p>Update your password to keep your account secure.</p>
                  </div>

                  <form onSubmit={handlePasswordSubmit}>
                    <div className="form-group" style={{ maxWidth: '50%' }}>
                      <label>Current Password</label>
                      <input 
                        type="password"
                        className="form-control" 
                        placeholder="Enter your current password"
                        value={passwordForm.current_password}
                        onChange={(e) => setPasswordForm({ ...passwordForm, current_password: e.target.value })}
                        required
                      />
                    </div>

                    <div className="form-group" style={{ maxWidth: '50%' }}>
                      <label>New Password</label>
                      <input 
                        type="password"
                        className="form-control" 
                        placeholder="Enter new password"
                        value={passwordForm.new_password}
                        onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })}
                        required
                      />
                    </div>

                    <div className="form-group" style={{ maxWidth: '50%' }}>
                      <label>Confirm New Password</label>
                      <input 
                        type="password"
                        className="form-control" 
                        placeholder="Confirm new password"
                        value={passwordForm.confirm_password}
                        onChange={(e) => setPasswordForm({ ...passwordForm, confirm_password: e.target.value })}
                        required
                      />
                    </div>

                    <div className="form-footer-plain">
                      <button type="submit" className="btn btn-blue" disabled={profileLoading}>
                        {profileLoading ? <><i className="fas fa-spinner fa-spin"></i> Updating...</> : <>Change Password</>}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
});

EndUserDashboard.displayName = 'EndUserDashboard';
export default EndUserDashboard;

