import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export default function ReturnRowActions({ requestId, actions, disabled }) {
  const [position, setPosition] = useState(null);
  const trigger = useRef(null);
  const dropdown = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!position) return;
    dropdown.current?.querySelector('button')?.focus();
    const dismiss = event => {
      if (!dropdown.current?.contains(event.target) && !trigger.current?.contains(event.target)) {
        setPosition(null);
      }
    };
    const closeOnMove = event => {
      if (dropdown.current?.contains(event.target)) return;
      if (dropdown.current?.contains(document.activeElement)) trigger.current?.focus();
      setPosition(null);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    window.addEventListener('resize', closeOnMove);
    window.addEventListener('scroll', closeOnMove, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      window.removeEventListener('resize', closeOnMove);
      window.removeEventListener('scroll', closeOnMove, true);
    };
  }, [position]);

  const close = () => {
    trigger.current?.focus();
    setPosition(null);
  };

  return <>
    <button type="button" ref={trigger} className="return-more-actions" disabled={disabled}
      aria-label={`More actions for request ${requestId}`} aria-expanded={Boolean(position)} aria-controls={position ? id : undefined}
      onClick={() => {
        if (position) { close(); return; }
        const rect = trigger.current.getBoundingClientRect();
        const width = Math.min(224, window.innerWidth - 24);
        const below = window.innerHeight - rect.bottom - 20;
        const above = rect.top - 20;
        const openAbove = below < actions.length * 44 + 16 && above > below;
        setPosition({
          width,
          left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)),
          ...(openAbove ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
          maxHeight: Math.max(44, openAbove ? above : below),
        });
      }}>
      <svg className="return-more-actions-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
      </svg><span className="return-sr-only">More actions</span>
    </button>
    {position && createPortal(<div id={id} ref={dropdown} className="return-actions-popover" style={position}
      role="group" aria-label={`Actions for request ${requestId}`}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
        if (event.key === 'Tab') {
          const buttons = [...dropdown.current.querySelectorAll('button')];
          if (event.shiftKey && event.target === buttons[0]) { event.preventDefault(); close(); }
          else if (!event.shiftKey && event.target === buttons.at(-1)) {
            // Resume the table's tab order from the trigger instead of the portal at the end of the document.
            close();
          }
        }
      }}>
      {actions.map(action => <button type="button" key={action.label} disabled={disabled} onClick={() => { close(); action.run(); }}>
        <i className={`fas ${action.icon}`} aria-hidden="true" />{action.label}
      </button>)}
    </div>, document.body)}
  </>;
}
