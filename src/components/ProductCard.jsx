import {OfferPrice} from './Offers.jsx';
import { MAX_POSTULACIONES_POR_ARTICULO } from '../supabase/solicitudesService.js';
import { formatSalePrice } from '../config/salePrice.js';
import './ProductCardSummary.css';
// src/components/ProductCard.jsx
import { MapPin, Lock, Clock } from "lucide-react";
import { productCondition } from './productCondition.js';
import { coverFrameStyle } from './coverFrame.js';
import StickerLayer from './StickerLayer.jsx';
import './CoverFrameEditor.css';
import { responsiveArticleImage, applyImageFallback } from '../imagekit/imageUrls.js';
import UserTrustBadges from './UserTrustBadges.jsx';

import {FALLBACK_SVG,pickImageSrc} from './productCardImage.js';

function normMode(mode) {
  const s = String(mode || "").trim().toLowerCase();
  if (s.includes("venta")) return "venta";
  if (s.includes("don")) return "donacion";
  if (s.includes("regal")) return "donacion"; // ✅ unificado
  return s || "donacion";
}

function modeLabel(modeNorm) {
  if (modeNorm === "venta") return "Venta";
  return "Donación / Regalo";
}

function normStatus(status) {
  const s = String(status || "").trim().toLowerCase();
  if (s === "available") return "disponible";
  if (s === "reserved") return "reservado";
  if (s === "delivered") return "entregado";
  return s || "disponible";
}


function formatPrice(modeNorm, price) {
  if (modeNorm !== "venta") return "GRATIS";
  return formatSalePrice(price);
}

