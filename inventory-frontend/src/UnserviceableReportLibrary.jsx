import SharedUnserviceableReports from './SharedUnserviceableReports';

export default function UnserviceableReportLibrary({ role, initialTarget, onBack, onNavigate }) {
  return <>
    {onBack && <div className="panel"><button type="button" className="btn btn-outline" onClick={onBack}>Back to Disposal Summary</button></div>}
    <SharedUnserviceableReports role={role} unified initialTarget={initialTarget} onNavigate={onNavigate} />
  </>;
}
