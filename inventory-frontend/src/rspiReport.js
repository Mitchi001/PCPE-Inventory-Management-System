import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

export const RSPI_TITLE = 'REPORT OF SEMI-EXPENDABLE PROPERTY ISSUED';
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const money = value => Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const headers = ['ICS No.', 'Responsibility Center Code', 'Semi-expendable Property No.', 'Item Description', 'Unit', 'Quantity Issued', 'Unit Cost', 'Amount'];
const cells = (row, fields) => [row.ics_number, fields.codes?.[row.ics_number] || '', row.property_number, [row.article_name, row.description].filter(Boolean).join(' - '), row.unit_of_measure || 'unit', row.quantity, money(row.unit_cost), money(row.amount)];
const groups = ['To be filled up by the Supply and/or Property Division/Unit', 'To be filled up by the Accounting Division/Unit'];
const certification = 'I hereby certify to the correctness of the above information.';
const roles = ['Signature over Printed Name of Supply and/or Property Custodian', 'Signature over Printed Name of Designated Accounting Staff', 'Date'];
export const RSPI_STYLES = `
@page { size: A4 landscape; margin: 10mm; }
.rspi { font: 12px Arial, sans-serif; color: #111; background: white; padding: 16px; }
.rspi .annex { text-align: right; font-style: italic; }
.rspi h3 { text-align: center; margin: 10px 0 24px; }
.rspi .details { display: flex; justify-content: space-between; gap: 20px; margin-bottom: 8px; white-space: pre-wrap; }
.rspi table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.rspi th, .rspi td { border: 1px solid #222; padding: 6px; overflow-wrap: anywhere; }
.rspi th { text-align: center; } .rspi td:nth-child(n+6) { text-align: right; }
.rspi tr { break-inside: avoid; } .rspi thead { display: table-header-group; }
.rspi .signatures { display: grid; grid-template-columns: 5fr 2fr 1fr; gap: 18px; margin-top: 22px; break-inside: avoid; }
.rspi .signature { margin-top: 35px; border-bottom: 1px solid; min-height: 18px; text-align: center; }
.rspi .role { text-align: center; font-size: 11px; }
`;

export function buildRspiHtml({ rows, fields, fundCluster }) {
  const body = rows.map(row => `<tr>${cells(row, fields).map(value => `<td>${escape(value)}</td>`).join('')}</tr>`).join('');
  return `<section class="rspi"><div class="annex">Annex A.7</div><h3>${RSPI_TITLE}</h3>
    <div class="details"><span>Entity Name: ${escape(fields.entity)}</span><span>Serial No.: ${escape(fields.serialNumber)}</span></div>
    <div class="details"><span>Fund Cluster: ${escape(fundCluster || 'All Fund Clusters')}</span><span>Date: ${escape(fields.reportDate)}</span></div>
    <table><colgroup>${[12, 12, 14, 26, 7, 9, 10, 10].map(width => `<col style="width:${width}%">`).join('')}</colgroup><thead><tr><th colspan="6">${groups[0]}</th><th colspan="2">${groups[1]}</th></tr><tr>${headers.map(header => `<th>${header}</th>`).join('')}</tr></thead>
    <tbody>${body || '<tr><td colspan="8">No semi-expendable property issued in the selected period.</td></tr>'}</tbody></table>
    <div class="signatures"><div>${certification}<div class="signature">${escape(fields.custodian)}</div><div class="role">${roles[0]}</div></div>
    <div>Posted by:<div class="signature">${escape(fields.accountingStaff)}</div><div class="role">${roles[1]}</div></div>
    <div>&nbsp;<div class="signature">${escape(fields.postedDate)}</div><div class="role">Date</div></div></div></section>`;
}

export function buildRspiPdf({ rows, fields, fundCluster }) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const drawHeader = () => {
    doc.setFont('helvetica', 'italic'); doc.setFontSize(10); doc.text('Annex A.7', width - 10, 10, { align: 'right' });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(RSPI_TITLE, width / 2, 19, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text(`Entity Name: ${fields.entity || ''}`, 10, 30);
    doc.text(`Fund Cluster: ${fundCluster || 'All Fund Clusters'}`, 10, 37);
    doc.text(`Serial No.: ${fields.serialNumber || ''}`, 205, 30);
    doc.text(`Date: ${fields.reportDate || ''}`, 205, 37);
  };
  autoTable(doc, {
    startY: 42, margin: { top: 42, bottom: 15, left: 10, right: 10 },
    head: [[{ content: groups[0], colSpan: 6 }, { content: groups[1], colSpan: 2 }], headers],
    body: rows.length ? rows.map(row => cells(row, fields)) : [[{ content: 'No semi-expendable property issued in the selected period.', colSpan: 8 }]],
    theme: 'grid', rowPageBreak: 'avoid', styles: { fontSize: 8, textColor: 0, lineColor: 30, lineWidth: 0.15 },
    headStyles: { fillColor: 255, textColor: 0, halign: 'center' },
    columnStyles: { 0: { cellWidth: 32 }, 1: { cellWidth: 33 }, 2: { cellWidth: 38 }, 3: { cellWidth: 72 }, 4: { cellWidth: 19 }, 5: { cellWidth: 25, halign: 'right' }, 6: { cellWidth: 29, halign: 'right' }, 7: { cellWidth: 29, halign: 'right' } },
    willDrawPage: drawHeader,
  });
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 10, margin: { top: 42, bottom: 15, left: 10, right: 10 },
    body: [[certification, 'Posted by:', ''], [fields.custodian || '________________________', fields.accountingStaff || '________________________', fields.postedDate || '________________'], roles],
    theme: 'plain', pageBreak: 'avoid', styles: { fontSize: 9, textColor: 0, halign: 'center' },
    columnStyles: { 0: { cellWidth: 155 }, 1: { cellWidth: 82 }, 2: { cellWidth: 40 } },
    didParseCell: data => { if (data.row.index === 1) { data.cell.styles.minCellHeight = 20; data.cell.styles.valign = 'bottom'; } },
    willDrawPage: drawHeader,
  });
  for (let page = 1; page <= doc.getNumberOfPages(); page++) {
    doc.setPage(page); doc.setFontSize(8); doc.text(`Page ${page} of ${doc.getNumberOfPages()}`, width - 10, 203, { align: 'right' });
  }
  return doc;
}
