export const escapeReportText = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = value => value === null || value === undefined || value === '' ? '' : Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const reportFormLabel = type => type === 'ppe' ? 'Appendix 74' : 'Annex A.10';
export const UNSERVICEABLE_REPORT_CSS = `
  body { font: 11px Arial, sans-serif; color: #111; background: white; }
  .unserviceable-sheet { padding: 16px; min-width: 1100px; }
  .unserviceable-sheet h2, .report-date { text-align: center; }
  .report-number { text-align: right; }
  .unserviceable-sheet table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .unserviceable-sheet th, .unserviceable-sheet td { border: 1px solid #333; padding: 5px; overflow-wrap: anywhere; }
  .report-signatures { margin-top: 24px; break-inside: avoid; }
  .report-signatures td { width: 25%; vertical-align: top; }
  .signature-line { margin-top: 45px; text-align: center; }
  @media print { @page { size: legal landscape; margin: 8mm; } .unserviceable-sheet { min-width: 0; padding: 0; font-size: 8px; } thead { display: table-header-group; } tr { break-inside: avoid; } }
`;

export function buildUnserviceableReport(report) {
  const e = escapeReportText;
  const f = report.fields;
  const headers = ['Date Acquired', 'Particulars / Articles', report.form_type === 'ppe' ? 'Property No.' : 'Semi-Expendable Property No.', 'Qty', 'Unit Cost', 'Total Cost', 'Accumulated Depreciation', 'Accumulated Impairment Losses', 'Carrying Amount', 'Remarks'];
  const semi = report.form_type === 'semi';
  if (semi) headers.splice(6, 1);
  const rows = report.rows.map(row => {
    const method = String(row.mode_of_disposal || '').toLowerCase();
    const disposed = report.stage === 'disposed';
    const columns = [row.date_acquired, [row.article_name, row.description].filter(Boolean).join(' — '), row.property_number, row.quantity, money(row.asset_value), money(Number(row.asset_value) * row.quantity), money(row.depreciation), money(row.impairment), money(row.carrying_amount), [row.inspection_findings, row.unserviceable_reason ? `Reason for unserviceable condition: ${row.unserviceable_reason}` : '', row.remarks, disposed && row.date_disposed ? `Disposed: ${row.date_disposed}; ${row.reference_number || ''}` : ''].filter(Boolean).join('; '),
      disposed && ['sale', 'public auction', 'auction'].includes(method) ? row.quantity : '', disposed && method === 'transfer' ? row.quantity : '', disposed && method === 'destruction' ? row.quantity : '', disposed && !['sale', 'public auction', 'auction', 'transfer', 'destruction'].includes(method) ? (row.other_disposal_details || row.mode_of_disposal) : '', disposed ? row.quantity : '', money(row.appraised_value), disposed ? row.or_number : '', disposed ? money(row.sale_amount) : ''];
    if (semi) columns.splice(6, 1);
    return `<tr>${columns.map(value => `<td>${e(value)}</td>`).join('')}</tr>`;
  }).join('');
  return `<article class="unserviceable-sheet"><div class="report-number">${reportFormLabel(report.form_type)}<br>Report No.: ${e(report.report_number || 'DRAFT')}${report.status ? `<br>Status: ${e(report.status)} - Version ${e(report.version)}` : ''}</div>
    <h2>INVENTORY AND INSPECTION REPORT OF UNSERVICEABLE ${report.form_type === 'semi' ? 'SEMI-EXPENDABLE ' : ''}PROPERTY</h2>
    <p class="report-date">As at ${e(report.as_at)}</p>
    <p>Entity Name: ${e(f.entity)} &nbsp; Fund Cluster: ${e(f.fund_cluster)}</p>
    <p>Accountable Officer: ${e(f.accountable_officer)} &nbsp; Designation: ${e(f.designation)} &nbsp; Station: ${e(f.station)}</p>
    <table><colgroup>${[6, 12, 8, 3, 5, 5, 5, 5, 5, 10, 3, 3, 4, 4, 3, 5, 4, 5].filter((_, i) => !semi || i !== 6).map(w => `<col style="width:${w}%">`).join('')}</colgroup><thead>
      <tr><th colspan="${semi ? 9 : 10}">INVENTORY</th><th colspan="8">INSPECTION and DISPOSAL</th></tr>
      <tr>${headers.map(h => `<th rowspan="2">${h}</th>`).join('')}<th colspan="5">DISPOSAL</th><th rowspan="2">Appraised Value</th><th colspan="2">RECORD OF SALES</th></tr>
      <tr>${['Sale', 'Transfer', 'Destruction', 'Others (Specify)', 'Total', 'OR No.', 'Amount'].map(h => `<th>${h}</th>`).join('')}</tr>
      <tr>${Array.from({ length: 18 }, (_, i) => i + 1).filter(n => !semi || n !== 7).map(n => `<th>(${n})</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <table class="report-signatures"><tbody><tr><td colspan="2">I HEREBY request inspection and disposition, pursuant to Section 79 of PD 1445, of the property enumerated above.</td><td>I CERTIFY that I have inspected each and every article enumerated in this report, and that the disposition made thereof was, in my judgment, the best for the public interest.</td><td>I CERTIFY that I have witnessed the disposition of the articles enumerated on this report this ____ day of __________, ____.</td></tr>
    <tr><td>Requested by:<div class="signature-line">${e(f.accountable_officer)}<hr>Signature over Printed Name of Accountable Officer<br>${e(f.designation)}</div></td><td>Approved by:<div class="signature-line">${e(f.approved_by)}<hr>Signature over Printed Name of Authorized Official<br>${e(f.approver_designation)}</div></td><td><div class="signature-line">${e(f.inspector)}<hr>Signature over Printed Name of Inspection Officer</div></td><td><div class="signature-line">${e(f.witness)}<hr>Signature over Printed Name of Witness</div></td></tr></tbody></table></article>`;
}

export function printUnserviceableReport(report) {
  const popup = window.open('', '_blank');
  if (!popup) throw new Error('Allow pop-ups to print the report.');
  popup.opener = null;
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeReportText(report.report_number || 'Draft report')}</title><style>${UNSERVICEABLE_REPORT_CSS}</style></head><body>${buildUnserviceableReport(report)}</body></html>`);
  popup.document.close();
  popup.focus();
  popup.print();
}
