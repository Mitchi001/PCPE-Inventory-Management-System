import { useEffect, useRef } from 'react';
import { REQUEST_TYPE_META } from './assetRequestTypes';
import './AssetRequestModal.css';

export default function AssetRequestModal({ form, setForm, selectedAsset, assets = [], recipients = [], eligibleDisposalIds = [], errors = {}, saving, warning, message, onClose, onSubmit, revisionSource }) {
  const dialogRef = useRef(null);
  const assetId = Number(selectedAsset?.asset_id || form.asset_id);
  const canRequestDisposal = eligibleDisposalIds.includes(assetId);
  const meta = REQUEST_TYPE_META[form.request_type];
  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  const errorFor = name => errors[name] ? <small className="maint-field-error" role="alert">{errors[name]}</small> : null;
  return (
    <dialog ref={dialogRef} className="shared-asset-request-modal" aria-labelledby="asset-request-title"
      onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
      <form onSubmit={event => { event.preventDefault(); if (!saving && (form.request_type !== 'disposal_evaluation' || canRequestDisposal)) onSubmit(); }}>
        <div className="modal-header">
          <div><h3 id="asset-request-title">{revisionSource ? 'Revise & Resubmit' : 'New Asset Request'}</h3><p>{revisionSource ? `New request referencing REQ-${revisionSource.maintenance_log_id}. The original stays in your history.` : 'Submit a request for your assigned asset'}</p></div>
          <button type="button" className="close-btn" aria-label="Close request" disabled={saving} onClick={onClose}>&times;</button>
        </div>
        <div className="modal-body">
          {message && <div className="alert-message error" role="alert">{message}</div>}
          {warning && <div className="enduser-request-warning" role="status">{warning}</div>}
          {revisionSource && !assets.some(asset => Number(asset.asset_id) === assetId) && <div className="enduser-request-warning" role="status">The original asset is no longer available for requests. Choose an eligible assigned asset.</div>}
          {form.request_type === 'disposal_evaluation' && !canRequestDisposal && <div className="enduser-request-warning" role="status">This asset is not currently eligible for disposal evaluation. Select an available request type.</div>}
          <div className="form-group">
            <label htmlFor="request-asset">Asset <span className="text-red">*</span></label>
            {selectedAsset ? <input id="request-asset" className="form-control" readOnly value={`${selectedAsset.asset_name || 'Asset'} · ${selectedAsset.property_number || selectedAsset.asset_id}`} /> : (
              <select id="request-asset" className="form-control" required disabled={saving} value={form.asset_id} onChange={event => setForm(prev => ({ ...prev, asset_id: event.target.value, request_type: prev.request_type === 'disposal_evaluation' && !eligibleDisposalIds.includes(Number(event.target.value)) ? 'repair' : prev.request_type }))}>
                <option value="">Choose asset</option>
                {assets.map(asset => <option key={asset.asset_id} value={asset.asset_id}>{asset.asset_name || 'Asset'} · {asset.property_number || asset.asset_id}</option>)}
              </select>
            )}
            {errorFor('asset_id')}
          </div>
          <fieldset disabled={saving} className="shared-request-types">
            <legend>Request Type <span className="text-red">*</span></legend>
            <div className={`shared-request-type-grid ${canRequestDisposal ? 'four-options' : ''}`}>
              {Object.entries(REQUEST_TYPE_META).filter(([key]) => key !== 'disposal_evaluation' || canRequestDisposal).map(([key, type]) => (
                <button key={key} type="button" aria-pressed={form.request_type === key} className={form.request_type === key ? 'active' : ''}
                  onClick={() => setForm(prev => ({ ...prev, request_type: key, target_user_id: key === 'transfer' ? prev.target_user_id : '' }))}>
                  <i className={type.icon} aria-hidden="true"></i><span>{type.label}</span>
                </button>
              ))}
            </div>
          </fieldset>
          {form.request_type === 'transfer' && <div className="form-group">
            <label htmlFor="request-recipient">Transfer To <span className="text-red">*</span></label>
            <select id="request-recipient" className="form-control" required disabled={saving} value={form.target_user_id}
              onChange={event => setForm(prev => ({ ...prev, target_user_id: event.target.value }))}>
              <option value="">Select recipient</option>
              {recipients.map(user => <option key={user.user_id} value={user.user_id}>{[user.first_name, user.last_name].filter(Boolean).join(' ')} — {user.position || 'Position not specified'}</option>)}
            </select>
            {errorFor('target_user_id')}
          </div>}
          <div className="form-group">
            <label htmlFor="request-reason">{meta.descriptionLabel} <span className="text-red">*</span></label>
            <textarea id="request-reason" className="form-control" rows={5} required disabled={saving} value={form.description} placeholder={meta.descriptionPlaceholder} onChange={event => setForm(prev => ({ ...prev, description: event.target.value }))} />
            {errorFor('description') || errorFor('fault_type')}
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-gray" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-navy" disabled={saving || (form.request_type === 'disposal_evaluation' && !canRequestDisposal)}>{saving ? 'Submitting...' : revisionSource ? 'Submit Revised Request' : 'Submit Request'}</button>
        </div>
      </form>
    </dialog>
  );
}
