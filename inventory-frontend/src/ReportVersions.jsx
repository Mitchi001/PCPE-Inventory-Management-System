import { useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import './ReportImprovements.css';

export default function ReportVersions({ summarize }) {
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async (number = 1) => {
    setBusy(true); setError('');
    try { setPage((await axios.get(LARAVEL_API_URLS.reports, { withCredentials: true, params: { mode: 'versions', page: number } })).data); }
    catch (err) { setError(err.response?.data?.message || 'Unable to load report versions.'); }
    finally { setBusy(false); }
  };
  const download = async id => {
    setBusy(true); setError('');
    try {
      const report = (await axios.get(LARAVEL_API_URLS.reports, { withCredentials: true, params: { mode: 'versions', snapshot_id: id } })).data;
      const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = `inventory-report-${id}-revision-${report.meta.revision_number}.json`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(err.response?.data?.message || 'Unable to retrieve report version.'); }
    finally { setBusy(false); }
  };
  const pdf = async id => {
    setBusy(true); setError('');
    try {
      const report = (await axios.get(LARAVEL_API_URLS.reports, { withCredentials: true, params: { mode: 'versions', snapshot_id: id } })).data;
      const { buildReportPdf } = await import('./reportPdf');
      const { rpcspAccountability } = await import('./rpcspReport');
      const fields = report.presentation || {};
      const semi = report.meta.report_type === 'physical_count_rpcsp';
      const saved = buildReportPdf({ ...fields, versionLabel: report.meta.version_label,
        semiExpendable: semi, summary: Boolean(fields.summary),
        rows: fields.summary ? summarize(report.rows, report.classifications) : report.rows,
        year: report.meta.year, asAt: `December 31, ${report.meta.year}`, fundCluster: report.criteria?.fund_source,
        preparedBy: fields.summaryPreparedBy, approvedBy: fields.summary ? fields.summaryApprovedBy : fields.approvedBy,
        accountabilityDetails: semi ? rpcspAccountability(fields) : fields.accountabilityDetails,
      });
      saved.save(`preserved-inventory-report-${id}.pdf`);
    } catch (err) { setError(err.response?.data?.message || 'Unable to export preserved version.'); }
    finally { setBusy(false); }
  };
  return <details className="report-saved-versions" onToggle={event => { if (event.currentTarget.open && !page && !busy && !error) load(); }}>
    <summary>Saved report versions <span>Previous final exports</span></summary>
    <div className="report-saved-versions-body">
      <div className="report-saved-versions-head"><p>Saved versions keep the report data, filters, and signatories used at export. Later corrections do not change these records.</p><button type="button" disabled={busy} onClick={() => load()}>{busy ? 'Loading...' : 'Refresh versions'}</button></div>
      {error && <p role="alert" className="report-error-inline">{error}</p>}
      {page?.data?.length === 0 && <p>No saved versions yet. A final export creates a saved version.</p>}
      {page?.data?.length > 0 && <><div className="report-saved-versions-table"><table className="report-review-table"><thead><tr><th>Report</th><th>Inventory / Revision</th><th>Generated</th><th>Created by</th><th>Downloads</th></tr></thead><tbody>{page.data.map(row => <tr key={row.id}>
        <td><strong>Report #{row.id}</strong><small>{row.report_type === 'physical_count_rpcsp' ? 'RPCSP (Annex A.8)' : 'Physical count PPE / Summary'}</small></td>
        <td>Session #{row.inventory_count_session_id}<small>Revision {row.revision_number}</small></td>
        <td>{row.created_at ? new Date(row.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not recorded'}</td>
        <td>{row.created_by_user_id ? `User #${row.created_by_user_id}` : 'Not recorded'}</td>
        <td><div className="report-saved-downloads"><button type="button" disabled={busy} onClick={() => pdf(row.id)}>Saved PDF</button><button type="button" disabled={busy} onClick={() => download(row.id)}>Report data (JSON)</button></div></td>
      </tr>)}</tbody></table></div>
      <div className="report-saved-pagination"><button type="button" disabled={busy || page.current_page <= 1} onClick={() => load(page.current_page - 1)}>Previous</button><span>Page {page.current_page} of {page.last_page}</span><button type="button" disabled={busy || page.current_page >= page.last_page} onClick={() => load(page.current_page + 1)}>Next</button></div></>}
    </div>
  </details>;
}
