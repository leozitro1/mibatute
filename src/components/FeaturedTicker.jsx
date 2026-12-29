import {coverFrameStyle} from './coverFrame.js';
import StickerLayer from './StickerLayer.jsx';
import {OfferPrice} from './Offers.jsx';
import { formatSalePrice } from '../config/salePrice.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Star, Users, Clock } from 'lucide-react';
import { orderFeaturedItems } from './featuredOrder';
import { isSaleArticle } from '../supabase/articleContext';
import { responsiveArticleImage } from '../imagekit/imageUrls.js';
import './FeaturedTicker.css';

const shortCategoryNames={
  'Hogar & Muebles':'Hogar y muebles',
  'Electrónica & Tecnología':'Tecnología',
  'Construcción & Herramientas':'Construcción',
  'Ropa & Textiles':'Ropa y textiles',
  'Reciclaje & Reutilización':'Reciclaje',
  'Infantil & Juguetes':'Infantil',
  'Deportes & Movilidad':'Deportes y movilidad',
  'Libros & Educación':'Libros y educación',
  'Mascotas':'Mascotas',
  'Antigüedades & Coleccionables':'Antigüedades',
};

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function advanceFeatured(track) {
  if (!track) return;
  const end = track.scrollWidth - track.clientWidth;
  if (end <= 1) return;

  const origin = track.firstElementChild.offsetLeft;
  const next = Array.from(track.children, card => Math.min(end, card.offsetLeft - origin))
    .find(position => position > track.scrollLeft + 1);
  track.scrollTo({ left: next ?? 0, behavior: next === undefined ? 'instant' : 'smooth' });
}

