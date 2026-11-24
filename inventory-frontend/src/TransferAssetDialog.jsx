import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { personName, transferErrors, transferPayload, transferPhotoUrl, transferRecipients } from './assetTransfer';
import { LARAVEL_API_URLS } from './api';
import './TransferAssetDialog.css';

export default function TransferAssetDialog({ asset, users, onClose, onGenerateReference, onLoadPhoto, onSubmit, onOpenRequest }) {
  const dialog = useRef(null);
  const searchInput = useRef(null);
  const reviewTitle = useRef(null);
  const errorBox = useRef(null);
  const generation = useRef(null);
  const saving = useRef(false);
  const [step, setStep] = useState('details');
  const [search, setSearch] = useState('');
  const [recipientId, setRecipientId] = useState('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [handover, setHandover] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [openRequestId, setOpenRequestId] = useState(asset.open_transfer_request_id || null);
  const [failedImage, setFailedImage] = useState('');
  const [photo, setPhoto] = useState({ asset_image: asset.asset_image, asset_image_url: asset.asset_image_url, checked: false, error: '' });
  const [photoAttempt, setPhotoAttempt] = useState(0);
  const imageUrl = transferPhotoUrl(photo, LARAVEL_API_URLS.issuance);
  const eligible = transferRecipients(users, asset.user_id);
  const recipients = transferRecipients(users, asset.user_id, search);
  const recipient = eligible.find(user => String(user.user_id) === recipientId);
  const visibleRecipients = recipient && !recipients.includes(recipient) ? [recipient, ...recipients] : recipients;
  const referenceType = ['ICS', 'PAR'].includes(asset.reference_type) ? asset.reference_type : '';
  const dirty = !!(recipientId || reference || reason || handover);

  useEffect(() => {
    const controller = new AbortController();
    onLoadPhoto(asset.asset_id, controller.signal)
      .then(result => { if (!controller.signal.aborted) setPhoto({ ...result, checked: true, error: '' }); })
      .catch(error => {
        if (!controller.signal.aborted) setPhoto(previous => ({ ...previous, checked: true, error: error.response?.data?.message || 'Unable to load the asset photo.' }));
      });
    return () => controller.abort();
  }, [asset.asset_id, onLoadPhoto, photoAttempt]);

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    searchInput.current?.focus();
    return () => {
      generation.current?.abort();
      element.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (step === 'review') reviewTitle.current?.focus();
    else searchInput.current?.focus();
  }, [step]);

  useEffect(() => {
    if (!dirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const canClose = () => !saving.current && (!dirty || window.confirm('Discard the unsaved transfer details?'));
  const trapFocus = event => {
    if (event.key !== 'Tab') return;
    const controls = [...dialog.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')]
      .filter(element => element.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (!first) { event.preventDefault(); dialog.current.focus(); return; }
    if (event.shiftKey && (document.activeElement === first || !controls.includes(document.activeElement))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || !controls.includes(document.activeElement))) { event.preventDefault(); first.focus(); }
  };
  const close = () => { if (canClose()) onClose(); };
  const openRequest = () => { if (canClose()) onOpenRequest(openRequestId); };
  const chooseRecipient = value => {
    generation.current?.abort();
    generation.current = null;
    setGenerating(false);
    setRecipientId(value);
    setReference('');
    setHandover(false);
    setErrors({});
    setMessage('');
  };
  const generate = async () => {
    if (!recipient || !referenceType || generating || busy) return;
    if (reference.trim() && !window.confirm('Replace the entered reference with a generated reference?')) return;
    const controller = new AbortController();
    generation.current = controller;
    setGenerating(true);
    setMessage('');
    try {
      const result = await onGenerateReference(referenceType, recipient.user_id, controller.signal);
      if (controller.signal.aborted) return;
      if (!result) throw new Error('Unable to generate a reference. Enter it manually or retry.');
      setReference(result);
      setErrors(previous => ({ ...previous, reference: '' }));
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error.response?.data?.message || error.message || 'Unable to generate a reference. Enter it manually or retry.');
    } finally {
      if (generation.current === controller) { generation.current = null; setGenerating(false); }
    }
  };
  const review = event => {
    event.preventDefault();
    const nextErrors = transferErrors(asset, recipient, reference, reason);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      requestAnimationFrame(() => dialog.current?.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }
    setMessage('');
    setHandover(false);
    setStep('review');
  };
  const complete = async event => {
    event.preventDefault();
    if (saving.current || !handover || openRequestId) return;
    saving.current = true;
    setBusy(true);
    setMessage('');
    try {
      await onSubmit(transferPayload(asset, recipient, reference, reason, handover));
    } catch (error) {
      const response = error.response?.data;
      setMessage(response?.message || error.message || 'Unable to save the transfer. Your details are retained; retry when ready.');
      if (response?.transfer_request_id) setOpenRequestId(response.transfer_request_id);
      const fields = response?.errors || {};
      const mapped = { recipient: fields.new_user_id?.[0], reference: fields.accountability_reference_number_transfer?.[0], reason: fields.remarks?.[0] };
      if (Object.values(mapped).some(Boolean)) { setErrors(mapped); setStep('details'); }
      setHandover(false);
      requestAnimationFrame(() => errorBox.current?.focus());
    } finally {
      saving.current = false;
      if (dialog.current?.open) setBusy(false);
    }
  };
  const fieldError = name => errors[name] && <small id={`transfer-${name}-error`} className="transfer-field-error">{errors[name]}</small>;
  const heading = step === 'review' ? 'Review transfer' : 'Transfer asset';

  return createPortal(<dialog ref={dialog} className="transfer-asset-dialog" aria-labelledby="transfer-dialog-title" tabIndex={-1} onKeyDown={trapFocus}
    onCancel={event => { event.preventDefault(); if (step === 'review' && !saving.current) { setStep('details'); setHandover(false); } else close(); }}>
    <form onSubmit={step === 'details' ? review : complete} noValidate>
      <header className="modal-header">
        <div><h3 id="transfer-dialog-title" ref={reviewTitle} tabIndex={-1}>{heading}</h3><p>{step === 'details' ? 'Choose the new accountable person and prepare the transfer details.' : 'Verify these details before changing accountability.'}</p></div>
        <button type="button" className="close-btn" aria-label="Close transfer" disabled={busy} onClick={close}>&times;</button>
      </header>
      <div className="modal-body">
        <div className="transfer-dialog-layout">
        <div className="transfer-main-panel">
        {message && <div ref={errorBox} tabIndex={-1} className="transfer-message" role="alert">{message}</div>}
        {openRequestId && <div className="transfer-message" role="status">This asset has an open transfer request (TR-{openRequestId}). Review that request to continue.<br /><button type="button" className="btn btn-gray" disabled={busy} onClick={openRequest}>Open transfer request</button></div>}
        {!referenceType && <p className="transfer-message" role="alert">Document type unavailable. Close this dialog and refresh the issuance list before transferring.</p>}
        {step === 'details' ? <fieldset disabled={busy || !!openRequestId} className="transfer-fields">
          <div className="form-group">
            <label htmlFor="transfer-recipient-search">Find recipient</label>
            <input ref={searchInput} id="transfer-recipient-search" type="search" className="form-control" placeholder="Search by name, office, or position" value={search} onChange={event => setSearch(event.target.value)} />
            <label htmlFor="transfer-recipient">New accountable person *</label>
            <select id="transfer-recipient" className="form-control" required value={recipientId} onChange={event => chooseRecipient(event.target.value)} aria-invalid={!!errors.recipient} aria-describedby={`transfer-recipient-help${errors.recipient ? ' transfer-recipient-error' : ''}`}>
              <option value="">Choose a recipient</option>
              {visibleRecipients.map(user => <option key={user.user_id} value={user.user_id}>{personName(user)} — {user.office_name || 'Office not recorded'}</option>)}
            </select>
            <small id="transfer-recipient-help">{recipient ? `Selected: ${personName(recipient)} · ${recipient.office_name || 'Office not recorded'}${recipient.position ? ` · ${recipient.position}` : ''}` : 'Active End Users are available; the current holder is excluded.'}</small>
            {fieldError('recipient')}
            {!recipients.length && <p role="status">{eligible.length ? 'No recipients match this search.' : 'No other active End Users are available.'} {search && <button type="button" className="transfer-text-button" onClick={() => setSearch('')}>Clear search</button>}</p>}
          </div>
          <div className="form-group">
            <label htmlFor="transfer-reference">New {referenceType || 'accountability'} reference number *</label>
            <div className="transfer-reference-row"><input id="transfer-reference" className="form-control" required maxLength={100} disabled={generating || !recipient} value={reference} placeholder={generating ? 'Generating reference…' : `Enter a new ${referenceType || 'document'} number`} onChange={event => { setReference(event.target.value); setErrors(previous => ({ ...previous, reference: '' })); }} aria-invalid={!!errors.reference} aria-describedby={`transfer-reference-help${errors.reference ? ' transfer-reference-error' : ''}`} />
              <button type="button" className="btn btn-gray" disabled={!recipient || !referenceType || generating} onClick={generate}>{generating ? 'Generating…' : 'Generate reference'}</button></div>
            <small id="transfer-reference-help">The transfer keeps the active issuance’s {referenceType || 'document'} type. Generated numbers can be edited and are checked again when saved.</small>
            {fieldError('reference')}
          </div>
          <div className="form-group">
            <label htmlFor="transfer-reason">Reason for transfer *</label>
            <textarea id="transfer-reason" className="form-control" rows={3} required maxLength={4000} placeholder="For example: Reassignment to the Accounting Office" value={reason} onChange={event => { setReason(event.target.value); setErrors(previous => ({ ...previous, reason: '' })); }} aria-invalid={!!errors.reason} aria-describedby={`transfer-reason-help${errors.reason ? ' transfer-reason-error' : ''}`} />
            <small id="transfer-reason-help">Explain why the asset is moving to the new accountable person.</small>
            {fieldError('reason')}
          </div>
        </fieldset> : <section className="transfer-review" aria-label="Transfer details">
          <div className="transfer-holders"><div><small>From</small><strong>{personName(asset)}</strong></div><span aria-hidden="true">→</span><div><small>To</small><strong>{personName(recipient)}</strong><small>{recipient?.office_name || 'Office not recorded'}</small></div></div>
          <dl><div><dt>New {referenceType} reference</dt><dd>{reference.trim()}</dd></div><div><dt>Reason for transfer</dt><dd className="transfer-reason-text">{reason.trim()}</dd></div></dl>
          <p>Completing this transfer closes the current issuance, assigns accountability to {personName(recipient)}, and creates the new {referenceType} form.</p>
          <label className="transfer-handover" htmlFor="transfer-handover"><input id="transfer-handover" type="checkbox" checked={handover} disabled={busy || !!openRequestId} onChange={event => setHandover(event.target.checked)} /><span>I confirm that physical handover and the required accountability documentation are complete.</span></label>
        </section>}
        </div>
        <aside className="transfer-asset-panel" aria-label="Selected asset">
          <div className="transfer-asset-photo">
            {imageUrl && failedImage !== imageUrl ? <img className="transfer-asset-image" src={imageUrl} alt={`${asset.asset_name || 'Asset'}${asset.property_number ? ` (${asset.property_number})` : ''}`} onError={() => setFailedImage(imageUrl)} /> : <div className="transfer-photo-placeholder">
              <svg viewBox="0 0 48 48" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="6" y="7" width="36" height="34" rx="4" /><circle cx="17" cy="18" r="4" /><path d="m7 35 10-10 8 8 7-9 9 11" /></svg>
              <span role="status">{photo.error || (!photo.checked ? 'Loading asset photo…' : imageUrl ? 'Asset photo unavailable' : 'No asset photo')}</span>
              {photo.error && <button type="button" className="transfer-text-button" disabled={busy} onClick={() => { setPhoto(previous => ({ ...previous, checked: false, error: '' })); setPhotoAttempt(value => value + 1); }}>Retry photo</button>}
            </div>}
          </div>
          <section className="transfer-asset-summary" aria-label="Asset details">
          <h4>{asset.asset_name || 'Asset'} <span>{asset.property_number || 'Property number not recorded'}</span></h4>
          <p>{asset.description || asset.asset_description || 'Description not recorded'}</p>
          <dl><div><dt>Current holder</dt><dd>{personName(asset)}</dd></div><div><dt>Asset office</dt><dd>{asset.office_name || 'Office not recorded'}</dd></div><div><dt>Current {referenceType || 'document'} reference</dt><dd>{asset.accountability_reference_number || 'Not recorded'}</dd></div></dl>
          </section>
        </aside>
        </div>
      </div>
      <footer className="modal-footer">
        <button type="button" className="btn btn-gray" disabled={busy} onClick={step === 'review' ? () => { setStep('details'); setHandover(false); } : close}>{step === 'review' ? 'Back to details' : 'Cancel'}</button>
        <button type="submit" className="btn btn-green" disabled={busy || generating || !!openRequestId || !referenceType || (step === 'review' && !handover)}>{busy ? 'Completing transfer…' : step === 'review' ? 'Complete transfer & view form' : 'Review transfer'}</button>
      </footer>
    </form>
  </dialog>, document.body);
}