function toIntSafe(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

/**
 * ✅ FIX: count robusto
 * Acepta:
 * - number / string ("3")
 * - array (length)
 * - object {count} | {current} | {total}
 */
function toCountRobust(v) {
  if (v == null) return 0;

  if (typeof v === "number") return toIntSafe(v);
  if (typeof v === "string") return toIntSafe(parseInt(v, 10));

  if (Array.isArray(v)) return toIntSafe(v.length);

  if (typeof v === "object") {
    if (Object.prototype.hasOwnProperty.call(v, "count")) return toIntSafe(v.count);
    if (Object.prototype.hasOwnProperty.call(v, "current")) return toIntSafe(v.current);
    if (Object.prototype.hasOwnProperty.call(v, "total")) return toIntSafe(v.total);
    if (Object.prototype.hasOwnProperty.call(v, "value")) return toIntSafe(v.value);
  }

  return 0;
}

export default function ProductCard({
  title,
  description,
  location,
  mode,
  price, offer,
  inventoryAvailable,
  // ✅ NUEVO: estado del producto (1–10)
  conditionScore,
  condition,
  estadoProducto,

  coverFrame,
  coverSticker,
  reserveFavoriteSpace=false,
  priority=false,
  image, // string | string[] | [{url}]
  isFeatured,
  ownerVerified = false,
  ownerSellerRegistered = false,
  photoAccessory,
  status = "disponible",
  showReservedDetails = false,

  // ✅ nuevos (para mostrar interesados)
  interestedCount = 0,
  interestedMax = MAX_POSTULACIONES_POR_ARTICULO,
  interestedRemaining,

  // ✅ NUEVO: interacción (lista abre detalle/chat)
  onClick, // function
  isUserBlocked = false, // si true: no deja abrir ni detalle/chat
  onBlockedClick, // opcional: callback para mostrar toast/modal
}) {
  const modeNorm = normMode(mode);

  const modeStyles = {
    donacion: "bg-blue-100 text-blue-700",
    venta: "bg-gray-800 text-white",
  };

  const statusNorm = normStatus(status);

  const isReserved = statusNorm === "reservado";
  const isDelivered = statusNorm === "entregado";
  const isReviewing = statusNorm === "en_revision";
  const canViewReserved = isReserved && showReservedDetails;
  const isLocked = (isReserved && !canViewReserved) || isDelivered || isReviewing;

  // ✅ bloqueo total del card (por sanción “bloqueado”)
  const isDisabled = isLocked || !!isUserBlocked;

  const imageProps = responsiveArticleImage(pickImageSrc(image), [224, 320, 480, 640, 800],
    "auto, (max-width: 767px) 46vw, (max-width: 1279px) 36vw, 300px", 320);

  // ✅ estado del producto (1–10) para badge en card
  const conditionInfo = productCondition(
    conditionScore ?? condition ?? estadoProducto
  );
  const showCondition = !!conditionInfo;

  const formattedPrice = formatPrice(modeNorm, price);

  const lockLabel = isReviewing ? "En revisión" : isDelivered ? "Entregado" : isReserved ? "Reservado" : "";

  // ✅ interesados (solo donación/regalo) — robusto
  const count = toCountRobust(interestedCount);
  const max = Math.max(1, toCountRobust(interestedMax) || MAX_POSTULACIONES_POR_ARTICULO);

  const remaining =
    typeof interestedRemaining === "number"
      ? Math.max(0, Math.floor(interestedRemaining))
      : Math.max(0, max - count);

  const showInterested = modeNorm === "donacion";
  const isFull = showInterested && count >= max;

  const interestedTooltip = isFull
    ? `Este artículo ya llegó al máximo de ${max} solicitudes.`
    : `${count} interesados • ${remaining} cupos disponibles`;

  // ✅ etiqueta compacta para el badge (clara)
  const badgeText = count > 0 ? `${count}/${max} solicitudes` : "0 solicitudes";

  const blockedMsg =
    "🚫 Tu cuenta está BLOQUEADA. No puedes abrir artículos ni acceder a chats por el momento.";

  const handleBlocked = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (typeof onBlockedClick === "function") return onBlockedClick();
    alert(blockedMsg);
  };

  const handleCardClick = (e) => {
    if (!onClick) return;
    if (isUserBlocked) return handleBlocked(e);
    if (isLocked) return; // reservado/entregado: no abre
    onClick();
  };

  const handleWantClick = (e) => {
    // el botón también abre (si lo usas así)
    if (isUserBlocked) return handleBlocked(e);
    if (isLocked) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    // ✅ si el card tiene onClick, reutilizamos
    if (onClick) {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    }
  };

  return (
    <div
      onClick={handleCardClick}
      className={`product-card ${isFeatured ? 'product-card--featured' : ''} relative flex h-full min-h-[376px] flex-col bg-white rounded-lg overflow-hidden border ${
        isFeatured ? "border-treasure-gold" : "border-gray-200"
      } hover:shadow-lg transition ${isDisabled ? "cursor-not-allowed" : "cursor-pointer"}`}
      aria-disabled={isDisabled}
      title={isUserBlocked ? "Cuenta bloqueada" : isLocked ? "No disponible" : ""}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (!onClick || e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleCardClick(e);
        }
      }}
    >
      <div className={`product-card-photo relative h-48 shrink-0${photoAccessory ? " product-card-photo--with-accessory" : ""}`}>
        <img
          {...imageProps}
          style={coverFrameStyle(coverFrame)}
          alt={title || "Artículo"}
          className={`w-full h-full object-cover ${isDisabled ? "opacity-90" : ""}`}
          loading={priority?"eager":"lazy"}
          fetchPriority={priority?"high":"auto"}
          decoding="async"
          onError={event => applyImageFallback(event.currentTarget, FALLBACK_SVG)}
        />

        <StickerLayer value={coverSticker} mode={modeNorm} condition={conditionScore ?? condition ?? estadoProducto}
          featured={isFeatured} hasAccessory={!!photoAccessory||reserveFavoriteSpace}/>
        <span
          className={`product-card-mode absolute top-2 left-2 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
            modeStyles[modeNorm] || "bg-gray-100 text-gray-700"
          }`}
        >
          {modeLabel(modeNorm)}
        </span>

        {isFeatured && (
          <span className="product-card-featured absolute top-2 right-2 bg-treasure-gold text-black px-2 py-1 rounded text-[10px] font-bold uppercase">
            Destacado
          </span>
        )}


        {/* ✅ overlay por reservado/entregado */}
        {(isLocked || canViewReserved) && (
          <div className={`absolute inset-0 bg-white/65 backdrop-blur-[2px] flex items-center justify-center z-10${isReserved && !isReviewing ? ' product-card-reserved-overlay' : ''}`}>
            <span className={isReserved && !isReviewing ? 'article-reserved-badge product-card-reserved-badge' : 'bg-gray-900 text-white px-4 py-2 rounded-full font-black text-xs uppercase shadow-lg flex items-center gap-2'}>
              {isReviewing || isReserved ? <Clock size={14} aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />}
              {lockLabel}
            </span>
          </div>
        )}

        {/* ✅ overlay por bloqueado */}
        {isUserBlocked && (
          <div className="absolute inset-0 bg-white/70 backdrop-blur-[2px] flex items-center justify-center z-10">
            <span className="bg-red-600 text-white px-4 py-2 rounded-full font-black text-xs uppercase shadow-lg flex items-center gap-2">
              <Lock size={14} />
              Bloqueado
            </span>
          </div>
        )}
        {photoAccessory && <div className="product-card-photo-accessory" onClick={event => event.stopPropagation()}>
          {photoAccessory}
        </div>}
      </div>

      <div className={`product-card-body flex min-h-0 flex-1 flex-col p-4 ${isReserved || isReviewing ? 'opacity-70' : ''}`}>
        <p className="product-card-location flex min-w-0 items-center text-xs text-forest-green mb-1">
          <MapPin size={12} className="mr-1 shrink-0" /> <span className="truncate">{location || "Ubicación"}</span>
        </p>
        <h3 className="min-w-0 font-bold text-gray-800 truncate" title={title || "Sin título"}>{title || "Sin título"}</h3>

        <p className={`product-card-interest-summary${showInterested ? '' : ' is-sale'}`}
          title={showInterested ? interestedTooltip : description || undefined}>
          {showInterested ? <>
            <span>{badgeText}</span>
            <span>{isFull ? 'Cupo lleno' : `${remaining} ${remaining === 1 ? 'cupo disponible' : 'cupos disponibles'}`}</span>
          </> : <span className="product-card-description">{description || 'Sin descripción.'}</span>}
        </p>
        <div className="product-card-summary-status">
          {showCondition && <p className="product-card-summary-condition"
            title="Estado informado por quien publica.">
            {conditionInfo.label} · <strong>{conditionInfo.score}/10</strong>
          </p>}
          <UserTrustBadges verified={ownerVerified} sellerRegistered={ownerSellerRegistered} compact/>
        </div>

        <div className="product-card-actions flex items-center justify-between gap-2">
          <span className="listing-price"><OfferPrice offer={offer}>{formattedPrice}</OfferPrice>
            {modeNorm === 'venta' && !isReserved && inventoryAvailable > 1 && <small className="block text-xs font-normal">por unidad · {inventoryAvailable} disponibles</small>}
          </span>

          <button
            type="button"
            disabled={isDisabled}
            onClick={handleWantClick}
            className={`px-3 py-1 rounded-md text-xs font-bold transition ${
              isDisabled
                ? "bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed"
                : modeNorm === "donacion" && !isReserved
                  ? "product-donation-want border"
                  : "text-forest-green border border-forest-green hover:bg-forest-green hover:text-white"
            }`}
            title={
              isUserBlocked
                ? "Cuenta bloqueada"
                : isDelivered
                ? "Este artículo ya fue entregado"
                : isReserved
                ? (canViewReserved ? "Ver ficha" : "Este artículo está reservado")
                : modeNorm === "venta" ? "Comprar" : "Lo quiero"
            }
          >
            {isUserBlocked ? "Bloqueado" : isReviewing ? "En revisión" : isDelivered ? "Finalizado" : isReserved ? (canViewReserved ? "Ver ficha" : "En proceso") : modeNorm === "venta" ? "Comprar" : "Lo quiero"}
          </button>
        </div>

        {isDelivered && (
          <p className="mt-2 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Estado: {statusNorm}</p>
        )}
      </div>
    </div>
  );
}
