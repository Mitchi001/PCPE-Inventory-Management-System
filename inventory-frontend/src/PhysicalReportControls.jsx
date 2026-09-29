import { useState } from 'react';
import ReturnDetailsDialog from './ReturnDetailsDialog.jsx';
import PaginatedTable from './PaginatedTable.jsx';
import { physicalReportReadiness, pendingPhysicalRows } from './reportReadiness.js';
import './ReportImprovements.css';

export default function PhysicalReportControls({ meta, rows, loading, error, filters, onFilter, classifications, funds, onRefresh, onReset, summary, fields, onField, entity }) {
  const [review, setReview] = useState(false);
  const readiness = physicalReportReadiness(meta, loading, error);
  const pending = pendingPhysicalRows(rows);
  const missing = fields.filter(field => !String(field.value || '').trim());
  return <>
    <section className={`physical-report-readiness ${readiness.tone}`} aria-label="Report readiness" aria-busy={loading}>
      <div className="physical-report-readiness-copy" role="status"><strong>{readiness.title}</strong><p>{readiness.detail}</p></div>
      <div className="physical-report-counts">
        <div><span>Inventory for selected year</span><strong>{loading ? 'Checking…' : meta?.session_name || 'Not available'}</strong></div>
        <div><span>Pending in entire session</span><strong>{loading || meta?.unresolved_count == null ? '—' : meta.unresolved_count}</strong></div>
        <div><span>Assets matching report filters</span><strong>{loading ? '—' : rows.length}</strong></div>
      </div>
      <div className="physical-report-readiness-foot"><p>Search, classification, and fund filters change the exported rows. Final export requires verification across the entire session.</p>
        <button type="button" disabled={loading || Boolean(error) || !pending.length} onClick={() => setReview(true)}>Review pending in results{!loading && pending.length > 0 ? ` (${pending.length})` : ''}</button>
      </div>
    </section>
    <section className="physical-report-setup" aria-label="Report setup">
      <div className="physical-report-filter-grid">
        <label className="physical-report-search">Search assets<input type="search" placeholder="Article, description, or property number" value={filters.search} onChange={e => onFilter('search', e.target.value)} /></label>
        <label>PPE classification<select value={filters.classification} onChange={e => onFilter('classification', e.target.value)}><option value="">All PPE classifications</option>{classifications.map(item => <option key={item.classification_id} value={item.classification_id}>{item.classification_name}</option>)}</select></label>
        <label>Fund cluster<select value={filters.fund} onChange={e => onFilter('fund', e.target.value)}><option value="">All fund clusters</option>{funds.map(fund => <option key={fund} value={fund}>{fund}</option>)}</select></label>
        <label>Report year<input type="number" min="2000" max="2100" value={filters.year} onChange={e => onFilter('year', e.target.value)} /></label>
        <div className="physical-report-filter-actions"><button type="button" disabled={loading} onClick={onRefresh}>{loading ? 'Refreshing…' : 'Refresh verification'}</button><button type="button" onClick={onReset}>Reset filters</button></div>
      </div>
      <details className="physical-report-details">
        <summary><span>Report details &amp; signatories</span><small>{missing.length ? `${missing.length} blank ${missing.length === 1 ? 'field' : 'fields'}` : 'Details filled'}</small></summary>
        <div className="physical-report-details-content">
          {!summary && <p className="physical-report-entity"><strong>Agency / Entity</strong>{entity}</p>}
          <p className="physical-report-field-note">Enter the names of the signing officers. Blank fields remain blank in the export.{missing.length > 0 && ` Missing: ${missing.map(field => field.label).join(', ')}.`}</p>
          <div className="physical-report-field-grid">{fields.map(field => <label key={field.key}>{field.label}<input type={field.type || 'text'} maxLength={field.type === 'date' ? undefined : 250} placeholder={field.type === 'date' ? undefined : field.placeholder || 'Full name'} value={field.value} onChange={e => onField(field.key, e.target.value)} />{field.role && <small>{field.role}</small>}</label>)}</div>
        </div>
      </details>
    </section>
    {review && <ReturnDetailsDialog title="Pending verification in report results" subtitle={meta?.session_name} onClose={() => setReview(false)}>
      <p className="report-pending-explanation">{pending.length} pending assets match the current report filters. The entire inventory session has {meta?.unresolved_count ?? 'unconfirmed'} unresolved assets, including assets outside this report. The assigned inventory clerk records verification results.</p>
      <div className="report-pending-table"><PaginatedTable className="report-review-table" aria-label="Pending assets"><thead><tr><th>Asset / Property number</th><th>Description</th><th>Verification</th></tr></thead><tbody>{pending.map(row => <tr key={row.asset_id}><td><strong>{row.article_name || 'Unnamed asset'}</strong><small>{row.property_number || `Asset #${row.asset_id}`}</small></td><td>{row.description || 'Not recorded'}</td><td>{row.physical_verification_status === 'recheck' ? 'Needs recheck' : 'Pending verification'}</td></tr>)}</tbody></PaginatedTable></div>
    </ReturnDetailsDialog>}
  </>;
}
