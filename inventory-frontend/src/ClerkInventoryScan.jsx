import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Scanner, useDevices } from '@yudiel/react-qr-scanner';
import { invalidateApiCache, LARAVEL_API_URLS } from './api';
import {
  formatDateTime,
  InventoryEmptyState,
  InventoryPageHeader,
  InventoryStatusBadge,
  InventoryToast,
  usePanelToast
} from './inventoryPanels/InventoryPanelShared';
import {
  getConditionLabel,
  getConditionTone,
  useInventoryConditionRates,
  useInventoryCountRecords,
  useInventorySessionsData
} from './inventoryPanels/inventoryRoleData';

const ClerkInventoryScan = ({ userInfo, isActive = true }) => {
  const { joinedSessionId, joinedSession } = useInventorySessionsData(userInfo, { enabled: isActive });
  const { records, loading: recordsLoading, refresh: refreshRecords } = useInventoryCountRecords({
    sessionId: joinedSessionId,
    view: 'scans',
    enabled: Boolean(joinedSessionId) && isActive,
    refreshMs: 10000
  });
  const conditionOptions = useInventoryConditionRates(isActive);
  const devices = useDevices();
  const { toast, showToast } = usePanelToast();
  const [scannerReady, setScannerReady] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(null);
  const [cameraError, setCameraError] = useState('');
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [lastScannedValue, setLastScannedValue] = useState('');
  const [form, setForm] = useState({
    qrCodeString: '',
    observedCondition: '2',
    scannedLocation: '',
    remarks: ''
  });

  const recentRecords = useMemo(() => records.slice(0, 8), [records]);
  const scannerPaused = !scannerReady || previewLoading || saving || Boolean(preview);
  const isSecureCameraContext = typeof window === 'undefined'
    ? true
    : window.isSecureContext || ['localhost', '127.0.0.1'].includes(window.location.hostname);

  useEffect(() => {
    if (!devices.length || selectedDeviceId) return;

    const rearCamera = devices.find((device) => /back|rear|environment/i.test(device.label || ''));
    if (rearCamera?.deviceId) {
      setSelectedDeviceId(rearCamera.deviceId);
    }
  }, [devices, selectedDeviceId]);

  useEffect(() => {
    if (!joinedSessionId) {
      setScannerReady(false);
      setPreview(null);
      setCameraError('');
    }
  }, [joinedSessionId]);

  const resetScanForm = () => {
    setPreview(null);
    setCameraError('');
    setLastScannedValue('');
    setForm((current) => ({
      ...current,
      qrCodeString: '',
      scannedLocation: '',
      remarks: ''
    }));
  };

  const loadAssetPreview = async (rawValue, announceMessage = 'Asset preview loaded.') => {
    if (!joinedSessionId) {
      showToast('Join an inventory session first.', 'error');
      return;
    }

    const normalizedValue = String(rawValue || '').trim();
    if (!normalizedValue) {
      showToast('Enter or scan a QR code first.', 'error');
      return;
    }

    setPreviewLoading(true);
    try {
      const response = await axios.post(
        LARAVEL_API_URLS.inventoryCounts,
        {
          action: 'preview',
          session_id: Number(joinedSessionId),
          qr_code_string: normalizedValue
        },
        { withCredentials: true }
      );

      setForm((current) => ({ ...current, qrCodeString: normalizedValue }));
      setPreview(response.data || null);
      setCameraError('');
      showToast(response.data?.status_label || announceMessage);
    } catch (error) {
      setPreview(null);
      showToast(error?.response?.data?.message || 'Unable to preview the scanned asset.', 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handlePreviewLookup = async () => {
    await loadAssetPreview(form.qrCodeString, 'Asset preview loaded.');
  };

  const handleDetectedScan = async (detectedCodes) => {
    if (!Array.isArray(detectedCodes) || detectedCodes.length === 0) return;

    const detectedValue = String(detectedCodes[0]?.rawValue || '').trim();
    if (!detectedValue || detectedValue === lastScannedValue) return;

    setLastScannedValue(detectedValue);
    setForm((current) => ({ ...current, qrCodeString: detectedValue }));
    await loadAssetPreview(detectedValue, 'QR code captured. Asset preview loaded.');
  };

  const handleConfirmScan = async () => {
    if (!joinedSessionId) {
      showToast('Join an inventory session first.', 'error');
      return;
    }

    if (!String(form.qrCodeString).trim()) {
      showToast('Enter or scan a QR code first.', 'error');
      return;
    }

    setSaving(true);
    try {
      const response = await axios.post(
        LARAVEL_API_URLS.inventoryCounts,
        {
          action: 'scan',
          session_id: Number(joinedSessionId),
          qr_code_string: form.qrCodeString.trim(),
          observed_condition_rate_id: Number(form.observedCondition || 0) || null,
          scanned_location: form.scannedLocation.trim(),
          remarks: form.remarks.trim()
        },
        { withCredentials: true }
      );

      invalidateApiCache(LARAVEL_API_URLS.inventoryCounts);
      invalidateApiCache(LARAVEL_API_URLS.inventorySessions);
      showToast(response.data?.message || 'Asset scanned successfully.');
      resetScanForm();
      await refreshRecords();
    } catch (error) {
      showToast(error?.response?.data?.message || 'Unable to save scan record.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const startScanner = () => {
    if (!joinedSessionId) {
      showToast('Join an inventory session first.', 'error');
      return;
    }

    setCameraError('');
    setScannerReady(true);
  };

  const stopScanner = () => {
    setScannerReady(false);
    setCameraError('');
  };

  const scannerConstraints = selectedDeviceId
    ? { deviceId: selectedDeviceId }
    : { facingMode: 'environment' };

  return (
    <div className="app-container inventory-role-page">
      <InventoryToast toast={toast} />

      <InventoryPageHeader
        icon="fas fa-camera-retro"
        title="Scan Assets"
        subtitle={joinedSession
          ? `Recording scans for ${joinedSession.session_name}.`
          : 'Built for mobile-first scanning with a quick asset preview and observation form for each QR capture.'}
      />

      <div className="inventory-scan-layout">
        <div className="panel inventory-scanner-panel">
          <div className="inventory-scanner-box">
            <div className="inventory-scanner-copy">
              <span className="inventory-eyebrow">QR Scanner Area</span>
              <h3>{scannerReady ? 'Camera Scanner Ready' : 'Phone Camera Scanner'}</h3>
              <p>
                {scannerReady
                  ? 'Point the rear camera at the asset QR code. Once detected, the asset preview will load automatically.'
                  : 'Use your phone camera to scan QR codes, or fall back to manual entry if camera access is unavailable.'}
              </p>
            </div>
            <div className="inventory-scanner-graphic">
              <i className="fas fa-qrcode"></i>
            </div>
          </div>

          <div className="inventory-scan-toolbar">
            <button
              type="button"
              className={`btn ${scannerReady ? 'btn-gray' : 'btn-blue'}`}
              onClick={scannerReady ? stopScanner : startScanner}
              disabled={!joinedSessionId}
            >
              <i className={`fas ${scannerReady ? 'fa-stop' : 'fa-play'}`}></i> {scannerReady ? 'Stop Scanner' : 'Start Scanner'}
            </button>
            <InventoryStatusBadge
              label={joinedSessionId ? (joinedSession?.status_label || 'Active Session') : 'Waiting for Session'}
              tone={joinedSessionId ? 'blue' : 'yellow'}
            />
          </div>

          <div className="inventory-camera-shell">
            {scannerReady && joinedSessionId && isSecureCameraContext ? (
              <>
                <div className="inventory-camera-feed">
                  <Scanner
                    key={selectedDeviceId || 'environment'}
                    onScan={handleDetectedScan}
                    onError={(error) => {
                      const nextMessage = error?.message || 'Unable to access the camera on this device.';
                      setCameraError(nextMessage);
                    }}
                    constraints={scannerConstraints}
                    formats={['qr_code']}
                    paused={scannerPaused}
                    allowMultiple={false}
                    scanDelay={1200}
                    sound={false}
                    components={{
                      finder: true,
                      torch: true,
                      zoom: true
                    }}
                    styles={{
                      container: {
                        width: '100%',
                        borderRadius: '18px',
                        overflow: 'hidden',
                        background: '#0f172a'
                      },
                      video: {
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover'
                      }
                    }}
                  />
                </div>

                <div className="inventory-camera-meta">
                  <div className="form-group inventory-form-full">
                    <label htmlFor="camera-device">Camera</label>
                    <select
                      id="camera-device"
                      className="form-control"
                      value={selectedDeviceId}
                      onChange={(event) => setSelectedDeviceId(event.target.value)}
                    >
                      <option value="">Use rear camera</option>
                      {devices.map((device) => (
                        <option key={device.deviceId} value={device.deviceId}>
                          {device.label || `Camera ${device.deviceId.slice(0, 8)}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="inventory-inline-meta">
                    <span>Tip: keep the QR code fully inside the frame and hold the phone steady for a moment.</span>
                    <InventoryStatusBadge label={preview ? 'Paused after scan' : 'Scanning'} tone={preview ? 'yellow' : 'green'} />
                  </div>
                </div>
              </>
            ) : (
              <div className="inventory-scan-placeholder">
                {!joinedSessionId
                  ? 'Join a live session before using the camera scanner.'
                  : !scannerReady
                    ? 'Tap "Start Scanner" to open the phone camera.'
                    : !isSecureCameraContext
                      ? 'Camera access needs a secure context. Use localhost, HTTPS, or keep using manual entry for now.'
                      : 'The camera scanner is not available right now. Try again or use manual entry below.'}
              </div>
            )}

            {cameraError ? (
              <div className="inventory-scanner-warning">
                <i className="fas fa-exclamation-triangle"></i>
                <span>{cameraError}</span>
              </div>
            ) : null}
          </div>

          <div className="inventory-form-grid">
            <div className="form-group inventory-form-full">
              <label htmlFor="scan-qr-code">QR Code / Property Number</label>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <input
                  id="scan-qr-code"
                  className="form-control"
                  value={form.qrCodeString}
                  onChange={(event) => setForm((current) => ({ ...current, qrCodeString: event.target.value }))}
                  placeholder="Scanned value appears here automatically, or enter it manually"
                  style={{ flex: '1 1 260px' }}
                />
                <button type="button" className="btn btn-gray" onClick={handlePreviewLookup} disabled={!joinedSessionId || previewLoading}>
                  <i className="fas fa-search"></i> {previewLoading ? 'Loading...' : 'Preview Asset'}
                </button>
              </div>
              <small className="inventory-manual-note">Manual entry stays available even if the phone camera is blocked by the browser or network setup.</small>
            </div>
          </div>

          {preview ? (
            <div className="inventory-preview-card">
              <div className="panel-header-row">
                <h3>Asset Preview</h3>
                <InventoryStatusBadge label={preview.status_label || 'Ready to scan'} tone={getConditionTone(preview.status_label)} />
              </div>
              <div className="inventory-detail-list" style={{ marginTop: '12px' }}>
                <div><dt>Asset Name</dt><dd>{preview.asset_name || '-'}</dd></div>
                <div><dt>Property Number</dt><dd>{preview.property_number || preview.qr_code_string || '-'}</dd></div>
                <div><dt>Expected Location</dt><dd>{preview.expected_location || '-'}</dd></div>
                <div><dt>Current Recorded Condition</dt><dd>{preview.recorded_condition || '-'}</dd></div>
              </div>
              <div className="inventory-action-row" style={{ marginTop: '16px' }}>
                <button type="button" className="btn btn-gray" onClick={resetScanForm}>
                  <i className="fas fa-camera"></i> Scan Another Asset
                </button>
              </div>
            </div>
          ) : (
            <div className="inventory-scan-placeholder">
              {joinedSessionId
                ? 'Scan a QR code with the phone camera or enter a property number above. The preview loads before the record is saved.'
                : 'Join a live session and connect the scanner to begin recording physical count activity.'}
            </div>
          )}

          <div className="inventory-form-grid">
            <div className="form-group">
              <label htmlFor="observed-condition">Observed Condition</label>
              <select
                id="observed-condition"
                className="form-control"
                value={form.observedCondition}
                onChange={(event) => setForm((current) => ({ ...current, observedCondition: event.target.value }))}
              >
                {conditionOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="scanned-location">Scanned Location</label>
              <input
                id="scanned-location"
                className="form-control"
                value={form.scannedLocation}
                onChange={(event) => setForm((current) => ({ ...current, scannedLocation: event.target.value }))}
                placeholder="Enter observed location"
              />
            </div>

            <div className="form-group inventory-form-full">
              <label htmlFor="scan-remarks">Remarks</label>
              <textarea
                id="scan-remarks"
                className="form-control"
                rows="3"
                value={form.remarks}
                onChange={(event) => setForm((current) => ({ ...current, remarks: event.target.value }))}
                placeholder="Optional clerk observations"
              />
            </div>
          </div>

          <div className="inventory-action-row">
            <button type="button" className="btn btn-green" onClick={handleConfirmScan} disabled={!joinedSessionId || saving}>
              <i className="fas fa-check"></i> {saving ? 'Saving...' : 'Confirm Scan'}
            </button>
            <button type="button" className="btn btn-gray" onClick={resetScanForm}>
              <i className="fas fa-times"></i> Cancel
            </button>
          </div>
        </div>

        <div className="panel inventory-live-panel">
          <div className="panel-header-row">
            <h3>Recently Scanned Assets</h3>
            <InventoryStatusBadge label={`${recentRecords.length} in current feed`} tone="blue" />
          </div>

          {recordsLoading ? (
            <div className="inventory-table-state">Loading recent scans...</div>
          ) : recentRecords.length > 0 ? (
            <div className="inventory-notification-list">
              {recentRecords.map((record) => (
                <div className="inventory-notification-card" key={record.inventory_count_id}>
                  <div className="inventory-notification-head">
                    <strong>{record.asset_name || record.qr_code_string || 'Scanned asset'}</strong>
                    <InventoryStatusBadge
                      label={record.scan_status_label || 'Matched'}
                      tone={getConditionTone(record.scan_status_label)}
                    />
                  </div>
                  <p>
                    {record.property_number || record.qr_code_string || '-'} | {record.scanned_location_name || '-'} | {getConditionLabel(record)}
                  </p>
                  <small>{formatDateTime(record.scanned_at)}</small>
                </div>
              ))}
            </div>
          ) : (
            <InventoryEmptyState
              icon="fas fa-list-check"
              title="No scan feed yet"
              description="Confirmed scans for the joined session will appear here in real time."
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default ClerkInventoryScan;
