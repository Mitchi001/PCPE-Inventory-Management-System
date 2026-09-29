import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

export const RRSP_TITLE = 'RECEIPT OF RETURNED SEMI-EXPENDABLE PROPERTY';
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const headers = ['Item Description', 'Quantity', 'ICS No.', 'End-user', 'Remarks'];
const rows = receipt => receipt.items.map(item => [
  [item.description, item.property_number && `Property No.: ${item.property_number}`].filter(Boolean).join('\n'),
  item.quantity, receipt.ics_number, receipt.returned_by.name, item.remarks || '',
]);
export const RRSP_STYLES = `
@page { size: A4 portrait; margin: 12mm; }
.rrsp-sheet { background: white; color: #111; font: 12px Arial,sans-serif; padding: 20px; min-width: 650px; }
.rrsp-sheet .annex { text-align: right; font-style: italic; }
.rrsp-sheet h3 { text-align: center; font-size: 16px; margin: 22px 0; }
.rrsp-sheet .meta { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
.rrsp-sheet table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.rrsp-sheet th,.rrsp-sheet td { border: 1px solid #222; padding: 8px; white-space: pre-wrap; overflow-wrap: anywhere; vertical-align: top; }
.rrsp-sheet td { min-height: 150px; } .rrsp-sheet thead { display: table-header-group; }
.rrsp-sheet .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 50px; margin-top: 32px; break-inside: avoid; }
.rrsp-sheet .signature { text-align: center; margin-top: 40px; border-bottom: 1px solid; padding-bottom: 5px; }
.rrsp-sheet .role,.rrsp-sheet .date { text-align: center; margin-top: 6px; }
@media print { .rrsp-sheet { min-width: 0; padding: 0; } }
`;
export function buildRrspHtml(receipt) {
  return `<section class="rrsp-sheet"><div class="annex">Annex A.6</div><h3>${RRSP_TITLE}</h3>
    <div class="meta"><span>Entity Name: ${escape(receipt.entity_name)}</span><span>Date: ${escape(receipt.receipt_date)}</span></div>
    <div class="meta"><span></span><span>RRSP No.: ${escape(receipt.receipt_number)}</span></div>
    <p>This is to acknowledge receipt of the returned Semi-Expendable Property</p>
    <table><colgroup>${[28, 10, 18, 18, 26].map(width => `<col style="width:${width}%">`).join('')}</colgroup>
    <thead><tr>${headers.map(value => `<th>${value}</th>`).join('')}</tr></thead>
    <tbody>${rows(receipt).map(row => `<tr>${row.map(value => `<td>${escape(value)}</td>`).join('')}</tr>`).join('')}<tr aria-hidden="true">${headers.map(() => '<td style="height:100px"></td>').join('')}</tr></tbody></table>
    <div class="signatures"><div>Returned by:<div class="signature">${escape(receipt.returned_by.name)}</div><div class="role">End-user</div><div class="date">${escape(receipt.returned_date)}<br>Date</div></div>
    <div>Received by:<div class="signature">${escape(receipt.received_by.name)}</div><div class="role">Head, Property and/or Supply Division/Unit</div><div class="date">${escape(receipt.received_date)}<br>Date</div></div></div></section>`;
}
export function buildRrspPdf(receipt) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const header = () => {
    doc.setFont('helvetica', 'italic'); doc.setFontSize(10); doc.text('Annex A.6', 198, 12, { align: 'right' });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(RRSP_TITLE, 105, 23, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text(doc.splitTextToSize(`Entity Name: ${receipt.entity_name}`, 115), 12, 34);
    doc.text(`Date: ${receipt.receipt_date}`, 135, 34);
    doc.text(`RRSP No.: ${receipt.receipt_number}`, 135, 42);
    doc.text('This is to acknowledge receipt of the returned Semi-Expendable Property', 12, 52);
  };
  autoTable(doc, { startY: 57, margin: { top: 57, bottom: 16, left: 12, right: 12 },
    head: [headers], body: rows(receipt), theme: 'grid', rowPageBreak: 'avoid',
    styles: { fontSize: 9, textColor: 0, lineColor: 0, lineWidth: 0.2, cellPadding: 2, minCellHeight: 65 },
    headStyles: { fillColor: 255, textColor: 0, halign: 'center', minCellHeight: 10 },
    columnStyles: { 0: { cellWidth: 50 }, 1: { cellWidth: 20 }, 2: { cellWidth: 33 }, 3: { cellWidth: 33 }, 4: { cellWidth: 50 } },
    willDrawPage: header,
  });
  autoTable(doc, { startY: doc.lastAutoTable.finalY + 12, margin: { top: 57, bottom: 16, left: 12, right: 12 },
    pageBreak: 'avoid', theme: 'plain', styles: { fontSize: 9, textColor: 0, halign: 'center' },
    body: [['Returned by:', 'Received by:'], [receipt.returned_by.name, receipt.received_by.name],
      ['End-user', 'Head, Property and/or Supply Division/Unit'], [receipt.returned_date, receipt.received_date], ['Date', 'Date']],
    didParseCell: data => { if (data.row.index === 1) { data.cell.styles.minCellHeight = 24; data.cell.styles.valign = 'bottom'; data.cell.styles.lineWidth = { bottom: 0.2 }; } },
    willDrawPage: header,
  });
  for (let page = 1; page <= doc.getNumberOfPages(); page++) {
    doc.setPage(page); doc.setFontSize(8); doc.text(`${receipt.receipt_number} | Page ${page} of ${doc.getNumberOfPages()}`, 198, 287, { align: 'right' });
  }
  return doc;
}
