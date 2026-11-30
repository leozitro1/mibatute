import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Bell, Check, ChevronRight, Compass, Chrome, Smartphone, X } from 'lucide-react';
import { INSTALLED_MODE, MOBILE_WIDTH, dismissInstallSuggestion, installSuggestionDevicePlatform, installSuggestionPlatform, scheduleInstallSuggestion } from './installSuggestion.js';
import InstallStepIllustration from './InstallStepIllustration.jsx';
import useDetailScroll from './useDetailScroll.js';
import './InstallSuggestion.css';

const guides = {
  ios: [
    ['Abre Compartir en Safari', 'Busca el cuadrado con la flecha hacia arriba. Según el diseño de Safari, puede estar dentro del botón Más (los tres puntos).'],
    ['Elige Agregar a Inicio', 'Desliza las opciones de Compartir y busca «Agregar a Inicio» o «Añadir a pantalla de inicio». Si no aparece, revisa «Editar acciones».'],
    ['Confirma el nombre y agrega', 'Deja el nombre MiBatute. Si aparece «Abrir como app web», mantenlo activado. Toca «Agregar» o «Añadir» para terminar.'],
  ],
  android: [
    ['Abre el menú de Chrome', 'Toca los tres puntos verticales junto a la barra de direcciones. Hazlo en el menú del navegador, no en un botón de MiBatute.'],
    ['Busca la opción de instalación', 'Toca «Instalar y crear acceso directo» y después «Instalar». En otras versiones puede aparecer «Instalar aplicación» o «Agregar a pantalla principal».'],
    ['Confirma en tu teléfono', 'Revisa el nombre MiBatute y toca «Instalar» o «Agregar». Completa cualquier confirmación adicional que muestre tu teléfono.'],
  ],
};

function InstallSuggestionSheet({platform, preview, onDismiss}) {
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef(null), heading = useId(), description = useId(), body = useRef(null);
  useDetailScroll(true);
  useEffect(() => { if (!dialog.current.open) dialog.current.showModal(); }, []);
  const changeView = value => { setExpanded(value); body.current?.scrollTo({top:0}); };
  const close = () => { dialog.current?.close(); onDismiss(); };
  const browserName = platform === 'ios' ? 'Safari' : 'Chrome';
  return <dialog ref={dialog} className="install-suggestion" data-install-preview={preview || undefined} aria-labelledby={heading} aria-describedby={description}
    onCancel={event => { event.preventDefault(); close(); }}>
    <header className={`install-suggestion-heading${expanded ? ' is-guide' : ''}`}>
      {expanded && <button type="button" className="install-suggestion-back" onClick={() => changeView(false)} aria-label="Volver a la invitación"><ArrowLeft size={20} aria-hidden="true" /></button>}
      <span>{expanded ? 'Agrega MiBatute a tu inicio' : 'MiBatute, más cerca de ti'}</span>
      <button type="button" className="install-suggestion-close" aria-label="Cerrar sugerencia de instalación" onClick={close}><X size={20} aria-hidden="true" /></button>
    </header>
    <div ref={body} className="install-suggestion-body">
      {!expanded ? <>
        <div className="install-suggestion-art" aria-hidden="true">
          <div className="install-suggestion-app-icon"><img src="/logo.png" alt="" width="64" height="64" /></div>
          <ArrowRight className="install-suggestion-arrow" size={42} strokeWidth={2} />
          <div className="install-suggestion-phone"><div className="install-suggestion-phone-speaker" /><div className="install-suggestion-phone-screen"><img src="/logo.png" alt="" width="38" height="38" /><span>MiBatute</span><div><i /><i /><i /></div></div><span className="install-suggestion-phone-check"><Check size={18} /></span></div>
        </div>
        <h2 id={heading}>Lleva MiBatute contigo</h2>
        <p id={description} className="install-suggestion-intro"><strong>Estamos desarrollando nuestra app.</strong> Mientras tanto, agrega esta versión de MiBatute a tu inicio y úsala como una app, entrando con un toque.</p>
        <p className="install-suggestion-benefit"><Check size={16} aria-hidden="true" />Desde tu navegador, sin pasar por las tiendas.</p>
      </> : <>
        <h2 id={heading} className="install-suggestion-guide-title">Tres pasos y la tendrás a mano</h2>
        <p id={description} className="install-suggestion-browser">{platform === 'ios' ? <Compass size={19} aria-hidden="true" /> : <Chrome size={19} aria-hidden="true" />}En {platform === 'ios' ? 'iPhone o iPad' : 'Android'}, abre esta página en <strong>{browserName}</strong>.</p>
        <p className="install-suggestion-browser-note">Si llegaste desde WhatsApp, Instagram u otra app, usa su menú para abrir el enlace en {browserName} antes de seguir.</p>
        <ol className="install-suggestion-guide">{guides[platform].map(([title, text], step) => <li key={title}>
          <div className="install-suggestion-step-title"><span>{step + 1}</span><h3>{title}</h3></div>
          <InstallStepIllustration platform={platform} step={step} />
          <p>{text}</p>
        </li>)}</ol>
        <p className="install-suggestion-illustration-note">Ilustraciones orientativas. El aspecto y los nombres pueden variar según la versión del navegador.</p>
        <p className="install-suggestion-finish"><img src="/logo.png" alt="" width="36" height="36" /><span>Después, busca el ícono de <strong>MiBatute</strong> en tu inicio y úsalo para volver a entrar.</span></p>
        <section className="install-suggestion-notifications" aria-label="Activar notificaciones después de agregar MiBatute">
          <h3><Bell size={20} aria-hidden="true" />Al abrirla, activa tus avisos</h3>
          <ol><li>Abre MiBatute desde el nuevo ícono e inicia sesión.</li><li>Entra en <strong>Configuración › Notificaciones</strong> y activa <strong>«Avisos mientras usas la app»</strong>.</li><li>Si aparece <strong>«Activar contador del ícono»</strong>, también puedes activarlo. Si el teléfono solicita permiso de notificaciones, toca <strong>«Permitir»</strong>.</li></ol>
          <p>Los avisos actuales funcionan mientras MiBatute está abierta.</p>
        </section>
        <a className="install-suggestion-official" href={platform === 'ios' ? 'https://support.apple.com/es-mx/guide/iphone/iphea86e5236/ios' : 'https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=es-419'} target="_blank" rel="noopener noreferrer">Ver la guía oficial de {platform === 'ios' ? 'Apple' : 'Chrome'}<ChevronRight size={15} aria-hidden="true" /></a>
      </>}
    </div>
    <footer className="install-suggestion-actions">
      {expanded ? <button type="button" className="install-suggestion-primary" onClick={close}>Entendido</button> : <>
        <button type="button" className="install-suggestion-primary" onClick={() => changeView(true)}>Agregar a mi inicio<ChevronRight size={19} aria-hidden="true" /></button>
        <button type="button" className="install-suggestion-later" onClick={close}>Ahora no</button>
      </>}
    </footer>
  </dialog>;
}

