import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { watchAppVersion } from './appVersion.js';
import './AppUpdateBanner.css';

export default function AppUpdateBanner({active, appMode = false}) {
  const [available,setAvailable] = useState(() => import.meta.env.DEV && new URLSearchParams(window.location.search).get('update') === '1');
  useEffect(() => {
    if (!active || !import.meta.env.PROD) return;
    return watchAppVersion({currentVersion:import.meta.env.APP_BUILD_ID,onUpdate:() => setAvailable(true)});
  },[active]);
  if (!active || !available) return null;
  return <div className="app-update-banner" data-app-mode={appMode}>
    <span className="app-update-text" role="status">Hay una actualización disponible</span>
    <button type="button" className="app-update-refresh" onClick={() => window.location.reload()}
      aria-label="Actualizar Mercaremate" title="Guarda lo que estés haciendo antes de actualizar">
      <RefreshCw size={16} aria-hidden="true" />
      <strong>Actualizar</strong>
    </button>
    <button type="button" className="app-update-dismiss" onClick={() => setAvailable(false)}
      aria-label="Cerrar aviso de actualización" title="Cerrar aviso"><X size={17} aria-hidden="true" /></button>
  </div>;
}
