import PaginatedTable from './PaginatedTable';
import { useEffect, useRef } from 'react';

export default function IssuanceConfirmation({ review, submitting, onBack, onConfirm }) {
  const dialog = useRef(null);
  const confirming = useRef(false);
  useEffect(() => {
    dialog.current?.focus();
  }, []);
  const keyboard = event => {
    if (event.key === 'Escape' && !submitting) onBack();
    if (event.key !== 'Tab') return;
    const buttons = [...dialog.current.querySelectorAll('button:not(:disabled)')];
    const first = buttons[0], last = buttons.at(-1);
    if (!first) { event.preventDefault(); return; }
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  const confirm = async () => {
    if (confirming.current || submitting) return;
    confirming.current = true;
    try { await onConfirm(); } finally { confirming.current = false; }
  };
  return <div className="modal-overlay confirm-overlay">
    <section className="modal-card issue-modal-card" role="dialog" aria-modal="true" aria-labelledby="issuance-confirm-title" tabIndex={-1} ref={dialog} onKeyDown={keyboard}>
      <div className="modal-header"><h3 id="issuance-confirm-title">Confirm Issuance</h3></div>
      <div className="modal-body" style={{ overflowY: 'auto', maxHeight: '65vh' }}>
        <p>Issue {review.assets.length === 1 ? 'this asset' : 'these assets'} to <strong>{review.recipient}</strong> and generate the accountability form?</p>
        <div style={{ overflowX: 'auto' }}><PaginatedTable className="custom-table">
          <thead><tr><th>Asset</th><th>Fund</th><th>ICS / PAR Reference</th></tr></thead>
          <tbody>{review.assets.map(asset => <tr key={asset.id}>
            <td><strong>{asset.name}</strong><br />{asset.propertyNumber || 'No property number'}</td>
            <td>{asset.fund}</td><td>{asset.referenceType}<br />{asset.reference}</td>
          </tr>)}</tbody>
        </PaginatedTable></div>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-gray" disabled={submitting} onClick={onBack}>Go Back</button>
        <button type="button" className="btn btn-green" disabled={submitting} onClick={confirm}>{submitting ? 'Saving...' : 'Confirm Issuance'}</button>
      </div>
    </section>
  </div>;
}
