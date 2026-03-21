import {
  InventoryPageHeader,
  InventoryStatusBadge,
  usePageReady
} from './inventoryPanels/InventoryPanelShared';

const REPORT_TYPES = [
  'Validated Discrepancy Summary',
  'Condition Verification Summary',
  'Session Review Summary'
];

const InspectorReports = () => {
  const loading = usePageReady();

  return (
    <div className="app-container inventory-role-page">
      <InventoryPageHeader
        icon="fas fa-file-alt"
        title="Reports"
        subtitle="Inspector-facing summaries for discrepancy validation, condition verification, and session review status."
      />

      <div className="inventory-report-grid">
        {REPORT_TYPES.map((title) => (
          <article className="panel inventory-report-card" key={title}>
            <div className="inventory-report-head">
              <div>
                <span className="inventory-eyebrow">Inspector Report</span>
                <h3>{title}</h3>
              </div>
              <InventoryStatusBadge label="UI Ready" tone="blue" />
            </div>
            <p>This report layout is ready. Connect the corresponding backend summary endpoint to render live totals and export payloads.</p>
            <strong className="inventory-report-metric">{loading ? 'Loading...' : 'No data yet'}</strong>
            <div className="inventory-report-actions">
              <button type="button" className="btn btn-blue" disabled>
                <i className="fas fa-file-export"></i> Export CSV
              </button>
              <button type="button" className="btn btn-gray" disabled>
                <i className="fas fa-print"></i> Export PDF
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

export default InspectorReports;
