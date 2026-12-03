import { useId } from 'react';
import './SharedReportView.css';

const defaultTabs = [['overview', 'Overview'], ['assets', 'Assets'], ['history', 'History'], ['print', 'Print preview']];

export default function SharedReportViewTabs({ value, onChange, busy, printBlocked, children, tabs = defaultTabs }) {
  const id = useId();
  const available = tabs.filter(([key]) => key !== 'print' || !printBlocked);
  const select = (event, key) => {
    if (busy || (key === 'print' && printBlocked)) return;
    onChange(key);
    const body = event.currentTarget.closest('.report-workspace-dialog-body');
    if (body) body.scrollTop = 0;
  };
  const keyboard = event => {
    if (busy || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const index = available.findIndex(([key]) => key === value);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? available.length - 1
      : (index + (event.key === 'ArrowRight' ? 1 : -1) + available.length) % available.length;
    const key = available[next][0];
    select(event, key);
    event.currentTarget.parentElement.querySelector(`[data-report-tab="${key}"]`)?.focus();
  };
  return <div className="shared-report-view-tabs">
    <div className="report-view-tablist" role="tablist" aria-label="Saved report sections">
      {tabs.map(([key, label]) => <button key={key} type="button" role="tab" data-report-tab={key}
        id={`${id}-${key}-tab`} aria-controls={`${id}-${key}-panel`} aria-selected={value === key}
        tabIndex={value === key ? 0 : -1} disabled={busy || (key === 'print' && printBlocked)}
        onClick={event => select(event, key)} onKeyDown={keyboard}>{label}</button>)}
    </div>
    {tabs.map(([key]) => <div key={key} role="tabpanel" id={`${id}-${key}-panel`}
      aria-labelledby={`${id}-${key}-tab`} tabIndex={0} hidden={value !== key} className="report-view-panel">
      {value === key ? children : null}
    </div>)}
  </div>;
}
