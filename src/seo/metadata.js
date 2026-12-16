import { PUBLIC_OPERATOR as operator } from '../legal/publicOperator.js';
import { LEGAL_READY } from '../legal/config.js';
import { policies } from '../legal/policies.js';

import { SITE_URL, PUBLIC_INDEX_ENABLED } from './publicSite.js';
export { SITE_URL };
export const HOME_TITLE = 'Mercaremate | Compra, vende y dona cerca de ti';
export const HOME_DESCRIPTION = 'Tres publicaciones gratis con una unidad por producto. Vende sin comisiones y usa tus créditos para publicar más, desbloquear inventario o destacar.';
export const LEGAL_PATHS = [...Object.keys(policies), '/datos-personales'];
export const PRIVATE_PATHS = ['/gestion/operaciones', '/gestion/direccion', '/auth/callback', '/reset-password'];
export function metadataFor(pathname) {
  if (pathname === '/publicidad') return { title: 'Publicidad | Mercaremate', description: 'Solicitudes de pauta en Mercaremate.', path: pathname, index: false };
  if (pathname === '/') return { title: HOME_TITLE, description: HOME_DESCRIPTION, path: '/', index: PUBLIC_INDEX_ENABLED };
  if (LEGAL_PATHS.includes(pathname)) {
    const page = policies[pathname] || { title: 'Solicitudes de datos personales', intro: 'Solicita acceso, corrección o supresión de tus datos personales en Mercaremate.' };
    return { title: `${page.title} | Mercaremate`, description: page.intro, path: pathname, index: pathname !== '/datos-personales' && LEGAL_READY && PUBLIC_INDEX_ENABLED };
  }
  return { title: 'Acceso privado | Mercaremate', description: 'Área de acceso de Mercaremate.', path: pathname, index: false };
}
export const organization = {
  '@context': 'https://schema.org', '@type': 'Organization', '@id': SITE_URL + '/#organization',
  name: operator.brand, legalName: operator.name, taxID: operator.nit,
  url: SITE_URL, email: operator.email, logo: SITE_URL + '/mercaremate-512.png',
  address: { '@type': 'PostalAddress', addressLocality: 'Bogotá D.C.', addressCountry: 'CO' },
};

export const siteStructuredData = [
  organization,
  { '@context': 'https://schema.org', '@type': 'WebSite', name: operator.brand,
    alternateName: 'Mercaremate.com', url: SITE_URL, inLanguage: 'es-CO',
    publisher: { '@id': organization['@id'] } },
];
