import { lazy, Suspense } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import {LEGAL_LINKS} from './legal/config.js';
import { STAFF_PATHS } from './staff/routes.js';
import {StickerSettingsProvider} from './components/StickerSettings.jsx';

const LegalPage=lazy(()=>import('./pages/LegalPage.jsx'));
const MarketplaceApp=lazy(()=>import('./MarketplaceApp.jsx'));
const StaffConsole=lazy(()=>import('./pages/StaffConsole.jsx'));
const AdvertisingPage=lazy(()=>import('./pages/AdvertisingPage.jsx'));

export default function App() {
  const {pathname}=useLocation();
  if(pathname==='/servicios'||pathname==='/servicios/')return <Navigate to="/" replace/>;
  if(pathname==='/publicidad/servicios'||pathname==='/publicidad/servicios/')return <Navigate to="/publicidad" replace/>;
  if(pathname==='/publicidad')return <Suspense fallback={<p role="status">Cargando publicidad...</p>}><AdvertisingPage/></Suspense>;
  if(LEGAL_LINKS.some(([path])=>path===pathname))return <Suspense fallback={<p role="status">Cargando documento...</p>}><LegalPage key={pathname} path={pathname}/></Suspense>;
  if(pathname==='/admin'||pathname.startsWith('/master')) {
    return <main className="min-h-screen flex flex-col items-center justify-center gap-4 px-6">
      <h1 className="text-xl font-bold">Página no disponible</h1><Link className="text-forest-green" to="/">Volver a Mercaremate</Link>
    </main>;
  }
  const privatePath=pathname===STAFF_PATHS.admin||pathname===STAFF_PATHS.master;
  return <Suspense fallback={<div role="status" className="min-h-screen flex items-center justify-center">Cargando...</div>}>
    {privatePath?<StaffConsole key={pathname} requireMaster={pathname===STAFF_PATHS.master} />:<StickerSettingsProvider><MarketplaceApp /></StickerSettingsProvider>}
  </Suspense>;
}
