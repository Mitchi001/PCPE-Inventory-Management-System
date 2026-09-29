import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import './AssetDetailsModal.css';
import './IssuanceAssetDetails.css';

const displayDate = value => value ? String(value).slice(0, 10) : '-';
const displayMoney = value => value == null ? '-' : Number(value).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' });
const displayFund = value => ({ GF: 'General Fund (GF)', STF: 'Special Trust Fund (STF)' }[value] || value || '-');

export default function IssuanceAssetDetails({ assetId, onClose }) {
  const dialog = useRef(null);
  const [asset, setAsset] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(LARAVEL_API_URLS.assets, { withCredentials: true, signal: controller.signal })
      .then(response => {
        const records = [...(response.data.assets || []), ...(response.data.archived_assets || []), ...(response.data.registration_assets || [])];
        const record = records.find(row => Number(row.asset_id) === Number(assetId));
        if (!record) throw new Error('This asset record is no longer available.');
        setAsset(record);
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err.response?.data?.message || (err.response ? 'Unable to load asset details.' : err.message));
      });
    return () => controller.abort();
  }, [assetId, attempt]);

  const field = (label, value, wide = false) => <div key={label} className={`asset-view-item${wide ? ' asset-view-item-wide' : ''}`}><span className="asset-view-label">{label}</span><strong>{value || '-'}</strong></div>;

  return createPortal(<dialog ref={dialog} className="modal-card asset-view-modal asset-details-readable issuance-asset-dialog" aria-labelledby="issuance-asset-title" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => {
    if (event.target !== event.currentTarget) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
  }}>
    <header className="modal-header">
      <div className="asset-view-title-block">
        <h3 id="issuance-asset-title">Asset Details{asset?.asset_name ? ` — ${asset.asset_name}` : ''}</h3>
        {asset && <div className="asset-view-title-meta"><span>{asset.property_number || '-'}</span><span>{asset.condition_label || 'Condition not recorded'}</span></div>}
      </div>
      <button type="button" className="close-btn" aria-label="Close asset details" onClick={onClose}>&times;</button>
    </header>
    <div className="modal-body">
      {error ? <p role="alert">{error} <button type="button" className="btn-reset-light" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry</button></p> : !asset ? <p role="status">Loading asset details...</p> : <div className="asset-view-layout">
        <aside className="asset-view-photo-panel">
          {asset.asset_image_url ? <img className="asset-view-image" src={asset.asset_image_url} alt={asset.asset_name || 'Asset'} /> : <div className="asset-view-image-placeholder"><i className="fas fa-image" aria-hidden="true"></i><span>No item picture</span></div>}
          <div className="asset-view-photo-identity">
            <div><span>Description</span><strong>{asset.description || '-'}</strong></div>
            <div><span>Serial Number</span><strong>{asset.serial_number || asset.serial_no || '-'}</strong></div>
            <div><span>Classification</span><strong>{asset.classification_name || '-'}</strong></div>
          </div>
        </aside>
        <div className="asset-view-grid">
          <div className="asset-view-section-title">Acquisition</div>
          {field('Fund', displayFund(asset.fund_source))}
          {field('Asset Value', displayMoney(asset.asset_value))}
          {field('Unit of Measure', asset.unit_of_measure)}
          {field('Date Acquired', displayDate(asset.date_acquired))}
          {field('Supplier', asset.supplier_name)}
          <div className="asset-view-section-title">Assignment</div>
          {field('Current Holder', asset.current_holder_name)}
          {field('ICS / PAR Reference', asset.current_reference_number)}
          {field('Date Issued', displayDate(asset.current_date_issued))}
          {field('Office', asset.office_name)}
          {field('Location', asset.location_name)}
          {field('Department', asset.department_name)}
          <div className="asset-view-section-title">Inspection</div>
          {field('Active Assignment', asset.active_inspection_status)}
          {field('Latest Inspection', displayDate(asset.latest_inspection_date))}
          {field('Observed Condition', asset.latest_inspection_condition)}
          {field('Latest Findings', asset.latest_inspection_findings, true)}
          {asset.components?.length > 0 && <>
            <div className="asset-view-section-title">Components</div>
            <div className="asset-view-components">{asset.components.map(component => <div className="asset-view-component" key={component.asset_component_id}>
              {component.component_image_url ? <img className="asset-table-thumb" src={component.component_image_url} alt={component.component_name || 'Component'} /> : <span className="asset-component-image-placeholder">-</span>}
              <strong>{component.component_name}</strong><span>Qty {component.quantity || 1}</span>
              <small>{[component.serial_number, component.description].filter(Boolean).join(' - ') || '-'}</small>
            </div>)}</div>
          </>}
        </div>
      </div>}
    </div>
    <footer className="modal-footer"><button type="button" className="btn btn-gray" onClick={onClose}>Close</button></footer>
  </dialog>, document.body);
}