export default function InstallSuggestion() {
  const preview = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('instalar') : null;
  const [platform, setPlatform] = useState(() => installSuggestionDevicePlatform(window, preview));
  const [visible, setVisible] = useState(false);
  const dismissed = useRef(false), installed = useRef(false);
  const dismiss = useCallback(() => {
    dismissed.current = true; if (!['ios','android'].includes(preview)) dismissInstallSuggestion(); setVisible(false);
  }, [preview]);
  useEffect(() => {
    const queries = [window.matchMedia(MOBILE_WIDTH), window.matchMedia(INSTALLED_MODE)];
    const update = () => setPlatform(installed.current ? null : installSuggestionDevicePlatform(window, preview));
    const onInstalled = () => { installed.current = true; dismiss(); setPlatform(null); };
    queries.forEach(query => query.addEventListener('change', update)); window.addEventListener('appinstalled', onInstalled);
    return () => { queries.forEach(query => query.removeEventListener('change', update)); window.removeEventListener('appinstalled', onInstalled); };
  }, [dismiss, preview]);
  useEffect(() => {
    if (!platform || visible || dismissed.current || !installSuggestionPlatform(window, Date.now(), preview)) return;
    return scheduleInstallSuggestion(window, () => setVisible(true), ['ios','android'].includes(preview) ? 250 : 4500);
  }, [platform, visible, preview]);
  if (!platform) return null;
  return <>
    {createPortal(<>
      <div className="install-app-bar-space" aria-hidden="true" />
      <aside className="install-app-bar" aria-label="Versión app de MiBatute"><button type="button" aria-haspopup="dialog" onClick={() => setVisible(true)}>
        <Smartphone size={24} aria-hidden="true" /><span>Usa nuestra versión app</span><ChevronRight size={20} aria-hidden="true" />
      </button></aside>
    </>, document.body)}
    {visible && <InstallSuggestionSheet platform={platform} preview={['ios','android'].includes(preview)} onDismiss={dismiss} />}
  </>;
}
