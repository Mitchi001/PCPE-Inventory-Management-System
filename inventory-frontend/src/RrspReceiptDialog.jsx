import { useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import ReturnDetailsDialog from './ReturnDetailsDialog.jsx';
import { buildRrspHtml, buildRrspPdf, RRSP_STYLES } from './rrspReport.js';

export default function RrspReceiptDialog({ receiptId, onClose }) {
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    axios.get(LARAVEL_API_URLS.returnReceipts, { params: { id: receiptId }, withCredentials: true, signal: controller.signal })
      .then(({ data }) => setReceipt(data.receipt))
      .catch(err => { if (!controller.signal.aborted) setError(err.response?.data?.message || 'Unable to load receipt.'); });
    return () => controller.abort();
  }, [receiptId, attempt]);
  const download = () => {
    try { buildRrspPdf(receipt).save(`${receipt.receipt_number}.pdf`); }
    catch { setError('Unable to create the PDF. Please try again.'); }
  };
  const print = () => {
    const popup = window.open('', '_blank', 'width=950,height=800');
    if (!popup) { setError('Allow pop-ups to print this receipt.'); return; }
    popup.opener = null;
    popup.document.write(`<!doctype html><html><head><title>RRSP Annex A.6</title><style>${RRSP_STYLES}</style></head><body>${buildRrspHtml(receipt)}</body></html>`);
    popup.document.close(); popup.focus(); popup.print();
  };
  return <ReturnDetailsDialog title={receipt?.receipt_number || 'RRSP (Annex A.6)'} subtitle="Saved receipt of returned semi-expendable property" onClose={onClose}
    actions={receipt && <><button type="button" className="return-details-button" onClick={print}>Print</button><button type="button" className="return-details-button primary" onClick={download}>Download PDF</button></>}>
    {error && <p role="alert">{error} {!receipt && <button type="button" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry</button>}</p>}
    {!receipt && !error && <p role="status">Loading receipt...</p>}
    {receipt && <><p className="return-details-muted">Saved at physical handover. Names and dates are preserved; signatures are completed on the printed form.</p><style>{RRSP_STYLES}</style><div style={{ overflowX: 'auto' }} dangerouslySetInnerHTML={{ __html: buildRrspHtml(receipt) }} /></>}
  </ReturnDetailsDialog>;
}
