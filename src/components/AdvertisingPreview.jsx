import { useCallback, useEffect, useRef, useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { advertisingPreviewContent, advertisingPreviewViewport, advertisingPreviewMessage, advertisingPreviewBounds, AD_WEB_PREVIEW_WIDTHS } from '../sponsors/advertisingPreview.js';

function PreviewDevice({ draft, image, mode, visible, windowWidth, onLayout }) {
  const [bounds, setBounds] = useState(null);
  const frame = useRef(null);
  const viewport = advertisingPreviewViewport(mode, windowWidth);
  const frameKey = `${mode}:${viewport}`;
  const currentBounds = bounds?.key === frameKey ? bounds : null;
  const send = useCallback(() => frame.current?.contentWindow?.postMessage({ type: 'mb:ad-preview-content', content: advertisingPreviewContent(draft, image) }, window.location.origin), [draft, image]);
  useEffect(() => {
    const receive = event => {
      if (!advertisingPreviewMessage(event, frame.current?.contentWindow, window.location.origin)) return;
      if (event.data.type === 'mb:ad-preview-ready') { send(); return; }
      const measured = advertisingPreviewBounds(event.data.bounds, viewport);
      if (event.data.placement === draft.placement && event.data.copy) {
        onLayout?.(mode, event.data.placement, event.data.copy);
      }
      if (measured) setBounds(previous => previous?.key === frameKey && ['width', 'height', 'left', 'top'].every(key => previous[key] === measured[key]) ? previous : { ...measured, key: frameKey });
    };
    window.addEventListener('message', receive);
    send();
    return () => window.removeEventListener('message', receive);
  }, [send, viewport, frameKey, draft.placement, mode, onLayout]);
  return <div aria-hidden={!visible} style={visible ? undefined : { position: 'absolute', visibility: 'hidden', width: 0, height: 0, overflow: 'hidden' }}>
    <div className="advertising-preview-scroll"><div className="advertising-preview-viewport" style={{ width: currentBounds?.width || (mode === 'web' ? AD_WEB_PREVIEW_WIDTHS[draft.placement === 'listing' ? 'listing' : 'sidebar'] : draft.placement === 'listing' ? 214 : 312), height: currentBounds?.height || 440 }}>
      <iframe key={frameKey} ref={frame} title={`Vista previa ${draft.placement === 'listing' ? 'Lista de productos' : 'Menú lateral'}: ${mode === 'web' ? 'Web' : 'Móvil-app'}`}
        src={`/advertising-preview.html?mode=${mode}`} width={viewport} height="1400" tabIndex={-1}
        style={{ left: -(currentBounds?.left || 0), top: -(currentBounds?.top || 0), visibility: visible && currentBounds ? 'visible' : 'hidden' }} />
    </div></div>
    <p className="advertising-preview-format" aria-live="polite">{draft.placement === 'listing' ? 'Lista de productos' : 'Menú lateral'} · {currentBounds ? `${Math.round(currentBounds.width)} × ${Math.round(currentBounds.height)} px` : 'Cargando vista previa...'} · Escala 1:1</p>
  </div>;
}

export default function AdvertisingPreview({ draft, image, onLayout }) {
  const [mode, setMode] = useState('web'), [windowWidth, setWindowWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const resize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  return <aside className="advertising-preview">
    <div className="advertising-preview-heading"><h2>Vista previa</h2><div role="group" aria-label="Dispositivo de previsualización" className="advertising-preview-modes">
      <button type="button" aria-pressed={mode === 'web'} onClick={() => setMode('web')}><Monitor size={15} aria-hidden="true" />Web</button>
      <button type="button" aria-pressed={mode === 'mobile'} onClick={() => setMode('mobile')}><Smartphone size={15} aria-hidden="true" />Móvil-app</button>
    </div></div>
    {(onLayout ? ['web','mobile'] : [mode]).map(device => <PreviewDevice key={device} mode={device} visible={mode === device}
      windowWidth={windowWidth} draft={draft} image={image} onLayout={onLayout} />)}
  </aside>;
}
