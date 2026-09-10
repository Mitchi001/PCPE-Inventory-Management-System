import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

export function buildInventoryCountPdf({ rows, sessionName, scope, preparedBy = '', reviewedBy = '' }) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'legal' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 12;
  doc.setProperties({ title: `Inventory Count Form - ${sessionName || 'Inventory Session'}`, author: preparedBy });
  const header = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
    doc.text('Bohol Island State University', width / 2, 14, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.text('Candijay Campus', width / 2, 20, { align: 'center' });
    doc.text('Inventory Count Form', width / 2, 27, { align: 'center' });
  };
  header();
  autoTable(doc, {
    startY: 32, margin: { top: 32, bottom: 14, left: margin, right: margin }, theme: 'plain',
    body: [[`Inventory Session: ${sessionName || '-'}`, `Scope: ${scope || '-'}`]],
    styles: { fontSize: 9, textColor: 0 }, willDrawPage: header,
  });
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 4, margin: { top: 32, bottom: 14, left: margin, right: margin },
    head: [['Article/Item', 'Description', 'Old Property No. Assigned', 'New Property No. Assigned', 'Unit of Measure', 'Unit Value', 'Quantity per Property Card', 'Quantity per Physical Count', 'Location/Whereabouts', 'Condition', 'Remarks']],
    body: rows.length ? rows.map(row => [row.asset_name || '-', row.description || row.asset_name || '-', row.property_number || '-', row.property_number || row.qr_code_string || '-', row.unit_of_measure || 'unit', Number(row.asset_value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), 1, Number(row.scan_count || 0) > 0 ? 1 : 0, row.expected_location_name || '-', row.condition_label || '-', Number(row.scan_count || 0) > 0 ? 'Scanned' : 'Missing']) : [[{ content: 'No scoped assets found for this inventory session.', colSpan: 11 }]],
    theme: 'grid', rowPageBreak: 'avoid', styles: { fontSize: 8, cellPadding: 2, textColor: 0, lineWidth: 0.15, lineColor: 50 },
    headStyles: { fillColor: 245, textColor: 0, halign: 'center' }, columnStyles: { 5: { halign: 'right' }, 6: { halign: 'center' }, 7: { halign: 'center' } },
    willDrawPage: header,
  });
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 8, margin: { top: 32, bottom: 14, left: margin, right: margin }, theme: 'plain', pageBreak: 'avoid',
    body: [['Prepared by:', 'Reviewed by:'], [preparedBy, reviewedBy], ['Concerned Inventory Committee Member', 'Chairman, Committee Member'], ['Date: _______________________', '']],
    styles: { fontSize: 10, textColor: 0, halign: 'center', cellPadding: 2 },
    didParseCell: data => { if (data.row.index === 1) { data.cell.styles.minCellHeight = 20; data.cell.styles.valign = 'bottom'; data.cell.styles.fontStyle = 'bold'; } },
    willDrawPage: header,
  });
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page); doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
    doc.text(`Sheet No.: ${page} of ${pages}`, width - margin, height - 7, { align: 'right' });
  }
  return doc;
}
