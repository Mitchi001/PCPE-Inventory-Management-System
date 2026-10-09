import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import './IssuanceFormPreview.css';

const money = value => Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fund = item => item?.fund_source ?? item?.fund_cluster ?? '';
const date = value => value ? String(value).slice(0, 10) : '';

function FormPage({ form, items, page, pages }) {
  const ics = form.reference_type === 'ICS';
  const transient = form.provenance?.kind === 'legacy_current_data_reconstruction';
  const reconstructed = transient || form.legacy === true;
  const signer = (person, label) => <div className="issuance-form-signer"><p>{label}</p><div className="issuance-signature">{person.name}</div><small>{reconstructed ? 'Name from available records; original signature unverified' : 'Signature over Printed Name'}</small><div>{person.position || '\u00a0'}</div><small>{reconstructed ? 'Position from available records; original position / office unverified' : 'Position / Office'}</small><div className="issuance-sign-date">{reconstructed ? '\u00a0' : form.date_issued}</div><small>{reconstructed ? 'Original signing / acknowledgement date unknown' : 'Date'}</small></div>;
  return <article className="issuance-form-paper">
    <div className="issuance-form-provenance" data-provenance={transient ? 'transient' : form.legacy ? 'saved-legacy' : 'saved'}>
      <strong>{transient ? 'LEGACY CURRENT-DATA RECONSTRUCTION' : form.legacy ? 'SAVED SNAPSHOT — PREVIOUS LEGACY RECONSTRUCTION' : 'SAVED SNAPSHOT'}</strong>
      {transient && <p>{form.provenance.notice}</p>}
      {form.legacy && !transient && <p>Previously reconstructed from available records — not an original issuance-time snapshot or proof of signed acknowledgement.</p>}
      {reconstructed && <p>Values and names come from available records; original asset values, signer positions, offices and signatures are unverified.</p>}
      <p>Recorded issuance date: {form.date_issued || 'Unknown'}</p>
      {transient && <p>View generated at: {form.provenance.generated_at}</p>}
    </div>
    <p className="issuance-appendix">Appendix {ics ? '59' : '71'}</p>
    <h2>{ics ? 'INVENTORY CUSTODIAN SLIP' : 'PROPERTY ACKNOWLEDGEMENT RECEIPT'}</h2>
    <div className="issuance-form-meta"><span>Entity Name: <strong>{form.entity_name}</strong></span><span>{form.reference_type} No.: <strong>{form.reference_number}</strong></span></div>
    <p>Fund Cluster: {fund(items[0]) || '____________________'}</p>
    <table><colgroup>{(ics ? [6, 7, 12, 12, 33, 16, 14] : [7, 8, 35, 20, 15, 15]).map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup><thead>{ics ? <><tr><th rowSpan="2">Quantity</th><th rowSpan="2">Unit</th><th colSpan="2">Amount</th><th rowSpan="2">Description</th><th rowSpan="2">Inventory Item No.</th><th rowSpan="2">Estimated Useful Life</th></tr><tr><th>Unit Cost</th><th>Total Cost</th></tr></> : <tr><th>Quantity</th><th>Unit</th><th>Description</th><th>Property Number</th><th>Date Acquired</th><th>Amount</th></tr>}</thead>
      <tbody>{items.map(item => <tr key={item.asset_id}><td>{item.quantity}</td><td>{item.unit}</td>{ics && <><td className="issuance-money">{money(item.amount)}</td><td className="issuance-money">{money(item.amount * item.quantity)}</td></>}<td className="issuance-item-description">{item.description}</td><td>{item.property_number}</td>{ics ? <td>{item.useful_life}</td> : <><td>{date(item.date_acquired)}</td><td className="issuance-money">{money(item.amount)}</td></>}</tr>)}
      {Array.from({ length: Math.max(0, 8 - items.length) }, (_, index) => <tr className="issuance-blank-row" key={`blank-${index}`}>{Array.from({ length: ics ? 7 : 6 }, (_, cell) => <td key={cell}>&nbsp;</td>)}</tr>)}
      <tr><td colSpan={ics ? 3 : 5}>Page total</td><td className="issuance-money">{money(items.reduce((sum, item) => sum + Number(item.amount) * item.quantity, 0))}</td>{ics && <td colSpan="3" />}</tr>
      </tbody></table>
    <div className="issuance-form-signers">{ics ? <>{signer(form.issued_by, 'Received from:')}{signer(form.issued_to, 'Received by:')}</> : <>{signer(form.issued_to, 'Received by:')}{signer(form.issued_by, 'Issued by:')}</>}</div>
    {pages > 1 && <p className="issuance-form-page-number">Page {page} of {pages} ? {form.reference_number}</p>}
  </article>;
}

export default function IssuanceFormPreview({ documentIds, onClose }) {
  const [forms, setForms] = useState([]);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const dialog = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all(documentIds.map(document_id => axios.get(LARAVEL_API_URLS.issuance, { params: { mode: 'form', document_id }, withCredentials: true, signal: controller.signal })))
      .then(results => setForms(results.map(result => result.data)))
      .catch(err => { if (!controller.signal.aborted) setError(err.response?.status < 500 ? (err.response?.data?.message || 'Unable to load the issuance form. Please retry.') : 'Unable to load the issuance form. Please retry or contact the administrator.'); });
    return () => controller.abort();
  }, [documentIds, attempt]);
  useEffect(() => {
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    return () => { document.body.style.overflow = overflow; if (trigger?.isConnected) trigger.focus(); };
  }, []);
  const keyboard = event => {
    if (event.key === 'Escape') onClose();
    if (event.key !== 'Tab') return;
    const buttons = [...dialog.current.querySelectorAll('button:not(:disabled)')];
    const first = buttons[0], last = buttons.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  const pages = forms.flatMap(form => {
    const groups = form.items.reduce((result, item) => {
      const key = fund(item);
      (result[key] ||= []).push(item);
      return result;
    }, {});
    const chunks = Object.values(groups).flatMap(items => Array.from({ length: Math.ceil(items.length / 8) }, (_, i) => items.slice(i * 8, i * 8 + 8)));
    return chunks.map((items, index) => <FormPage key={`${form.document_id}-${index}`} form={form} items={items} page={index + 1} pages={chunks.length} />);
  });
  return createPortal(<div className="issuance-form-overlay" onClick={onClose}><section className="issuance-form-dialog" role="dialog" aria-modal="true" aria-labelledby="issuance-form-title" ref={dialog} tabIndex={-1} onKeyDown={keyboard} onClick={event => event.stopPropagation()}>
    <header><h2 id="issuance-form-title">ICS / PAR Form</h2><div><button className="btn btn-navy" disabled={!forms.length || !!error} onClick={() => window.print()}>Print / Save PDF</button><button className="btn-reset-light" onClick={onClose}>Close</button></div></header>
    <div className="issuance-form-content">{error ? <p role="alert">{error} <button onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry</button></p> : !forms.length ? <p role="status">Loading issuance form?</p> : <>
      <p className="issuance-form-help">Print for signing. Blank fields can be completed before signing. This preview does not record a signed acknowledgement.</p>
      {pages}</>}</div>
  </section></div>, document.body);
}
