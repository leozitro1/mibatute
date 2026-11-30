import { safeSponsorUrl } from './model.js';

export const AD_FORMATS = [
  { id: 'sidebar', label: 'Menú lateral', detail: 'Espacio junto a los filtros', icon: 'sidebar', explanation: 'Tu aviso aparecerá en el bloque publicitario del menú lateral de la página principal, junto a los filtros. Rotará con otros anuncios y podrá mostrarse en la categoría, ciudad y localidad que elijas. No es una publicación destacada ni garantiza una posición fija.' },
  { id: 'listing', label: 'Lista de productos', detail: 'Tarjeta dentro del catálogo', icon: 'listing', explanation: 'Tu aviso aparecerá como una tarjeta identificada con Publicidad, entre los artículos de la página principal y los resultados relacionados con la categoría y ubicación que elijas. Habrá como máximo una publicidad por página, con posición aleatoria que permanece fija durante la lectura. El botón abrirá tu enlace en otra pestaña; no creará una compra ni un chat en Mercaremate.' },
];
export const AD_REQUEST_STATES = { pending: 'Pendiente de revisión', approved: 'Aprobada', changes_requested: 'Cambios solicitados', rejected: 'Rechazada' };
export function advertisingFormatLabel(id) {
  return AD_FORMATS.find(format => format.id === id)?.label || (id === 'banner' ? 'Banner (formato anterior)' : 'Formato anterior');
}

export function isAdvertisingRequestId(value) {
  return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
}

export function advertisingRequestData(draft) {
  const data = Object.fromEntries(['placement','brand','title','description','link','city','locality','category','starts_on','ends_on'].map(key => [key, String(draft[key] || '').trim()]));
  data.price = data.placement === 'listing' ? Number(draft.price) : null;
  data.consent = draft.consent === true;
  if (!data.consent) throw new Error('Confirma el uso de los datos para gestionar tu solicitud.');
  if (!AD_FORMATS.some(format => format.id === data.placement)) throw new Error('Selecciona un formato.');
  if (data.brand.length < 2 || data.brand.length > 80 || data.title.length < 4 || data.title.length > 100 || data.description.length < 10 || data.description.length > 250) throw new Error('Revisa el nombre de la empresa, el título y la descripción.');
  data.link = safeSponsorUrl(data.link);
  if (!data.link) throw new Error('El enlace de destino debe usar HTTPS y no contener credenciales.');
  if (!data.city || !data.category || [data.city,data.locality,data.category].some(value => value.length > 100)) throw new Error('Selecciona la ciudad y la categoría.');
  const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  if (!validDate(data.starts_on) || !validDate(data.ends_on) || data.ends_on < data.starts_on || (Date.parse(data.ends_on) - Date.parse(data.starts_on)) / 86400000 > 90) throw new Error('Selecciona una vigencia válida de hasta 90 días.');
  if (data.placement === 'listing' && (!Number.isSafeInteger(data.price) || data.price <= 0 || data.price > 1_000_000_000)) throw new Error('Ingresa el precio del producto en pesos, sin decimales.');
  return data;
}
