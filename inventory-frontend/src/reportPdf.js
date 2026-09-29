import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

const money = value => Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const text = value => String(value ?? '');

export function buildReportPdf({ versionLabel = '', summary = false, semiExpendable = false, accountabilityDetails, rows, title, asAt, year, fundCluster, accountablePerson, preparedBy, approvedBy, certifiedBy, verifiedBy }) {
  const doc = new jsPDF({ orientation: summary ? 'portrait' : 'landscape', unit: 'mm', format: 'legal' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 12;
  const tableWidth = width - margin * 2;
  const reportTitle = semiExpendable ? 'REPORT ON THE PHYSICAL COUNT OF SEMI-EXPENDABLE PROPERTY' : summary ? 'SUMMARY OF PHYSICAL COUNT OF PROPERTY, PLANT AND EQUIPMENT' : 'REPORT ON PHYSICAL COUNT OF PROPERTY, PLANT AND EQUIPMENT';
  if (versionLabel) { doc.setFontSize(7); doc.text(versionLabel, 12, 7); }
  doc.setProperties({ title: `${reportTitle} ${year}`, author: 'Bohol Island State University', subject: fundCluster || 'All Funds' });

  const headingLines = summary ? [
    'Republic of the Philippines', 'BOHOL ISLAND STATE UNIVERSITY',
    'Candijay Campus, Cogtong', 'Candijay, Bohol', reportTitle,
    `As of December 31, ${year}`, fundCluster || 'ALL FUND CLUSTERS',
  ] : semiExpendable ? ['Annex A.8', reportTitle, title || 'SEMI-EXPENDABLE PROPERTY', '(Type of Semi-Expendable Property)', `As at ${asAt || '-'}`] : [reportTitle, title || 'PROPERTY, PLANT AND EQUIPMENT',
    '(Type of Property, Plant & Equipment)', `As at the Year Ending ${asAt || '-'}`];
  const drawHeader = () => {
    let y = 12;
    headingLines.forEach((line, index) => {
      doc.setFont('helvetica', index === 0 || index === 1 || (summary && index === 4) ? 'bold' : 'normal');
      doc.setFontSize(summary ? 10 : 11);
      const wrapped = doc.splitTextToSize(text(line), tableWidth);
      doc.text(wrapped, width / 2, y, { align: 'center' });
      y += wrapped.length * 4.5 + 1;
    });
    if (!summary) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const details = doc.splitTextToSize(`Fund Cluster: ${fundCluster || 'All Funds'}\n${accountabilityDetails || `For which ${accountablePerson || 'the accountable officer'} is accountable, having assumed such accountability.`}`, tableWidth);
      doc.text(details, margin, y + 2);
      y += details.length * 4 + 4;
    }
    return y + 3;
  };
  const startY = drawHeader();
  const total = rows.reduce((sum, row) => sum + Number(summary ? row.total_amount || 0 : row.unit_value || 0), 0);
  const head = summary ? [
    [{ content: 'Account Code', colSpan: 2 }, { content: 'Account Title', rowSpan: 2 }, { content: 'Total Amount', rowSpan: 2 }],
    ['OLD', 'NEW'],
  ] : [
    [...['ARTICLE', 'DESCRIPTION', semiExpendable ? 'Semi-Expendable Property No.' : 'PROPERTY NUMBER', 'UNIT OF MEASURE', 'UNIT VALUE', semiExpendable ? 'Balance per Card (Quantity)' : 'QUANTITY per PROPERTY CARD', semiExpendable ? 'On Hand Per Count (Quantity)' : 'QUANTITY per PHYSICAL COUNT']
      .map(content => ({ content, rowSpan: 2 })), { content: 'Shortage/Overage', colSpan: 2 }, { content: 'REMARKS', rowSpan: 2 }],
    [semiExpendable ? 'Quantity' : 'Qty', 'Value'],
  ];
  const body = rows.map(row => summary ? [row.old_account_code || '', row.new_account_code || '-', row.account_title || '-', row.total_amount ? money(row.total_amount) : '-'] : [
    row.article_name || '-', row.description || '-', row.property_number || '-', row.unit_of_measure || 'unit', money(row.unit_value),
    row.quantity_property_card ?? 1, row.quantity_physical_count ?? 'Pending', row.shortage_quantity ?? '', row.shortage_value ? money(row.shortage_value) : '', row.remarks || '-',
  ]);
  const widths = summary ? [8, 18, 54, 20] : [8.8, 25, 10.9, 5.7, 10.2, 6.1, 5.7, 5.6, 5.6, 16.4];
  // Normalize the source report's column proportions to the printable width.
  const widthTotal = widths.reduce((sum, value) => sum + value, 0);
  const columnStyles = Object.fromEntries(widths.map((value, index) => [index, {
    cellWidth: tableWidth * value / widthTotal,
    halign: summary ? index === 3 ? 'right' : 'left' : [4, 8].includes(index) ? 'right' : [5, 6, 7].includes(index) ? 'center' : 'left',
  }]));
  autoTable(doc, {
    startY, margin: { top: startY, bottom: 15, left: margin, right: margin },
    head, body: body.length ? body : [[{ content: 'No property records found.', colSpan: summary ? 4 : 10 }]],
    foot: semiExpendable ? [] : [summary ? [{ content: 'Grand Total', colSpan: 3 }, money(total)] : [{ content: 'SUB-TOTAL', colSpan: 4 }, money(total), { content: '', colSpan: 5 }]],
    showFoot: 'lastPage', theme: 'grid', rowPageBreak: 'avoid',
    styles: { font: 'helvetica', fontSize: summary ? 10 : 8, cellPadding: 2, lineColor: 30, lineWidth: 0.15, textColor: 0, overflow: 'linebreak' },
    headStyles: { fillColor: 245, textColor: 0, fontStyle: 'bold', halign: 'center', valign: 'middle' },
    footStyles: { fillColor: 255, textColor: 0, fontStyle: 'bold', halign: 'right' },
    columnStyles, willDrawPage: data => { if (data.pageNumber > 1) drawHeader(); },
  });
  const signatures = summary ? [
    ['Prepared by:', 'Approved:'], [text(preparedBy), text(approvedBy)], ['Supply Officer - Designate', 'Campus Director'],
  ] : semiExpendable ? [
    ['Certified Correct by:', 'Certified Correct by:', 'Witnessed by:'], [text(certifiedBy), text(approvedBy), text(verifiedBy)],
    ['Signature over Printed Name of Inventory Chair and Members', 'Signature over Printed Name of Head of Agency/Entity or Authorized Representative', 'Signature over Printed Name of COA Representative'],
  ] : [
    ['Certified Correct by:', 'Approved by:', 'Verified by:'], [text(certifiedBy), text(approvedBy), text(verifiedBy)], ['Supply Officer / Designate', 'Campus Director', 'COA Representative'],
  ];
  const tableEndPage = doc.getNumberOfPages();
  autoTable(doc, {
    willDrawPage: () => { if (doc.getNumberOfPages() > tableEndPage) drawHeader(); },
    startY: doc.lastAutoTable.finalY + 12, margin: { top: startY, bottom: 15, left: margin, right: margin },
    body: signatures, theme: 'plain', pageBreak: 'avoid', tableWidth,
    styles: { fontSize: 10, textColor: 0, halign: 'center', cellPadding: 2 },
    didParseCell: data => { if (data.row.index === 1) { data.cell.styles.minCellHeight = 22; data.cell.styles.valign = 'bottom'; data.cell.styles.fontStyle = 'bold'; } },
  });
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    if (versionLabel) doc.text(versionLabel, margin, height - 7);
    doc.text(`Page ${page} of ${pageCount}`, width - margin, height - 7, { align: 'right' });
  }
  return doc;
}
