export const RPCSP_TITLE = 'REPORT ON THE PHYSICAL COUNT OF SEMI-EXPENDABLE PROPERTY';
export const RPCSP_ENTITY = 'Bohol Island State University Candijay Campus';
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const money = value => Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const rpcspAccountability = fields => `For which ${fields.accountablePerson || '__________________'}, ${fields.designation || '__________________'}, ${RPCSP_ENTITY} is accountable, having assumed such accountability on ${fields.assumedOn || '__________________'}.`;

export const RPCSP_STYLES = `
  .rpcsp-sheet { color: #111; background: white; padding: 24px; font: 12px Arial, sans-serif; }
  .rpcsp-sheet h3, .rpcsp-heading { text-align: center; margin: 8px 0; }
  .rpcsp-annex { text-align: right; font-style: italic; }
  .rpcsp-sheet table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .rpcsp-sheet th, .rpcsp-sheet td { border: 1px solid #222; padding: 6px; overflow-wrap: anywhere; vertical-align: middle; }
  .rpcsp-sheet th { text-align: center; }
  .rpcsp-sheet .numeric { text-align: right; }
  .rpcsp-sheet .rpcsp-signatures { margin-top: 32px; break-inside: avoid; }
  .rpcsp-sheet .rpcsp-signatures td { border: none; text-align: center; }
  .rpcsp-names td { height: 60px; vertical-align: bottom !important; }
  @media print { @page { size: legal landscape; margin: 10mm; } body { margin: 0; } .rpcsp-sheet { padding: 0; font-size: 9px; } .rpcsp-sheet thead { display: table-header-group; } .rpcsp-sheet tr { break-inside: avoid; } }
`;

export function buildRpcspHtml({ rows, fields, year, title, fundCluster, draft = false }) {
  const body = rows.map(row => `<tr>${[
    row.article_name || '-', row.description || '-', row.property_number || '-', row.unit_of_measure || 'unit',
    money(row.unit_value), row.quantity_property_card ?? 1, row.quantity_physical_count ?? 'Pending',
    row.shortage_quantity ?? '', row.shortage_value == null ? '' : money(row.shortage_value), row.remarks || '-',
  ].map((value, index) => `<td${index >= 4 && index <= 8 ? ' class="numeric"' : ''}>${escape(value)}</td>`).join('')}</tr>`).join('');
  return `<div class="rpcsp-sheet">
    ${draft ? '<div class="rpcsp-heading"><strong>DRAFT PREVIEW</strong></div>' : ''}
    <div class="rpcsp-annex">Annex A.8</div><h3>${RPCSP_TITLE}</h3>
    <div class="rpcsp-heading"><strong>${escape(title || 'SEMI-EXPENDABLE PROPERTY')}</strong><br />(Type of Semi-Expendable Property)<br />As at December 31, ${escape(year)}</div>
    <p>Fund Cluster: ${escape(fundCluster || 'All Funds')}</p><p>${escape(rpcspAccountability(fields))}</p>
    <table><colgroup>${[9, 21, 12, 6, 9, 8, 8, 6, 8, 13].map(width => `<col style="width:${width}%" />`).join('')}</colgroup>
    <thead><tr><th rowspan="2">Article</th><th rowspan="2">Description</th><th rowspan="2">Semi-Expendable Property No.</th><th rowspan="2">Unit of Measure</th><th rowspan="2">Unit Value</th><th>Balance per Card</th><th>On Hand Per Count</th><th colspan="2">Shortage/Overage</th><th rowspan="2">Remarks</th></tr>
    <tr><th>(Quantity)</th><th>(Quantity)</th><th>Quantity</th><th>Value</th></tr></thead>
    <tbody>${body || '<tr><td colspan="10">No semi-expendable property records found.</td></tr>'}</tbody></table>
    <table class="rpcsp-signatures"><tbody><tr><td>Certified Correct by:</td><td>Certified Correct by:</td><td>Witnessed by:</td></tr>
    <tr class="rpcsp-names">${['certifiedBy', 'approvedBy', 'verifiedBy'].map(key => `<td><u>${escape(fields[key] || '____________________________')}</u></td>`).join('')}</tr>
    <tr><td>Signature over Printed Name of Inventory Chair and Members</td><td>Signature over Printed Name of Head of Agency/Entity or Authorized Representative</td><td>Signature over Printed Name of COA Representative</td></tr></tbody></table></div>`;
}
