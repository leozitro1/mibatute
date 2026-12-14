import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import './Reputation.css';

export default function ReputationDialog({ title, onClose, children }) {
  const dialog = useRef(null);
  const heading = useId();
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => { if (node.open) node.close(); };
  }, []);
  return <dialog ref={dialog} className="reputation-dialog" aria-labelledby={heading}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
    onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) onClose(); }}>
    <div className="reputation-dialog-content">
      <header className="reputation-heading">
        <h2 id={heading}>{title}</h2>
        <button type="button" className="reputation-dialog-close" aria-label="Cerrar" onClick={onClose}><X size={18} /></button>
      </header>
      {children}
    </div>
  </dialog>;
}
