import { MapPin, Store } from 'lucide-react';
import { safeSponsorUrl } from '../sponsors/model.js';
import './ProductCardSummary.css';
import './LocalSponsoredCard.css';

const example = { title: 'Restauración de muebles', description: 'Reparamos sillas, mesas y muebles de madera para que sigan contigo.', brand: 'Taller Vuelta', city: 'Bogotá', locality: 'Chapinero', image: '/demo-furniture-sponsor.jpg', price: 80000, link: 'https://www.google.com/' };

export default function LocalSponsoredCard({ ad = example, cardRef, onVisit }) {
  return <div ref={cardRef} className="home-listing home-listing--sponsored">
    <article aria-label={`Publicidad: ${ad.brand}`} className="product-card local-sponsored-card relative flex h-full min-h-[376px] w-full flex-col overflow-hidden rounded-lg border-2 bg-white">
      <div className="product-card-photo relative h-48 shrink-0">
        <img src={ad.image} alt={ad.title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        <a href="/publicidad" className="local-sponsored-label" style={{textDecoration:'none'}}>Publicidad</a>
      </div>
      <div className="product-card-body flex min-h-0 flex-1 flex-col p-4">
        <p className="product-card-location mb-1 flex min-w-0 items-center text-xs text-forest-green">
          <MapPin size={12} className="mr-1 shrink-0" aria-hidden="true" />{[ad.city, ad.locality].filter(Boolean).join(', ')}
        </p>
        <h3 className="min-w-0 truncate font-bold text-gray-800" title={ad.title}>{ad.title}</h3>
        <p className="product-card-interest-summary is-sale"><span className="product-card-description">{ad.description}</span></p>
        <div className="local-sponsored-brand">
          <span className="local-sponsored-seller" title="Vendedor registrado" role="img" aria-label="Vendedor registrado"><Store size={17} aria-hidden="true" /></span>
          <strong>{ad.brand}</strong>
        </div>
        <div className="product-card-actions flex items-center justify-between gap-2">
          <span className="text-lg font-black text-forest-green">{new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(ad.price)}</span>
          <a href={safeSponsorUrl(ad.link) || undefined} target="_blank" rel="sponsored noopener noreferrer"
            onClick={onVisit}
            onAuxClick={event=>{if(event.button===1)onVisit?.();}}
            className="local-sponsored-cta px-3 py-1 rounded-md text-xs font-bold transition text-forest-green border border-forest-green"
            title="Abrir anuncio en una nueva pestaña">
            Lo quiero
          </a>
        </div>
      </div>
    </article>
  </div>;
}
