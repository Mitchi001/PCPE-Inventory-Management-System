import { useState } from 'react';
import { buildUnserviceableReport, UNSERVICEABLE_REPORT_CSS } from './unserviceableReport';
import { reportStatusLabels } from './reportWorkflowPresentation';
import './SharedReportView.css';

export default function SharedReportPrintPreview({ report, historical }) {
  const [height, setHeight] = useState(650);
  const document = `<!doctype html><html><head><meta charset="utf-8"><style>${UNSERVICEABLE_REPORT_CSS}</style></head><body>${buildUnserviceableReport(report)}</body></html>`;
  return <section className="shared-report-print-preview" aria-label="Saved report print preview">
    <p className="report-snapshot-note"><strong>{historical ? 'Historical' : 'Saved'} version {report.version}.</strong> {reportStatusLabels[report.status] || report.status}. Use Print / Save PDF above to print this version.</p>
    <div className="report-print-preview-scroll" tabIndex={0} role="region" aria-label="Original report form; scroll horizontally on narrow screens">
      <iframe title={`Unserviceable property report ${report.report_number}, version ${report.version}`} sandbox="allow-same-origin"
        srcDoc={document} style={{ height: `${height}px`, minWidth: '1100px' }}
        onLoad={event => setHeight(Math.max(320, (event.currentTarget.contentDocument?.documentElement.scrollHeight || 650) + 16))} />
    </div>
  </section>;
}
