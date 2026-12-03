import { useEffect, useRef, useState } from 'react';
import './AssetPhoto.css';

export default function AssetPhoto({ src, name, placeholder = 'No image available' }) {
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const dialogRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!expanded) return;
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => {
      dialog.close();
      triggerRef.current?.focus();
    };
  }, [expanded]);

  const imageFailed = () => { setExpanded(false); setFailed(true); };
  if (!src || failed) return <span className="asset-photo-placeholder"><i className="far fa-image" aria-hidden="true" /><span>{placeholder}</span></span>;

  return <>
    <button ref={triggerRef} type="button" className="asset-photo-thumbnail" aria-label={`Enlarge photo of ${name}`} aria-haspopup="dialog" onClick={() => setExpanded(true)}>
      <img src={src} alt={name} onError={imageFailed} />
    </button>
    {expanded && <dialog ref={dialogRef} className="asset-photo-dialog" aria-label={`Photo of ${name}`}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setExpanded(false); }
      }}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); setExpanded(false); }}
      onClick={event => {
        event.stopPropagation();
        if (event.target === event.currentTarget) {
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setExpanded(false);
        }
      }}>
      <div className="asset-photo-dialog-header"><strong>{name}</strong><button type="button" autoFocus aria-label="Close photo" onClick={() => setExpanded(false)}>&times;</button></div>
      <img src={src} alt={name} onError={imageFailed} />
    </dialog>}
  </>;
}