export default function FeaturedTicker({ items = [], onItemClick, category = 'Todo', preserveOrder = false }) {
  const heading=category&&category!=='Todo'?`Publicaciones destacadas en ${shortCategoryNames[category]||category.replaceAll('&','y')}`:'Publicaciones destacadas';
  const [seed] = useState(() => Math.floor(Math.random() * 0x100000000));
  const list = useMemo(() => preserveOrder ? items : orderFeaturedItems(items, seed), [items, seed, preserveOrder]);
  const scroller = useRef(null);
  const section = useRef(null);
  const drag = useRef(null);
  const lastInteraction = useRef(0);

  const [nearby, setNearby] = useState(() => new Set());

  useEffect(() => {
    if (!scroller.current || typeof IntersectionObserver === 'undefined') return;
    const activeIds = new Set(list.map(item => String(item.id)));
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting);
      if (!visible.length) return;
      setNearby(previous => new Set([
        ...[...previous].filter(id => activeIds.has(id)),
        ...visible.map(entry => entry.target.dataset.featuredId),
      ]));
      visible.forEach(entry => observer.unobserve(entry.target));
    }, { rootMargin: '160px 0px', scrollMargin: '0px 160px' });
    scroller.current.querySelectorAll('[data-featured-id]').forEach(card => observer.observe(card));
    return () => observer.disconnect();
  }, [list]);

  function startDrag(event) {
    lastInteraction.current = Date.now();
    drag.current = null;
    const track = event.currentTarget;
    if (event.pointerType !== 'mouse' || event.button !== 0 || track.scrollWidth <= track.clientWidth) return;
    drag.current = { pointerId: event.pointerId, x: event.clientX, left: track.scrollLeft, active: false };
  }

  function moveDrag(event) {
    const gesture = drag.current;
    if (!gesture || gesture.pointerId !== event.pointerId || !(event.buttons & 1)) return;
    const delta = event.clientX - gesture.x;
    const track = event.currentTarget;
    if (!gesture.active) {
      if (Math.abs(delta) < 6) return;
      gesture.active = true;
      track.setPointerCapture(event.pointerId);
      track.classList.add('featured-ticker-track--dragging');
    }
    track.scrollLeft = gesture.left - delta;
  }

  function endDrag(event) {
    if (drag.current?.pointerId !== event.pointerId) return;
    if (drag.current.active) lastInteraction.current = Date.now();
    drag.current = null;
    event.currentTarget.classList.remove('featured-ticker-track--dragging');
  }

  useEffect(() => {
    if (list.length < 2) return;
    const timer = window.setInterval(() => {
      const hovering = window.matchMedia('(hover: hover)').matches && section.current?.matches(':hover');
      if (document.hidden || reducedMotion() || hovering || drag.current?.active
        || Date.now() - lastInteraction.current < 4000 || section.current?.querySelector(':focus-visible')) return;
      advanceFeatured(scroller.current);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [list.length]);

  if (!list.length) return null;

  return (
    <section ref={section} aria-labelledby="featured-title" className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="featured-title" className="flex min-w-0 items-center gap-2 text-lg font-black text-gray-800">
          <Star size={18} className="featured-ticker-star shrink-0" aria-hidden="true" /><span title={heading}>{heading}</span>
        </h2>
      </div>
      <div ref={scroller} role="region" aria-label={heading}
        onPointerDown={startDrag} onPointerMove={moveDrag}
        onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
        className="featured-ticker-track flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
        {list.map(item => {
          const title = item.title || item.titulo || 'Artículo';
          const image = item.image_url || item.imagen_url_principal || item.imagen_url
            || item.imagenes?.[0] || item.imagenes_db?.[0] || item.articulo_imagenes?.[0]?.url;
          const isSale = isSaleArticle(item);
          const inReview = ['estado','status','review_status','approval_status','moderation_status','revision_status']
            .some(key => ['en_revision','en revisión','en revision','reviewing','under_review','pending_review']
              .includes(String(item[key] || '').trim().toLowerCase()));
          const requestCount = Math.max(0, Math.floor(Number(item.interested_count) || 0));
          return <button key={item.id} data-featured-id={item.id} type="button" aria-label={`Destacado: ${title}`}
            disabled={inReview} aria-disabled={inReview} title={inReview ? 'Publicación en revisión' : undefined}
            onClick={() => { if (!inReview) onItemClick?.(item); }}
            className={`flex w-60 max-w-full shrink-0 snap-start flex-col overflow-hidden featured-ticker-card rounded-lg border bg-white text-left ${inReview ? 'cursor-not-allowed' : ''} focus-visible:outline-forest-green`}>
            <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-gray-100">
              {image && (nearby.has(String(item.id)) || typeof IntersectionObserver === 'undefined') &&
                <img style={coverFrameStyle(item.cover_frame)} {...responsiveArticleImage(image, [240, 360, 480, 720], "auto, (max-width: 767px) calc((100vw - 44px) / 2), 240px")} alt={title} loading="lazy" decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover" />}
              <StickerLayer value={item.cover_sticker} mode={item.mode||item.tipo} condition={item.estado_producto} featured/>
              <span className="featured-ticker-label absolute left-2 top-2">Destacado</span>
              {!isSale && <span
                title={`${requestCount} ${requestCount === 1 ? 'solicitud de donación' : 'solicitudes de donación'}`}
                className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-2 py-1 text-[11px] font-bold text-gray-800 shadow-sm">
                <Users size={14} aria-hidden="true" />
                {requestCount} {requestCount === 1 ? 'solicitud' : 'solicitudes'}
              </span>}
              {inReview && <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/65 backdrop-blur-[2px]">
                <span className="inline-flex items-center gap-2 rounded bg-gray-900 px-3 py-2 text-xs font-bold text-white"><Clock size={14} aria-hidden="true" />En revisión</span>
              </div>}
            </div>
            <div className={`w-full min-w-0 p-3 ${inReview ? 'opacity-70' : ''}`}>
              <p className="mb-1 break-words text-xs text-forest-green">
                {item.city || item.ciudad}{(item.locality || item.localidad_es) ? `, ${item.locality || item.localidad_es}` : ''}
              </p>
              <h3 className="text-sm font-semibold text-gray-800" title={title}>{title}</h3>
              <p className="listing-price mt-2">
                <OfferPrice offer={item.sale_offer}>{isSale ? formatSalePrice(item.price ?? item.precio) : 'GRATIS'}</OfferPrice>
              </p>
            </div>
          </button>;
        })}
      </div>
    </section>
  );
}
