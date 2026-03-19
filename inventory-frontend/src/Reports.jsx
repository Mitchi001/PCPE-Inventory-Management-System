import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi } from './api';

const DOCS_API_URL = LARAVEL_API_URLS.reports;

const formatNumber = (value) => Number(value || 0).toLocaleString();
const formatCurrencyPhp = (value) =>
  Number(value || 0).toLocaleString(undefined, {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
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

const Reports = () => {
  const [activeTab, setActiveTab] = useState('summary');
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

  const fetchSummary = () => {
    setSummaryLoading(true);
    getCachedApi(DOCS_API_URL, {
        withCredentials: true,
        params: { mode: 'summary' }
      })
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
  };

  const fetchDocuments = () => {
    setDocsLoading(true);
    axios
      .get(DOCS_API_URL, {
        withCredentials: true,
        params: {
          mode: 'list',
          search: search.trim(),
          type: typeFilter,
          date_from: dateFrom,
          date_to: dateTo
        }
      })
      .then((res) => {
        setDocsError('');
        const docs = Array.isArray(res.data?.documents) ? res.data.documents : [];
        setDocuments(docs);
        setPage(1);
      })
      .catch((err) => {
        setDocuments([]);
        setDocsError(err?.response?.data?.message || 'Failed to load accountability documents.');
      })
      .finally(() => setDocsLoading(false));
  };

  const openDocumentModal = (documentRow) => {
    if (!documentRow?.accountability_document_id) {
      return;
    }
    setViewModalOpen(true);
    setViewLoading(true);
    setViewDocument(null);
    setViewAssets([]);
    setViewStatus(documentRow.document_status || 'Active');
    axios
      .get(DOCS_API_URL, {
        withCredentials: true,
        params: { mode: 'detail', document_id: documentRow.accountability_document_id }
      })
      .then((res) => {
        const document = res.data?.document || null;
        setViewDocument(document);
        setViewAssets(Array.isArray(res.data?.assets) ? res.data.assets : []);
      })
      .catch(() => {
        setViewDocument(null);
        setViewAssets([]);
      })
      .finally(() => setViewLoading(false));
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  useEffect(() => {
    if (activeTab === 'documents') {
      fetchDocuments();
    }
  }, [activeTab, search, typeFilter, dateFrom, dateTo]);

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
      if (left === null || left === undefined) left = '';
      if (right === null || right === undefined) right = '';
      const compare = String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: 'base' });
      return sortDirection === 'asc' ? compare : -compare;
    });
    return list;
  }, [documents, sortField, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedDocuments.length / pageSize));
  const pagedDocuments = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedDocuments.slice(start, start + pageSize);
  }, [sortedDocuments, page, pageSize]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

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
      ['Active End Users', s.active_end_users]
    ];
  }, [summaryData]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortField(field);
    setSortDirection(field === 'date_issued' ? 'desc' : 'asc');
  };

  const escapeCsv = (value) => {
    const str = value === null || value === undefined ? '' : String(value);
    return `"${str.replace(/"/g, '""')}"`;
  };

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

  const handleExport = (mode) => {
    if (mode === 'print') {
      window.print();
      return;
    }

    if (activeTab === 'summary') {
      const rows = metrics.map(([label, value]) => [label, value ?? 0]);
      downloadCsv('system-summary-report.csv', ['Metric', 'Value'], rows);
      return;
    }

    const rows = sortedDocuments.map((doc) => [
      doc.reference_type || '-',
      doc.accountability_reference_number || '-',
      `${doc.to_last_name || ''}, ${doc.to_first_name || ''}`.replace(/^,\s*/, '') || '-',
      formatDate(doc.date_issued),
      doc.document_status || 'Active'
    ]);
    downloadCsv('accountability-documents-report.csv', ['Type', 'Reference #', 'Issued To', 'Date Issued', 'Status'], rows);
  };

  const handleModalExport = () => {
    if (!viewDocument) return;
    const rows = viewAssets.map((asset) => [
      asset.property_number || '-',
      asset.asset_name || '-',
      asset.asset_value !== null && asset.asset_value !== undefined ? formatCurrencyPhp(asset.asset_value) : '-'
    ]);
    downloadCsv(
      `${viewDocument.accountability_reference_number || 'accountability-document'}-articles.csv`,
      ['Property #', 'Article', 'Value'],
      rows
    );
  };

  const handleModalPrint = () => {
    window.print();
  };

  const openDateRange = () => {
    setDraftDateFrom(dateFrom);
    setDraftDateTo(dateTo);
    setDateRangeOpen(true);
  };

  const applyDateRange = () => {
    setDateFrom(draftDateFrom);
    setDateTo(draftDateTo);
    setDateRangeOpen(false);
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

  const summaryTotalAssets = Number(summaryData?.total_assets_registered || 0);
  const dateRangeLabel = dateFrom || dateTo
    ? `${dateFrom || '...'} to ${dateTo || '...'}`
    : 'Date Range';

  return (
    <div className="app-container report-page-v2">
      <div className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-chart-pie"></i> Reports</h2>
          <p className="report-subtitle">Accountability documents and system summary reports</p>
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
        </div>

        <div className="report-export-wrap">
          <button className="btn btn-blue" onClick={() => handleExport('csv')}>
            <i className="fas fa-file-export"></i> Export CSV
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
            <div className="panel report-kpi-card">
              <p>Total Assets</p>
              <h3>{formatNumber(summaryData?.total_assets_registered)}</h3>
            </div>
            <div className="panel report-kpi-card">
              <p>In Stock</p>
              <h3>{formatNumber(summaryData?.in_stock)}</h3>
            </div>
            <div className="panel report-kpi-card">
              <p>Issued</p>
              <h3>{formatNumber(summaryData?.currently_issued)}</h3>
            </div>
            <div className="panel report-kpi-card">
              <p>Total Asset Value</p>
              <h3>{formatCurrencyPhp(summaryData?.total_asset_value)}</h3>
            </div>
          </div>

          <div className="split-view report-summary-grid">
            <div className="panel">
              <h3>Asset Summary Metrics</h3>
              {summaryLoading ? (
                <p className="faculty-empty">Loading summary metrics...</p>
              ) : (
                <div className="table-wrapper" style={{ marginTop: 8 }}>
                  <table className="custom-table report-metrics-table">
                    <thead>
                      <tr>
                        <th>Metric</th>
                        <th>Value</th>
                      </tr>
                    </thead>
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
                    <thead>
                      <tr>
                        <th>Classification / Account Title</th>
                        <th>Count</th>
                        <th>Share</th>
                        <th>Total Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {classificationData.length > 0 ? (
                        classificationData.map((row) => {
                          const count = Number(row.asset_count || 0);
                          const share = summaryTotalAssets > 0 ? (count / summaryTotalAssets) * 100 : 0;
                          return (
                            <tr key={row.classification_name}>
                              <td>{row.classification_name || 'Unclassified'}</td>
                              <td>{formatNumber(count)}</td>
                              <td>
                                <div className="report-share-cell">
                                  <div className="report-share-track">
                                    <span style={{ width: `${Math.min(100, share)}%` }}></span>
                                  </div>
                                  <small>{share.toFixed(1)}%</small>
                                </div>
                              </td>
                              <td>{formatCurrencyPhp(row.total_value)}</td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan="4" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>
                            No classification data available.
                          </td>
                        </tr>
                      )}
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
              <input
                type="text"
                placeholder="Search documents..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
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
                  if (dateRangeOpen) {
                    setDateRangeOpen(false);
                    return;
                  }
                  openDateRange();
                }}
              >
                <i className="fas fa-calendar-alt"></i> {dateRangeLabel}
              </button>
              {dateRangeOpen && (
                <div className="report-date-range-popover">
                  <label>
                    From
                    <input type="date" className="filter-select" value={draftDateFrom} onChange={(e) => setDraftDateFrom(e.target.value)} />
                  </label>
                  <label>
                    To
                    <input type="date" className="filter-select" value={draftDateTo} onChange={(e) => setDraftDateTo(e.target.value)} />
                  </label>
                  <div className="report-date-range-actions">
                    <button type="button" className="btn-reset-light" onClick={clearDateRange}>Clear</button>
                    <button type="button" className="btn btn-blue" onClick={applyDateRange}>Apply</button>
                  </div>
                </div>
              )}
            </div>
            <button
              className="btn-reset-light"
              onClick={() => {
                setSearch('');
                setTypeFilter('');
                setDateFrom('');
                setDateTo('');
                setDraftDateFrom('');
                setDraftDateTo('');
                setDateRangeOpen(false);
              }}
            >
              <i className="fas fa-sync-alt"></i> Reset
            </button>
          </div>

          <div className="panel">
            <div className="report-doc-head">
              <h3>Accountability Documents</h3>
              <span>
                Showing {sortedDocuments.length === 0 ? 0 : (page - 1) * pageSize + 1}-
                {Math.min(page * pageSize, sortedDocuments.length)} of {sortedDocuments.length}
              </span>
            </div>

            {docsError && (
              <div className="report-error-inline">{docsError}</div>
            )}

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
                  {!docsLoading && pagedDocuments.length > 0 ? (
                    pagedDocuments.map((doc) => {
                      const issuedTo = `${doc.to_first_name || ''} ${doc.to_last_name || ''}`.trim() || '-';
                      const status = (doc.document_status || 'Active').toLowerCase();
                      return (
                        <tr key={doc.accountability_document_id}>
                          <td>{doc.accountability_reference_number || '-'}</td>
                          <td><span className="report-type-chip">{doc.reference_type || '-'}</span></td>
                          <td>{issuedTo}</td>
                          <td>{formatDate(doc.date_issued)}</td>
                          <td>
                            <span className={`status-pill ${status === 'returned' ? 'returned' : 'active'}`}>
                              {doc.document_status || 'Active'}
                            </span>
                          </td>
                          <td>
                            <button className="btn-reset-light report-view-btn" onClick={() => openDocumentModal(doc)}>
                              <i className="fas fa-eye"></i> View
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="6" className="text-center" style={{ padding: 24, color: '#93a0b4' }}>
                        {docsLoading ? 'Loading documents...' : 'No accountability documents found.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="report-pagination">
              <div>
                <label htmlFor="report-page-size">Rows:</label>{' '}
                <select
                  id="report-page-size"
                  className="filter-select"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                </select>
              </div>
              <div>
                <button className="btn-reset-light" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                  Prev
                </button>
                <span>Page {page} of {totalPages}</span>
                <button className="btn-reset-light" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
                  Next
                </button>
              </div>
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
              <button className="report-modal-close" onClick={closeModal}>
                <i className="fas fa-times"></i>
              </button>
            </div>

            {viewLoading ? (
              <p className="faculty-empty">Loading document details...</p>
            ) : !viewDocument ? (
              <p className="faculty-empty">Failed to load document details.</p>
            ) : (
              <>
                <div className="report-modal-meta-grid">
                  <div className="report-modal-meta-item">
                    <label>Document Type</label>
                    <span className="report-type-chip">{viewDocument.reference_type || '-'}</span>
                  </div>
                  <div className="report-modal-meta-item">
                    <label>Status</label>
                    <span className={`status-pill ${(viewStatus || 'Active').toLowerCase() === 'returned' ? 'returned' : 'active'}`}>
                      {viewStatus || 'Active'}
                    </span>
                  </div>
                  <div className="report-modal-meta-item">
                    <label>Issued To</label>
                    <p>{`${viewDocument.to_first_name || ''} ${viewDocument.to_last_name || ''}`.trim() || '-'}</p>
                  </div>
                  <div className="report-modal-meta-item">
                    <label>Issued By</label>
                    <p>{`${viewDocument.by_first_name || ''} ${viewDocument.by_last_name || ''}`.trim() || '-'}</p>
                  </div>
                  <div className="report-modal-meta-item">
                    <label>Date Issued</label>
                    <p>{formatDate(viewDocument.date_issued)}</p>
                  </div>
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
                            <small>{asset.property_number || '-'}</small>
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
                  <button className="btn btn-outline" onClick={handleModalPrint}>
                    <i className="fas fa-print"></i> Print {viewDocument.reference_type || 'Document'}
                  </button>
                  <button className="btn btn-blue" onClick={handleModalExport}>
                    <i className="fas fa-file-export"></i> Export
                  </button>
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
