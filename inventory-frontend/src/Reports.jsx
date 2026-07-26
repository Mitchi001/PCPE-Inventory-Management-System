import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi } from './api';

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

const formatDateTime = (value) => {
  if (!value) return '-';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString();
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

const printExcelHtml = (html, title = 'Physical Count PPE Report') => {
  const printWindow = window.open('', '_blank', 'width=1200,height=800');
  if (!printWindow) return;

  printWindow.document.write(`<!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        <title>${escapeHtml(title)}</title>
        <style>
          @page { size: legal landscape; margin: 10mm 3mm; }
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

const buildRpccppeColGroup = () =>
  `<colgroup>${RPCCPPE_COLUMN_WIDTHS.map((width) => `<col style="width:${width};" />`).join('')}</colgroup>`;

const buildPhysicalCountExcel = ({ rows, meta, title, fundCluster, accountablePerson }) => {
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
      <tr><td colspan="10">For which ${escapeHtml(accountablePerson || 'the accountable officer')} is accountable, having assumed such accountability.</td></tr>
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
        <td colspan="2" style="text-align:center;">Supply Officer / Designate</td>
        <td colspan="2" style="text-align:center;">Campus Director</td>
        <td colspan="2" style="text-align:center;">COA Representative</td>
      </tr>
    </table>
  `;
};

const Reports = ({ userType }) => {
  const isTechnicianReport = userType === 'Technician';
  const [activeTab, setActiveTab] = useState(isTechnicianReport ? 'maintenance_history' : 'summary');
  const [summaryData, setSummaryData] = useState(null);
  const [classificationData, setClassificationData] = useState([]);
  const [summaryError, setSummaryError] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryGeneratedAt, setSummaryGeneratedAt] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [dateRangeOpen, setDateRangeOpen] = useState(false);
  const [draftDateFrom, setDraftDateFrom] = useState('');
  const [draftDateTo, setDraftDateTo] = useState('');
  const [documents, setDocuments] = useState([]);
  const [docsError, setDocsError] = useState('');
  const [docsLoading, setDocsLoading] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewDocument, setViewDocument] = useState(null);
  const [viewAssets, setViewAssets] = useState([]);
  const [viewStatus, setViewStatus] = useState('Active');
  const [sortField, setSortField] = useState('date_issued');
  const [sortDirection, setSortDirection] = useState('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [propertySearch, setPropertySearch] = useState('');
  const [propertyClassificationFilter, setPropertyClassificationFilter] = useState('');
  const [propertyStatusFilter, setPropertyStatusFilter] = useState('');
  const [propertyCards, setPropertyCards] = useState([]);
  const [propertyCardsError, setPropertyCardsError] = useState('');
  const [propertyCardsLoading, setPropertyCardsLoading] = useState(false);
  const [propertyPage, setPropertyPage] = useState(1);
  const [propertyPageSize, setPropertyPageSize] = useState(10);
  const [propertyCardModalOpen, setPropertyCardModalOpen] = useState(false);
  const [propertyCardLoading, setPropertyCardLoading] = useState(false);
  const [propertyCardDetail, setPropertyCardDetail] = useState(null);
  const [propertyCardMovements, setPropertyCardMovements] = useState([]);

  const [physicalRows, setPhysicalRows] = useState([]);
  const [physicalMeta, setPhysicalMeta] = useState(null);
  const [physicalClassifications, setPhysicalClassifications] = useState([]);
  const [physicalFundSources, setPhysicalFundSources] = useState([]);
  const [physicalSearch, setPhysicalSearch] = useState('');
  const [physicalClassificationFilter, setPhysicalClassificationFilter] = useState('');
  const [physicalFundFilter, setPhysicalFundFilter] = useState('');
  const [physicalYear, setPhysicalYear] = useState(String(new Date().getFullYear()));
  const [physicalAccountablePerson, setPhysicalAccountablePerson] = useState('');
  const [physicalLoading, setPhysicalLoading] = useState(false);
  const [physicalError, setPhysicalError] = useState('');
  const [maintenanceRows, setMaintenanceRows] = useState([]);
  const [maintenanceLoading, setMaintenanceLoading] = useState(false);
  const [maintenanceError, setMaintenanceError] = useState('');
  const [maintenanceSearch, setMaintenanceSearch] = useState('');
  const [maintenanceDateFrom, setMaintenanceDateFrom] = useState('');
  const [maintenanceDateTo, setMaintenanceDateTo] = useState('');
  const [maintenanceLocation, setMaintenanceLocation] = useState('all');

  const fetchSummary = useCallback(() => {
    setSummaryLoading(true);
    getCachedApi(API_URL, { withCredentials: true, params: { mode: 'summary' } })
      .then((res) => {
        setSummaryError('');
        setSummaryData(res.data?.summary || null);
        setClassificationData(Array.isArray(res.data?.classification) ? res.data.classification : []);
        setSummaryGeneratedAt(res.data?.generated_at || '');
      })
      .catch((err) => {
        setSummaryData(null);
        setClassificationData([]);
        setSummaryError(err?.response?.data?.message || 'Failed to load report summary.');
      })
      .finally(() => setSummaryLoading(false));
  }, []);

  const fetchDocuments = useCallback(() => {
    setDocsLoading(true);
    axios
      .get(API_URL, {
        withCredentials: true,
        params: { mode: 'list', search: search.trim(), type: typeFilter, date_from: dateFrom, date_to: dateTo },
      })
      .then((res) => {
        setDocsError('');
        setDocuments(Array.isArray(res.data?.documents) ? res.data.documents : []);
        setPage(1);
      })
      .catch((err) => {
        setDocuments([]);
        setDocsError(err?.response?.data?.message || 'Failed to load accountability documents.');
      })
      .finally(() => setDocsLoading(false));
  }, [dateFrom, dateTo, search, typeFilter]);

  const fetchPropertyCards = useCallback(() => {
    setPropertyCardsLoading(true);
    axios
      .get(API_URL, {
        withCredentials: true,
        params: {
          mode: 'property_card_list',
          search: propertySearch.trim(),
          classification_id: propertyClassificationFilter || '',
          status_id: propertyStatusFilter || '',
        },
      })
      .then((res) => {
        setPropertyCardsError('');
        setPropertyCards(Array.isArray(res.data?.property_cards) ? res.data.property_cards : []);
        setPropertyPage(1);
      })
      .catch((err) => {
        setPropertyCards([]);
        setPropertyCardsError(err?.response?.data?.message || 'Failed to load property cards.');
      })
      .finally(() => setPropertyCardsLoading(false));
  }, [propertyClassificationFilter, propertySearch, propertyStatusFilter]);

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

  const openDocumentModal = (row) => {
    if (!row?.accountability_document_id) return;
    setViewModalOpen(true);
    setViewLoading(true);
    setViewDocument(null);
    setViewAssets([]);
    setViewStatus(row.document_status || 'Active');
    axios
      .get(API_URL, { withCredentials: true, params: { mode: 'detail', document_id: row.accountability_document_id } })
      .then((res) => {
        setViewDocument(res.data?.document || null);
        setViewAssets(Array.isArray(res.data?.assets) ? res.data.assets : []);
      })
      .catch(() => {
        setViewDocument(null);
        setViewAssets([]);
      })
      .finally(() => setViewLoading(false));
  };

  const openPropertyCardModal = (row) => {
    if (!row?.asset_id) return;
    setPropertyCardModalOpen(true);
    setPropertyCardLoading(true);
    setPropertyCardDetail(null);
    setPropertyCardMovements([]);
    axios
      .get(API_URL, { withCredentials: true, params: { mode: 'property_card_detail', asset_id: row.asset_id } })
      .then((res) => {
        setPropertyCardDetail(res.data?.property_card || null);
        setPropertyCardMovements(Array.isArray(res.data?.movements) ? res.data.movements : []);
      })
      .catch(() => {
        setPropertyCardDetail(null);
        setPropertyCardMovements([]);
      })
      .finally(() => setPropertyCardLoading(false));
  };

  useEffect(() => {
    if (isTechnicianReport) return undefined;
    const timer = window.setTimeout(() => {
      fetchSummary();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchSummary, isTechnicianReport]);

  useEffect(() => {
    if (!isTechnicianReport) return undefined;
    const timer = window.setTimeout(() => {
      fetchMaintenanceHistory();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchMaintenanceHistory, isTechnicianReport]);

  useEffect(() => {
    if (activeTab !== 'documents') return undefined;
    const timer = window.setTimeout(() => {
      fetchDocuments();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTab, fetchDocuments]);

  useEffect(() => {
    if (activeTab !== 'property_cards') return undefined;
    const timer = window.setTimeout(() => {
      fetchPropertyCards();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTab, fetchPropertyCards]);

  useEffect(() => {
    if (activeTab !== 'physical_count_ppe') return undefined;
    const timer = window.setTimeout(() => {
      fetchPhysicalCountPpe();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTab, fetchPhysicalCountPpe]);

  const sortedDocuments = useMemo(() => {
    const list = [...documents];
    list.sort((a, b) => {
      let left = a?.[sortField];
      let right = b?.[sortField];
      if (sortField === 'issued_to') {
        left = `${a.to_last_name || ''}, ${a.to_first_name || ''}`;
        right = `${b.to_last_name || ''}, ${b.to_first_name || ''}`;
      }
      if (sortField === 'date_issued') {
        left = left ? new Date(left).getTime() : 0;
        right = right ? new Date(right).getTime() : 0;
      }
      left = left ?? '';
      right = right ?? '';
      const compare = String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: 'base' });
      return sortDirection === 'asc' ? compare : -compare;
    });
    return list;
  }, [documents, sortField, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedDocuments.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedDocuments = useMemo(
    () => sortedDocuments.slice((currentPage - 1) * pageSize, (currentPage - 1) * pageSize + pageSize),
    [currentPage, pageSize, sortedDocuments],
  );
  const propertyTotalPages = Math.max(1, Math.ceil(propertyCards.length / propertyPageSize));
  const currentPropertyPage = Math.min(propertyPage, propertyTotalPages);
  const pagedPropertyCards = useMemo(
    () => propertyCards.slice((currentPropertyPage - 1) * propertyPageSize, (currentPropertyPage - 1) * propertyPageSize + propertyPageSize),
    [currentPropertyPage, propertyCards, propertyPageSize],
  );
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

  const metrics = useMemo(() => {
    const s = summaryData || {};
    return [
      ['Total Assets Registered', s.total_assets_registered],
      ['In Stock', s.in_stock],
      ['Currently Issued', s.currently_issued],
      ['Under Maintenance', s.under_maintenance],
      ['Condemned', s.condemned],
      ['Total ICS Documents', s.total_ics_documents],
      ['Total PAR Documents', s.total_par_documents],
      ['Active Accountability Docs', s.active_accountability_docs],
      ['Returned Documents', s.returned_documents],
      ['Total Asset Value (P)', formatCurrencyPhp(s.total_asset_value)],
      ['Avg. Asset Value (P)', formatCurrencyPhp(s.avg_asset_value)],
      ['Active End Users', s.active_end_users],
    ];
  }, [summaryData]);

  const physicalReportTitle = useMemo(() => {
    if (!physicalClassificationFilter) return 'PROPERTY, PLANT AND EQUIPMENT';
    const match = physicalClassifications.find((item) => String(item.classification_id) === String(physicalClassificationFilter));
    return match?.classification_name || 'PROPERTY, PLANT AND EQUIPMENT';
  }, [physicalClassificationFilter, physicalClassifications]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortField(field);
    setSortDirection(field === 'date_issued' ? 'desc' : 'asc');
  };

  const handleExport = (mode) => {
    if (mode === 'print') {
      if (activeTab === 'physical_count_ppe') {
        printExcelHtml(
          buildPhysicalCountExcel({
            rows: physicalRows,
            meta: physicalMeta,
            title: physicalReportTitle,
            fundCluster: physicalFundFilter || 'All Funds',
            accountablePerson: physicalAccountablePerson,
          }),
          `Physical Count PPE ${physicalYear || new Date().getFullYear()}`,
        );
        return;
      }

      window.print();
      return;
    }

    if (activeTab === 'summary') {
      downloadCsv('system-summary-report.csv', ['Metric', 'Value'], metrics.map(([label, value]) => [label, value ?? 0]));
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

    if (activeTab === 'documents') {
      downloadCsv(
        'accountability-documents-report.csv',
        ['Type', 'Reference #', 'Issued To', 'Date Issued', 'Status'],
        sortedDocuments.map((doc) => [
          doc.reference_type || '-',
          doc.accountability_reference_number || '-',
          `${doc.to_last_name || ''}, ${doc.to_first_name || ''}`.replace(/^,\s*/, '') || '-',
          formatDate(doc.date_issued),
          doc.document_status || 'Active',
        ]),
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
          accountablePerson: physicalAccountablePerson,
        }),
      );
      return;
    }

    downloadCsv(
      'property-cards-report.csv',
      ['Property Number', 'Article', 'Unit of Measure', 'Classification', 'Status', 'Current Holder', 'Reference No.'],
      propertyCards.map((card) => [
        card.property_number || '-',
        card.asset_name || '-',
        card.unit_of_measure || 'unit',
        card.classification_name || '-',
        card.status_label || '-',
        card.current_holder_name || '-',
        card.current_reference_number || '-',
      ]),
    );
  };

  const handleModalExport = () => {
    if (!viewDocument) return;
    downloadCsv(
      `${viewDocument.accountability_reference_number || 'accountability-document'}-articles.csv`,
      ['Property #', 'Article', 'Unit of Measure', 'Value'],
      viewAssets.map((asset) => [
        asset.property_number || '-',
        asset.asset_name || '-',
        asset.unit_of_measure || 'unit',
        asset.asset_value !== null && asset.asset_value !== undefined ? formatCurrencyPhp(asset.asset_value) : '-',
      ]),
    );
  };

  const handlePropertyCardExport = () => {
    if (!propertyCardDetail) return;
    downloadCsv(
      `${propertyCardDetail.property_number || 'property-card'}-movements.csv`,
      ['Date', 'Reference', 'Transaction', 'Party / Office', 'Receipt Qty', 'Issue / Transfer Qty', 'Balance', 'Amount', 'Remarks'],
      propertyCardMovements.map((movement) => [
        formatDate(movement.date),
        movement.reference_number || '-',
        movement.transaction_label || '-',
        movement.party || '-',
        movement.quantity_in ?? 0,
        movement.quantity_out ?? 0,
        movement.balance ?? 0,
        movement.amount !== null && movement.amount !== undefined ? formatCurrencyPhp(movement.amount) : '-',
        movement.remarks || '-',
      ]),
    );
  };

  const clearDateRange = () => {
    setDraftDateFrom('');
    setDraftDateTo('');
    setDateFrom('');
    setDateTo('');
    setDateRangeOpen(false);
  };

  const closeModal = () => {
    setViewModalOpen(false);
    setViewLoading(false);
    setViewDocument(null);
    setViewAssets([]);
    setViewStatus('Active');
  };

  const closePropertyCardModal = () => {
    setPropertyCardModalOpen(false);
    setPropertyCardLoading(false);
    setPropertyCardDetail(null);
    setPropertyCardMovements([]);
  };

  const summaryTotalAssets = Number(summaryData?.total_assets_registered || 0);
  const dateRangeLabel = dateFrom || dateTo ? `${dateFrom || '...'} to ${dateTo || '...'}` : 'Date Range';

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
            <table className="custom-table report-doc-table">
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
            </table>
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
          <p className="report-subtitle">Accountability documents, property cards, and system summary reports</p>
        </div>
      </div>

      <div className="panel report-toolbar-panel">
        <div className="report-tab-switch">
          <button className={`custom-tab ${activeTab === 'summary' ? 'active' : ''}`} onClick={() => setActiveTab('summary')}>
            <i className="fas fa-chart-bar"></i> System Summary
          </button>
          <button className={`custom-tab ${activeTab === 'documents' ? 'active' : ''}`} onClick={() => setActiveTab('documents')}>
            <i className="fas fa-file-signature"></i> Accountability Documents
          </button>
          <button className={`custom-tab ${activeTab === 'property_cards' ? 'active' : ''}`} onClick={() => setActiveTab('property_cards')}>
            <i className="fas fa-folder-open"></i> Property Card
          </button>
          <button className={`custom-tab ${activeTab === 'physical_count_ppe' ? 'active' : ''}`} onClick={() => setActiveTab('physical_count_ppe')}>
            <i className="fas fa-table"></i> Physical Count PPE
          </button>
        </div>

        <div className="report-export-wrap">
          <button className="btn btn-blue" onClick={() => handleExport('csv')}>
            <i className="fas fa-file-export"></i> {activeTab === 'physical_count_ppe' ? 'Download Excel' : 'Export CSV'}
          </button>
          <button className="btn btn-outline" onClick={() => handleExport('print')}>
            <i className="fas fa-print"></i> Print
          </button>
        </div>
      </div>

      {activeTab === 'summary' && (
        <>
          <div className="panel report-meta-panel">
            <span><b>Last updated:</b> {formatDateTime(summaryGeneratedAt)}</span>
            <button className="btn-reset-light" onClick={fetchSummary}>
              <i className="fas fa-sync-alt"></i> Refresh
            </button>
          </div>

          {summaryError && (
            <div className="panel report-error-panel">
              <p>{summaryError}</p>
            </div>
          )}

          <div className="report-kpi-grid">
            <div className="panel report-kpi-card"><p>Total Assets</p><h3>{formatNumber(summaryData?.total_assets_registered)}</h3></div>
            <div className="panel report-kpi-card"><p>In Stock</p><h3>{formatNumber(summaryData?.in_stock)}</h3></div>
            <div className="panel report-kpi-card"><p>Issued</p><h3>{formatNumber(summaryData?.currently_issued)}</h3></div>
            <div className="panel report-kpi-card"><p>Total Asset Value</p><h3>{formatCurrencyPhp(summaryData?.total_asset_value)}</h3></div>
          </div>

          <div className="split-view report-summary-grid">
            <div className="panel">
              <h3>Asset Summary Metrics</h3>
              {summaryLoading ? (
                <p className="faculty-empty">Loading summary metrics...</p>
              ) : (
                <div className="table-wrapper" style={{ marginTop: 8 }}>
                  <table className="custom-table report-metrics-table">
                    <thead><tr><th>Metric</th><th>Value</th></tr></thead>
                    <tbody>
                      {metrics.map(([label, value]) => (
                        <tr key={label}>
                          <td>{label}</td>
                          <td>{typeof value === 'number' ? formatNumber(value) : value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="panel">
              <h3>Assets by Classification</h3>
              {summaryLoading ? (
                <p className="faculty-empty">Loading classification summary...</p>
              ) : (
                <div className="table-wrapper" style={{ marginTop: 8 }}>
                  <table className="custom-table">
                    <thead><tr><th>Classification / Account Title</th><th>Count</th><th>Share</th><th>Total Value</th></tr></thead>
                    <tbody>
                      {classificationData.length > 0 ? classificationData.map((row) => {
                        const count = Number(row.asset_count || 0);
                        const share = summaryTotalAssets > 0 ? (count / summaryTotalAssets) * 100 : 0;
                        return (
                          <tr key={`${row.classification_name}-${count}`}>
                            <td>{row.classification_name || 'Unclassified'}</td>
                            <td>{formatNumber(count)}</td>
                            <td><div className="report-share-cell"><div className="report-share-track"><span style={{ width: `${Math.min(100, share)}%` }}></span></div><small>{share.toFixed(1)}%</small></div></td>
                            <td>{formatCurrencyPhp(row.total_value)}</td>
                          </tr>
                        );
                      }) : <tr><td colSpan="4" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>No classification data available.</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {activeTab === 'documents' && (
        <>
          <div className="panel report-doc-filter-panel">
            <div className="search-input-icon report-doc-search">
              <i className="fas fa-search"></i>
              <input type="text" placeholder="Search documents..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="filter-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All Types</option>
              <option value="PAR">PAR</option>
              <option value="ICS">ICS</option>
            </select>
            <div className="report-date-range-wrap">
              <button
                type="button"
                className={`filter-select report-date-range-trigger ${dateFrom || dateTo ? 'has-value' : ''}`}
                onClick={() => {
                  if (dateRangeOpen) return setDateRangeOpen(false);
                  setDraftDateFrom(dateFrom);
                  setDraftDateTo(dateTo);
                  setDateRangeOpen(true);
                }}
              >
                <i className="fas fa-calendar-alt"></i> {dateRangeLabel}
              </button>
              {dateRangeOpen && (
                <div className="report-date-range-popover">
                  <label>From<input type="date" className="filter-select" value={draftDateFrom} onChange={(e) => setDraftDateFrom(e.target.value)} /></label>
                  <label>To<input type="date" className="filter-select" value={draftDateTo} onChange={(e) => setDraftDateTo(e.target.value)} /></label>
                  <div className="report-date-range-actions">
                    <button type="button" className="btn-reset-light" onClick={clearDateRange}>Clear</button>
                    <button type="button" className="btn btn-blue" onClick={() => { setDateFrom(draftDateFrom); setDateTo(draftDateTo); setDateRangeOpen(false); }}>Apply</button>
                  </div>
                </div>
              )}
            </div>
            <button className="btn-reset-light" onClick={() => { setSearch(''); setTypeFilter(''); clearDateRange(); }}>
              <i className="fas fa-sync-alt"></i> Reset
            </button>
          </div>

          <div className="panel">
            <div className="report-doc-head"><h3>Accountability Documents</h3><span>Showing {sortedDocuments.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}-{Math.min(currentPage * pageSize, sortedDocuments.length)} of {sortedDocuments.length}</span></div>
            {docsError && <div className="report-error-inline">{docsError}</div>}
            <div className="table-wrapper">
              <table className="custom-table report-doc-table">
                <thead>
                  <tr>
                    <th><button className="sort-link" onClick={() => handleSort('accountability_reference_number')}>Reference No.</button></th>
                    <th><button className="sort-link" onClick={() => handleSort('reference_type')}>Type</button></th>
                    <th><button className="sort-link" onClick={() => handleSort('issued_to')}>Issued To</button></th>
                    <th><button className="sort-link" onClick={() => handleSort('date_issued')}>Date Issued</button></th>
                    <th><button className="sort-link" onClick={() => handleSort('document_status')}>Status</button></th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {!docsLoading && pagedDocuments.length > 0 ? pagedDocuments.map((doc) => {
                    const issuedTo = `${doc.to_first_name || ''} ${doc.to_last_name || ''}`.trim() || '-';
                    const status = (doc.document_status || 'Active').toLowerCase();
                    return (
                      <tr key={doc.accountability_document_id}>
                        <td>{doc.accountability_reference_number || '-'}</td>
                        <td><span className="report-type-chip">{doc.reference_type || '-'}</span></td>
                        <td>{issuedTo}</td>
                        <td>{formatDate(doc.date_issued)}</td>
                        <td><span className={`status-pill ${status === 'returned' ? 'returned' : 'active'}`}>{doc.document_status || 'Active'}</span></td>
                        <td><button className="btn-reset-light report-view-btn" onClick={() => openDocumentModal(doc)}><i className="fas fa-eye"></i> View</button></td>
                      </tr>
                    );
                  }) : <tr><td colSpan="6" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>{docsLoading ? 'Loading documents...' : 'No accountability documents found.'}</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="report-pagination">
              <div><label htmlFor="report-page-size">Rows:</label>{' '}<select id="report-page-size" className="filter-select" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}><option value={5}>5</option><option value={10}>10</option><option value={20}>20</option></select></div>
              <div><button className="btn-reset-light" onClick={() => setPage((p) => Math.max(1, Math.min(totalPages, p) - 1))} disabled={currentPage <= 1}>Prev</button><span>Page {currentPage} of {totalPages}</span><button className="btn-reset-light" onClick={() => setPage((p) => Math.min(totalPages, Math.min(totalPages, p) + 1))} disabled={currentPage >= totalPages}>Next</button></div>
            </div>
          </div>
        </>
      )}

      {activeTab === 'property_cards' && (
        <>
          <div className="panel report-doc-filter-panel">
            <div className="search-input-icon report-doc-search">
              <i className="fas fa-search"></i>
              <input type="text" placeholder="Search property number or article..." value={propertySearch} onChange={(e) => setPropertySearch(e.target.value)} />
            </div>
            <select className="filter-select" value={propertyClassificationFilter} onChange={(e) => setPropertyClassificationFilter(e.target.value)}>
              <option value="">All Classifications</option>
              {classificationData.map((row) => (
                <option key={`${row.classification_id || row.category_id || row.classification_name}`} value={row.classification_id || row.category_id || ''}>
                  {row.classification_name || 'Unclassified'}
                </option>
              ))}
            </select>
            <select className="filter-select" value={propertyStatusFilter} onChange={(e) => setPropertyStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="1">In Stock</option>
              <option value="2">Issued</option>
              <option value="3">Returned</option>
              <option value="4">Under Maintenance</option>
              <option value="5">Condemned</option>
            </select>
            <button className="btn-reset-light" onClick={() => { setPropertySearch(''); setPropertyClassificationFilter(''); setPropertyStatusFilter(''); }}>
              <i className="fas fa-sync-alt"></i> Reset
            </button>
          </div>

          <div className="panel">
            <div className="report-doc-head"><h3>Property Cards</h3><span>Showing {propertyCards.length === 0 ? 0 : (currentPropertyPage - 1) * propertyPageSize + 1}-{Math.min(currentPropertyPage * propertyPageSize, propertyCards.length)} of {propertyCards.length}</span></div>
            {propertyCardsError && <div className="report-error-inline">{propertyCardsError}</div>}
            <div className="table-wrapper">
              <table className="custom-table report-doc-table">
                <thead><tr><th>Property Number</th><th>Article</th><th>UoM</th><th>Classification</th><th>Status</th><th>Current Holder</th><th>Action</th></tr></thead>
                <tbody>
                  {!propertyCardsLoading && pagedPropertyCards.length > 0 ? pagedPropertyCards.map((card) => {
                    const status = String(card.status_label || '').toLowerCase();
                    return (
                      <tr key={card.asset_id}>
                        <td>{card.property_number || '-'}</td>
                        <td>{card.asset_name || '-'}</td>
                        <td>{card.unit_of_measure || 'unit'}</td>
                        <td>{card.classification_name || '-'}</td>
                        <td><span className={`status-pill ${status === 'returned' ? 'returned' : 'active'}`}>{card.status_label || '-'}</span></td>
                        <td>{card.current_holder_name?.trim() || '-'}</td>
                        <td><button className="btn-reset-light report-view-btn" onClick={() => openPropertyCardModal(card)}><i className="fas fa-eye"></i> View</button></td>
                      </tr>
                    );
                  }) : <tr><td colSpan="7" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>{propertyCardsLoading ? 'Loading property cards...' : 'No property cards found.'}</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="report-pagination">
              <div><label htmlFor="property-page-size">Rows:</label>{' '}<select id="property-page-size" className="filter-select" value={propertyPageSize} onChange={(e) => { setPropertyPageSize(Number(e.target.value)); setPropertyPage(1); }}><option value={5}>5</option><option value={10}>10</option><option value={20}>20</option></select></div>
              <div><button className="btn-reset-light" onClick={() => setPropertyPage((p) => Math.max(1, Math.min(propertyTotalPages, p) - 1))} disabled={currentPropertyPage <= 1}>Prev</button><span>Page {currentPropertyPage} of {propertyTotalPages}</span><button className="btn-reset-light" onClick={() => setPropertyPage((p) => Math.min(propertyTotalPages, Math.min(propertyTotalPages, p) + 1))} disabled={currentPropertyPage >= propertyTotalPages}>Next</button></div>
            </div>
          </div>
        </>
      )}

      {activeTab === 'physical_count_ppe' && (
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
            <input className="filter-select report-accountable-input" type="text" placeholder="Accountable person" value={physicalAccountablePerson} onChange={(e) => setPhysicalAccountablePerson(e.target.value)} />
            <button className="btn-reset-light" onClick={() => { setPhysicalSearch(''); setPhysicalClassificationFilter(''); setPhysicalFundFilter(''); setPhysicalAccountablePerson(''); }}>
              <i className="fas fa-sync-alt"></i> Reset
            </button>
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
              <p>For which {physicalAccountablePerson || 'the accountable officer'} is accountable, having assumed such accountability.</p>
            </div>
            {physicalError && <div className="report-error-inline">{physicalError}</div>}
            <div className="table-wrapper rpccppe-table-wrap">
              <table className="rpccppe-table">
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
              </table>
            </div>
          </div>
        </>
      )}

      {viewModalOpen && (
        <div className="report-modal-overlay" onClick={closeModal}>
          <div className="report-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="report-modal-header">
              <div>
                <h3>{viewDocument?.accountability_reference_number || 'Document Details'}</h3>
                <p>Accountability Document Details</p>
              </div>
              <button className="report-modal-close" onClick={closeModal}><i className="fas fa-times"></i></button>
            </div>

            {viewLoading ? (
              <p className="faculty-empty">Loading document details...</p>
            ) : !viewDocument ? (
              <p className="faculty-empty">Failed to load document details.</p>
            ) : (
              <>
                <div className="report-modal-meta-grid">
                  <div className="report-modal-meta-item"><label>Document Type</label><span className="report-type-chip">{viewDocument.reference_type || '-'}</span></div>
                  <div className="report-modal-meta-item"><label>Status</label><span className={`status-pill ${(viewStatus || 'Active').toLowerCase() === 'returned' ? 'returned' : 'active'}`}>{viewStatus || 'Active'}</span></div>
                  <div className="report-modal-meta-item"><label>Issued To</label><p>{`${viewDocument.to_first_name || ''} ${viewDocument.to_last_name || ''}`.trim() || '-'}</p></div>
                  <div className="report-modal-meta-item"><label>Issued By</label><p>{`${viewDocument.by_first_name || ''} ${viewDocument.by_last_name || ''}`.trim() || '-'}</p></div>
                  <div className="report-modal-meta-item"><label>Date Issued</label><p>{formatDate(viewDocument.date_issued)}</p></div>
                </div>

                <div className="report-modal-remarks">
                  <label>Remarks</label>
                  <p>{viewDocument.remarks || '-'}</p>
                </div>

                <div className="report-modal-assets">
                  <label>Included Assets ({viewAssets.length})</label>
                  {viewAssets.length > 0 ? (
                    <div className="report-modal-assets-list">
                      {viewAssets.map((asset) => (
                        <div className="report-modal-asset-row" key={asset.issuance_id}>
                          <div>
                            <strong>{asset.asset_name || '-'}</strong>
                            <small>{asset.property_number || '-'} · {asset.unit_of_measure || 'unit'}</small>
                          </div>
                          <span>{asset.asset_value !== null && asset.asset_value !== undefined ? formatCurrencyPhp(asset.asset_value) : '-'}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="faculty-empty">No issued assets found for this document.</p>
                  )}
                </div>

                <div className="report-modal-actions">
                  <button className="btn btn-outline" onClick={() => window.print()}><i className="fas fa-print"></i> Print {viewDocument.reference_type || 'Document'}</button>
                  <button className="btn btn-blue" onClick={handleModalExport}><i className="fas fa-file-export"></i> Export</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {propertyCardModalOpen && (
        <div className="report-modal-overlay" onClick={closePropertyCardModal}>
          <div className="report-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="report-modal-header">
              <div>
                <h3>{propertyCardDetail?.property_number || 'Property Card'}</h3>
                <p>Property Card Details</p>
              </div>
              <button className="report-modal-close" onClick={closePropertyCardModal}><i className="fas fa-times"></i></button>
            </div>

            {propertyCardLoading ? (
              <p className="faculty-empty">Loading property card...</p>
            ) : !propertyCardDetail ? (
              <p className="faculty-empty">Failed to load property card details.</p>
            ) : (
              <>
                <div className="report-modal-meta-grid">
                  <div className="report-modal-meta-item"><label>Article</label><p>{propertyCardDetail.asset_name || '-'}</p></div>
                  <div className="report-modal-meta-item"><label>Classification</label><p>{propertyCardDetail.classification_name || '-'}</p></div>
                  <div className="report-modal-meta-item"><label>Status</label><span className={`status-pill ${String(propertyCardDetail.status_label || '').toLowerCase() === 'returned' ? 'returned' : 'active'}`}>{propertyCardDetail.status_label || '-'}</span></div>
                  <div className="report-modal-meta-item"><label>Fund Source</label><p>{propertyCardDetail.fund_source || '-'}</p></div>
                  <div className="report-modal-meta-item"><label>Unit of Measure</label><p>{propertyCardDetail.unit_of_measure || 'unit'}</p></div>
                  <div className="report-modal-meta-item"><label>Date Acquired</label><p>{formatDate(propertyCardDetail.date_acquired)}</p></div>
                  <div className="report-modal-meta-item"><label>Asset Value</label><p>{propertyCardDetail.asset_value !== null && propertyCardDetail.asset_value !== undefined ? formatCurrencyPhp(propertyCardDetail.asset_value) : '-'}</p></div>
                  <div className="report-modal-meta-item"><label>Office</label><p>{propertyCardDetail.office_name || propertyCardDetail.department_name || '-'}</p></div>
                  <div className="report-modal-meta-item"><label>Current Holder</label><p>{propertyCardDetail.current_holder_name?.trim() || '-'}</p></div>
                </div>

                <div className="report-modal-remarks">
                  <label>Description</label>
                  <p>{propertyCardDetail.description || '-'}</p>
                </div>

                <div className="report-modal-assets">
                  <label>Movement History ({propertyCardMovements.length})</label>
                  {propertyCardMovements.length > 0 ? (
                    <div className="table-wrapper" style={{ marginTop: 8 }}>
                      <table className="custom-table report-doc-table">
                        <thead><tr><th>Date</th><th>Reference</th><th>Transaction</th><th>Party / Office</th><th>Receipt Qty</th><th>Issue / Transfer Qty</th><th>Balance</th><th>Amount</th><th>Remarks</th></tr></thead>
                        <tbody>
                          {propertyCardMovements.map((movement, index) => (
                            <tr key={`${movement.date || 'row'}-${index}`}>
                              <td>{formatDate(movement.date)}</td>
                              <td>{movement.reference_number || '-'}</td>
                              <td>{movement.transaction_label || '-'}</td>
                              <td>{movement.party || '-'}</td>
                              <td>{movement.quantity_in ?? 0}</td>
                              <td>{movement.quantity_out ?? 0}</td>
                              <td>{movement.balance ?? 0}</td>
                              <td>{movement.amount !== null && movement.amount !== undefined ? formatCurrencyPhp(movement.amount) : '-'}</td>
                              <td>{movement.remarks || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="faculty-empty">No movement history available yet.</p>
                  )}
                </div>

                <div className="report-modal-actions">
                  <button className="btn btn-outline" onClick={() => window.print()}><i className="fas fa-print"></i> Print Property Card</button>
                  <button className="btn btn-blue" onClick={handlePropertyCardExport}><i className="fas fa-file-export"></i> Export</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Reports;
