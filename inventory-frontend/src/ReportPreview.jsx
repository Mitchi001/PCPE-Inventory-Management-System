import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './ReportImprovements.css';

export default function ReportPreview({ children, count, loading }) {
  const [zoom, setZoom] = useState(100);
  const [expanded, setExpanded] = useState(false);
  const [paginationTarget, setPaginationTarget] = useState(null);
  const [viewport, setViewport] = useState(null);
  const [width, setWidth] = useState(1040);
  const dialog = useRef(null);
  const expandButton = useRef(null);
  const restoreFocus = useRef(false);
  const titleId = useId();
  useEffect(() => {
    if (!viewport) return;
    const observer = new ResizeObserver(entries => setWidth(Math.max(1, entries[0].contentRect.width - 32)));
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [viewport]);
  useEffect(() => {
    if (!expanded) {
      if (restoreFocus.current) { expandButton.current?.focus(); restoreFocus.current = false; }
      return;
    }
    const element = dialog.current;
    element.showModal();
    return () => { element.close(); restoreFocus.current = true; };
  }, [expanded]);
  const content = <>
    <header className="physical-report-preview-toolbar"><div><h3 id={titleId}>Report preview</h3><p>{loading ? 'Updating preview…' : `Final exports include all ${count} matching assets across every page.`}</p></div>
      <div className="physical-report-preview-tools"><button type="button" onClick={() => setZoom(100)}>Fit width</button><label>Zoom<select value={zoom} onChange={e => setZoom(Number(e.target.value))}>{[100, 125, 150, 175, 200, 300, 400].map(value => <option key={value} value={value}>{value}%</option>)}</select></label><button type="button" ref={expandButton} onClick={() => setExpanded(value => !value)}>{expanded ? 'Exit full screen' : 'Full-screen preview'}</button></div>
    </header>
    <div className="physical-report-preview-scroll" ref={setViewport}><div className="physical-report-preview-sheet" style={{ width: Math.max(1040, width), zoom: width / Math.max(1040, width) * zoom / 100 }}>{children(paginationTarget)}</div></div>
    <div className="physical-report-preview-pagination" ref={setPaginationTarget} />
  </>;
  return expanded ? createPortal(<dialog ref={dialog} className="physical-report-preview-fullscreen" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); setExpanded(false); }} onKeyDown={event => {
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), select:not(:disabled)')];
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}>{content}</dialog>, document.body) : <section className="physical-report-preview">{content}</section>;
}
