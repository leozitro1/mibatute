import { LEGAL_READY } from '../legal/config.js';
import { policies } from '../legal/policies.js';

export const SITE_URL = 'https://www.mibatute.com';
export const HOME_TITLE = 'MiBatute | Publica gratis y dale otra oportunidad';
export const HOME_DESCRIPTION = 'Lo que ya no usas puede ser un gran hallazgo. Publica gratis, vende sin comisión por venta o dona tus artículos en MiBatute y dales una segunda oportunidad.';
export const LEGAL_PATHS = [...Object.keys(policies), '/datos-personales'];
export const PRIVATE_PATHS = ['/gestion/operaciones', '/gestion/direccion', '/auth/callback', '/reset-password'];
export function metadataFor(pathname) {
  if (pathname === '/publicidad') return { title: 'Publicidad | MiBatute', description: 'Solicitudes de pauta en MiBatute.', path: pathname, index: false };
  if (pathname === '/') return { title: HOME_TITLE, description: HOME_DESCRIPTION, path: '/', index: true };
  if (LEGAL_PATHS.includes(pathname)) {
    const page = policies[pathname] || { title: 'Solicitudes de datos personales', intro: 'Solicita acceso, corrección o supresión de tus datos personales en MiBatute.' };
    return { title: `${page.title} | MiBatute`, description: page.intro, path: pathname, index: LEGAL_READY };
  }
  return { title: 'Acceso privado | MiBatute', description: 'Área de acceso de MiBatute.', path: pathname, index: false };
}
export const organization = {
  '@context': 'https://schema.org', '@type': 'WebSite', name: 'MiBatute',
  alternateName: 'Mi Batute', url: SITE_URL, inLanguage: 'es-CO', description: HOME_DESCRIPTION,
};
