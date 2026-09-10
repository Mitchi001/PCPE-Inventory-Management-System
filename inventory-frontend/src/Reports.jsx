import useSavedReportField from './useSavedReportField';
import RpcspReport from './RpcspReport.jsx';
import { RPCSP_ENTITY as REPORT_ENTITY, rpcspAccountability as buildAccountabilityDetails } from './rpcspReport.js';
import PaginatedTable from './PaginatedTable';
import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';
import { formatSessionScopePreview, useInventorySessionsData } from './inventoryPanels/inventoryRoleData';

const API_URL = LARAVEL_API_URLS.reports;
const ALERTS_API_URL = LARAVEL_API_URLS.alerts;

const formatNumber = (value) => Number(value || 0).toLocaleString();

const formatCurrencyPhp = (value) =>
  Number(value || 0).toLocaleString(undefined, {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });

const formatDate = (value) => {
  if (!value) return '-';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleDateString();
};

const escapeCsv = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const downloadCsv = (filename, headers, rows) => {
  const csv = [headers.map(escapeCsv).join(','), ...rows.map((row) => row.map(escapeCsv).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
};

const downloadExcelHtml = (filename, html) => {
  const workbook = `<!DOCTYPE html><html><head><meta charset="UTF-8" /></head><body>${html}</body></html>`;
  const blob = new Blob([workbook], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
};

const printExcelHtml = (html, title = 'Physical Count PPE Report', orientation = 'landscape') => {
  const printWindow = window.open('', '_blank', 'width=1200,height=800');
  if (!printWindow) return;

  printWindow.document.write(`<!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <title>${escapeHtml(title)}</title>
        <style>
          @page { size: legal ${orientation}; margin: 10mm 8mm; }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            font-family: Arial, Helvetica, sans-serif;
            color: #111;
            background: #fff;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
          }
          th, td {
            border: 1px solid #222;
            padding: 3px 4px;
            font-size: 8.5px;
            line-height: 1.16;
            vertical-align: top;
            word-break: normal;
            overflow-wrap: break-word;
          }
          th {
            text-align: center;
            font-size: 7.5px;
            font-weight: 700;
            vertical-align: middle;
          }
          .summary-print-table {
            width: 88%;
            margin: 0 auto;
          }
          .summary-print-table th,
          .summary-print-table td {
            font-size: 11px;
            padding: 4px 6px;
            line-height: 1.2;
          }
          .summary-print-table th {
            font-size: 11px;
          }
          .summary-header-cell,
          .summary-title-cell,
          .summary-subtitle-cell {
            border: none !important;
            text-align: center;
          }
          .summary-header-cell {
            padding: 26px 0 18px !important;
          }
          .summary-title-cell {
            font-weight: 700;
            padding-top: 8px !important;
          }
          .summary-subtitle-cell {
            font-weight: 700;
          }
          .summary-signature-table {
            width: 88%;
            margin: 44px auto 0;
          }
          .summary-signature-table td {
            border: none;
            width: 50%;
            font-size: 12px;
            padding: 0 10px;
          }
          td:nth-child(10) { text-align: center; vertical-align: middle; }
          tr:first-child td,
          tr:nth-child(2) td,
          tr:nth-child(3) td,
          tr:nth-child(4) td,
          tr:nth-child(5) td,
          tr:nth-child(6) td,
          tr:nth-child(7) td {
            border: none;
          }
          @media print {
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>${html}</body>
    </html>`);
  printWindow.document.close();
  printWindow.focus();
  window.setTimeout(() => {
    printWindow.print();
  }, 250);
};

const formatExcelMoney = (value) =>
  Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const RPCCPPE_COLUMN_WIDTHS = ['8.8%', '25%', '10.9%', '5.7%', '10.2%', '6.1%', '5.7%', '5.6%', '5.6%', '16.4%'];
const SUMMARY_OLD_ACCOUNT_CODES = {
  'land improvements': '202',
  'office buildings': '211',
  'school buildings': '212',
  'other structures': '215',
  'office equipment': '221',
  'furniture & fixtures': '222',
  'furniture and fixtures': '222',
  'information and communication technology': '223',
  books: '224',
  machineries: '226',
  'marine and fishery equipment': '227',
  'communication equipment': '229',
  'disaster response and rescue equipment': '231',
  'medical, dental & laboratory equipment': '233',
  'medical, dental and laboratory equipment': '233',
  'sports equipment': '235',
  'technical & scientific equipment': '236',
  'technical and scientific equipment': '236',
  'other machineries equipment': '240',
  'motor vehicles': '241',
  watercrafts: '244',
  'other property, plant & equipment': '250',
  'other property, plant and equipment': '250',
  'construction in progress building & other structures': '264',
  'construction in progress building and other structures': '264',
  otherassets: '290',
  'other assets': '290',
};

const buildRpccppeColGroup = () =>
  `<colgroup>${RPCCPPE_COLUMN_WIDTHS.map((width) => `<col style="width:${width};" />`).join('')}</colgroup>`;

const buildPhysicalCountExcel = ({ rows, meta, title, fundCluster, accountabilityDetails, certifiedBy, approvedBy, verifiedBy }) => {
  const totalValue = rows.reduce((sum, row) => sum + Number(row.unit_value || 0), 0);
  const classification = title || rows[0]?.classification_name || 'PROPERTY, PLANT AND EQUIPMENT';
  const asAt = meta?.as_at ? new Date(meta.as_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '-';

  const rowHtml = rows.map((row) => `
    <tr>
      <td>${escapeHtml(row.article_name || '-')}</td>
      <td>${escapeHtml(row.description || '-')}</td>
      <td>${escapeHtml(row.property_number || '-')}</td>
      <td>${escapeHtml(row.unit_of_measure || 'unit')}</td>
      <td style="text-align:right;">${formatExcelMoney(row.unit_value)}</td>
      <td style="text-align:center;">${row.quantity_property_card ?? 1}</td>
      <td style="text-align:center;">${row.quantity_physical_count ?? 0}</td>
      <td style="text-align:center;">${row.shortage_quantity ?? ''}</td>
      <td style="text-align:right;">${row.shortage_value ? formatExcelMoney(row.shortage_value) : ''}</td>
      <td>${escapeHtml(row.remarks || '-')}</td>
    </tr>
  `).join('');

  return `
    <table>
      ${buildRpccppeColGroup()}
      <tr><td colspan="10" style="text-align:center;font-weight:bold;">REPORT ON PHYSICAL COUNT OF PROPERTY, PLANT AND EQUIPMENT</td></tr>
      <tr><td colspan="10" style="text-align:center;font-weight:bold;">${escapeHtml(classification)}</td></tr>
      <tr><td colspan="10" style="text-align:center;">(Type of Property, Plant &amp; Equipment)</td></tr>
      <tr><td colspan="10" style="text-align:center;font-weight:bold;">As at the Year Ending ${escapeHtml(asAt)}</td></tr>
      <tr><td colspan="10"></td></tr>
      <tr><td colspan="10"><b>Fund Cluster:</b> ${escapeHtml(fundCluster || 'All Funds')}</td></tr>
      <tr><td colspan="10">${escapeHtml(accountabilityDetails)}</td></tr>
      <tr>
        <th rowspan="2" style="border:1px solid #000;">ARTICLE</th>
        <th rowspan="2" style="border:1px solid #000;">DESCRIPTION</th>
        <th rowspan="2" style="border:1px solid #000;">PROPERTY NUMBER</th>
        <th rowspan="2" style="border:1px solid #000;">UNIT OF MEASURE</th>
        <th rowspan="2" style="border:1px solid #000;">UNIT VALUE</th>
        <th rowspan="2" style="border:1px solid #000;">QUANTITY per PROPERTY CARD</th>
        <th rowspan="2" style="border:1px solid #000;">QUANTITY per PHYSICAL COUNT</th>
        <th colspan="2" style="border:1px solid #000;">Shortage/Overage</th>
        <th rowspan="2" style="border:1px solid #000;">REMARKS</th>
      </tr>
      <tr>
        <th style="border:1px solid #000;">Qty</th>
        <th style="border:1px solid #000;">Value</th>
      </tr>
      ${rowHtml}
      <tr>
        <td colspan="4" style="border:1px solid #000;font-weight:bold;">SUB-TOTAL</td>
        <td style="border:1px solid #000;text-align:right;font-weight:bold;">${formatExcelMoney(totalValue)}</td>
        <td colspan="5" style="border:1px solid #000;"></td>
      </tr>
    </table>
    <br />
    <table>
      <tr>
        <td colspan="2">Certified Correct by:</td>
        <td colspan="2">Approved by:</td>
        <td colspan="2">Verified by:</td>
      </tr>
      <tr><td colspan="6" style="height:44px;"></td></tr>
      <tr>
        <td colspan="2" style="text-align:center;font-weight:bold;">${escapeHtml(certifiedBy || '')}</td>
        <td colspan="2" style="text-align:center;font-weight:bold;">${escapeHtml(approvedBy || '')}</td>
        <td colspan="2" style="text-align:center;font-weight:bold;">${escapeHtml(verifiedBy || '')}</td>
      </tr>
      <tr>
        <td colspan="2" style="text-align:center;">Supply Officer / Designate</td>
        <td colspan="2" style="text-align:center;">Campus Director</td>
        <td colspan="2" style="text-align:center;">COA Representative</td>
      </tr>
    </table>
  `;
};

const normalizeSummaryTitle = (value) =>
  String(value || 'Unclassified')
    .replace(/\s+/g, ' ')
    .trim();

const getSummaryOldCode = (title) =>
  SUMMARY_OLD_ACCOUNT_CODES[normalizeSummaryTitle(title).toLowerCase()] || '';

const buildPhysicalCountSummaryRows = (rows, classifications = []) => {
  const classificationById = classifications.reduce((acc, item) => {
    acc[String(item.classification_id)] = item;
    return acc;
  }, {});
  const grouped = new Map();

  rows.forEach((row) => {
    const classification = classificationById[String(row.classification_id)] || {};
    const title = normalizeSummaryTitle(row.classification_name || classification.classification_name);
    const key = `${row.classification_id || title}-${title}`;
    const current = grouped.get(key) || {
      classification_id: row.classification_id || classification.classification_id || '',
      account_title: title,
      old_account_code: getSummaryOldCode(title),
      new_account_code: row.classification_code || classification.classification_code || '',
      total_amount: 0,
    };

    current.total_amount += Number(row.unit_value || 0);
    grouped.set(key, current);
  });

  return Array.from(grouped.values()).sort((a, b) => {
    const left = a.old_account_code || a.new_account_code || a.account_title;
    const right = b.old_account_code || b.new_account_code || b.account_title;
    return String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: 'base' });
  });
};

const formatSummaryFund = (fundCluster) => {
  const fund = String(fundCluster || '').trim();
  if (!fund) return 'ALL FUND CLUSTERS';
  if (/^\d+$/.test(fund)) return `FUND ${fund}`;
  return fund.toUpperCase();
};

const buildPhysicalCountSummaryExcel = ({ rows, year, fundCluster, preparedBy, approvedBy }) => {
  const total = rows.reduce((sum, row) => sum + Number(row.total_amount || 0), 0);
  const rowHtml = rows.map((row) => `
    <tr>
      <td style="text-align:center;">${escapeHtml(row.old_account_code || '')}</td>
      <td style="font-weight:bold;">${escapeHtml(row.new_account_code || '-')}</td>
      <td style="font-weight:bold;">${escapeHtml(row.account_title || '-')}</td>
      <td style="text-align:right;">${row.total_amount ? formatExcelMoney(row.total_amount) : '-'}</td>
    </tr>
  `).join('');

  return `
    <table class="summary-print-table">
      <colgroup>
        <col style="width:8%;" />
        <col style="width:18%;" />
        <col style="width:54%;" />
        <col style="width:20%;" />
      </colgroup>
      <tr><td colspan="4" class="summary-header-cell">
        <div style="font-size:13px;">Republic of the Philippines</div>
        <div style="font-size:15px;font-weight:bold;">BOHOL ISLAND STATE UNIVERSITY</div>
        <div style="font-size:13px;">Candijay Campus, Cogtong</div>
        <div style="font-size:13px;">Candijay, Bohol</div>
      </td></tr>
      <tr><td colspan="4" class="summary-title-cell">SUMMARY OF PHYSICAL COUNT OF PROPERTY, PLANT AND EQUIPMENT</td></tr>
      <tr><td colspan="4" class="summary-subtitle-cell">As of December 31, ${escapeHtml(year || new Date().getFullYear())}</td></tr>
      <tr><td colspan="4" class="summary-subtitle-cell">${escapeHtml(formatSummaryFund(fundCluster))}</td></tr>
      <tr>
        <th colspan="2">Account Code</th>
        <th rowspan="2">Account Title</th>
        <th rowspan="2">Total Amount</th>
      </tr>
      <tr>
        <th>OLD</th>
        <th>NEW</th>
      </tr>
      ${rowHtml}
      <tr>
        <td colspan="3" style="text-align:center;font-weight:bold;">Grand Total</td>
        <td style="text-align:right;font-weight:bold;">${formatExcelMoney(total)}</td>
      </tr>
    </table>
    <table class="summary-signature-table">
      <tr>
        <td>
          <div>Prepared by:</div>
          <div style="height:58px;"></div>
          <div style="font-weight:bold;text-align:center;">${escapeHtml(preparedBy || '')}</div>
          <div style="text-align:center;">Supply Officer - Designate</div>
        </td>
        <td>
          <div>Approved:</div>
          <div style="height:58px;"></div>
          <div style="font-weight:bold;text-align:center;">${escapeHtml(approvedBy || '')}</div>
          <div style="text-align:center;">Campus Director</div>
        </td>
      </tr>
    </table>
  `;
};

const buildInventoryCountFormExcel = ({ rows, session, preparedBy, reviewedBy }) => {
  const sessionName = session?.session_name || 'Inventory Session';
  const scope = formatSessionScopePreview(session || {});
  const rowHtml = rows.map((row) => {
    const scanned = Number(row.scan_count || 0) > 0;
    return `
      <tr>
        <td>${escapeHtml(row.asset_name || '-')}</td>
        <td>${escapeHtml(row.description || row.asset_name || '-')}</td>
        <td>${escapeHtml(row.property_number || '-')}</td>
        <td>${escapeHtml(row.property_number || row.qr_code_string || '-')}</td>
        <td>${escapeHtml(row.unit_of_measure || 'unit')}</td>
        <td style="text-align:right;">${formatExcelMoney(row.asset_value)}</td>
        <td style="text-align:center;">1</td>
        <td style="text-align:center;">${scanned ? 1 : 0}</td>
        <td>${escapeHtml(row.expected_location_name || '-')}</td>
        <td>${escapeHtml(row.condition_label || '-')}</td>
        <td>${escapeHtml(scanned ? 'Scanned' : 'Missing')}</td>
      </tr>
    `;
  }).join('');

  return `
    <table>
      <tr><td colspan="11" style="border:none;text-align:center;font-weight:bold;">Bohol Island State University</td></tr>
      <tr><td colspan="11" style="border:none;text-align:center;">Candijay Campus</td></tr>
      <tr><td colspan="11" style="border:none;text-align:center;font-weight:bold;">Inventory Count Form</td></tr>
      <tr><td colspan="11" style="border:none;height:14px;"></td></tr>
      <tr>
        <td colspan="7" style="border:none;"><b>Inventory Session:</b> ${escapeHtml(sessionName)}</td>
        <td colspan="4" style="border:none;text-align:right;"><b>Scope:</b> ${escapeHtml(scope)}</td>
      </tr>
      <tr>
        <th>Article/Item</th>
        <th>Description</th>
        <th>Old Property No. Assigned</th>
        <th>New Property No. Assigned</th>
        <th>Unit of Measure</th>
        <th>Unit Value</th>
        <th>Quantity per Property Card</th>
        <th>Quantity per Physical Count</th>
        <th>Location/Whereabouts</th>
        <th>Condition</th>
        <th>Remarks</th>
      </tr>
      ${rowHtml}
      <tr><td colspan="11" style="border:none;height:48px;"></td></tr>
      <tr>
        <td colspan="4" style="border:none;">Prepared by:</td>
        <td colspan="3" style="border:none;"></td>
        <td colspan="4" style="border:none;">Reviewed by:</td>
      </tr>
      <tr><td colspan="4" style="border:none;text-align:center;height:44px;vertical-align:bottom;">${escapeHtml(preparedBy || '')}</td><td colspan="3" style="border:none;"></td><td colspan="4" style="border:none;text-align:center;vertical-align:bottom;">${escapeHtml(reviewedBy || '')}</td></tr>
      <tr>
        <td colspan="4" style="border:none;text-align:center;border-top:1px solid #000;">Concerned Inventory Committee Member</td>
        <td colspan="3" style="border:none;"></td>
        <td colspan="4" style="border:none;text-align:center;border-top:1px solid #000;">Chairman, Committee Member</td>
      </tr>
      <tr><td colspan="11" style="border:none;height:18px;"></td></tr>
      <tr><td colspan="11" style="border:none;">Date: _______________________</td></tr>
    </table>
  `;
};

const buildDisposalListExcel = ({ rows }) => {
  const totalValue = rows.reduce((sum, row) => sum + Number(row.asset_value || 0), 0);
  const rowHtml = rows.map((row, index) => `
    <tr>
      <td style="text-align:center;">${index + 1}</td>
      <td>${escapeHtml(row.article_name || '-')}</td>
      <td>${escapeHtml(row.description || '-')}</td>
      <td>${escapeHtml(row.property_number || '-')}</td>
      <td>${escapeHtml(row.classification_name || '-')}</td>
      <td style="text-align:right;">${formatExcelMoney(row.asset_value)}</td>
      <td>${escapeHtml(row.status_label || '-')}</td>
      <td>${escapeHtml(row.disposal_reason || row.inspector_findings || '-')}</td>
      <td>${escapeHtml(row.reference_number || row.case_reference_number || row.iirup_number || '-')}</td>
      <td>${escapeHtml(formatDate(row.date_disposed || row.case_date_disposed))}</td>
      <td>${escapeHtml(row.disposal_remarks || row.final_remarks || row.validation_remarks || '-')}</td>
    </tr>
  `).join('');

  return `
    <table>
      <tr><td colspan="11" style="border:none;text-align:center;font-weight:bold;">Bohol Island State University</td></tr>
      <tr><td colspan="11" style="border:none;text-align:center;">Candijay Campus</td></tr>
      <tr><td colspan="11" style="border:none;text-align:center;font-weight:bold;">LIST OF ASSETS FOR DISPOSAL / ARCHIVED DISPOSED ASSETS</td></tr>
      <tr><td colspan="11" style="border:none;height:14px;"></td></tr>
      <tr>
        <th>No.</th>
        <th>Article</th>
        <th>Description</th>
        <th>Property Number</th>
        <th>Classification</th>
        <th>Amount</th>
        <th>Status</th>
        <th>Basis / Reason</th>
        <th>Reference</th>
        <th>Date Disposed</th>
        <th>Remarks</th>
      </tr>
      ${rowHtml}
      <tr>
        <td colspan="5" style="font-weight:bold;">TOTAL</td>
        <td style="text-align:right;font-weight:bold;">${formatExcelMoney(totalValue)}</td>
        <td colspan="5"></td>
      </tr>
    </table>
  `;
};

const Reports = ({ userType, userInfo, isActive = true }) => {
  const isTechnicianReport = userType === 'Technician';
  const isClerkInventoryReport = userType === 'Clerk Inventory';
  const [activeTab, setActiveTab] = useState(isTechnicianReport ? 'maintenance_history' : (isClerkInventoryReport ? 'inventory_count_form' : 'physical_count_ppe'));

  const [physicalRows, setPhysicalRows] = useState([]);
  const [rpcspExportTarget, setRpcspExportTarget] = useState(null);
  const [physicalMeta, setPhysicalMeta] = useState(null);
  const [physicalClassifications, setPhysicalClassifications] = useState([]);
  const [physicalFundSources, setPhysicalFundSources] = useState([]);
  const [physicalSearch, setPhysicalSearch] = useState('');
  const [physicalClassificationFilter, setPhysicalClassificationFilter] = useState('');
  const [physicalFundFilter, setPhysicalFundFilter] = useState('');
  const [physicalYear, setPhysicalYear] = useState(String(new Date().getFullYear()));
  const [ppeSignatories, setPpeSignatories] = useSavedReportField(`ppe-signatories:${userInfo?.user_id || userType}`, { certifiedBy: '', approvedBy: '', verifiedBy: '' });
  const [physicalAccountablePerson, setPhysicalAccountablePerson] = useState('');
  const [physicalDesignation, setPhysicalDesignation] = useState('Campus Director');
  const [physicalAssumedOn, setPhysicalAssumedOn] = useState('');
  const physicalAccountabilityDetails = buildAccountabilityDetails({ accountablePerson: physicalAccountablePerson, designation: physicalDesignation, assumedOn: physicalAssumedOn });
  const [summaryPreparedBy, setSummaryPreparedBy] = useSavedReportField(`summary-prepared:${userInfo?.user_id || userType}`, '');
  const [summaryApprovedBy, setSummaryApprovedBy] = useSavedReportField(`summary-approved:${userInfo?.user_id || userType}`, '');
  const [pdfExporting, setPdfExporting] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [physicalLoading, setPhysicalLoading] = useState(false);
  const [physicalError, setPhysicalError] = useState('');
  const [maintenanceRows, setMaintenanceRows] = useState([]);
  const [maintenanceLoading, setMaintenanceLoading] = useState(false);
  const [maintenanceError, setMaintenanceError] = useState('');
  const [maintenanceSearch, setMaintenanceSearch] = useState('');
  const [maintenanceDateFrom, setMaintenanceDateFrom] = useState('');
  const [maintenanceDateTo, setMaintenanceDateTo] = useState('');
  const [maintenanceLocation, setMaintenanceLocation] = useState('all');
  const [inventoryCountRows, setInventoryCountRows] = useState([]);
  const [inventorySignatories, setInventorySignatories] = useSavedReportField(`inventory-count-signatories:${userInfo?.user_id || userType}`, { preparedBy: '', reviewedBy: '' });
  const [inventoryCountLoading, setInventoryCountLoading] = useState(false);
  const [inventoryCountError, setInventoryCountError] = useState('');
  const [inventorySessionFilter, setInventorySessionFilter] = useState(0);
  const [disposalRows, setDisposalRows] = useState([]);
  const [disposalMeta, setDisposalMeta] = useState(null);
  const [disposalClassifications, setDisposalClassifications] = useState([]);
  const [disposalFundSources, setDisposalFundSources] = useState([]);
  const [disposalLoading, setDisposalLoading] = useState(false);
  const [disposalError, setDisposalError] = useState('');
  const [disposalSearch, setDisposalSearch] = useState('');
  const [disposalClassificationFilter, setDisposalClassificationFilter] = useState('');
  const [disposalFundFilter, setDisposalFundFilter] = useState('');
  const [disposalStatusFilter, setDisposalStatusFilter] = useState('active');
  const { sessions: inventorySessions, currentSession, joinedSessionId, joinedSession } = useInventorySessionsData(userInfo, {
    enabled: isClerkInventoryReport && isActive,
    refreshMs: 15000,
  });
  const defaultInventorySessionId = Number(
    currentSession?.inventory_count_session_id
    || joinedSession?.inventory_count_session_id
    || joinedSessionId
    || 0,
  );
  const activeInventorySessionId = Number(inventorySessionFilter || defaultInventorySessionId || 0);
  const activeInventorySession = inventorySessions.find((session) => Number(session.inventory_count_session_id) === activeInventorySessionId)
    || currentSession
    || joinedSession
    || null;

  const fetchPhysicalCountPpe = useCallback(() => {
    setPhysicalLoading(true);
    axios
      .get(API_URL, {
        withCredentials: true,
        params: {
          mode: 'physical_count_ppe',
          search: physicalSearch.trim(),
          classification_id: physicalClassificationFilter || '',
          fund_source: physicalFundFilter || '',
          year: physicalYear || new Date().getFullYear(),
        },
      })
      .then((res) => {
        setPhysicalError('');
        setPhysicalRows(Array.isArray(res.data?.rows) ? res.data.rows : []);
        setPhysicalMeta(res.data?.meta || null);
        setPhysicalClassifications(Array.isArray(res.data?.classifications) ? res.data.classifications : []);
        setPhysicalFundSources(Array.isArray(res.data?.fund_sources) ? res.data.fund_sources : []);
      })
      .catch((err) => {
        setPhysicalRows([]);
        setPhysicalMeta(null);
        setPhysicalError(err?.response?.data?.message || 'Failed to load physical count PPE report.');
      })
      .finally(() => setPhysicalLoading(false));
  }, [physicalClassificationFilter, physicalFundFilter, physicalSearch, physicalYear]);

  const fetchMaintenanceHistory = useCallback(() => {
    setMaintenanceLoading(true);
    axios
      .get(ALERTS_API_URL, {
        withCredentials: true,
        params: { action: 'maintenance_logs', limit: 300 },
      })
      .then((res) => {
        setMaintenanceError('');
        setMaintenanceRows(Array.isArray(res.data?.maintenance_logs) ? res.data.maintenance_logs : []);
      })
      .catch((err) => {
        setMaintenanceRows([]);
        setMaintenanceError(err?.response?.data?.message || 'Failed to load maintenance history.');
      })
      .finally(() => setMaintenanceLoading(false));
  }, []);

  const fetchInventoryCountForm = useCallback(() => {
    if (!activeInventorySessionId) {
      setInventoryCountRows([]);
      setInventoryCountLoading(false);
      setInventoryCountError('');
      return;
    }

    setInventoryCountLoading(true);
    axios
      .get(LARAVEL_API_URLS.inventorySessions, {
        withCredentials: true,
        params: {
          mode: 'target-assets',
          session_id: activeInventorySessionId,
        },
      })
      .then((res) => {
        setInventoryCountError('');
        setInventoryCountRows(Array.isArray(res.data?.assets) ? res.data.assets : []);
      })
      .catch((err) => {
        setInventoryCountRows([]);
        setInventoryCountError(err?.response?.data?.message || 'Failed to load inventory count form.');
      })
      .finally(() => setInventoryCountLoading(false));
  }, [activeInventorySessionId]);

  const fetchDisposalList = useCallback(() => {
    setDisposalLoading(true);
    axios
      .get(API_URL, {
        withCredentials: true,
        params: {
          mode: 'disposal_list',
          search: disposalSearch.trim(),
          classification_id: disposalClassificationFilter || '',
          fund_source: disposalFundFilter || '',
          status: disposalStatusFilter,
        },
      })
      .then((res) => {
        setDisposalError('');
        setDisposalRows(Array.isArray(res.data?.rows) ? res.data.rows : []);
        setDisposalMeta(res.data?.meta || null);
        setDisposalClassifications(Array.isArray(res.data?.classifications) ? res.data.classifications : []);
        setDisposalFundSources(Array.isArray(res.data?.fund_sources) ? res.data.fund_sources : []);
      })
      .catch((err) => {
        setDisposalRows([]);
        setDisposalMeta(null);
        setDisposalError(err?.response?.data?.message || 'Failed to load disposal list.');
      })
      .finally(() => setDisposalLoading(false));
  }, [disposalClassificationFilter, disposalFundFilter, disposalSearch, disposalStatusFilter]);

  useEffect(() => {
    if (!isTechnicianReport) return undefined;
    const timer = window.setTimeout(() => {
      fetchMaintenanceHistory();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchMaintenanceHistory, isTechnicianReport]);

  useEffect(() => {
    if (!isClerkInventoryReport || activeTab !== 'inventory_count_form') return undefined;
    const timer = window.setTimeout(() => {
      fetchInventoryCountForm();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTab, fetchInventoryCountForm, isClerkInventoryReport]);

  useEffect(() => {
    if (activeTab !== 'disposal_list') return undefined;
    const timer = window.setTimeout(() => {
      fetchDisposalList();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTab, fetchDisposalList]);

  useEffect(() => {
    if (activeTab !== 'physical_count_ppe' && activeTab !== 'physical_count_summary') return undefined;
    const timer = window.setTimeout(() => {
      fetchPhysicalCountPpe();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTab, fetchPhysicalCountPpe]);

  const maintenanceHistoryRows = useMemo(() => {
    const query = maintenanceSearch.trim().toLowerCase();
    return maintenanceRows
      .filter((row) => String(row.maintenance_status || '').trim().toLowerCase() === 'resolved')
      .filter((row) => maintenanceLocation === 'all' || String(row.location_name || 'Unassigned Location') === maintenanceLocation)
      .filter((row) => {
        const maintainedDate = String(row.resolved_at || row.maintenance_date || '').slice(0, 10);
        if (!maintainedDate) return false;
        if (maintenanceDateFrom && maintainedDate < maintenanceDateFrom) return false;
        if (maintenanceDateTo && maintainedDate > maintenanceDateTo) return false;
        return true;
      })
      .filter((row) => {
        if (!query) return true;
        const text = [
          row.asset_name,
          row.property_number,
          row.fault_type,
          row.work_done,
          row.technician_name,
          row.requested_by_name,
        ].join(' ').toLowerCase();
        return text.includes(query);
      })
      .sort((a, b) => String(b.resolved_at || b.maintenance_date || '').localeCompare(String(a.resolved_at || a.maintenance_date || '')));
  }, [maintenanceRows, maintenanceSearch, maintenanceDateFrom, maintenanceDateTo, maintenanceLocation]);
  const maintenanceLocationOptions = useMemo(() => (
    Array.from(new Set(
      maintenanceRows
        .filter((row) => String(row.maintenance_status || '').trim().toLowerCase() === 'resolved')
        .map((row) => String(row.location_name || 'Unassigned Location').trim() || 'Unassigned Location'),
    )).sort((a, b) => a.localeCompare(b))
  ), [maintenanceRows]);
  const maintenanceReportStats = useMemo(() => ({
    completed: maintenanceHistoryRows.length,
    totalCost: maintenanceHistoryRows.reduce((sum, row) => sum + Number(row.repair_cost || 0), 0),
    assets: new Set(maintenanceHistoryRows.map((row) => Number(row.asset_id || 0)).filter(Boolean)).size,
  }), [maintenanceHistoryRows]);

  const physicalReportTitle = useMemo(() => {
    if (!physicalClassificationFilter) return 'PROPERTY, PLANT AND EQUIPMENT';
    const match = physicalClassifications.find((item) => String(item.classification_id) === String(physicalClassificationFilter));
    return match?.classification_name || 'PROPERTY, PLANT AND EQUIPMENT';
  }, [physicalClassificationFilter, physicalClassifications]);
  const physicalSummaryRows = useMemo(
    () => buildPhysicalCountSummaryRows(physicalRows, physicalClassifications),
    [physicalRows, physicalClassifications],
  );
  const physicalSummaryTotal = useMemo(
    () => physicalSummaryRows.reduce((sum, row) => sum + Number(row.total_amount || 0), 0),
    [physicalSummaryRows],
  );

  const downloadInventoryPdf = async () => {
    if (pdfExporting || inventoryCountLoading || inventoryCountError || !activeInventorySessionId) return;
    setPdfExporting(true);
    setPdfError('');
    try {
      const { buildInventoryCountPdf } = await import('./inventoryCountPdf');
      const pdf = buildInventoryCountPdf({ rows: inventoryCountRows, sessionName: activeInventorySession?.session_name, scope: formatSessionScopePreview(activeInventorySession || {}), ...inventorySignatories });
      pdf.save(`inventory-count-form-${activeInventorySessionId}.pdf`);
    } catch {
      setPdfError('Unable to create the inventory count PDF. Please try again.');
    } finally { setPdfExporting(false); }
  };

  const downloadPhysicalPdf = async () => {
    if (pdfExporting || physicalLoading || physicalError) return;
    setPdfExporting(true);
    setPdfError('');
    try {
      const { buildReportPdf } = await import('./reportPdf');
      const summary = activeTab === 'physical_count_summary';
      const year = physicalYear || new Date().getFullYear();
      const pdf = buildReportPdf({
        summary, rows: summary ? physicalSummaryRows : physicalRows,
        title: physicalReportTitle,
        asAt: physicalMeta?.as_at ? new Date(physicalMeta.as_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '-',
        year, fundCluster: summary ? formatSummaryFund(physicalFundFilter) : physicalFundFilter || 'All Funds',
        accountabilityDetails: physicalAccountabilityDetails, preparedBy: summaryPreparedBy, approvedBy: summary ? summaryApprovedBy : ppeSignatories.approvedBy,
        certifiedBy: ppeSignatories.certifiedBy, verifiedBy: ppeSignatories.verifiedBy,
      });
      pdf.save(`physical-count-${summary ? 'summary' : 'ppe'}-${year}.pdf`);
    } catch {
      setPdfError('Unable to create the PDF. Please try again.');
    } finally {
      setPdfExporting(false);
    }
  };

  const handleExport = (mode) => {
    if (mode === 'print') {
      if (activeTab === 'inventory_count_form') {
        printExcelHtml(
          buildInventoryCountFormExcel({
            rows: inventoryCountRows,
            session: activeInventorySession,
            ...inventorySignatories,
          }),
          `Inventory Count Form ${activeInventorySession?.session_name || ''}`.trim(),
          'landscape',
        );
        return;
      }

      if (activeTab === 'disposal_list') {
        printExcelHtml(
          buildDisposalListExcel({ rows: disposalRows }),
          'List of Assets for Disposal',
          'landscape',
        );
        return;
      }

      if (activeTab === 'physical_count_ppe') {
        printExcelHtml(
          buildPhysicalCountExcel({
            rows: physicalRows,
            meta: physicalMeta,
            title: physicalReportTitle,
            fundCluster: physicalFundFilter || 'All Funds',
            accountabilityDetails: physicalAccountabilityDetails,
            ...ppeSignatories,
          }),
          `Physical Count PPE ${physicalYear || new Date().getFullYear()}`,
        );
        return;
      }

      if (activeTab === 'physical_count_summary') {
        printExcelHtml(
          buildPhysicalCountSummaryExcel({
            rows: physicalSummaryRows,
            year: physicalYear || new Date().getFullYear(),
            fundCluster: physicalFundFilter,
            preparedBy: summaryPreparedBy,
            approvedBy: summaryApprovedBy,
          }),
          `Physical Count Summary ${physicalYear || new Date().getFullYear()}`,
          'portrait',
        );
        return;
      }

      window.print();
      return;
    }

    if (activeTab === 'maintenance_history') {
      downloadCsv(
        'technician-maintenance-history.csv',
        ['Asset', 'Property Number', 'Requested Date', 'Started Date', 'Resolved Date', 'Requested By', 'Issue', 'Work Done', 'Cost'],
        maintenanceHistoryRows.map((row) => [
          row.asset_name || '-',
          row.property_number || '-',
          formatDate(row.created_at),
          formatDate(row.maintenance_date),
          formatDate(row.resolved_at),
          row.requested_by_name || '-',
          row.fault_type || '-',
          row.work_done || '-',
          formatCurrencyPhp(row.repair_cost),
        ]),
      );
      return;
    }

    if (activeTab === 'inventory_count_form') {
      downloadExcelHtml(
        `inventory-count-form-${activeInventorySessionId || 'session'}.xls`,
        buildInventoryCountFormExcel({
          rows: inventoryCountRows,
          session: activeInventorySession,
            ...inventorySignatories,
        }),
      );
      return;
    }

    if (activeTab === 'disposal_list') {
      downloadExcelHtml(
        'assets-for-disposal-list.xls',
        buildDisposalListExcel({ rows: disposalRows }),
      );
      return;
    }

    if (activeTab === 'physical_count_ppe') {
      downloadExcelHtml(
        `physical-count-ppe-${physicalYear || new Date().getFullYear()}.xls`,
        buildPhysicalCountExcel({
          rows: physicalRows,
          meta: physicalMeta,
          title: physicalReportTitle,
          fundCluster: physicalFundFilter || 'All Funds',
          accountabilityDetails: physicalAccountabilityDetails,
            ...ppeSignatories,
        }),
      );
      return;
    }

    if (activeTab === 'physical_count_summary') {
      downloadExcelHtml(
        `physical-count-summary-${physicalYear || new Date().getFullYear()}.xls`,
        buildPhysicalCountSummaryExcel({
          rows: physicalSummaryRows,
          year: physicalYear || new Date().getFullYear(),
          fundCluster: physicalFundFilter,
          preparedBy: summaryPreparedBy,
          approvedBy: summaryApprovedBy,
        }),
      );
      return;
    }

  };

  if (isTechnicianReport) {
    return (
      <div className="app-container report-page-v2">
        <div className="page-header-row">
          <div>
            <h2 className="page-title"><i className="fas fa-chart-line"></i> Reports</h2>
            <p className="report-subtitle">Previous maintenance work completed by your technician account</p>
          </div>
          <button className="btn btn-blue" onClick={() => handleExport('csv')}>
            <i className="fas fa-file-export"></i> Export CSV
          </button>
        </div>

        <div className="report-kpi-grid">
          <div className="panel report-kpi-card"><p>Completed Work</p><h3>{formatNumber(maintenanceReportStats.completed)}</h3></div>
          <div className="panel report-kpi-card"><p>Assets Maintained</p><h3>{formatNumber(maintenanceReportStats.assets)}</h3></div>
          <div className="panel report-kpi-card"><p>Total Cost</p><h3>{formatCurrencyPhp(maintenanceReportStats.totalCost)}</h3></div>
        </div>

        <div className="panel report-doc-filter-panel report-maintenance-filter-panel">
          <div className="search-input-icon report-doc-search">
            <i className="fas fa-search"></i>
            <input
              type="text"
              placeholder="Search asset, property no., issue, or work done..."
              value={maintenanceSearch}
              onChange={(e) => setMaintenanceSearch(e.target.value)}
            />
          </div>
          <div className="report-maintenance-filter-group">
            <label className="report-maintenance-location-filter">
              <span>Location</span>
              <select
                className="filter-select"
                value={maintenanceLocation}
                onChange={(e) => setMaintenanceLocation(e.target.value)}
              >
                <option value="all">All Locations</option>
                {maintenanceLocationOptions.map((location) => (
                  <option key={location} value={location}>{location}</option>
                ))}
              </select>
            </label>
            <div className="report-maintenance-date-range">
            <label>
              <span>From</span>
              <input
                className="filter-select"
                type="date"
                value={maintenanceDateFrom}
                onChange={(e) => setMaintenanceDateFrom(e.target.value)}
              />
            </label>
            <label>
              <span>To</span>
              <input
                className="filter-select"
                type="date"
                value={maintenanceDateTo}
                onChange={(e) => setMaintenanceDateTo(e.target.value)}
              />
            </label>
            </div>
            {(maintenanceDateFrom || maintenanceDateTo || maintenanceLocation !== 'all') && (
              <button
                type="button"
                className="btn-reset-light"
                onClick={() => {
                  setMaintenanceDateFrom('');
                  setMaintenanceDateTo('');
                  setMaintenanceLocation('all');
                }}
              >
                Clear
              </button>
            )}
            <button className="btn-reset-light" onClick={fetchMaintenanceHistory}>
              <i className="fas fa-sync-alt"></i> Refresh
            </button>
          </div>
        </div>

        <div className="panel">
          <div className="report-doc-head">
            <h3>Previous Maintenance Report</h3>
            <span>{maintenanceHistoryRows.length} record(s)</span>
          </div>
          {maintenanceError && <div className="report-error-inline">{maintenanceError}</div>}
          <div className="table-wrapper">
            <PaginatedTable className="custom-table report-doc-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Property No.</th>
                  <th>Requested Date</th>
                  <th>Started Date</th>
                  <th>Resolved Date</th>
                  <th>Requested By</th>
                  <th>Issue</th>
                  <th>Work Done</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                {!maintenanceLoading && maintenanceHistoryRows.length > 0 ? maintenanceHistoryRows.map((row) => (
                  <tr key={row.maintenance_log_id}>
                    <td>{row.asset_name || '-'}</td>
                    <td>{row.property_number || '-'}</td>
                    <td>{formatDate(row.created_at)}</td>
                    <td>{formatDate(row.maintenance_date)}</td>
                    <td>{formatDate(row.resolved_at)}</td>
                    <td>{row.requested_by_name || '-'}</td>
                    <td>{row.fault_type || '-'}</td>
                    <td>{row.work_done || '-'}</td>
                    <td>{formatCurrencyPhp(row.repair_cost)}</td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="8" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>
                      {maintenanceLoading ? 'Loading maintenance report...' : 'No previous maintenance records found.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </PaginatedTable>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container report-page-v2">
      <div className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-chart-pie"></i> Reports</h2>
          <p className="report-subtitle">
            {isClerkInventoryReport
              ? 'Inventory count forms prepared from assigned inventory sessions'
              : 'Physical count property, plant, and equipment reports'}
          </p>
        </div>
      </div>

      <div className="panel report-toolbar-panel">
        <div className="report-tab-switch">
          {isClerkInventoryReport ? (
            <>
              <button className={`custom-tab ${activeTab === 'inventory_count_form' ? 'active' : ''}`} onClick={() => setActiveTab('inventory_count_form')}>
                <i className="fas fa-clipboard-list"></i> Inventory Count Form
              </button>

            </>
          ) : null}
          {!isClerkInventoryReport ? (
            <>
              <button className={`custom-tab ${activeTab === 'physical_count_ppe' ? 'active' : ''}`} onClick={() => setActiveTab('physical_count_ppe')}>
                <i className="fas fa-table"></i> Physical Count PPE
              </button>
              <button className={`custom-tab ${activeTab === 'physical_count_summary' ? 'active' : ''}`} onClick={() => setActiveTab('physical_count_summary')}>
                <i className="fas fa-file-alt"></i> Physical Count Summary
              </button>
              <button className={`custom-tab ${activeTab === 'physical_count_rpcsp' ? 'active' : ''}`} onClick={() => setActiveTab('physical_count_rpcsp')}>
                <i className="fas fa-table"></i> RPCSP (Annex A.8)
              </button>
              <button className={`custom-tab ${activeTab === 'disposal_list' ? 'active' : ''}`} onClick={() => setActiveTab('disposal_list')}>
                <i className="fas fa-archive"></i> Disposal List
              </button>
            </>
          ) : null}
        </div>

        {activeTab === 'physical_count_rpcsp' && <div className="report-export-wrap" ref={setRpcspExportTarget} />}
        <div className="report-export-wrap" style={activeTab === 'physical_count_rpcsp' ? { display: 'none' } : undefined}>
          {activeTab === 'inventory_count_form' && <button className="btn btn-blue" disabled={pdfExporting || inventoryCountLoading || Boolean(inventoryCountError) || !activeInventorySessionId} onClick={downloadInventoryPdf}>
            <i className="fas fa-file-pdf"></i> {pdfExporting ? 'Creating PDF...' : 'Download PDF'}
          </button>}
          {['physical_count_ppe', 'physical_count_summary'].includes(activeTab) && <button className="btn btn-blue" disabled={pdfExporting || physicalLoading || Boolean(physicalError)} onClick={downloadPhysicalPdf}>
            <i className="fas fa-file-pdf"></i> {pdfExporting ? 'Creating PDF...' : 'Download PDF'}
          </button>}
          <button className="btn btn-outline" onClick={() => handleExport('print')}>
            <i className="fas fa-print"></i> Print
          </button>
        </div>
      </div>

      {pdfError && <div className="report-error-inline" role="alert">{pdfError}</div>}

      {activeTab === 'physical_count_rpcsp' && <RpcspReport userInfo={userInfo} exportTarget={rpcspExportTarget} />}

      {activeTab === 'inventory_count_form' && (
        <>
          <div className="panel report-doc-filter-panel">
            <select className="filter-select report-accountable-input" value={activeInventorySessionId || ''} onChange={(e) => setInventorySessionFilter(Number(e.target.value || 0))}>
              <option value="">Current Inventory Session</option>
              {inventorySessions.map((session) => (
                <option key={session.inventory_count_session_id} value={session.inventory_count_session_id}>
                  {session.session_name}
                </option>
              ))}
            </select>
            <button className="btn-reset-light" onClick={fetchInventoryCountForm} disabled={inventoryCountLoading || !activeInventorySessionId}>
              <i className="fas fa-sync-alt"></i> Refresh
            </button>
          </div>

          <div className="panel inventory-count-form-panel">
            <div className="inventory-count-form-heading">
              <strong>Bohol Island State University</strong>
              <span>Candijay Campus</span>
              <h3>Inventory Count Form</h3>
            </div>
            <div className="inventory-count-form-meta">
              <p><strong>Inventory Session:</strong> {activeInventorySession?.session_name || '-'}</p>
              <p><strong>Scope:</strong> {activeInventorySession ? formatSessionScopePreview(activeInventorySession) : '-'}</p>
              <p><strong>Sheet No.:</strong> ____ of ____</p>
            </div>
            {inventoryCountError ? <div className="report-error-inline">{inventoryCountError}</div> : null}
            <div className="table-wrapper rpccppe-table-wrap">
              <PaginatedTable className="rpccppe-table inventory-count-form-table">
                <thead>
                  <tr>
                    <th>Article/Item</th>
                    <th>Description</th>
                    <th>Old Property No. Assigned</th>
                    <th>New Property No. Assigned</th>
                    <th>Unit of Measure</th>
                    <th>Unit Value</th>
                    <th>Quantity per Property Card</th>
                    <th>Quantity per Physical Count</th>
                    <th>Location/Whereabouts</th>
                    <th>Condition</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {!activeInventorySessionId ? (
                    <tr><td colSpan="11" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>Start or select an inventory session first.</td></tr>
                  ) : inventoryCountLoading ? (
                    <tr><td colSpan="11" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>Loading inventory count form...</td></tr>
                  ) : inventoryCountRows.length > 0 ? inventoryCountRows.map((row) => {
                    const scanned = Number(row.scan_count || 0) > 0;
                    return (
                      <tr key={row.asset_id}>
                        <td>{row.asset_name || '-'}</td>
                        <td>{row.description || row.asset_name || '-'}</td>
                        <td>{row.property_number || '-'}</td>
                        <td>{row.property_number || row.qr_code_string || '-'}</td>
                        <td>{row.unit_of_measure || 'unit'}</td>
                        <td className="numeric">{formatCurrencyPhp(row.asset_value)}</td>
                        <td className="numeric">1</td>
                        <td className="numeric">{scanned ? 1 : 0}</td>
                        <td>{row.expected_location_name || '-'}</td>
                        <td>{row.condition_label || '-'}</td>
                        <td>{scanned ? 'Scanned' : 'Missing'}</td>
                      </tr>
                    );
                  }) : (
                    <tr><td colSpan="11" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>No scoped assets found for this inventory session.</td></tr>
                  )}
                </tbody>
              </PaginatedTable>
            </div>
            <p className="inventory-count-form-note">
              Note: For PPE items without Property No., provide in the Remarks column other information such as Serial No./Model No./brief description that can be useful during reconciliation.
            </p>
            <div className="inventory-count-form-signatures">
              <div>
                <label htmlFor="inventory-prepared-by">Prepared by:</label>
                <input id="inventory-prepared-by" className="filter-select" placeholder="Enter prepared by name" maxLength={150} value={inventorySignatories.preparedBy} onChange={e => setInventorySignatories(current => ({ ...current, preparedBy: e.target.value }))} />
                <strong>Concerned Inventory Committee Member</strong>
              </div>
              <div>
                <label htmlFor="inventory-reviewed-by">Reviewed by:</label>
                <input id="inventory-reviewed-by" className="filter-select" placeholder="Enter reviewed by name" maxLength={150} value={inventorySignatories.reviewedBy} onChange={e => setInventorySignatories(current => ({ ...current, reviewedBy: e.target.value }))} />
                <strong>Chairman, Committee Member</strong>
              </div>
            </div>
          </div>
        </>
      )}

      {activeTab === 'disposal_list' && (
        <>
          <div className="report-kpi-grid">
            <div className="panel report-kpi-card"><p>For Disposal</p><h3>{formatNumber(disposalMeta?.for_disposal || 0)}</h3></div>
            <div className="panel report-kpi-card"><p>Disposed / Archived</p><h3>{formatNumber(disposalMeta?.disposed || 0)}</h3></div>
            <div className="panel report-kpi-card"><p>Total Amount</p><h3>{formatCurrencyPhp(disposalMeta?.total_value || 0)}</h3></div>
          </div>

          <div className="panel report-doc-filter-panel">
            <div className="search-input-icon report-doc-search">
              <i className="fas fa-search"></i>
              <input type="text" placeholder="Search article, property no., reason, or remarks..." value={disposalSearch} onChange={(e) => setDisposalSearch(e.target.value)} />
            </div>
            <select className="filter-select" value={disposalStatusFilter} onChange={(e) => setDisposalStatusFilter(e.target.value)}>
              <option value="active">For Disposal Only</option>
              <option value="disposed">Disposed / Archived</option>
              <option value="all">All Disposal Records</option>
            </select>
            <select className="filter-select" value={disposalClassificationFilter} onChange={(e) => setDisposalClassificationFilter(e.target.value)}>
              <option value="">All Classifications</option>
              {disposalClassifications.map((row) => (
                <option key={row.classification_id} value={row.classification_id}>{row.classification_name}</option>
              ))}
            </select>
            <select className="filter-select" value={disposalFundFilter} onChange={(e) => setDisposalFundFilter(e.target.value)}>
              <option value="">All Funds</option>
              {disposalFundSources.map((fund) => <option key={fund} value={fund}>{fund}</option>)}
            </select>
            <button className="btn-reset-light" onClick={() => { setDisposalSearch(''); setDisposalClassificationFilter(''); setDisposalFundFilter(''); setDisposalStatusFilter('active'); }}>
              <i className="fas fa-sync-alt"></i> Reset
            </button>
          </div>

          <div className="panel rpccppe-panel">
            <div className="rpccppe-heading">
              <h3>LIST OF ASSETS FOR DISPOSAL / ARCHIVED DISPOSED ASSETS</h3>
              <span>For Property Custodian disposal finalization and records.</span>
            </div>
            {disposalError ? <div className="report-error-inline">{disposalError}</div> : null}
            <div className="table-wrapper rpccppe-table-wrap">
              <PaginatedTable className="rpccppe-table">
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Article</th>
                    <th>Description</th>
                    <th>Property Number</th>
                    <th>Classification</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Basis / Reason</th>
                    <th>Reference</th>
                    <th>Date Disposed</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {!disposalLoading && disposalRows.length > 0 ? disposalRows.map((row, index) => (
                    <tr key={`${row.asset_id}-${row.disposal_case_id || 'asset'}`}>
                      <td className="center">{index + 1}</td>
                      <td>{row.article_name || '-'}</td>
                      <td>{row.description || '-'}</td>
                      <td>{row.property_number || '-'}</td>
                      <td>{row.classification_name || '-'}</td>
                      <td className="numeric">{formatCurrencyPhp(row.asset_value)}</td>
                      <td>{row.status_label || '-'}</td>
                      <td>{row.disposal_reason || row.inspector_findings || '-'}</td>
                      <td>{row.reference_number || row.case_reference_number || row.iirup_number || '-'}</td>
                      <td>{formatDate(row.date_disposed || row.case_date_disposed)}</td>
                      <td>{row.disposal_remarks || row.final_remarks || row.validation_remarks || '-'}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan="11" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>{disposalLoading ? 'Loading disposal list...' : 'No disposal records found.'}</td></tr>
                  )}
                </tbody>
              </PaginatedTable>
            </div>
          </div>
        </>
      )}

      {(activeTab === 'physical_count_ppe' || activeTab === 'physical_count_summary') && (
        <>
          <div className="panel report-doc-filter-panel">
            <div className="search-input-icon report-doc-search">
              <i className="fas fa-search"></i>
              <input type="text" placeholder="Search article, description, or property no..." value={physicalSearch} onChange={(e) => setPhysicalSearch(e.target.value)} />
            </div>
            <select className="filter-select" value={physicalClassificationFilter} onChange={(e) => setPhysicalClassificationFilter(e.target.value)}>
              <option value="">All PPE Classifications</option>
              {physicalClassifications.map((row) => (
                <option key={row.classification_id} value={row.classification_id}>{row.classification_name}</option>
              ))}
            </select>
            <select className="filter-select" value={physicalFundFilter} onChange={(e) => setPhysicalFundFilter(e.target.value)}>
              <option value="">All Fund Clusters</option>
              {physicalFundSources.map((fund) => <option key={fund} value={fund}>{fund}</option>)}
            </select>
            <input className="filter-select report-year-input" type="number" min="2000" max="2100" value={physicalYear} onChange={(e) => setPhysicalYear(e.target.value)} aria-label="Report year" />
            {activeTab === 'physical_count_summary' && (
              <>
                <input className="filter-select report-accountable-input" type="text" placeholder="Prepared by" value={summaryPreparedBy} onChange={(e) => setSummaryPreparedBy(e.target.value)} />
                <input className="filter-select report-accountable-input" type="text" placeholder="Approved by" value={summaryApprovedBy} onChange={(e) => setSummaryApprovedBy(e.target.value)} />
              </>
            )}
            <button className="btn-reset-light" onClick={() => { setPhysicalSearch(''); setPhysicalClassificationFilter(''); setPhysicalFundFilter(''); setPhysicalAccountablePerson(''); setPhysicalDesignation('Campus Director'); setPhysicalAssumedOn(''); setSummaryPreparedBy(''); setSummaryApprovedBy(''); }}>
              <i className="fas fa-sync-alt"></i> Reset
            </button>
          </div>
        </>
      )}

      {activeTab === 'physical_count_ppe' && (
        <>
          <div className="panel report-doc-filter-panel report-accountability-panel" aria-label="PPE accountability">
            <div style={{ display: 'grid', gap: 6, flex: '1 1 100%' }}><strong>Agency / Entity</strong><span>{REPORT_ENTITY}</span></div>
            {[
              ['Accountable person', physicalAccountablePerson, setPhysicalAccountablePerson, 'text'],
              ['Designation', physicalDesignation, setPhysicalDesignation, 'text'],
              ['Accountability assumed on', physicalAssumedOn, setPhysicalAssumedOn, 'date'],
            ].map(([label, value, onChange, type]) => <label key={label} style={{ display: 'grid', gap: 6, flex: '1 1 240px' }}>
              <strong>{label}</strong>
              <input className="filter-select" type={type} maxLength={250} value={value} onChange={event => onChange(event.target.value)} />
            </label>)}
          </div>
          <div className="panel report-doc-filter-panel" aria-label="Report signatories">
            {[
              ['certifiedBy', 'Certified Correct by', 'Supply Officer / Designate'],
              ['approvedBy', 'Approved by', 'Campus Director'],
              ['verifiedBy', 'Verified by', 'COA Representative'],
            ].map(([key, label, role]) => <label key={key} style={{ display: 'grid', gap: 6, flex: '1 1 220px' }}>
              <strong>{label}</strong>
              <input className="filter-select" type="text" maxLength={150} placeholder={role} value={ppeSignatories[key]} onChange={event => setPpeSignatories(current => ({ ...current, [key]: event.target.value }))} />
            </label>)}
          </div>
          <div className="panel rpccppe-panel">
            <div className="rpccppe-heading">
              <h3>REPORT ON PHYSICAL COUNT OF PROPERTY, PLANT AND EQUIPMENT</h3>
              <strong>{physicalReportTitle}</strong>
              <span>(Type of Property, Plant & Equipment)</span>
              <b>As at the Year Ending December 31, {physicalYear || new Date().getFullYear()}</b>
            </div>
            <div className="rpccppe-meta">
              <p><strong>Fund Cluster:</strong> {physicalFundFilter || 'All Funds'}</p>
              <p>{physicalAccountabilityDetails}</p>
            </div>
            {physicalError && <div className="report-error-inline">{physicalError}</div>}
            <div className="table-wrapper rpccppe-table-wrap">
              <PaginatedTable className="rpccppe-table">
                <colgroup>
                  {RPCCPPE_COLUMN_WIDTHS.map((width, index) => <col key={`${width}-${index}`} style={{ width }} />)}
                </colgroup>
                <thead>
                  <tr>
                    <th rowSpan="2">Article</th>
                    <th rowSpan="2">Description</th>
                    <th rowSpan="2">Property Number</th>
                    <th rowSpan="2">Unit of Measure</th>
                    <th rowSpan="2">Unit Value</th>
                    <th rowSpan="2">QUANTITY per PROPERTY CARD</th>
                    <th rowSpan="2">QUANTITY per PHYSICAL COUNT</th>
                    <th colSpan="2">Shortage/Overage</th>
                    <th rowSpan="2">Remarks</th>
                  </tr>
                  <tr>
                    <th>Qty</th>
                    <th>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {!physicalLoading && physicalRows.length > 0 ? physicalRows.map((row) => (
                    <tr key={row.asset_id}>
                      <td>{row.article_name || '-'}</td>
                      <td>{row.description || '-'}</td>
                      <td>{row.property_number || '-'}</td>
                      <td>{row.unit_of_measure || 'unit'}</td>
                      <td className="numeric">{formatCurrencyPhp(row.unit_value)}</td>
                      <td className="numeric">{row.quantity_property_card ?? 1}</td>
                      <td className="numeric">{row.quantity_physical_count ?? 0}</td>
                      <td className="numeric">{row.shortage_quantity ?? ''}</td>
                      <td className="numeric">{row.shortage_value ? formatCurrencyPhp(row.shortage_value) : ''}</td>
                      <td>{row.remarks || '-'}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan="10" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>{physicalLoading ? 'Loading physical count report...' : 'No property records found.'}</td></tr>
                  )}
                  <tr className="rpccppe-subtotal-row">
                    <td colSpan="4">SUB-TOTAL</td>
                    <td className="numeric">{formatCurrencyPhp(physicalRows.reduce((sum, row) => sum + Number(row.unit_value || 0), 0))}</td>
                    <td colSpan="5"></td>
                  </tr>
                </tbody>
              </PaginatedTable>
            </div>
          </div>
        </>
      )}

      {activeTab === 'physical_count_summary' && (
        <div className="panel ppe-summary-panel">
          <div className="ppe-summary-sheet">
            <div className="ppe-summary-header">
              <img src="/logo.png" alt="" />
              <div>
                <p>Republic of the Philippines</p>
                <strong>BOHOL ISLAND STATE UNIVERSITY</strong>
                <p>Candijay Campus, Cogtong</p>
                <p>Candijay, Bohol</p>
              </div>
            </div>
            <div className="ppe-summary-title">
              <h3>SUMMARY OF PHYSICAL COUNT OF PROPERTY, PLANT AND EQUIPMENT</h3>
              <p>As of December 31, {physicalYear || new Date().getFullYear()}</p>
              <strong>{formatSummaryFund(physicalFundFilter)}</strong>
            </div>
            {physicalError && <div className="report-error-inline">{physicalError}</div>}
            <div className="table-wrapper ppe-summary-table-wrap">
              <PaginatedTable className="ppe-summary-table">
                <colgroup>
                  <col style={{ width: '8%' }} />
                  <col style={{ width: '18%' }} />
                  <col style={{ width: '54%' }} />
                  <col style={{ width: '20%' }} />
                </colgroup>
                <thead>
                  <tr>
                    <th colSpan="2">Account Code</th>
                    <th rowSpan="2">Account Title</th>
                    <th rowSpan="2">Total Amount</th>
                  </tr>
                  <tr>
                    <th>OLD</th>
                    <th>NEW</th>
                  </tr>
                </thead>
                <tbody>
                  {!physicalLoading && physicalSummaryRows.length > 0 ? physicalSummaryRows.map((row) => (
                    <tr key={`${row.classification_id || row.account_title}`}>
                      <td className="center">{row.old_account_code || ''}</td>
                      <td><strong>{row.new_account_code || '-'}</strong></td>
                      <td><strong>{row.account_title}</strong></td>
                      <td className="numeric">{row.total_amount ? formatExcelMoney(row.total_amount) : '-'}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan="4" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>{physicalLoading ? 'Loading summary report...' : 'No property records found.'}</td></tr>
                  )}
                  <tr className="ppe-summary-grand-total">
                    <td colSpan="3">Grand Total</td>
                    <td className="numeric">{formatExcelMoney(physicalSummaryTotal)}</td>
                  </tr>
                </tbody>
              </PaginatedTable>
            </div>
            <div className="ppe-summary-signatures">
              <div>
                <p>Prepared by:</p>
                <strong>{summaryPreparedBy || ''}</strong>
                <span>Supply Officer - Designate</span>
              </div>
              <div>
                <p>Approved:</p>
                <strong>{summaryApprovedBy || ''}</strong>
                <span>Campus Director</span>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default Reports;
