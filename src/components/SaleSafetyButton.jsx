import { lazy, Suspense, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';

const SaleSafetyDialog = lazy(() => import('./SaleSafetyDialog.jsx'));

export default function SaleSafetyButton({ articleId, chatId = null, title, onUpdated, onOpenChat, canMarkDelivered = false, label = 'Acciones', iconOnly = false, disabled = false, showSafety = true, extraAction, className = 'profile-delivery-button profile-delivery-chat' }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" data-sale-safety className={className} disabled={disabled}
      aria-label={label} title={label} aria-haspopup="dialog"
      onPointerDown={event => event.stopPropagation()} onMouseDown={event => event.stopPropagation()}
      onClick={event => { event.stopPropagation(); setOpen(true); }}>
      {iconOnly ? <SlidersHorizontal size={18} aria-hidden="true" /> : label}
    </button>
    {open && <Suspense fallback={<span role="status" className="text-xs text-gray-500">Cargando opciones…</span>}>
      <SaleSafetyDialog articleId={articleId} chatId={chatId} title={title} onUpdated={onUpdated}
        showSafety={showSafety} extraAction={extraAction} headingLabel={label}
        onOpenChat={onOpenChat} canMarkDelivered={canMarkDelivered} onClose={() => setOpen(false)} />
    </Suspense>}
  </>;
}
