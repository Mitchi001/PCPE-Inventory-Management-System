import { reportDate, reportEventLabel } from './sharedReportPresentation';
import './SharedReportHistory.css';

const actorName = (event, people) => event.actor_name || people?.[event.actor_id] || 'Name unavailable';

function recordedTime(value) {
  if (!value) return 'Not recorded';
  const time = String(value).match(/[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  return time ? `${reportDate(value)}, ${time[1]}:${time[2]}${time[3] ? `:${time[3]}` : ''}` : reportDate(value);
}

export default function SharedReportHistory({ report, historical = false, busy = false, onOpenVersion }) {
  const history = [...(report.history || [])].sort((a, b) => Number(b.version) - Number(a.version));
  const selectedVersion = Number(report.version) || null;
  const currentVersion = Math.max(selectedVersion || 0, ...history.map(event => Number(event.version) || 0)) || null;

  return <section className="shared-report-history" aria-label="Activity and version history">
    <div className="shared-report-history-heading">
      <div>
        <h4>Activity &amp; version history</h4>
        <p>{selectedVersion ? <>Viewing <strong>version {selectedVersion}</strong>{selectedVersion === currentVersion ? ' (latest saved version)' : `; latest saved version is ${currentVersion}`}.</> : 'This report has no saved version yet.'} {historical ? 'This version is read-only.' : 'Changes below describe saved versions.'}</p>
      </div>
      {report.id && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => onOpenVersion?.(undefined)}>Open current version</button>}
    </div>
    <p className="shared-report-history-note">All saved versions are listed, including draft saves. Opening a version shows the report as it was saved at that step.</p>
    {history.length ? <div className="shared-report-history-scroll" tabIndex={0} role="region" aria-label="Saved report versions; scroll horizontally on smaller screens">
      <table>
        <caption className="shared-report-history-caption">Saved report versions, latest first</caption>
        <thead><tr><th scope="col">Version</th><th scope="col">Activity</th><th scope="col">By</th><th scope="col">Recorded at</th><th scope="col">View</th></tr></thead>
        <tbody>{history.map(event => {
          const version = Number(event.version);
          const selected = version === selectedVersion;
          return <tr key={event.version} className={selected ? 'is-viewed' : undefined}>
            <th scope="row"><span>Version {event.version}</span><div className="shared-report-history-badges">{selected && <span className="is-viewed">Viewing</span>}{version === currentVersion && <span>Latest</span>}</div></th>
            <td>{reportEventLabel(event.action)}</td>
            <td>{actorName(event, report.people)}</td>
            <td><time dateTime={event.created_at || undefined}>{recordedTime(event.created_at)}</time></td>
            <td><button type="button" className="btn btn-outline" disabled={busy || selected || !Number.isInteger(version) || version < 1} aria-label={`View saved report version ${event.version}`} onClick={() => onOpenVersion?.(version)}>{selected ? 'Viewing version' : 'View version'}</button></td>
          </tr>;
        })}</tbody>
      </table>
    </div> : <p className="shared-report-history-empty">No saved activity or earlier versions are available for this report.</p>}
  </section>;
}
