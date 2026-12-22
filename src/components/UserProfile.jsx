import ReputationDialog from './ReputationDialog.jsx';
import { Archive, ArchiveRestore } from 'lucide-react';
import { commercialDate, creditLabel, publicationStatus } from '../supabase/publicationCredits.js';
import { republishArticle } from '../supabase/articleRepublication.js';
import ProfileAvatar from './ProfileAvatar.jsx';
import { formatCOP } from '../config/creditPricing.js';
import useProfilePhoto from '../imagekit/useProfilePhoto.js';
import { articleEditingLocked, ARTICLE_EDIT_LOCK_MESSAGE, togglePublicationPause } from '../supabase/articleEditing.js';
import { PROFILE_PHOTO_MAX_SOURCE_MB } from '../imagekit/prepareProfilePhoto.js';
import EmailDigestPreferences from './EmailDigestPreferences.jsx';
import ProfileDisclosure from './ProfileDisclosure.jsx';
import AccountVerification from './AccountVerification.jsx';
import UserTrustBadges from './UserTrustBadges.jsx';
import useAccountBadges from './useAccountBadges.js';
import {ProfileSellerRegistration} from './SellerRegistration.jsx';
import {SELLER_REGISTRATION_PREVIEW,SELLER_REGISTRATION_REQUIRED,SELLER_REGISTRATION_MESSAGE} from '../supabase/sellerRegistration.js';
import StyledSelect from "./StyledSelect.jsx";
import ProfileIdentityPlacement from './ProfileIdentityPlacement.jsx';
// src/components/UserProfile.jsx
import { createReadCache, listenMarketSignals } from "./marketSignals.js";
import { createElement, Fragment, useEffect, useId, useMemo, useRef, useState, useCallback } from "react";
import { getProfile, updateProfile } from "../supabase/profileService";
import { notifyCreditBalance } from './creditBalance.js';
import { accountCreditStatus } from '../supabase/donationApplications.js';
import { accountMarketPaused } from '../supabase/accountProfile.js';
import './UserProfile.css';
import './TransactionActions.css';
import ProfileCredits from './ProfileCredits.jsx';
import ProfileReferrals from './ProfileReferrals.jsx';
import RescateArticleDetail from './RescateArticleDetail.jsx';
import SupportInbox from './SupportInbox.jsx';
import SaleSafetyButton from './SaleSafetyButton.jsx';
import UserConversationInbox from './UserConversationInbox.jsx';
import ContactButton from './ContactButton.jsx';
import SystemMessageDialog from './SystemMessageDialog.jsx';
import { publicContactText } from './contactText.js';
import {
  Camera,
  MapPin,
  ArrowLeft,
  Package,
  ChevronDown,
  CircleDollarSign,
  LockKeyhole,
  Loader2,
  Pencil,
  Trash2, Pause,
  MessageCircle,
  MessageSquare,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  BadgeCheck,
  Gift,
  ShoppingBag,
  Repeat2,
  RefreshCw,
  Bell,
  AlertTriangle,
  X,
  XCircle,
  CircleHelp,
  Heart,
  HandHeart,
  LogOut,
  Menu,
  ShieldCheck,
  UserRound,
  Star,
  Users,
} from "lucide-react";
import useLocations from "../data/useLocations.js";
import ManageArticleModal from "./ManageArticleModal";
import ProfileSales from './ProfileSales.jsx';
import ApplicantRow from './ApplicantRow.jsx';
import ProfileListFilters from "./ProfileListFilters";
import RescueLimits from './RescueLimits.jsx';
import ProfileRatingAction from './ProfileRatingAction.jsx';
import RatingExperience from './RatingExperience.jsx';
import { ReputationDetail } from './ReputationSummary.jsx';
import PublicationViews from './PublicationViews.jsx';
import PublicationCountdown from './PublicationCountdown.jsx';
import usePublicationClock from './usePublicationClock.js';
import { isPublicationUnavailable, publicationExpiresAt } from './articleLifetime.js';
import ProfilePagination from "./ProfilePagination";
import { paginateProfileItems } from "./profilePageData";
import { DEFAULT_PROFILE_FILTERS, filterProfileItems, isProfileInventoryExhausted, canRateProfileArticle, hasPendingProfileRequest } from "./profileFilters";

// ✅ IMPORT CORRECTO
import {
  obtenerPostulaciones,
  eliminarSolicitudCompradorYChat,
} from "../supabase/solicitudesService";

// ✅ servicio para Mis Compras
import { obtenerMisRescates } from "../supabase/rescatesService";
import { canOpenRescateChat, isRescateVisible, saleCancellation, isRescateSaleLocked, donationRejection, closedPurchase, closedDonation, PURCHASE_ARCHIVE_MS, isWithdrawnPurchase } from "../supabase/rescatesQuery";
import { saleSafetyAction, saleSafetyStatus } from "../supabase/saleSafety";
import { isSaleArticle } from "../supabase/articleContext";
import { preferLatestArticle, articleHistoryExpiresAt } from "./articleState";

// ✅ para cancelar postulación directamente + actualizar entrega
import { supabase } from "../supabase/supabaseClient";


const FALLBACK_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">
      <rect width="100%" height="100%" fill="#f3f4f6"/>
      <text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle"
        fill="#6b7280" font-family="Arial" font-size="14">
        Sin imagen
      </text>
    </svg>
`);



function getThumb(item) {
  if (
    typeof item?.imagen_url_principal === "string" &&
    item.imagen_url_principal.trim()
  )
    return item.imagen_url_principal;

  if (typeof item?.image_url === "string" && item.image_url.trim())
    return item.image_url;
  if (typeof item?.imagen_url === "string" && item.imagen_url.trim())
    return item.imagen_url;

  if (Array.isArray(item?.imagenes) && item.imagenes.length) {
    const first = item.imagenes[0];
    if (typeof first === "string" && first.trim()) return first;
  }

  if (Array.isArray(item?.articulo_imagenes) && item.articulo_imagenes.length) {
    const first = item.articulo_imagenes[0];
    if (first?.url && String(first.url).trim()) return String(first.url).trim();
  }

  return FALLBACK_SVG;
}

function getArticuloId(art) {
  return art?.id || art?.articulo_id || art?.uuid || art?.product_id || null;
}

function normEstado(v) {
  const s = String(v || "").toLowerCase().trim();

  if (s === "available") return "disponible";
  if (s === "reserved") return "reservado";
  if (s === "delivered") return "entregado";

  if (s === "reviewing") return "en_revision";
  if (s === "en_revision") return "en_revision";
  if (s === "en revisión") return "en_revision";
  if (s === "en revision") return "en_revision";

  return s || "disponible";
}

function isArticuloEnRevision(art) {
  const estado = normEstado(art?.estado || art?.status || "");
  return estado === "en_revision";
}

function revisionBlockMsg(titulo = "este artículo") {
  return (
    `⛔ "${titulo}" está EN REVISIÓN por moderación.\n\n` +
    `Mientras esté en revisión:\n` +
    `- No puedes abrir solicitudes\n` +
    `- No puedes abrir chat\n` +
    `- No puedes editar\n\n` +
    `Cuando el admin descarte o resuelva, se desbloquea.`
  );
}

function blockedUserMsg() {
  return (
    "⛔ Tu cuenta está BLOQUEADA.\n\n" +
    "No puedes abrir chats, postularte, editar ni gestionar publicaciones.\n" +
    "Si crees que es un error, contacta al administrador."
  );
}

function canArchivePublication(article, now = Date.now()) {
  const closed = [article.estado, article.status].some(value =>
    ['entregado','delivered','vendido','sold','finalizado','finalizada','completed'].includes(String(value || '').toLowerCase().trim()));
  const status = String(article.estado || article.status || '').toLowerCase().trim();
  const expired = ['vencido','vencida','expired'].includes(status) || isPublicationUnavailable(article, now);
  return closed || expired || (isVentaArticulo(article) && article.inventory_available === 0
    && article.inventory_reserved === 0 && article.inventory_sold > 0);
}

function isVentaArticulo(art) {
  return isSaleArticle(art);
}

/**
 * ✅ update a prueba de columnas faltantes
 * ✅ intenta owner_id y si no existe, cae a usuario_id
 */
async function safeUpdateArticulos(articleId, patch, ownerId) {
  let payload = { ...(patch || {}) };

  const runUpdate = async (ownerColumn) => {
    let q = supabase.from("articulos").update(payload).eq("id", articleId);
    if (ownerId && ownerColumn) q = q.eq(ownerColumn, ownerId);
    return await q.select("*").single();
  };

  let { data, error } = await runUpdate("owner_id");

  if (error?.message && /Could not find the 'owner_id' column/i.test(error.message)) {
    ({ data, error } = await runUpdate("usuario_id"));
  }

  if (error?.message && /Could not find the '(.+?)' column/i.test(error.message)) {
    const m = error.message.match(/Could not find the '(.+?)' column/i);
    const missing = m?.[1];
    if (missing && Object.prototype.hasOwnProperty.call(payload, missing)) {
      delete payload[missing];

      ({ data, error } = await runUpdate("owner_id"));

      if (
        error?.message &&
        /Could not find the 'owner_id' column/i.test(error.message)
      ) {
        ({ data, error } = await runUpdate("usuario_id"));
      }
    }
  }

  return { data, error };
}

function getTipoPublicacion(art) {
  const raw =
    art?.mode ||
    art?.tipo_publicacion ||
    art?.tipo ||
    art?.tipo_articulo ||
    art?.tipo_publicación ||
    art?.publication_type ||
    art?.type ||
    art?.modo ||
    art?.modalidad ||
    "";

  const t = String(raw || "").trim();
  return t || "Sin tipo";
}

function badgeUIByStatus(value = "") {
  const s = normEstado(value);

  if (s === "en_revision") {
    return {
      Icon: AlertTriangle,
      label: "En revisión",
      cls: "bg-yellow-100 text-yellow-900 ring-1 ring-yellow-200",
    };
  }

  if (s === "disponible") {
    return {
      Icon: CheckCircle2,
      label: "Disponible",
      cls: "bg-forest-green/15 text-forest-green ring-1 ring-forest-green/20",
    };
  }
  if (s === "reservado") {
    return {
      Icon: Clock,
      label: "Reservado",
      cls: "article-reserved-badge",
    };
  }
  if (s === 'sancionado') return { Icon:Pause, label:'Pausada por sanción', cls:'bg-[#f0f3eb] text-[#63705a] ring-1 ring-[#dce5d4]' };
  if (s === "entregado") {
    return {
      Icon: BadgeCheck,
      label: "Entregado",
      cls: "bg-gray-200 text-gray-700 ring-1 ring-gray-300",
    };
  }

  return {
    Icon: CheckCircle2,
    label: String(s || "Disponible"),
    cls: "bg-gray-100 text-gray-600 ring-1 ring-gray-200",
  };
}

function badgeUIByTipo(value = "") {
  const s = String(value || "").toLowerCase();

  if (s.includes("don") || s.includes("regal")) {
    return {
      Icon: Gift,
      label: "Donación",
      cls: "bg-forest-green/15 text-forest-green ring-1 ring-forest-green/20",
    };
  }
  if (s.includes("venta")) {
    return {
      Icon: ShoppingBag,
      label: "Venta",
      cls: "bg-forest-green/15 text-forest-green ring-1 ring-forest-green/20",
    };
  }
  if (s.includes("inter")) {
    return {
      Icon: Repeat2,
      label: "Intercambio",
      cls: "bg-forest-green/10 text-forest-green ring-1 ring-forest-green/15",
    };
  }

  return {
    Icon: Repeat2,
    label: String(value || "Sin tipo"),
    cls: "bg-gray-100 text-gray-600 ring-1 ring-gray-200",
  };
}

function getUserFromSolicitud(s) {
  const u =
    s?.usuarios ||
    s?.usuario ||
    s?.perfil ||
    s?.profiles ||
    s?.profile ||
    s?.users ||
    s?.user ||
    null;

  const nombre =
    u?.nombre ??
    u?.full_name ??
    u?.name ??
    u?.display_name ??
    u?.username ??
    s?.nombre ??
    s?.full_name ??
    s?.name ??
    "";

  const foto =
    u?.foto_url ??
    u?.avatar_url ??
    u?.photo_url ??
    u?.picture ??
    s?.foto_url ??
    s?.avatar_url ??
    "";

  const userId = u?.id ?? s?.usuario_id ?? s?.user_id ?? s?.uid ?? "";

  const nombreFinal =
    String(nombre || "").trim() ||
    (userId ? `Usuario ${String(userId).slice(0, 6)}` : "Usuario");

  return {
    nombre: nombreFinal,
    foto: String(foto || "").trim(),
    userId: String(userId || "").trim(),
  };
}

function formatDateTime(value) {
  try {
    const d = value ? new Date(value) : null;
    if (!d || isNaN(d.getTime())) return "";
    return d.toLocaleString("es-CO", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "";
  }
}

/**
 * ✅ Robust helpers para chats: seller_id / owner_id / usuario_id
 */
async function selectChatsForArticuloIds(articuloIds = []) {
  const ids = (Array.isArray(articuloIds) ? articuloIds : [])
    .map(String)
    .filter(Boolean);
  if (!ids.length) return { data: [], error: null, sellerCol: null };

  let res = await supabase
    .from("chats")
    .select("id, articulo_id, buyer_id, seller_id, last_message_at")
    .in("articulo_id", ids);

  if (
    res?.error?.message &&
    /Could not find the 'seller_id' column/i.test(res.error.message)
  ) {
    res = await supabase
      .from("chats")
      .select("id, articulo_id, buyer_id, owner_id, last_message_at")
      .in("articulo_id", ids);

    if (
      res?.error?.message &&
      /Could not find the 'owner_id' column/i.test(res.error.message)
    ) {
      res = await supabase
        .from("chats")
        .select("id, articulo_id, buyer_id, usuario_id, last_message_at")
        .in("articulo_id", ids);

      return {
        data: Array.isArray(res?.data) ? res.data : [],
        error: res?.error || null,
        sellerCol: "usuario_id",
      };
    }

    return {
      data: Array.isArray(res?.data) ? res.data : [],
      error: res?.error || null,
      sellerCol: "owner_id",
    };
  }

  return {
    data: Array.isArray(res?.data) ? res.data : [],
    error: res?.error || null,
    sellerCol: "seller_id",
  };
}

function getSellerIdFromChatRow(row) {
  return row?.seller_id ?? row?.owner_id ?? row?.usuario_id ?? null;
}

function ModalSolicitudes({
  isOpen,
  onClose,
  articulo,
  solicitudes = [],
  loading = false,
  userIdOwner,
  onArticuloUpdated,
  onAfterDecision,
  onOpenChat,
  yaCalifique = new Set(),
  onAbrirCalificar,
}) {
  const [updatingKey, setUpdatingKey] = useState(null);
  const titleId = useId();
  const dialogRef = useRef(null);
  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    setUpdatingKey(null);
  }, [isOpen, articulo?.id]);

  const titulo =
    articulo?.titulo || articulo?.title || getArticuloId(articulo) || "Artículo";
  const articuloId = getArticuloId(articulo);

  const tipoRaw = articulo?.tipo ?? articulo?.mode ?? articulo?.tipo_publicacion ?? "";
  const tipoLower = String(tipoRaw || "").toLowerCase().trim();
  const isVenta = tipoLower === "venta" || tipoLower.includes("venta");

  const ganadorId =
    articulo?.ganador_id ||
    articulo?.winner_id ||
    articulo?.winnerUid ||
    articulo?.recipient_id ||
    null;

  const hasWinner = !!ganadorId;

  const estadoArticulo = normEstado(articulo?.estado || articulo?.status || "disponible");
  const isEntregado = estadoArticulo === "entregado";

  const solicitudesVisibles = useMemo(() => {
    if (!Array.isArray(solicitudes)) return [];
    if (!hasWinner) return solicitudes;

    return solicitudes.filter((s) => {
      const { userId } = getUserFromSolicitud(s);
      return userId && String(userId) === String(ganadorId);
    });
  }, [solicitudes, hasWinner, ganadorId]);

  if (!isOpen) return null;


  const cleanupAllChatsForArticle = async () => {
    if (!articuloId) return;

    try {
      const { data: chats, error: chErr } = await supabase
        .from("chats")
        .select("id")
        .eq("articulo_id", articuloId);

      if (chErr) {
        console.log("Warn list chats(cancel):", chErr);
        return;
      }

      const ids = (chats || []).map((c) => c?.id).filter(Boolean);
      if (!ids.length) return;

      const { error: delMsgErr } = await supabase
        .from("chat_messages")
        .delete()
        .in("chat_id", ids);
      if (delMsgErr) console.log("Warn delete msgs(cancel):", delMsgErr);

      const { error: delChatErr } = await supabase
        .from("chats")
        .delete()
        .in("id", ids);
      if (delChatErr) console.log("Warn delete chats(cancel):", delChatErr);
    } catch (e) {
      console.log("Cleanup cancel catch:", e);
    }
  };

  const entregarAUsuario = async (targetUserId) => {
    if (!articuloId || !targetUserId) return;
    if (!userIdOwner) return;

    const ok = confirm("¿Elegir a este usuario? Se eliminarán las solicitudes de los demás.");
    if (!ok) return;

    const key = `${articuloId}:${targetUserId}`;

    try {
      setUpdatingKey(key);

      const { data, error } = await safeUpdateArticulos(
        articuloId,
        { ganador_id: targetUserId, estado: "reservado", status: "reservado" },
        userIdOwner
      );

      if (error) {
        console.log("Error eligiendo ganador:", error);
        alert("No se pudo seleccionar. Revisa la consola.");
        return;
      }

      onArticuloUpdated?.(data || { ...articulo, ganador_id: targetUserId, estado: "reservado", status: "reservado" });
      onAfterDecision?.();

      onClose?.();
      await onOpenChat?.({ article: data || { ...articulo, ganador_id: targetUserId, estado: "reservado", status: "reservado" }, buyerId: targetUserId });
    } catch (e) {
      console.error(e);
      alert("No se pudo seleccionar. Revisa la consola.");
    } finally {
      setUpdatingKey(null);
    }
  };

  const marcarComoEntregado = async () => {
    if (!articuloId) return;
    if (!userIdOwner) return;

    const ok = confirm(
      "¿Marcar como ENTREGADO?\n\nEl chat seguirá abriendo para ver el historial, pero quedará en solo lectura."
    );
    if (!ok) return;

    try {
      setUpdatingKey(`${articuloId}:deliver`);

      const nowISO = new Date().toISOString();

      const { data, error } = await safeUpdateArticulos(
        articuloId,
        {
          estado: "entregado",
          status: "entregado",
          delivered_at: nowISO,
        },
        userIdOwner
      );

      if (error) {
        console.log("Error marcando como entregado:", error);
        alert("No se pudo marcar como entregado. Revisa la consola.");
        return;
      }

      onArticuloUpdated?.(data || { ...articulo, estado: "entregado", status: "entregado" });
      onAfterDecision?.();

      // Abrir modal de calificación (donación→ganador, venta→comprador)
      const buyerIdLocal = articulo?.buyer_id || articulo?.buyerId || null;
      const reviewTarget = ganadorId || buyerIdLocal;
      if (reviewTarget && !yaCalifique.has(String(articuloId))) {
        setTimeout(() => onAbrirCalificar?.({ reviewedId: reviewTarget, articuloId, rol: "vendedor" }), 400);
      } else {
        alert("✅ Entrega marcada. El chat queda visible (solo lectura).");
      }
      onClose?.();
    } catch (e) {
      console.error(e);
      alert("No se pudo marcar como entregado.");
    } finally {
      setUpdatingKey(null);
    }
  };

  const cancelarEntrega = async () => {
    if (!articuloId) return;
    if (!userIdOwner) return;

    const ok = confirm("¿Cancelar selección/entrega? El artículo volverá a estar disponible.");
    if (!ok) return;

    try {
      setUpdatingKey(`${articuloId}:cancel`);

      const { data, error } = await safeUpdateArticulos(
        articuloId,
        { ganador_id: null, estado: "disponible", status: "disponible" },
        userIdOwner
      );

      if (error) {
        console.log("Error cancelando entrega:", error);
        alert("No se pudo cancelar. Revisa la consola.");
        return;
      }

      await cleanupAllChatsForArticle();

      try {
        const { error: delPostsErr } = await supabase
          .from("postulaciones")
          .delete()
          .eq("articulo_id", articuloId);
        if (delPostsErr) console.log("Warn delete postulaciones(cancel):", delPostsErr);
      } catch (e) {
        console.log("Delete postulaciones(cancel) catch:", e);
      }

      onArticuloUpdated?.(data || { ...articulo, ganador_id: null, estado: "disponible", status: "disponible" });
      onAfterDecision?.();

      alert("✅ Cancelado. El artículo volvió a estar disponible.");
    } catch (e) {
      console.error(e);
      alert("No se pudo cancelar. Revisa la consola.");
    } finally {
      setUpdatingKey(null);
      onClose?.();
    }
  };

  const rechazarSolicitud = async (targetUserId, displayName = "este usuario") => {
    if (!articuloId || !targetUserId) return;
    if (!userIdOwner) return;
    if (hasWinner) return;

    const ok = confirm(
      `¿Rechazar la solicitud de ${displayName}?\n\nSe eliminará su postulación y el chat asociado.`
    );
    if (!ok) return;

    const key = `${articuloId}:${targetUserId}:reject`;

    try {
      setUpdatingKey(key);

      // Borrar postulacion (el owner tiene permiso DELETE)
      const { error: delErr } = await supabase
        .from("postulaciones")
        .delete()
        .eq("articulo_id", articuloId)
        .eq("usuario_id", targetUserId);

      if (delErr) {
        console.log("Error rechazando postulación:", delErr);
        alert("No se pudo rechazar. Revisa la consola (RLS?).");
        return;
      }

      onAfterDecision?.();
    } catch (e) {
      console.error(e);
      alert("No se pudo rechazar. Revisa la consola.");
    } finally {
      setUpdatingKey(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[999] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={() => { if (!updatingKey) onClose?.(); }} aria-hidden="true" />

      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        onKeyDown={e => {
          if (e.key === 'Escape' && !updatingKey) onClose?.();
          if (e.key !== 'Tab') return;
          const controls = [...e.currentTarget.querySelectorAll('button:not(:disabled), [href], input, [tabindex="0"]')];
          const first = controls[0];
          const last = controls.at(-1);
          if (e.shiftKey && (document.activeElement === first || document.activeElement === e.currentTarget)) { e.preventDefault(); last?.focus(); }
          else if (!e.shiftKey && (document.activeElement === last || document.activeElement === e.currentTarget)) { e.preventDefault(); first?.focus(); }
        }}
        className="marketplace-surface marketplace-modal relative flex max-h-[min(760px,calc(100dvh-32px))] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-gray-100 bg-white shadow-xl outline-none">
        <div className="shrink-0 border-b border-gray-200 px-4 py-3 sm:px-5">
          <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="applicant-list-title mb-2 text-xs font-semibold">
              Postulaciones
            </p>
            <div className="flex items-center gap-3">
              <img src={getThumb(articulo)} alt={titulo} className="h-10 w-10 shrink-0 rounded-md border border-gray-100 object-cover" onError={e => { if (!e.currentTarget.dataset.fallbackApplied) { e.currentTarget.dataset.fallbackApplied = '1'; e.currentTarget.src = FALLBACK_SVG; } }} />
              <div className="min-w-0"><h3 id={titleId} className="break-words text-base font-semibold leading-5 text-gray-900">{titulo}</h3><p className="mt-1 text-xs text-gray-500">Donación · {estadoArticulo}</p></div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={!!updatingKey}
            aria-label="Cerrar postulaciones"
            title="Cerrar"
            className="site-icon-close inline-flex items-center justify-center h-9 w-9 shrink-0 rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-40"
          >
            <X size={20} />
          </button>
          </div>
          {!hasWinner && <div className="mt-3 flex items-center gap-2 border-t border-gray-100 pt-2 text-xs font-medium text-gray-700" aria-live="polite"><Users size={16} className="text-gray-400" /><span className="applicant-list-title">{loading ? 'Cargando...' : `${solicitudesVisibles.length} ${solicitudesVisibles.length === 1 ? 'postulación' : 'postulaciones'}`}</span><span className="ml-auto text-xs font-normal text-gray-400">Más recientes primero</span></div>}
        </div>

        <div className={`min-h-0 overflow-y-auto overscroll-contain ${hasWinner ? 'p-4 sm:p-6' : ''}`} data-management-body>
          {loading ? (
            <div className="py-10 text-center text-gray-500 font-bold">Cargando...</div>
          ) : isVenta ? (
            <div className="py-10 text-center text-gray-500 font-bold">
              Este modal es para regalo/donación.
            </div>
          ) : hasWinner ? (
            <div className="space-y-3">
              <div className="profile-selection-status" role="status">
                <CheckCircle2 size={18} aria-hidden="true" />
                <div><strong>{isEntregado?'Entrega completada':'Persona seleccionada'}</strong>
                  {!isEntregado&&<span>Pendiente de entrega</span>}
                </div>
              </div>

              {solicitudesVisibles.length ? (
                solicitudesVisibles.map((s) => {
                  const { nombre, foto } = getUserFromSolicitud(s);
                  const mensaje =
                    s?.justificacion || s?.mensaje || s?.message || "(Sin justificación)";
                  const fecha = formatDateTime(s?.created_at);

                  return (
                    <div
                      key={s?.id || `${nombre}-${fecha}`}
                      className="profile-selected-applicant"
                      data-selected-applicant
                    >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100 font-semibold text-gray-600">
                          <ProfileAvatar user={{ id: userIdOwner }} photo={foto} name={nombre} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="profile-selected-identity">
                            <p className="profile-selected-name">{nombre}</p>
                            {fecha ? (
                              <span className="profile-selected-date">
                                {fecha}
                              </span>
                            ) : null}
                          </div>

                          <p className="profile-selected-message">
                            {mensaje}
                          </p>
                        </div>

                          {isEntregado ? null : (
                            <div className="profile-delivery-actions" aria-label="Acciones de entrega">
                              <button
                                type="button"
                                onClick={marcarComoEntregado}
                                disabled={!!updatingKey}
                                aria-label="Marcar como entregado"
                                title="Marcar como entregado"
                                className="profile-delivery-button profile-delivery-confirm"
                              >
                                {updatingKey === `${articuloId}:deliver`?<Loader2 size={16} className="animate-spin" aria-hidden="true" />:<CheckCircle2 size={16} aria-hidden="true" />}
                                <span>{updatingKey === `${articuloId}:deliver` ? "Marcando..." : "Marcar entregado"}</span>
                              </button>

                              <button
                                type="button"
                                onClick={cancelarEntrega}
                                disabled={!!updatingKey}
                                title="Cancelar entrega"
                                className="profile-delivery-button profile-delivery-cancel"
                              >
                                {updatingKey === `${articuloId}:cancel`?<Loader2 size={16} className="animate-spin" aria-hidden="true" />:<XCircle size={16} aria-hidden="true" />}
                                <span>{updatingKey === `${articuloId}:cancel` ? "Cancelando..." : "Cancelar entrega"}</span>
                              </button>
                            </div>
                          )}
                    </div>
                  );
                })
              ) : (
                <div className="py-10 text-center text-gray-500 font-bold">
                  Ya hay un ganador asignado.
                </div>
              )}
            </div>
          ) : solicitudesVisibles?.length ? (
            <ul className="applicant-list" aria-label="Personas postuladas" aria-busy={!!updatingKey}>
              {solicitudesVisibles.map((s) => {
                const { nombre, foto, userId } = getUserFromSolicitud(s);
                const mensaje = s?.justificacion || s?.mensaje || s?.message || "";

                return (
                  <ApplicantRow key={s.id || userId} user={{ id: userIdOwner }} applicant={{ ...s, justificacion: mensaje, usuarios: { nombre, foto_url: foto } }} busy={!!updatingKey || !userId} onChoose={() => entregarAUsuario(userId)} onReject={() => rechazarSolicitud(userId, nombre)} />
                );
              })}
            </ul>
          ) : (
            <div className="py-10 text-center text-gray-400 text-sm font-bold">
              Nadie se ha postulado aún.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ✅ helper: timeout
function withTimeout(promise, ms = 12000, label = "timeout") {
  let t;
  const timeoutPromise = new Promise((_, reject) => {
    t = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(t));
}

// ✅ fallback directo
async function fetchProfileFallback(userId) {
  const attempts = [
    { table: "profiles", col: "id" },
    { table: "profiles", col: "user_id" },
    { table: "usuarios", col: "id" },
    { table: "usuarios", col: "user_id" },
    { table: "users", col: "id" },
    { table: "users", col: "user_id" },
  ];

  for (const a of attempts) {
    try {
      const { data, error } = await supabase
        .from(a.table)
        .select("id,nombre,movil,ciudad,localidad,direccion,foto_url,is_blocked,bloqueado,ban_until")
        .eq(a.col, userId)
        .maybeSingle();
      if (error) {
        console.log(`[fallback profile] ${a.table}.${a.col} error:`, error);
        continue;
      }
      if (data) {
        console.log(`[fallback profile] OK usando ${a.table}.${a.col}`);
        return { success: true, data };
      }
    } catch (e) {
      console.log(`[fallback profile] ${a.table}.${a.col} catch:`, e);
    }
  }

  return {
    success: false,
    error: "No se pudo leer perfil por fallback (tabla/columna/RLS).",
  };
}

function ProfileRowActions({ name, title, children }) {
  return <details className="profile-row-menu" name={name}
    onKeyDown={event => {
      if (event.key !== 'Escape' || !event.currentTarget.open) return;
      event.stopPropagation();
      event.currentTarget.open = false;
      event.currentTarget.querySelector('summary')?.focus();
    }}>
    <summary aria-label={`Acciones de ${title}`} title="Acciones">Acciones</summary>
    <div className="profile-row-menu-panel" onClick={event => {
      const button = event.target.closest('button');
      if (!button || button.disabled || button.hasAttribute('data-sale-safety')) return;
      const details = event.currentTarget.parentElement;
      details.open = false;
      details.querySelector('summary')?.focus();
    }}>{children}</div>
  </details>;
}

function ProfileRowPhoto({ src, featured }) {
  return <span className="profile-row-photo">
    <img src={src} alt="" loading="lazy" onError={event => {
      if (event.currentTarget.dataset.fallbackApplied) return;
      event.currentTarget.dataset.fallbackApplied = '1';
      event.currentTarget.src = FALLBACK_SVG;
    }} />
    {featured && <span className="profile-photo-star" aria-hidden="true"><Star size={12} fill="currentColor" /></span>}
  </span>;
}

function ProfileAccordionToggle({ photo, title, price, typeLabel, statusLabel, status, activityLabel, featured, expanded, panelId, onToggle }) {
  return (
    <button type="button" className="profile-publication-toggle" aria-expanded={expanded}
      aria-controls={panelId} onClick={onToggle}>
      <ProfileRowPhoto src={photo} featured={featured} />
      <span className="profile-publication-toggle-copy">
        <strong className="profile-publication-toggle-title">{title}</strong>
        {featured && <span className="sr-only">Destacada</span>}
        <span className="profile-publication-toggle-badges">
          <span className="profile-type-chip" data-type={typeLabel}>{typeLabel}</span>
          <span className="profile-state-chip" data-state={status}>{statusLabel}</span>
          {activityLabel && <span className="profile-toggle-attention">{activityLabel}</span>}
        </span>
      </span>
      <strong className="profile-publication-toggle-price">{price}</strong>
      <ChevronDown size={16} aria-hidden="true" />
    </button>
  );
}

export default function UserProfile({
  mobileHeaderTarget,
  integratedChat,
  selectedChatId,
  onExitConversations,
  chatNotifications,
  onOpenCreditReceipt,
  renderProfileFavorites,
  onOpenFavorites,
  onLogout,
  notificationTarget,
  onNotificationHandled,
  user,
  myProducts = [],
  notifByArticulo = {},
  notificationBadges = {},
  inboxCategoryCounts = {system:0,conversations:0,users:0},
  onInboxNotifications,
  onInboxReceiptChange,
  inboxRevision=0,
  onArticuloSeen,
  onBack,
  onOpenEdit,
  onOpenGestion,
  onOpenChat,
  onDelete,
  onArticuloReservado,
  onArticuloDestacado,
}) {
  const publicationNow = usePublicationClock();
  const [section, setSection] = useState('publicaciones');
  const [salesTarget,setSalesTarget] = useState(null);
  const [salesCount,setSalesCount] = useState(null);
  const [salesRevision,setSalesRevision] = useState(0);
  const refreshSalesCount=useCallback(()=>setSalesRevision(value=>value+1),[]);
  const salesUid=user?.id;
  useEffect(()=>{
    if(!salesUid)return;
    const controller=new AbortController();
    supabase.rpc('profile_pending_sales').abortSignal(controller.signal).then(({data,error})=>{
      if(!controller.signal.aborted && !error)setSalesCount({uid:salesUid,total:data});
    });
    return ()=>controller.abort();
  },[salesUid,salesRevision]);
  useEffect(()=>{
    let timer;
    const stop=listenMarketSignals(signal=>{
      if(signal.uid!==salesUid || !['chat','reconnect'].includes(signal.kind))return;
      clearTimeout(timer);timer=setTimeout(refreshSalesCount,250);
    });
    const visible=()=>{if(!document.hidden)refreshSalesCount();};
    document.addEventListener('visibilitychange',visible);
    return ()=>{clearTimeout(timer);stop();document.removeEventListener('visibilitychange',visible);};
  },[salesUid,refreshSalesCount]);
  const [personalOpened, setPersonalOpened] = useState(false);
  const accountBadges = useAccountBadges(user?.id, notificationTarget?.receiptId);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef(null);
  const sectionHeadingRef = useRef(null);
  const donationView = section === 'donaciones' || section === 'postulaciones';
  const activeTab = section === 'donaciones' ? 'publicaciones'
    : section === 'postulaciones' ? 'rescates' : section === 'soporte' ? 'buzon' : section;
  const profileRowPanelId = useId();
  const [expandedProfileRow, setExpandedProfileRow] = useState(null);
  const toggleProfileRow = key => setExpandedProfileRow(previous => previous === key ? null : key);
  const [selectedInboxTab, setInboxTab] = useState('users');
  const systemInboxActive = section === 'buzon' && selectedInboxTab === 'system';
  const supportInboxActive = section === 'soporte';
  const inboxTabs = [
    ['users', 'Conversaciones', MessageSquare, inboxCategoryCounts.users],
    ['system', 'Avisos', Bell, inboxCategoryCounts.system],
  ];
  const inboxTabId=useId();
  const changeInboxTab = tab => {
    if (tab !== 'users') onExitConversations?.();
    setInboxTab(tab);
    setSysMsgModal(null);
  };
  const inboxTabKey=event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();
    const tabs=inboxTabs.map(([tab]) => tab);
    const next=event.key==='Home'?tabs[0]:event.key==='End'?tabs.at(-1):tabs[(tabs.indexOf(selectedInboxTab)+(event.key==='ArrowRight'?1:tabs.length-1))%tabs.length];
    changeInboxTab(next);event.currentTarget.parentElement.querySelector(`[data-inbox-tab="${next}"]`)?.focus();
  };
  useEffect(() => {
    if (!notificationTarget) return;
    if (notificationTarget.tab === 'datos') setPersonalOpened(true);
    if (notificationTarget.tab === 'ventas') {setSalesTarget(notificationTarget);refreshSalesCount();}
    if (['publicaciones', 'ventas', 'donaciones', 'rescates', 'buzon', 'creditos', 'datos'].includes(notificationTarget.tab)) setSection(notificationTarget.receiptKind === 'support' ? 'soporte' : notificationTarget.tab);
    if (notificationTarget.tab === 'buzon') {
      setInboxTab(notificationTarget.inboxView || 'system');
      setSysMsgModal(null);
    }
    if (notificationTarget.inboxView !== 'users') onExitConversations?.();
    if (notificationTarget.tab === 'creditos' || notificationTarget.receiptMessageId) return;
    setPublicationFilters({ ...DEFAULT_PROFILE_FILTERS });
    setRescateFilters({ ...DEFAULT_PROFILE_FILTERS });
  }, [notificationTarget, onExitConversations, refreshSalesCount]);
  const [publicationFilters, setPublicationFilters] = useState(() => ({ ...DEFAULT_PROFILE_FILTERS }));
  const [rescateFilters, setRescateFilters] = useState({ ...DEFAULT_PROFILE_FILTERS });
  const [donationFilters, setDonationFilters] = useState(() => ({
    donaciones: { ...DEFAULT_PROFILE_FILTERS }, postulaciones: { ...DEFAULT_PROFILE_FILTERS },
  }));
  const offeredFilters = section === 'donaciones' ? donationFilters.donaciones : publicationFilters;
  const purchaseFilters = section === 'postulaciones' ? donationFilters.postulaciones : rescateFilters;
  const changeDonationFilters = update => setDonationFilters(previous => ({
    ...previous, [section]: typeof update === 'function' ? update(previous[section]) : update,
  }));
  const [donationPage, setDonationPage] = useState({ key: '', page: 1 });
  const [publicationPage, setPublicationPage] = useState({ key: '', page: 1 });
  const [rescatePage, setRescatePage] = useState({ key: '', page: 1 });
  const [authEmail, setAuthEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // ✅ eliminar cuenta (modal)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteEmailInput, setDeleteEmailInput] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const deletionRequestRef=useRef(null);

  const [isEditing, setIsEditing] = useState(false);
  const [photoDraft, setPhotoDraft] = useState(null);
  const photoPreview = photoDraft?.preview;
  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);
  const originalProfileRef = useRef(null);
  const loadUnreadRef = useRef(null);

  const [managingProduct, setManagingProduct] = useState(null);

  const [modalSolicitudesAbierto, setModalSolicitudesAbierto] = useState(false);
  const [solicitudesDelArticulo, setSolicitudesDelArticulo] = useState([]);
  const [articuloSeleccionado, setArticuloSeleccionado] = useState(null);
  const [cargandoSolicitudes, setCargandoSolicitudes] = useState(false);
  const [cargandoChatRescate, setCargandoChatRescate] = useState(null); // articuloId del rescate abriendo

  const [purchaseArchive, setPurchaseArchive] = useState(null);
  const [purchaseArchiveBusy, setPurchaseArchiveBusy] = useState(false);
  const [purchaseArchiveError, setPurchaseArchiveError] = useState('');
  const [purchaseArchiveChoices, setPurchaseArchiveChoices] = useState(null);
  const [rescates, setRescates] = useState([]);
  const [rescatesError, setRescatesError] = useState("");
  const [rescatesReload, setRescatesReload] = useState(0);
  const [referralPromo, setReferralPromo] = useState(null);
  const [referralCreditRevision, setReferralCreditRevision] = useState(0);
  const [rescateExpiryClock, setRescateExpiryClock] = useState(() => Date.now());
  const [publicationExpiryClock, setPublicationExpiryClock] = useState(() => Date.now());
  const [cargandoRescates, setCargandoRescates] = useState(false);
  const [donacionLimit, setDonacionLimit] = useState(null); // { used, remaining, proximaEn }
  const [cuposSaldo, setCuposSaldo] = useState(null); // saldo de créditos
  const [destacandoId, setDestacandoId] = useState(null);
  const [profileProducts, setProfileProducts] = useState([]);
  const [profileProductsLoading, setProfileProductsLoading] = useState(false);
  const readCacheRef = useRef(null);
  if (!readCacheRef.current) readCacheRef.current = createReadCache();
  const liveArticlesRef = useRef(new Map());
  const [signalRevision, setSignalRevision] = useState(0);

  // \u2b50 Reputación
  const [reputationRevision, setReputationRevision] = useState(0);
  const [calificarModal, setCalificarModal] = useState(null);
  const [ratingsLoaded, setRatingsLoaded] = useState(false);
  const [purchasesLoaded, setPurchasesLoaded] = useState(false);
  const [yaCalifique, setYaCalifique] = useState(new Set()); // articuloIds ya calificados

  const [previewRescateId, setPreviewRescateId] = useState(null);

  const [cancelandoId, setCancelandoId] = useState(null);

  const [eliminandoArticuloId, setEliminandoArticuloId] = useState(null);
  const [republishingId, setRepublishingId] = useState(null);
  const republicationLock = useRef(false);
  const [deletedIds, setDeletedIds] = useState(() => new Set());

  const [hasPostulacionesByArticulo, setHasPostulacionesByArticulo] = useState(() => new Map());
  const [hasChatOwnerByArticulo, setHasChatOwnerByArticulo] = useState(() => new Map());
  const [hasChatBuyerByArticulo, setHasChatBuyerByArticulo] = useState(() => new Map());

  const [unreadByArticulo, setUnreadByArticulo] = useState(() => new Map());

  // ── Mensajes del sistema (admin → buzón) ─────────────────────────────────
  const [sysMsgs, setSysMsgs] = useState([]);
  const [sysMsgsLoading, setSysMsgsLoading] = useState(false);
  const [sysMsgModal, setSysMsgModal] = useState(null); // mensaje abierto en modal

  const [articuloOverridesById, setArticuloOverridesById] = useState(() => new Map());
  const getArtEffective = (art) => {
    const id = getArticuloId(art);
    if (!id) return art;
    return preferLatestArticle(art, articuloOverridesById.get(String(id)));
  };

  const [profile, setProfile] = useState({
    nombre: "",
    movil: "",
    ciudad: "",
    localidad: "",
    direccion: "",
    foto_url: "",
  });

  // Evita "parpadeo" del avatar por errores de carga o re-renders
  const [avatarBroken, setAvatarBroken] = useState(false);

  useEffect(() => {
    // Si cambia la URL (p. ej. subiste nueva foto), reintenta cargarla
    setAvatarBroken(false);
  }, [profile?.foto_url]);

  const emailReadonly = String(authEmail || user?.email || "").trim();

  const { LOCATIONS: SAFE_LOCATIONS } = useLocations();


  // Cargar artículos ya calificados por este usuario
  useEffect(() => {
    if (!user?.id) return;
    supabase.from("reputacion").select("articulo_id").eq("reviewer_id", user.id)
      .then(({ data, error }) => {
        if (error) return;
        setYaCalifique(new Set((data || []).map(r => String(r.articulo_id))));
        setRatingsLoaded(true);
      });
  }, [user?.id]);

  // ✅ OPT: is_blocked ya viene en el objeto user desde App.jsx (hydrateUser lo merge desde DB).
  // Solo hacemos la query extra si por alguna razón no está disponible en el prop.
  const [isUserBlocked, setIsUserBlocked] = useState(
    !!(user?.is_blocked || user?.bloqueado || false)
  );

  useEffect(() => {
    // Si ya tenemos el dato en el prop user, no hacemos query
    if (typeof user?.is_blocked !== "undefined" || typeof user?.bloqueado !== "undefined") {
      setIsUserBlocked(!!(user?.is_blocked || user?.bloqueado));
      return;
    }
    if (!user?.id) return;
    let alive = true;
    (async () => {
      const { data, error } = await supabase
        .from("usuarios")
        .select("is_blocked")
        .eq("id", user.id)
        .maybeSingle();
      if (!alive) return;
      if (!error && data) setIsUserBlocked(!!data.is_blocked);
    })();
    return () => { alive = false; };
  }, [user?.id, user?.is_blocked, user?.bloqueado]);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (!alive) return;

        if (error) {
          console.log("auth.getUser error:", error);
          return;
        }

        const email = String(data?.user?.email || "").trim();
        setAuthEmail(email);
      } catch (e) {
        console.log("auth.getUser catch:", e);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const loadUnreadForArticuloIds = useCallback(
    async (articuloIds = [], knownChats = null) => {
      if (!user?.id) return;

      const ids = (Array.isArray(articuloIds) ? articuloIds : [])
        .map(String)
        .filter(Boolean);
      if (!ids.length) {
        setUnreadByArticulo(new Map());
        return;
      }

      const { data: chats, error: chatErr } = knownChats
        ? { data: knownChats } : await readCacheRef.current.get(`chats:${user.id}:${[...ids].sort().join(",")}`, () => selectChatsForArticuloIds(ids));

      if (chatErr) {
        console.log("Warn loadUnread chats:", chatErr);
        return;
      }

      const myChats = (chats || []).filter((c) => {
        const isBuyer = String(c?.buyer_id || "") === String(user.id);
        const sellerId = getSellerIdFromChatRow(c);
        const isSeller = String(sellerId || "") === String(user.id);
        return isBuyer || isSeller;
      });

      const chatIds = myChats.map((c) => c.id).filter(Boolean);
      if (!chatIds.length) {
        setUnreadByArticulo((prev) => {
          const next = new Map(prev);
          ids.forEach((aid) => next.set(String(aid), false));
          return next;
        });
        return;
      }

      const { data: reads, error: readErr } = await readCacheRef.current.get(`reads:${user.id}:${[...chatIds].sort().join(",")}`, () => supabase
        .from("chat_reads")
        .select("chat_id,last_read_at")
        .eq("user_id", user.id)
        .in("chat_id", chatIds));

      if (readErr) {
        console.log("Warn loadUnread chat_reads:", readErr);
      }

      const readMap = new Map((reads || []).map((r) => [String(r.chat_id), r?.last_read_at || null]));

      const perArticulo = new Map();
      myChats.forEach((c) => {
        const articuloId = String(c?.articulo_id || "");
        const lastMsgAt = c?.last_message_at ? new Date(c.last_message_at).getTime() : 0;

        const lastReadRaw = readMap.get(String(c.id)) || null;
        const lastReadAt = lastReadRaw ? new Date(lastReadRaw).getTime() : 0;

        const isUnread = lastMsgAt > 0 && lastMsgAt > lastReadAt;
        const prev = perArticulo.get(articuloId) === true;

        if (isUnread || prev) perArticulo.set(articuloId, true);
        else if (!perArticulo.has(articuloId)) perArticulo.set(articuloId, false);
      });

      setUnreadByArticulo((prev) => {
        const next = new Map(prev);
        ids.forEach((aid) => {
          next.set(String(aid), perArticulo.get(String(aid)) === true);
        });
        return next;
      });
    },
    [user?.id]
  );
  loadUnreadRef.current = loadUnreadForArticuloIds;

  const markChatAsRead = useCallback(
    async ({ articuloId, buyerId, knownChat }) => {
      if (!user?.id || !articuloId) return;

      let q = supabase.from("chats").select("id,articulo_id,buyer_id,seller_id").eq("articulo_id", articuloId);
      if (buyerId) q = q.eq("buyer_id", buyerId);

      let res = knownChat?.id && String(knownChat.articulo_id) === String(articuloId)
        && (!buyerId || String(knownChat.buyer_id) === String(buyerId))
        ? { data: knownChat } : await q.maybeSingle();

      if (res?.error?.message && /Could not find the 'seller_id' column/i.test(res.error.message)) {
        let q2 = supabase.from("chats").select("id,articulo_id,buyer_id,owner_id").eq("articulo_id", articuloId);
        if (buyerId) q2 = q2.eq("buyer_id", buyerId);
        res = await q2.maybeSingle();

        if (res?.error?.message && /Could not find the 'owner_id' column/i.test(res.error.message)) {
          let q3 = supabase.from("chats").select("id,articulo_id,buyer_id,usuario_id").eq("articulo_id", articuloId);
          if (buyerId) q3 = q3.eq("buyer_id", buyerId);
          res = await q3.maybeSingle();
        }
      }

      if (res?.error) {
        console.log("Warn markChatAsRead find chat:", res.error);
        return;
      }

      const chat = res?.data;
      if (!chat?.id) return;

      const isBuyer = String(chat?.buyer_id || "") === String(user.id);
      const sellerId = getSellerIdFromChatRow(chat);
      const isSeller = String(sellerId || "") === String(user.id);
      if (!isBuyer && !isSeller) return;

      const nowIso = new Date().toISOString();

      const { error: upErr } = await supabase
        .from("chat_reads")
        .upsert(
          { chat_id: chat.id, user_id: user.id, last_read_at: nowIso },
          { onConflict: "chat_id,user_id" }
        );

      if (upErr) {
        console.log("Warn markChatAsRead upsert:", upErr);
        return;
      }

      readCacheRef.current.clear();
      setUnreadByArticulo((prev) => {
        const next = new Map(prev);
        next.set(String(articuloId), false);
        return next;
      });
    },
    [user?.id]
  );

  // ✅ Carga perfil con fallback y timeout
  useEffect(() => {
    if (!user?.id) return;

    let alive = true;

    (async () => {
      if (!alive) return;
      setLoading(true);

      try {
        const res = await withTimeout(getProfile(user.id), 12000, "getProfile-timeout");
        if (!alive) return;

        if (res?.success && res.data) {
          const d = res.data;
          const next = {
            nombre: d.nombre ?? "",
            movil: d.movil ?? "",
            ciudad: d.ciudad ?? "",
            localidad: d.localidad ?? "",
            direccion: d.direccion ?? "",
            foto_url: d.foto_url ?? "",
            bloqueado: d.bloqueado,
            blocked: d.blocked,
            is_blocked: d.is_blocked,
            estado: d.estado ?? d.status,
            rol: d.rol ?? d.role,
          };
          setProfile(next);
          originalProfileRef.current = next;
        } else {
          console.log("getProfile respondió pero sin data:", res);
        }
      } catch (err) {
        console.error("Error cargando perfil:", err);

        const fb = await withTimeout(fetchProfileFallback(user.id), 8000, "fallback-timeout");
        if (!alive) return;

        if (fb?.success && fb.data) {
          const d = fb.data;
          const next = {
            nombre: d.nombre ?? d.full_name ?? d.name ?? "",
            movil: d.movil ?? d.phone ?? "",
            ciudad: d.ciudad ?? d.city ?? "",
            localidad: d.localidad ?? d.locality ?? "",
            direccion: d.direccion ?? d.address ?? "",
            foto_url: d.foto_url ?? d.avatar_url ?? d.photo_url ?? "",
            bloqueado: d.bloqueado,
            blocked: d.blocked,
            is_blocked: d.is_blocked,
            estado: d.estado ?? d.status,
            rol: d.rol ?? d.role,
          };
          setProfile(next);
          originalProfileRef.current = next;
        } else {
          console.log("Fallback no pudo leer perfil:", fb);
        }
      } finally {
        if (alive) {
          setIsEditing(false);
          setPhotoDraft(null);
          setLoading(false);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [user?.id]);

  // Reload on each visit so new applications and purchases are included.
  useEffect(() => {
    if (!user?.id || !["rescates", "buzon"].includes(activeTab)) return;
    let alive = true;

    (async () => {
      setCargandoRescates(true);
      setRescatesError("");
      try {
        const [{data,error}, archives] = await Promise.all([
          readCacheRef.current.get(`rescates:${user.id}:${rescatesReload}`, () => obtenerMisRescates(user.id)),
          supabase.from('profile_purchase_archive_preferences').select('operation_key,archived').eq('buyer_id',user.id),
        ]);
        if (error || archives.error) throw error || archives.error;
        if (!alive) return;
        const visible = (data || []).map(row => ({ ...row, articulo: preferLatestArticle(row.articulo, liveArticlesRef.current.get(String(row.articulo_id))) }));
        setPurchaseArchiveChoices({userId:user.id, choices:new Map(archives.data.map(item=>[item.operation_key,item.archived]))});
        setRescates(visible);
        setPurchasesLoaded(true);
      } catch (error) {
        console.error("Error cargando rescates:", error);
        if (alive) setRescatesError("No se pudieron cargar tus postulaciones y compras. Intenta de nuevo.");
      } finally {
        if (alive) setCargandoRescates(false);
      }
    })();

    return () => { alive = false; };
  }, [user?.id, activeTab, rescatesReload, signalRevision]);

  const refreshReferralBalance = useCallback(balance => {
    if (!user?.id || !Number.isFinite(balance)) return;
    setCuposSaldo(balance);
    notifyCreditBalance(user.id, balance);
  }, [user?.id]);

  // ✅ Carga saldo de créditos del usuario
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const cargarSaldo = async () => {
      try {
        const data = await accountCreditStatus(supabase);
        if (!active) return;
        setCuposSaldo(data.balance);
        setDonacionLimit(data.donations);
        setReferralPromo({ userId: user.id, visible: data.showReferralPromo === true });
        notifyCreditBalance(user.id, data.balance);
      } catch {
        // Preserve the last known balance when the refresh fails.
      }
    };
    cargarSaldo();
    return () => { active = false; };
  }, [user?.id, rescatesReload, referralCreditRevision]);


  const toggleDestacado = async (art) => {
    const artId = getArticuloId(art);
    if (!artId || !user?.id || destacandoId) return;
    const isFeaturedNow = art?.is_featured ?? false;
    if (isFeaturedNow) return;
    setDestacandoId(artId);
    try {
      const quote = await publicationStatus(supabase);
      const cost = quote.feature_cost ?? 1;
      const until = art.publication_expires_at || Date.parse(art.created_at) + 60 * 86400000;
      if (quote.balance < cost) return alert('Recarga créditos para destacar tu publicación.');
      if (!window.confirm(`¿Destacar hasta el ${commercialDate(until)} por ${creditLabel(cost)}?`)) return;
      const { data, error } = await supabase.rpc("confirm_article_feature", { p_article: artId, p_max_cost: cost, p_expected_expiry: new Date(until).toISOString() });
      if (error) {
        if (error.code === "PGRST202" || error.code === "42883") {
          throw new Error("Falta habilitar los destacados en Supabase. Aplica la migracion de destacados.");
        }
        throw new Error(error.message);
      }
      if (String(data?.article?.id) !== String(artId) || !data?.article?.is_featured || !Number.isInteger(data?.balance)) {
        throw new Error("No se pudo confirmar el destacado. Recarga la pagina.");
      }
      setCuposSaldo(data.balance);
      notifyCreditBalance(user.id, data.balance);
      setArticuloOverridesById(previous => new Map(previous).set(String(artId), data.article));
      onArticuloDestacado?.(data.article);
      setRescatesReload(value => value + 1);
    } catch (error) { alert(error.message || "Error al destacar la publicación."); }
    finally { setDestacandoId(null); }
  };



  const handleToggleEdit = () => {
    if (saving) return;
    if (isUserBlocked) return alert(blockedUserMsg());
    originalProfileRef.current = { ...profile };
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    if (saving) return;
    const snap = originalProfileRef.current;
    if (snap) setProfile({ ...snap });
    setPhotoDraft(null);
    setIsEditing(false);
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!user?.id) return;
    if (!isEditing || saving) return;
    if (isUserBlocked) return alert(blockedUserMsg());
    if (!/^[0-9]{10}$/.test(String(profile.movil ?? ''))) {
      alert('El teléfono debe tener exactamente 10 dígitos.');
      return;
    }

    setSaving(true);

    const payload = {
      ...profile,
      nombre: profile.nombre,
    };

    const result = await updateProfile(user.id, payload, photoDraft?.file);

    if (result?.success) {
      alert("Perfil actualizado");
      if (result.data) {
        const d = result.data;
        const next = {
          nombre: d.nombre ?? profile.nombre ?? "",
          movil: d.movil ?? "",
          ciudad: d.ciudad ?? "",
          localidad: d.localidad ?? "",
          direccion: d.direccion ?? "",
          foto_url: result.foto_url ?? d.foto_url ?? profile.foto_url ?? "",
          bloqueado: d.bloqueado,
          blocked: d.blocked,
          is_blocked: d.is_blocked,
          estado: d.estado ?? d.status,
          rol: d.rol ?? d.role,
        };
        setProfile(next);
        originalProfileRef.current = next;
      } else {
        const next = { ...profile, foto_url: result.foto_url ?? profile.foto_url };
        setProfile(next);
        originalProfileRef.current = next;
      }
      setPhotoDraft(null);
      setIsEditing(false);
    } else {
      alert("No se pudo actualizar: " + (result?.error || "Error"));
    }

    setSaving(false);
  };

  const handlePhotoChange = (file) => {
    if (!file || !user?.id || !isEditing || saving) return;
    if (isUserBlocked) return alert(blockedUserMsg());

    // ✅ valida formato (evita HEIC/HEIF)
    const type = String(file.type || "").toLowerCase();
    const name = String(file.name || "").toLowerCase();
    const isHeic =
      type.includes("heic") ||
      type.includes("heif") ||
      name.endsWith(".heic") ||
      name.endsWith(".heif");

    if (isHeic) {
      alert("Esa foto está en formato HEIC (iPhone) y no se mostrará. Por favor envíala como JPG/PNG.");
      return;
    }

    // ✅ valida tamaño
    const maxMb = PROFILE_PHOTO_MAX_SOURCE_MB;
    const sizeMb = file.size / (1024 * 1024);
    if (sizeMb > maxMb) {
      alert(`La imagen pesa ${sizeMb.toFixed(1)}MB. Máximo permitido: ${maxMb}MB.`);
      return;
    }

    if (!type.startsWith('image/')) {
      alert('Solo se permiten imágenes.');
      return;
    }
    setPhotoDraft({ file, preview: URL.createObjectURL(file) });
  };

  const safeMyProducts = useMemo(() => {
    const propProducts = Array.isArray(myProducts)
      ? myProducts
      : Array.isArray(myProducts?.data)
      ? myProducts.data
      : Array.isArray(myProducts?.items)
      ? myProducts.items
      : [];

    const byId = new Map();
    // Prefer the fresh grouped read on equal timestamps, including participant metadata.
    [...propProducts, ...profileProducts].forEach((item) => {
      const id = getArticuloId(item);
      if (id) byId.set(String(id), preferLatestArticle(byId.get(String(id)), item));
    });
    return [...byId.values()];
  }, [myProducts, profileProducts]);

  useEffect(() => {
    if (!user?.id) {
      setProfileProducts([]);
      return;
    }
    if (!["publicaciones", "buzon"].includes(activeTab)) return;

    let alive = true;

    (async () => {
      setProfileProductsLoading(true);
      try {
        const { data, error } = await readCacheRef.current.get(`publications:${user.id}`, () => supabase.rpc("article_context", { p_article_id: null }));

        if (!alive) return;

        if (error) {
          console.log("Warn cargando publicaciones perfil:", error);
          setProfileProducts([]);
          return;
        }

        setProfileProducts(Array.isArray(data) ? data.map(article => preferLatestArticle(article, liveArticlesRef.current.get(String(article.id)))) : []);
      } catch (e) {
        if (!alive) return;
        console.log("Warn cargando publicaciones perfil:", e);
        setProfileProducts([]);
      } finally {
        if (alive) setProfileProductsLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [user?.id, activeTab, signalRevision]);

  useEffect(() => {
    const now = Date.now();
    const expirations = (safeMyProducts || []).flatMap(article => [publicationExpiresAt(article), articleHistoryExpiresAt(article), Date.parse(article.delivered_at || '') + PURCHASE_ARCHIVE_MS]).filter(time => time !== null && time > now);
    if (!expirations.length) return;
    const timeout = setTimeout(() => setPublicationExpiryClock(Date.now()), Math.min(2_147_483_647, Math.min(...expirations) - now + 50));
    return () => clearTimeout(timeout);
  }, [safeMyProducts, publicationExpiryClock]);

  const [publicationArchiveChoices,setPublicationArchiveChoices]=useState(null);
  const [publicationArchiveLoadError,setPublicationArchiveLoadError]=useState('');
  const [publicationArchiveRevision,setPublicationArchiveRevision]=useState(0);
  const archivedPublications = useMemo(() => {
    if (!user?.id || publicationArchiveChoices?.userId !== user.id) return null;
    const now = Math.max(publicationExpiryClock, Date.now());
    return new Set(safeMyProducts.filter(article => {
      if (!canArchivePublication(article, now)) return false;
      const choice=publicationArchiveChoices.choices.get(String(getArticuloId(article)));
      const deliveredAt=Date.parse(article.delivered_at || '');
      return choice ?? (!isVentaArticulo(article) && Number.isFinite(deliveredAt) && now >= deliveredAt + PURCHASE_ARCHIVE_MS);
    }).map(article=>String(getArticuloId(article))));
  }, [safeMyProducts, publicationArchiveChoices, user?.id, publicationExpiryClock]);
  useEffect(()=>{
    if (!user?.id || activeTab !== 'publicaciones') return;
    const controller = new AbortController();
    supabase.from('profile_publication_archives').select('article_id,archived').eq('owner_id',user.id).abortSignal(controller.signal).then(({data,error})=>{
        if (controller.signal.aborted) return;
        setPublicationArchiveLoadError(error ? 'No pudimos cargar tus publicaciones archivadas.' : '');
        if (!error) setPublicationArchiveChoices({userId:user.id,choices:new Map(data.map(row=>[row.article_id,row.archived]))});
      });
    return ()=>controller.abort();
  },[user?.id,activeTab,publicationArchiveRevision]);

  const publications = useMemo(() => {
    const ahora = Math.max(publicationExpiryClock, Date.now());
    const base = [...(safeMyProducts || [])]
      .filter((a) => {
        const id = getArticuloId(a);
        if (id && deletedIds.has(String(id))) return false;
        // Ocultar entregados con más de 7 días
        const expiresAt = articleHistoryExpiresAt(a);
        if (expiresAt !== null && ahora >= expiresAt && !archivedPublications?.has(String(id)) && (isVentaArticulo(a) || !canArchivePublication(a))) return false;
        return true;
      })
      .sort((a, b) => {
        const estadoA = normEstado(a?.estado || a?.status || "disponible");
        const estadoB = normEstado(b?.estado || b?.status || "disponible");
        // Entregados siempre al final
        if (estadoA === "entregado" && estadoB !== "entregado") return 1;
        if (estadoB === "entregado" && estadoA !== "entregado") return -1;
        const ta = a?.created_at
          ? new Date(a.created_at).getTime()
          : a?.createdAt?.seconds
          ? a.createdAt.seconds * 1000
          : a?.createdAt
          ? new Date(a.createdAt).getTime()
          : 0;
        const tb = b?.created_at
          ? new Date(b.created_at).getTime()
          : b?.createdAt?.seconds
          ? b.createdAt.seconds * 1000
          : b?.createdAt
          ? new Date(b.createdAt).getTime()
          : 0;
        return tb - ta;
      });

    return base;
  }, [safeMyProducts, deletedIds, publicationExpiryClock, archivedPublications]);

  // Rescates ordenados: entregados al fondo, ocultar si >7 días
  useEffect(() => {
    const now = Date.now();
    const expirations = (rescates || []).flatMap(row => [saleCancellation(row)?.expiresAt, donationRejection(row)?.expiresAt, articleHistoryExpiresAt(row.articulo), ((closedPurchase(row,user?.id) || closedDonation(row,user?.id))?.closedAt ?? NaN) + PURCHASE_ARCHIVE_MS])
      .filter(time => Number.isFinite(time) && time > now);
    if (!expirations.length) return;
    const timeout = setTimeout(() => setRescateExpiryClock(Date.now()), Math.min(2_147_483_647, Math.min(...expirations) - now + 50));
    return () => clearTimeout(timeout);
  }, [rescates, rescateExpiryClock, user?.id]);

  const rescatesSorted = useMemo(() => {
    const ahora = Math.max(rescateExpiryClock, Date.now());
    return [...(rescates || [])]
      .map(row => {
        const closed = closedPurchase(row,user?.id) || closedDonation(row,user?.id);
        if (!closed) return row;
        const choice = purchaseArchiveChoices?.userId === user.id ? purchaseArchiveChoices.choices.get(closed.key) : undefined;
        return {...row, purchaseArchiveKey:closed.key, purchaseCanceled:closed.canceled, purchaseArchived:choice ?? (isWithdrawnPurchase(row) || ahora >= closed.closedAt + PURCHASE_ARCHIVE_MS)};
      })
      .filter((r) => {
        if (r.purchaseArchiveKey) return true;
        if (!isRescateVisible(r, user?.id, ahora)) return false;
        const expiresAt = articleHistoryExpiresAt(r?.articulo);
        if (expiresAt !== null && ahora >= expiresAt) return false;
        return true;
      })
      .sort((a, b) => {
        const estadoA = normEstado(a?.articulo?.estado || a?.articulo?.status || "disponible");
        const estadoB = normEstado(b?.articulo?.estado || b?.articulo?.status || "disponible");
        if (estadoA === "entregado" && estadoB !== "entregado") return 1;
        if (estadoB === "entregado" && estadoA !== "entregado") return -1;
        const ta = a?.created_at ? new Date(a.created_at).getTime() : 0;
        const tb = b?.created_at ? new Date(b.created_at).getTime() : 0;
        return tb - ta;
      });
  }, [rescates, user?.id, rescateExpiryClock, purchaseArchiveChoices]);

  const filteredPublications = useMemo(() => filterProfileItems(
    publications.filter(article=>Boolean(archivedPublications?.has(String(getArticuloId(article))))===(offeredFilters.status==='archived')),
    {...offeredFilters, ...(donationView ? {type:'donacion'} : {}), status:offeredFilters.status==='archived' ? 'todos' : offeredFilters.status}, {
    unread: unreadByArticulo, notifications: notifByArticulo, chats: hasChatOwnerByArticulo,
    posts: hasPostulacionesByArticulo, overrides: articuloOverridesById,
    rated: yaCalifique, userId: user?.id, now: publicationNow, publicationAdministration: !donationView,
  }), [publications, archivedPublications, offeredFilters, donationView, unreadByArticulo, notifByArticulo, hasChatOwnerByArticulo,
    hasPostulacionesByArticulo, articuloOverridesById, yaCalifique, user?.id, publicationNow]);

  const filteredRescates = useMemo(() => filterProfileItems(
    rescatesSorted.filter(row=>Boolean(row.purchaseArchived)===(purchaseFilters.status==='archived')),
    {...purchaseFilters, ...(donationView ? {type:'donacion'} : {}), status:purchaseFilters.status==='archived' ? 'todos' : purchaseFilters.status}, {
    rescates: true, unread: unreadByArticulo, chats: hasChatBuyerByArticulo,
    rated: yaCalifique, userId: user?.id, now: publicationNow,
  }), [rescatesSorted, purchaseFilters, donationView, unreadByArticulo, hasChatBuyerByArticulo, yaCalifique, user?.id, publicationNow]);

  async function confirmPurchaseArchive() {
    if (!purchaseArchive || purchaseArchive.userId !== user?.id || purchaseArchiveBusy) return;
    setPurchaseArchiveBusy(true);
    setPurchaseArchiveError('');
    try {
      if (purchaseArchive.publication) {
        const {error} = await supabase.from('profile_publication_archives').upsert({
          owner_id:user.id,article_id:purchaseArchive.key,archived:purchaseArchive.archived,
        });
        if (error) throw error;
        setPublicationArchiveChoices(previous=>{
          if (previous?.userId!==user.id) return previous;
          return {userId:user.id,choices:new Map(previous.choices).set(purchaseArchive.key,purchaseArchive.archived)};
        });
      } else {
        const {error} = await supabase.from('profile_purchase_archive_preferences').upsert({
          buyer_id:user.id, operation_key:purchaseArchive.key, archived:purchaseArchive.archived,
        });
        if (error) throw error;
        setPurchaseArchiveChoices(previous=>previous?.userId===user.id ? {
          userId:user.id, choices:new Map(previous.choices).set(purchaseArchive.key,purchaseArchive.archived),
        } : previous);
      }
      setPurchaseArchive(null);
    } catch {
      setPurchaseArchiveError('No pudimos actualizar el archivo. Intenta de nuevo.');
    } finally {
      setPurchaseArchiveBusy(false);
    }
  }

  const publicationPageKey = JSON.stringify([user?.id, publicationFilters, [...yaCalifique]]);
  const rescatePageKey = JSON.stringify([user?.id, rescateFilters, [...yaCalifique]]);
  const donationPageKey = JSON.stringify([section, donationFilters[section], [...yaCalifique]]);
  const currentDonationPage = donationPage.key === donationPageKey ? donationPage.page : 1;
  const publicationListing = paginateProfileItems(filteredPublications,
    donationView ? currentDonationPage : publicationPage.key === publicationPageKey ? publicationPage.page : 1);
  const rescateListing = paginateProfileItems(filteredRescates,
    donationView ? currentDonationPage : rescatePage.key === rescatePageKey ? rescatePage.page : 1);

  const focusedNotificationRef = useRef(null);
  useEffect(() => {
    if (!notificationTarget?.articleId || focusedNotificationRef.current === notificationTarget
      || loading || (activeTab === 'publicaciones' && profileProductsLoading)
      || activeTab !== notificationTarget.tab || !['publicaciones', 'rescates'].includes(activeTab)) return;
    const items = activeTab === 'rescates' ? filteredRescates : filteredPublications;
    const index = items.findIndex(item => String(item.articulo_id || getArticuloId(item)) === String(notificationTarget.articleId));
    if (index < 0) return;
    const page = paginateProfileItems(items.slice(0, index + 1), Number.MAX_SAFE_INTEGER).page;
    const currentPage = activeTab === 'rescates' ? rescateListing.page : publicationListing.page;
    if (currentPage !== page) {
      if (activeTab === 'rescates') setRescatePage({ key: rescatePageKey, page });
      else setPublicationPage({ key: publicationPageKey, page });
      return;
    }
    const frame = requestAnimationFrame(() => {
      const row = document.querySelector(`[data-profile-article-id="${CSS.escape(String(notificationTarget.articleId))}"]`);
      if (!row) return;
      row.scrollIntoView({ block: 'center' });
      row.focus({ preventScroll: true });
      focusedNotificationRef.current = notificationTarget;
    });
    return () => cancelAnimationFrame(frame);
  }, [notificationTarget, activeTab, loading, profileProductsLoading, filteredRescates, filteredPublications, rescateListing.page,
    publicationListing.page, rescatePageKey, publicationPageKey]);

  // ✅ maps publicaciones + unread — solo en pestaña publicaciones
  useEffect(() => {
    if (!user?.id) return;
    if (activeTab !== "publicaciones") return;

    const ids = (publicationsRef.current || []).map(getArticuloId).filter(Boolean);
    if (!ids.length) {
      setHasPostulacionesByArticulo(new Map());
      setHasChatOwnerByArticulo(new Map());
      setUnreadByArticulo(new Map());
      return;
    }

    let alive = true;

    (async () => {
      try {
        const countersAvailable = publications.every(article => Number.isInteger(article.interested_count));
        const { data: postRows, error: postErr } = countersAvailable
          ? { data: publications.filter(article => article.interested_count > 0).map(article => ({ articulo_id: article.id })) }
          : await readCacheRef.current.get(`posts:${user.id}:${[...ids].sort().join(",")}`, () => supabase
            .from("postulaciones").select("articulo_id").in("articulo_id", ids));
        if (postErr) console.log("Warn postulaciones map:", postErr);

        const contextAvailable = publications.every(article => Object.hasOwn(article, "transaction_chat"));
        const knownChats = contextAvailable ? publications.map(article => article.transaction_chat).filter(Boolean) : null;
        const { data: chats, error: chatErr } = knownChats
          ? { data: knownChats } : await readCacheRef.current.get(`chats:${user.id}:${[...ids].sort().join(",")}`, () => selectChatsForArticuloIds(ids));
        if (chatErr) console.log("Warn chats(owner) map:", chatErr);

        if (!alive) return;

        const postMap = new Map();
        (postRows || []).forEach((r) => {
          if (r?.articulo_id) postMap.set(String(r.articulo_id), true);
        });

        const chatMap = new Map();
        (chats || []).forEach((r) => {
          if (r?.articulo_id) chatMap.set(String(r.articulo_id), true);
        });

        setHasPostulacionesByArticulo(postMap);
        setHasChatOwnerByArticulo(chatMap);

        await loadUnreadForArticuloIds(ids, knownChats);
      } catch (e) {
        console.log("Warn maps publicaciones:", e);
        if (!alive) return;
        setHasPostulacionesByArticulo(new Map());
        setHasChatOwnerByArticulo(new Map());
      }
    })();

    return () => {
      alive = false;
    };
  // IDs determine this read; live state and counters arrive through the shared user topic.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, user?.id, loadUnreadForArticuloIds, publications.map(getArticuloId).join("|")]);

  // ✅ OPT: maps rescates + unread (buyer) — solo corre en pestaña rescates o buzon
  useEffect(() => {
    if (!user?.id) return;
    if (activeTab !== "rescates" && activeTab !== "buzon") return;

    const ids = (rescates || [])
      .map((r) => r?.articulo_id || r?.articuloId || getArticuloId(r?.articulo))
      .filter(Boolean);

    if (!ids.length) {
      setHasChatBuyerByArticulo(new Map());
      return;
    }

    let alive = true;

    (async () => {
      try {
        const { data: chatRows, error: chatErr } = await readCacheRef.current.get(`buyer-chats:${user.id}:${[...ids].sort().join(",")}`, () => supabase
          .from("chats").select("articulo_id").in("articulo_id", ids).eq("buyer_id", user.id));

        if (chatErr) console.log("Warn chats(buyer) map:", chatErr);

        if (!alive) return;

        const chatMap = new Map();
        (chatRows || []).forEach((r) => {
          if (r?.articulo_id) chatMap.set(String(r.articulo_id), true);
        });

        setHasChatBuyerByArticulo(chatMap);

        await loadUnreadForArticuloIds(ids);
      } catch (e) {
        console.log("Warn maps rescates:", e);
        if (!alive) return;
        setHasChatBuyerByArticulo(new Map());
      }
    })();

    return () => {
      alive = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, user?.id, loadUnreadForArticuloIds, rescates.map(row => row.articulo_id).join("|")]);

  // The parent owns the connection; profile panels consume the same events.
  // Live article patches do not trigger reads of applicants, chat history or bodies.
  useEffect(() => listenMarketSignals(signal => {
    if (signal.uid !== user?.id) return;
    if (signal.kind === 'balance') setCuposSaldo(Number(signal.saldo));
    if (signal.kind === 'activity' && signal.notice?.type === 'credits_received'
      && signal.notice.id?.startsWith('referral-')) {
      setReferralCreditRevision(value => value + 1);
    }
    if (['message', 'application'].includes(signal.kind)) readCacheRef.current.clear();
    if (signal.kind === 'article' && signal.article?.id) {
      const article = signal.article;
      liveArticlesRef.current.set(String(article.id), article);
      readCacheRef.current.clear();
      if (signal.action === 'DELETE') {
        setDeletedIds(previous => new Set([...previous, String(article.id)]));
        setRescates(previous => previous.filter(row => String(row.articulo_id) !== String(article.id)));
      } else {
        setProfileProducts(previous => previous.some(row => row.id === article.id)
          ? previous.map(row => row.id === article.id ? { ...row, ...article } : row)
          : article.owner_id === user.id ? [...previous, article] : previous);
        setArticuloOverridesById(previous => new Map(previous).set(String(article.id), article));
        setRescates(previous => previous.map(row => row.articulo_id === article.id ? { ...row, articulo: { ...row.articulo, ...article } } : row));
      }
    }
    if (signal.kind === 'application') {
      setHasPostulacionesByArticulo(previous => new Map(previous).set(String(signal.articulo_id), signal.interested_count > 0));
    }
    if (signal.kind === 'chat' && signal.chat?.id) {
      const chat = signal.chat;
      const update = article => article.id === chat.articulo_id ? { ...article, transaction_chat: signal.action === 'DELETE' ? null : chat } : article;
      setProfileProducts(previous => previous.map(update));
      setRescates(previous => previous.map(row => row.articulo_id === chat.articulo_id
        && (String(chat.buyer_id) === String(user.id) || row._chatId === chat.id) ? { ...row,
        _chatId: chat.id, _chatStatus: signal.action === 'DELETE' ? 'closed' : chat.status, _chatApprovedAt: chat.approved_at, _purchaseRequest: chat.purchase_request || row._purchaseRequest,
        _canceledAt: chat.canceled_at, _canceledBy: chat.canceled_by, articulo: update(row.articulo) } : row));
      setHasChatOwnerByArticulo(previous => new Map(previous).set(String(chat.articulo_id), signal.action !== 'DELETE'));
      setHasChatBuyerByArticulo(previous => new Map(previous).set(String(chat.articulo_id), signal.action !== 'DELETE'));
      readCacheRef.current.clear();
    }
    if (signal.kind === 'activity' && signal.notice?.type === 'donation_rejected') {
      setRescates(previous => previous.map(row => row.articulo_id === signal.notice.articulo_id
        ? { ...row, _source: 'rechazadas', _rejectedAt: signal.notice.created_at } : row));
      readCacheRef.current.clear();
    }
    if (signal.kind === 'reconnect') { readCacheRef.current.clear(); setSignalRevision(value => value + 1); }
  }), [user?.id]);

  useEffect(() => {
    setUnreadByArticulo(previous => {
      const next = new Map(previous);
      for (const id of next.keys()) next.set(id, (notifByArticulo[id]?.unreadChats || 0) > 0);
      for (const [id, value] of Object.entries(notifByArticulo)) next.set(id, (value.unreadChats || 0) > 0);
      return next;
    });
  }, [notifByArticulo]);

  // ── Cargar mensajes del sistema ──────────────────────────────────────────
  const sysMsgsPendingRef = useRef(false);
  const sysMsgsCargadosRef = useRef(false);
  const receiptRevisionRef = useRef(0);
  const inboxRevisionRef=useRef(inboxRevision);inboxRevisionRef.current=inboxRevision;
  const loadedInboxRevisionRef=useRef(-1);
  const loadSysMsgs = useCallback(async () => {
    if (!user?.id || sysMsgsPendingRef.current) return;
    sysMsgsPendingRef.current = true;
    const revision = receiptRevisionRef.current;
    const snapshotStartedAt = Date.now();
    const signalRevision=inboxRevisionRef.current;
    setSysMsgsLoading(true);
    try {
      let { data, error } = await supabase.rpc('notification_inbox');
      if (error?.code === 'PGRST202' || error?.code === '42883') ({ data, error } = await supabase.rpc('get_my_inbox'));
      if (error) throw error;
      if (revision !== receiptRevisionRef.current) return;
      sysMsgsCargadosRef.current = true;
      loadedInboxRevisionRef.current=signalRevision;
      setSysMsgs(Array.isArray(data) ? data : []);
      onInboxNotifications?.(user.id, Array.isArray(data) ? data : [], snapshotStartedAt);
    } catch (e) {
      console.warn("loadSysMsgs warn:", e?.message || e);
      setSysMsgs([]);
    } finally {
      sysMsgsPendingRef.current = false;
      setSysMsgsLoading(false);
    }
  }, [user?.id, onInboxNotifications]);

  const markReceipt = useCallback(async (receiptId, action, kind = 'system') => {
    receiptRevisionRef.current++;
    try {
      let { error } = await supabase.rpc(kind === 'staff' ? 'staff_message_receipt_action' : 'notification_receipt_action', kind === 'staff' ? {
        p_message: receiptId, p_action: action,
      } : {
        p_receipt_id: receiptId,
        p_action: action,
      });
      if (kind !== 'staff' && (error?.code === 'PGRST202' || error?.code === '42883')) ({ error } = await supabase.rpc('mark_receipt', {
        p_receipt_id: receiptId, p_action: action,
      }));
      if (error) throw error;
      receiptRevisionRef.current++;
      onInboxReceiptChange?.(user?.id, receiptId, action, kind);
      if (action === "delete") {
        setSysMsgs((prev) => prev.filter((m) => m.receipt_id !== receiptId));
      } else if (action === "read") {
        setSysMsgs((prev) => prev.map((m) => m.receipt_id === receiptId ? { ...m, read_at: new Date().toISOString() } : m));
      } else if (action === "unread") {
        setSysMsgs((prev) => prev.map((m) => m.receipt_id === receiptId ? { ...m, read_at: null } : m));
      }
    } catch (e) {
      console.warn("markReceipt warn:", e?.message || e);
    }
  }, [user?.id, onInboxReceiptChange]);

  // ✅ sysMsgs: solo se carga cuando el usuario abre "buzon" (lazy)
  const openedSystemNotificationRef = useRef(null);
  useEffect(() => {
    if (activeTab !== 'buzon' || !systemInboxActive || notificationTarget?.receiptKind==='support' || !(notificationTarget?.receiptId || notificationTarget?.receiptMessageId)
      || openedSystemNotificationRef.current === notificationTarget) return;
    const message = sysMsgs.find(item => notificationTarget.receiptMessageId
      ? item.receipt_kind === 'system' && String(item.id) === String(notificationTarget.receiptMessageId)
      : String(item.receipt_id) === String(notificationTarget.receiptId));
    if (!message) return;
    openedSystemNotificationRef.current = notificationTarget;
    setSysMsgModal({ ...message, read_at: message.read_at || new Date().toISOString() });
    if (!message.read_at) markReceipt(message.receipt_id, 'read', message.receipt_kind);
  }, [notificationTarget, activeTab, systemInboxActive, sysMsgs, markReceipt]);

  useEffect(() => {
    if (!user?.id) return;
    if (activeTab !== "buzon" || !systemInboxActive) return;
    if (sysMsgsCargadosRef.current && loadedInboxRevisionRef.current===inboxRevisionRef.current) return;
    loadSysMsgs();
  }, [user?.id, activeTab, systemInboxActive, loadSysMsgs]);

  useEffect(()=>{
    if(activeTab==='buzon'&&systemInboxActive&&notificationTarget?.receiptKind!=='support'&&notificationTarget?.receiptId&&openedSystemNotificationRef.current!==notificationTarget&&sysMsgsCargadosRef.current
      &&!sysMsgs.some(message=>String(message.receipt_id)===String(notificationTarget.receiptId)))loadSysMsgs();
    // A notification click may request a new body even when this tab was already loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[notificationTarget,activeTab,systemInboxActive,loadSysMsgs]);

  // ✅ Sin polling — refs para leer estado sin dependencias reactivas
  const publicationsRef = useRef([]);
  const rescatesRef = useRef([]);
  useEffect(() => { publicationsRef.current = publications || []; }, [publications]);
  useEffect(() => { rescatesRef.current = rescates || []; }, [rescates]);

  // ✅ Refresca unread y sysMsgs al volver a la pestaña (solo si >5 min)
  const lastProfileRefreshRef = useRef(0);
  useEffect(() => {
    if (!user?.id) return;
    const handleVisibility = async () => {
      if (document.visibilityState !== "visible") return;
      const elapsed = Date.now() - lastProfileRefreshRef.current;
      if (elapsed < 5 * 60 * 1000) return;
      lastProfileRefreshRef.current = Date.now();
      try {
        const pubIds = publicationsRef.current.map((p) => String(getArticuloId(p) || "")).filter(Boolean);
        const rescIds = rescatesRef.current.map((r) => String(r?.articulo_id || getArticuloId(r?.articulo) || "")).filter(Boolean);
        const allIds = [...new Set([...pubIds, ...rescIds])];
        if (allIds.length) await loadUnreadRef.current?.(allIds);
        if (activeTab === "buzon" && systemInboxActive && sysMsgsCargadosRef.current) await loadSysMsgs();
      } catch {
        // The next visibility event can retry the inbox refresh.
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [user?.id, activeTab, systemInboxActive, loadSysMsgs]);





  const {publicaciones:pubNotifCount=0,rescates:rescNotifCount=0}=notificationBadges;
  const inboxUnreadCount=inboxCategoryCounts.system+inboxCategoryCounts.conversations+inboxCategoryCounts.users;

  const abrirGestion = (art) => {
    if (isUserBlocked) return alert(blockedUserMsg());
    const titulo = art?.titulo || art?.title || "Artículo";
    if (isArticuloEnRevision(art)) return alert(revisionBlockMsg(titulo));

    if (typeof onOpenGestion === "function") return onOpenGestion(art);
    setManagingProduct(art);
  };

  const abrirEditar = (art, inventoryOnly = false) => {
    if (isUserBlocked) return alert(blockedUserMsg());
    const titulo = art?.titulo || art?.title || "Artículo";
    if (isArticuloEnRevision(art)) return alert(revisionBlockMsg(titulo));

    const id = String(getArticuloId(art));
    const requests = hasPostulacionesByArticulo.has(id) ? hasPostulacionesByArticulo.get(id) : undefined;
    if (!inventoryOnly && articleEditingLocked(art, requests)) return alert(ARTICLE_EDIT_LOCK_MESSAGE);
    if (typeof onOpenEdit === "function") return onOpenEdit(art, { inventoryOnly });
    alert("Falta pasar onOpenEdit a <UserProfile /> para abrir el modal de edición.");
  };

  const abrirSolicitudesDeArticulo = useCallback(async (art0) => {
    if (isUserBlocked) return alert(blockedUserMsg());

    const art = preferLatestArticle(art0, articuloOverridesById.get(String(getArticuloId(art0))));
    if (String(art?.owner_id || art?.usuario_id) !== String(user?.id)) return alert("Solo puedes consultar las postulaciones de tus donaciones.");
    const titulo = art?.titulo || art?.title || "Artículo";
    if (isArticuloEnRevision(art)) return alert(revisionBlockMsg(titulo));
    if (normEstado(art?.estado || art?.status) === 'entregado' || isPublicationUnavailable(art)) return alert('Esta publicación ya finalizó o venció.');

    const articuloId = getArticuloId(art);
    if (!articuloId) return alert("Este artículo no tiene ID válido.");

    try {
      setArticuloSeleccionado(art);
      setCargandoSolicitudes(true);

      const snapshotStartedAt = new Date().toISOString();
      const { data, error } = await obtenerPostulaciones(articuloId);

      if (!error) {
        setSolicitudesDelArticulo(Array.isArray(data) ? data : []);
        setModalSolicitudesAbierto(true);
        onArticuloSeen?.(articuloId, snapshotStartedAt);
      } else {
        console.log("Error al cargar solicitudes:", error);
        alert("No se pudieron cargar las solicitudes. Revisa la consola.");
      }
    } catch (err) {
      console.error(err);
      alert("No se pudieron cargar las solicitudes. Revisa la consola.");
    } finally {
      setCargandoSolicitudes(false);
    }
  }, [isUserBlocked, articuloOverridesById, user?.id, onArticuloSeen]);

  const openedApplicationsNotification = useRef(null);
  useEffect(() => {
    if (notificationTarget?.action !== 'applications' || !notificationTarget.article
      || openedApplicationsNotification.current === notificationTarget) return;
    openedApplicationsNotification.current = notificationTarget;
    void abrirSolicitudesDeArticulo(notificationTarget.article).finally(() => onNotificationHandled?.(notificationTarget));
  }, [notificationTarget, abrirSolicitudesDeArticulo, onNotificationHandled]);

  const verMensajes = async (art0) => {
    if (isUserBlocked) return alert(blockedUserMsg());

    const art = getArtEffective(art0);
    const titulo = art?.titulo || art?.title || "Artículo";
    if (isArticuloEnRevision(art)) return alert(revisionBlockMsg(titulo));

    const articuloId = getArticuloId(art);
    if (!articuloId) return alert("Este artículo no tiene ID válido.");

    if (typeof onOpenChat !== "function") {
      alert("Falta pasar onOpenChat desde App.jsx a <UserProfile />.");
      return;
    }

    const isVenta = isVentaArticulo(art);

    if (isVenta) {
      const buyerId = art?.buyer_id || art?.buyerId || null;
      await markChatAsRead({ articuloId, buyerId: buyerId || null, knownChat: art.transaction_chat });
      await onOpenChat({ article: art, buyerId: buyerId || null });
      return;
    }

    const ganadorId = art?.ganador_id || art?.winner_id || art?.winnerUid || art?.recipient_id || null;

    if (!ganadorId) {
      alert("Este artículo aún no tiene un usuario seleccionado (ganador).");
      return;
    }

    await markChatAsRead({ articuloId, buyerId: ganadorId });
    onOpenChat({ article: art, buyerId: ganadorId });
  };

  const verMensajesRescate = async (rescate) => {
    if (isUserBlocked) return alert(blockedUserMsg());

    const art = rescate?.articulo || {};
    const titulo = art?.titulo || art?.title || "Artículo";
    if (isArticuloEnRevision(art)) return alert(revisionBlockMsg(titulo));

    const articuloId = rescate?.articulo_id || rescate?.articuloId || getArticuloId(art) || null;
    if (!articuloId) return alert("Este artículo no tiene ID válido.");

    if (typeof onOpenChat !== "function") {
      alert("Falta pasar onOpenChat desde App.jsx a <UserProfile />.");
      return;
    }

    const hasChatActivo = hasChatBuyerByArticulo.get(String(articuloId)) === true;
    if (!canOpenRescateChat(rescate, user.id, hasChatActivo)) return;

    try {
      setCargandoChatRescate(articuloId);
      onArticuloSeen?.(articuloId);
      await markChatAsRead({ articuloId, buyerId: user.id, knownChat: art.transaction_chat });
      await onOpenChat({ article: art, buyerId: user.id, chatId: rescate._chatId || art.transaction_chat?.id,
        fromInbox: true, integrated: false });
    } finally {
      setCargandoChatRescate(null);
    }
  };

  const refreshSolicitudesArticuloSeleccionado = async () => {
    const art = articuloSeleccionado;
    const articuloId = getArticuloId(art);
    if (!articuloId) return;

    try {
      setCargandoSolicitudes(true);
      const { data, error } = await obtenerPostulaciones(articuloId);
      if (!error) setSolicitudesDelArticulo(Array.isArray(data) ? data : []);
    } catch (e) {
      console.log("No se pudieron refrescar solicitudes:", e);
    } finally {
      setCargandoSolicitudes(false);
    }
  };

  const eliminarRescate = async (rescate) => {
    if (!user?.id) return;
    if (isUserBlocked) return alert(blockedUserMsg());

    const art = rescate?.articulo || {};
    const titulo = art?.titulo || art?.title || "Artículo";
    if (isArticuloEnRevision(art)) return alert(revisionBlockMsg(titulo));

    const articuloId = rescate?.articulo_id || rescate?.articuloId || getArticuloId(art) || null;

    if (!articuloId) {
      alert("No se encontró articulo_id para eliminar.");
      return;
    }

    const isPurchase = isVentaArticulo(art) && String(art.buyer_id || "") === String(user.id);
    if (isVentaArticulo(art) && (rescate?._purchaseRequest?.outcome === 'accepted' || rescate?._chatStatus === 'open')) {
      return alert('El vendedor ya aceptó la compra. No puedes retirar la solicitud.');
    }
    const isActivePurchase = isPurchase && normEstado(art.estado || art.status) === "reservado";
    if (isPurchase && isRescateSaleLocked(rescate)) {
      return alert("Para cancelar esta compra, abre el botón «Reserva» y confirma la cancelación.");
    }
    if (isPurchase && normEstado(art.estado || art.status) === "entregado") {
      return alert("La compra entregada se conserva en tu historial.");
    }
    const ok = confirm(isActivePurchase
      ? `¿Cancelar la compra de "${titulo}"? El articulo volvera a estar disponible.`
      : `¿Quitar de “Mis Compras”? \n\n"${titulo}"\n\nEsto eliminará tu solicitud y el chat/mensajes.`);
    if (!ok) return;

    const disableKey = rescate?.id || articuloId;
    const key = `del:${disableKey}`;

    try {
      setCancelandoId(key);

      if (isActivePurchase) {
        const state = await saleSafetyStatus(supabase, articuloId);
        const { article, notice } = await saleSafetyAction(supabase, state, 'cancel', 'El comprador retiró su solicitud de reserva.');
        if (notice) alert(notice);
        onArticuloReservado?.(article);
        setRescatesReload(value => value + 1);
        return;
      }

      if (isVentaArticulo(art) && rescate._purchaseRequest?.outcome === 'pending' && rescate._chatId) {
        const {data,error} = await supabase.rpc('resolve_purchase_request', {
          p_chat:rescate._chatId, p_action:'cancel', p_request:rescate._purchaseRequest.id,
        });
        if (error) throw error;
        if (!data?.closed && !data?.expired) throw new Error('No se pudo retirar la solicitud.');
        if (data.closed) setRescates(previous=>previous.filter(row=>row._chatId!==rescate._chatId));
        setRescatesReload(value=>value+1);
        return;
      }
      const result = await eliminarSolicitudCompradorYChat({
        articuloId,
        compradorId: user.id,
      });

      if (!result?.success) {
        console.log("eliminarSolicitudCompradorYChat error:", result?.error);
        alert("No se pudo eliminar tu solicitud (RLS/permisos). Revisa la consola.");
        return;
      }

      setRescates((prev) =>
        prev.filter((r) => {
          const aid = r?.articulo_id || r?.articuloId || getArticuloId(r?.articulo) || null;
          return String(aid) !== String(articuloId);
        })
      );

      setHasChatBuyerByArticulo((prev) => {
        const next = new Map(prev);
        next.delete(String(articuloId));
        return next;
      });

      setUnreadByArticulo((prev) => {
        const next = new Map(prev);
        next.delete(String(articuloId));
        return next;
      });

      try {
        const selectedId = getArticuloId(articuloSeleccionado);
        if (selectedId && String(selectedId) === String(articuloId)) {
          await refreshSolicitudesArticuloSeleccionado();
        }
      } catch {
        // The removal succeeded even if the request list could not refresh.
      }
    } catch (e) {
      console.error(e);
      alert(e?.message || "No se pudo eliminar de Mis Compras.");
    } finally {
      setCancelandoId(null);
    }
  };

  const republicar = async (art) => {
    if (republicationLock.current || isUserBlocked) return;
    const id = getArticuloId(art);
    if (!window.confirm('¿Republicar este aviso por 30 días? Volverá a ocupar un cupo y no se renovará el destacado. No se cobrarán créditos automáticamente.')) return;
    republicationLock.current = true;
    setRepublishingId(id);
    try {
      const updated = await republishArticle(supabase, id);
      setArticuloOverridesById(previous => new Map(previous).set(String(id), updated));
      onArticuloReservado?.(updated);
      setRescatesReload(value => value + 1);
    } catch (error) { alert(error.message); }
    finally { republicationLock.current = false; setRepublishingId(null); }
  };

  const togglePausado = async (art0) => {
    const art = getArtEffective(art0);
    const id = getArticuloId(art);
    if (!id) return;
    const current = articuloOverridesById.get(String(id)) || art;
    const estado = String(current?.estado || current?.status || "disponible").toLowerCase();
    if (!["disponible", "pausado"].includes(estado)) return;
    const next = estado !== "pausado";
    const nextEstado = next ? "pausado" : "disponible";
    try {
      const updated = await togglePublicationPause(supabase, { ...current, id }, user.id);
      if (!updated) return;
      setArticuloOverridesById((prev) => {
        const m = new Map(prev);
        const base = m.get(String(id)) || art;
        m.set(String(id), { ...base, estado: nextEstado, status: nextEstado, pausado: next });
        return m;
      });
      onArticuloReservado?.({ ...art, estado: nextEstado, status: nextEstado, pausado: next });
    } catch (e) {
      console.error("togglePausado error:", e);
      alert(e?.code===SELLER_REGISTRATION_REQUIRED?SELLER_REGISTRATION_MESSAGE:"No se pudo " + (next ? "pausar" : "reactivar") + " la publicación.");
    }
  };

  const onRatingSubmitted = () => {
    setYaCalifique(prev => new Set([...prev, String(calificarModal.articuloId)]));
    setReputationRevision(previous => previous + 1);
  };

  const eliminarPublicacion = async (art0) => {
    if (isUserBlocked) return alert(blockedUserMsg());

    const art = getArtEffective(art0);
    const articuloId = getArticuloId(art);
    if (!articuloId) return alert("Este artículo no tiene ID válido.");

    if (typeof onDelete !== "function") {
      alert("Falta pasar onDelete desde App.jsx a <UserProfile />.");
      return;
    }

    try {
      setEliminandoArticuloId(String(articuloId));

      const deleted = await onDelete(art);
      if (!deleted) return;
      setDeletedIds((prev) => {
        const next = new Set(prev);
        next.add(String(articuloId));
        return next;
      });

      setRescatesReload(value => value + 1);
    } catch (e) {
      console.log("Eliminar publicación falló:", e);

      setDeletedIds((prev) => {
        const next = new Set(prev);
        next.delete(String(articuloId));
        return next;
      });

      alert("No se pudo eliminar. Revisa la consola.");
    } finally {
      setEliminandoArticuloId(null);
    }
  };

  const fallbackAvatar = useMemo(() => {
    const initial = (profile?.nombre?.[0] || "U").toUpperCase();
    return (
      "data:image/svg+xml;utf8," +
      encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'>
          <rect width='100%' height='100%' fill='#f3f4f6'/>
          <text x='50%' y='54%' font-size='72' text-anchor='middle' fill='#111827' font-family='Arial' font-weight='700'>
            ${initial}
          </text>
        </svg>`
      )
    );
  }, [profile?.nombre]);

  const signedAvatar = useProfilePhoto(user?.id ? profile?.foto_url : '');
  const avatarSrc = avatarBroken ? fallbackAvatar : signedAvatar || fallbackAvatar;

  if (!user) return null;

  if (loading) {
    return <div className="p-10 text-center font-black uppercase">Cargando perfil...</div>;
  }

  const openProfileRating = (reviewedId, articuloId, article) => {
    if (!reviewedId || isUserBlocked) return;
    setCalificarModal({ articuloId, article });
  };
  const isActivePublication = article => normEstado(article?.estado || article?.status || "disponible") === "disponible"
    && !isPublicationUnavailable(article, publicationNow) && !isProfileInventoryExhausted(article)
    && !accountMarketPaused(user, publicationNow) && !archivedPublications?.has(String(getArticuloId(article)));
  const activePublications = publications.map(getArtEffective).filter(article => (!donationView || !isVentaArticulo(article)) && isActivePublication(article));
  const featuredPublications = activePublications.filter(article => article.is_featured).length;
  const openPurchases = rescatesSorted.filter(row => isVentaArticulo(row.articulo)
    && !row.purchaseArchived && !row.purchaseArchiveKey && !row.purchaseCanceled
    && !saleCancellation(row) && row._chatStatus !== 'closed'
    && normEstado(row.articulo?.estado || row.articulo?.status) !== 'entregado');
  const activePurchaseCount = openPurchases.filter(row =>
    row._purchaseRequest?.outcome === 'accepted' || row._chatStatus === 'open').length;
  const pendingPurchaseSummaryCount = openPurchases.filter(row =>
    row._purchaseRequest?.outcome === 'pending' || row._chatStatus === 'pending').length;
  const pendingProfileRatings = section === 'reputacion' && ratingsLoaded ? [
    ...publications.map(getArtEffective).flatMap(article => {
      const articleId = getArticuloId(article);
      if (!articleId || isVentaArticulo(article) || yaCalifique.has(String(articleId)) || !canRateProfileArticle(article)) return [];
      const reviewedId = article.ganador_id || article.winner_id || article.winnerUid || article.recipient_id;
      return [{ article, articleId, reviewedId, role: 'vendedor' }];
    }),
    ...rescatesSorted.flatMap(row => {
      const article = getArtEffective(row.articulo);
      const articleId = row.articulo_id || getArticuloId(article);
      if (!articleId || yaCalifique.has(String(articleId)) || saleCancellation(row)?.bySeller || donationRejection(row)
        || !canRateProfileArticle(article, { rescates: true, userId: user.id })) return [];
      return [{ article, articleId, reviewedId: article.owner_id, role: 'ganador' }];
    }),
  ] : [];

  const pendingPurchaseCount = salesCount?.uid === user.id ? salesCount.total : 0;
  const navigation = [
    ['Mi actividad', [
      ['publicaciones', 'Mis publicaciones', Package],
      ['ventas', 'Mis ventas', CircleDollarSign, pendingPurchaseCount],
      ['buzon', 'Mensajes', MessageCircle, inboxUnreadCount],
      ['rescates', 'Mis compras', ShoppingBag, rescNotifCount],
      ['favoritos', 'Favoritos', Heart],
      ['donaciones', 'Donaciones', HandHeart, pubNotifCount],
    ]],
    ['Mi cuenta', [
      ['creditos', 'Mis créditos', CircleDollarSign],
      ['reputacion', 'Mi reputación', Star],
      ['datos', 'Datos personales', UserRound],
    ]],
    ['Ayuda', [
      ['soporte', 'Soporte', CircleHelp],
      ['privacidad', 'Privacidad', ShieldCheck],
    ]],
  ];
  const referralView = section === 'referidos';
  const selectedSection = referralView ? 'creditos' : donationView ? 'donaciones' : section;
  const caption = referralView ? 'Invita y gana' : navigation.flatMap(([, links]) => links).find(([id]) => id === selectedSection)?.[1];
  const selectSection = (id, focusHeading = false) => {
    setSection(id);
    if (id === 'ventas') {setSalesTarget(null);refreshSalesCount();}
    if (id === 'datos') setPersonalOpened(true);
    if (moreOpen || focusHeading) requestAnimationFrame(() => sectionHeadingRef.current?.focus());
    setMoreOpen(false);
    if (id === 'buzon') changeInboxTab('users');
    else onExitConversations?.();
    if (id === 'favoritos' && section !== id) onOpenFavorites?.();
  };
  const navButton = ([id, label, Icon, count = 0], text = label) => (
    <button key={id} type="button" className="member-nav-link" aria-current={selectedSection === id ? 'page' : undefined}
      onClick={() => selectSection(id)}>
      {createElement(Icon, { size: 17, "aria-hidden": true })}
      {id === 'creditos' && referralPromo?.userId === user.id && referralPromo.visible ? (
        <span className="member-nav-label">
          {text}
          <span className="member-referral-nav-caption">Invita y gana</span>
        </span>
      ) : <span>{text}</span>}
      {count > 0 && <span className="member-counter" aria-label={`${count} pendientes`}>{count > 99 ? '99+' : count}</span>}
    </button>
  );

  return (
    <div className="user-profile member-center">
      <ProfileIdentityPlacement target={mobileHeaderTarget}>
        <div className="member-mobile-identity">Mi Mercaremate</div>
      </ProfileIdentityPlacement>
      <header className="member-header">
        <h1>Mi Mercaremate</h1>
        <button type="button" onClick={onBack} className="profile-return-home">
          <ArrowLeft size={16} aria-hidden="true" /> Volver al inicio
        </button>
      </header>

      {isUserBlocked ? (
        <div className="mb-6 rounded-3xl border border-red-200 bg-red-50 px-5 py-4">
          <p className="text-sm font-black text-red-700 uppercase flex items-center gap-2">
            <AlertTriangle size={16} />
            Cuenta bloqueada
          </p>
          <p className="mt-1 text-xs font-bold text-red-700">
            Tus acciones están desactivadas (chats, edición, gestión, eliminación).
          </p>
          <p className="mt-2 text-xs text-red-700">Tus créditos están bloqueados y no puedes realizar recargas. Para solicitar la devolución de créditos comprados, <ContactButton className="underline" subject="Revisión de créditos comprados">contacta con administración por correo</ContactButton>.</p>
        </div>
      ) : null}

      <div className="member-layout">
        <aside className="member-sidebar">
          <div className="member-identity">
            <img src={avatarSrc} alt="" width="44" height="44" onError={() => setAvatarBroken(true)} />
            <div className="min-w-0">
              <strong>{profile.nombre || 'Mi cuenta'}</strong>
              {accountBadges && !accountBadges.error
                ? <UserTrustBadges verified={accountBadges.verified} sellerRegistered={accountBadges.sellerRegistered} />
                : <span className="text-xs text-gray-500" role="status">{accountBadges?.error ? 'Verificación no disponible' : 'Consultando verificación…'}</span>}
            </div>
          </div>
          {!isUserBlocked && Number.isFinite(cuposSaldo) && (
            <button type="button" className="member-balance" onClick={() => selectSection('creditos')}>
              <CircleDollarSign size={16} aria-hidden="true" />
              <span>{cuposSaldo} {cuposSaldo === 1 ? 'crédito disponible' : 'créditos disponibles'}</span>
            </button>
          )}
          <nav aria-label="Mi Mercaremate" className="member-desktop-nav">
            {navigation.map(([label, links]) => (
              <div className="member-nav-group" key={label}>
                <p>{label}</p>
                {links.map(link => navButton(link))}
              </div>
            ))}
            <button type="button" className="member-nav-link member-logout" onClick={onLogout}>
              <LogOut size={17} aria-hidden="true" /><span>Cerrar sesión</span>
            </button>
          </nav>
        </aside>

        <div className="member-workspace">
          <nav className="member-mobile-nav" aria-label="Mi Mercaremate" onKeyDown={event => {
            if (event.key !== 'Escape' || !moreOpen) return;
            setMoreOpen(false);
            moreButtonRef.current?.focus();
          }}>
            <div className="member-mobile-primary">
              {navigation[0][1].slice(0, 4).map((link, index) => navButton(link, ['Publicaciones', 'Mis ventas', 'Mensajes', 'Compras'][index]))}
              <button ref={moreButtonRef} type="button" className="member-nav-link"
                data-secondary-active={!['publicaciones', 'ventas', 'buzon', 'rescates'].includes(section)} aria-expanded={moreOpen}
                aria-controls="member-more" onClick={() => setMoreOpen(open => !open)}>
                <Menu size={17} aria-hidden="true" /><span>Más</span>
              </button>
            </div>
            <div id="member-more" hidden={!moreOpen} className="member-more">
              {navigation.map(([label, links], index) => (
                <div className="member-nav-group" key={label}>
                  <p>{label}</p>
                  {(index === 0 ? links.slice(4) : links).map(link => navButton(link))}
                </div>
              ))}
              <button type="button" className="member-nav-link member-logout" onClick={onLogout}>
                <LogOut size={17} aria-hidden="true" /><span>Cerrar sesión</span>
              </button>
            </div>
          </nav>
          <section className="member-panel" data-member-section={section} aria-labelledby="member-section-heading">
            <div className={section === 'publicaciones' ? 'member-publication-heading' : undefined}>
              <h2 id="member-section-heading" ref={sectionHeadingRef} tabIndex={-1} className="member-section-heading">{caption}</h2>
              {section === 'publicaciones' && <details className="member-publication-help">
                <summary aria-label="Ayuda sobre créditos para publicaciones" title="Ayuda sobre créditos"><CircleHelp size={20} aria-hidden="true" /></summary>
                <div className="member-publication-help-content">
                  <h3>¿Cómo conseguir más créditos?</h3>
                  <p>Usa tus créditos para publicar más, renovar o destacar tus artículos.</p>
                  <ul>
                    <li><strong>Invita y gana.</strong> Recibe un crédito por cada persona que se registre con tu enlace y confirme su correo, hasta el límite del programa.</li>
                    <li><strong>Recargas.</strong> Consulta los paquetes y la disponibilidad de recargas en Mis créditos.</li>
                  </ul>
                  <button type="button" className="member-data-button" onClick={() => selectSection('creditos', true)}>Ir a Mis créditos</button>
                </div>
              </details>}
            </div>
            {donationView && <div role="group" aria-label="Donaciones" className="member-donation-nav">
              <button type="button" aria-pressed={section === 'donaciones'} onClick={() => selectSection('donaciones')}>Mis donaciones ofrecidas</button>
              <button type="button" aria-pressed={section === 'postulaciones'} onClick={() => selectSection('postulaciones')}>Mis postulaciones</button>
            </div>}
            {section === 'favoritos' && renderProfileFavorites?.()}
            {section === 'privacidad' && <nav className="member-privacy-cards" aria-label="Privacidad y cuenta">
              <a href="/privacidad"><ShieldCheck size={18} aria-hidden="true" /> <span>Política de privacidad</span></a>
              <a href="/terminos"><ShieldCheck size={18} aria-hidden="true" /> <span>Términos y condiciones</span></a>
              <a href="/datos-personales"><LockKeyhole size={18} aria-hidden="true" />
                <span>Solicitudes de datos personales <small>Presenta una solicitud o consulta su estado y respuesta.</small></span>
              </a>
              <button type="button" onClick={() => selectSection('datos')}><UserRound size={18} aria-hidden="true" />
                <span>Gestión de cuenta <small>Edita tus datos o solicita el cierre.</small></span>
              </button>
            </nav>}
            {section === 'reputacion' && <div className="member-reputation-panel">
              <section className="member-data-block member-reputation-detail" aria-label="Calificaciones recibidas">
                <ReputationDetail key={user.id} userId={user.id} refreshKey={reputationRevision}
                  identity={{ name: profile.nombre || 'Mi cuenta', photo: avatarSrc, onPhotoError: () => setAvatarBroken(true) }} />
                {accountBadges && !accountBadges.error ? <UserTrustBadges
                  verified={accountBadges.verified} sellerRegistered={accountBadges.sellerRegistered} />
                  : <p role="status">{accountBadges?.error ? 'No se pudieron consultar los estados de la cuenta.' : 'Consultando estados de la cuenta…'}</p>}
              </section>
              <ProfileDisclosure title="Calificaciones pendientes" icon={ClipboardCheck}>
                {!ratingsLoaded ? <p className="member-rating-note" role="status">Las calificaciones pendientes aún no están disponibles.</p> : <>
                  {pendingProfileRatings.length > 0 ? <ul className="member-rating-list">
                    {pendingProfileRatings.map(({ article, reviewedId, role, articleId }) => <li key={`${role}:${articleId}`}>
                      <div><strong>{article.title || article.titulo || 'Artículo'}</strong><small>{role === 'vendedor' ? 'Mis publicaciones' : 'Mis compras'}</small></div>
                      <div className="profile-compact-actions">
                        <ProfileRatingAction rated={false} onClick={() => openProfileRating(reviewedId, articleId, article)} disabled={isUserBlocked} />
                      </div>
                    </li>)}
                  </ul> : purchasesLoaded && <p className="member-rating-note">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    Sin calificaciones pendientes.
                  </p>}
                  {!purchasesLoaded && <button type="button" className="profile-row-message" onClick={() => selectSection('rescates')}>Revisar calificaciones en Mis compras</button>}
                </>}
              </ProfileDisclosure>
            </div>}

            <div hidden={section !== 'datos'}>
              <div className="member-personal-blocks">
                <ProfileDisclosure title="Información personal" icon={UserRound}>
                  <form id="profile-personal-form" onSubmit={handleUpdate} className="member-form-fields">
                    <h3 className="member-personal-subheading">Fotografía de perfil</h3>
                    <div className="member-photo-row">
                      <img src={photoPreview || avatarSrc} alt="Foto de perfil" className="member-photo-avatar" width="68" height="68"
                        onError={() => { if (!photoPreview) setAvatarBroken(true); }} />
                      {isEditing && <label className="member-data-button member-photo-upload" aria-disabled={saving || isUserBlocked}>
                        <Camera size={16} aria-hidden="true" /> Cambiar foto
                        <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif"
                          aria-label="Cambiar foto de perfil" disabled={saving || isUserBlocked}
                          onChange={event => {
                            handlePhotoChange(event.target.files?.[0]);
                            event.target.value = '';
                          }} />
                      </label>}
                      {photoDraft && <p role="status">Foto lista para guardar.</p>}
                    </div>
                <div>
                  <label htmlFor="member-person-name">
                    Nombre completo (no editable)
                  </label>
                  <input
                    id="member-person-name"
                    value={profile.nombre ?? ""}
                    onChange={(e) => setProfile((p) => ({ ...p, nombre: e.target.value }))}
                    className="w-full p-3 rounded-2xl bg-gray-100 border-none outline-none opacity-80 cursor-not-allowed"
                    disabled
                  />
                </div>

                <div>
                  <label htmlFor="member-person-email">Correo (no editable)</label>
                  <input
                    id="member-person-email"
                    value={emailReadonly || "—"}
                    className="w-full p-3 rounded-2xl bg-gray-100 border-none outline-none opacity-80 cursor-not-allowed"
                    disabled
                  />
                </div>

                <div>
                  <label htmlFor="profile-phone" className="text-[10px] font-black uppercase text-gray-400 ml-2">Teléfono</label>
                  <input
                    id="profile-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    minLength={10}
                    pattern="[0-9]{10}"
                    required
                    title="El teléfono debe tener exactamente 10 dígitos."
                    aria-describedby="profile-privacy-note"
                    value={profile.movil ?? ""}
                    onPaste={(e) => {
                      e.preventDefault();
                      const input = e.currentTarget;
                      const pasted = e.clipboardData.getData('text').replace(/[^0-9]/g, '');
                      const start = input.selectionStart ?? input.value.length;
                      const end = input.selectionEnd ?? start;
                      const movil = (input.value.slice(0, start) + pasted + input.value.slice(end)).slice(0, 10);
                      setProfile((p) => ({ ...p, movil }));
                    }}
                    onChange={(e) => {
                      const movil = e.target.value.replace(/[^0-9]/g, '').slice(0, 10);
                      setProfile((p) => ({ ...p, movil }));
                    }}
                    className={`w-full p-3 rounded-2xl border-none outline-none ${
                      isEditing
                        ? "bg-gray-50 focus:ring-2 focus:ring-forest-green"
                        : "bg-gray-100 opacity-80 cursor-not-allowed"
                    }`}
                    disabled={!isEditing || saving || isUserBlocked}
                  />
                </div>

                <h3 className="member-personal-subheading"><MapPin size={16} aria-hidden="true" /> Ubicación privada</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="member-person-city">Ciudad</label>
                    <StyledSelect
                      id="member-person-city"
                      value={profile.ciudad ?? ""}
                      onChange={(e) => setProfile((p) => ({ ...p, ciudad: e.target.value, localidad: "" }))}
                      className={`w-full p-3 rounded-2xl border-none outline-none ${
                        isEditing
                          ? "bg-gray-50 focus:ring-2 focus:ring-forest-green"
                          : "bg-gray-100 opacity-80 cursor-not-allowed"
                      }`}
                      disabled={!isEditing || saving || isUserBlocked}
                    >
                      <option value="">Seleccionar ciudad...</option>
                      {profile.ciudad && !SAFE_LOCATIONS[profile.ciudad] && <option value={profile.ciudad}>{profile.ciudad} (inactiva)</option>}
                      {Object.keys(SAFE_LOCATIONS).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </StyledSelect>
                  </div>

                  <div>
                    <label htmlFor="member-person-locality">Localidad</label>
                    <select
                      id="member-person-locality"
                      value={profile.localidad ?? ""}
                      onChange={(e) => setProfile((p) => ({ ...p, localidad: e.target.value }))}
                      disabled={!isEditing || !profile.ciudad || saving || isUserBlocked}
                      className={`w-full p-3 rounded-2xl border-none outline-none ${
                        isEditing
                          ? "bg-gray-50 focus:ring-2 focus:ring-forest-green"
                          : "bg-gray-100 opacity-80 cursor-not-allowed"
                      }`}
                    >
                      <option value="">Seleccionar localidad...</option>
                      {profile.localidad && !(SAFE_LOCATIONS[profile.ciudad] || []).includes(profile.localidad) && <option value={profile.localidad}>{profile.localidad}</option>}
                      {(SAFE_LOCATIONS[profile.ciudad] || []).map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="profile-address" className="text-[10px] font-black uppercase text-gray-400 ml-2">Dirección</label>
                  <input
                    id="profile-address"
                    aria-describedby="profile-privacy-note"
                    value={profile.direccion ?? ""}
                    onChange={(e) => setProfile((p) => ({ ...p, direccion: e.target.value }))}
                    className={`w-full p-3 rounded-2xl border-none outline-none ${
                      isEditing
                        ? "bg-gray-50 focus:ring-2 focus:ring-forest-green"
                        : "bg-gray-100 opacity-80 cursor-not-allowed"
                    }`}
                    placeholder="Ej: Calle 10 #23-45"
                    disabled={!isEditing || saving || isUserBlocked}
                  />
                </div>

                <div className="flex items-start gap-2 border-t border-gray-200 pt-3 text-gray-500">
                  <LockKeyhole size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p id="profile-privacy-note" className="text-xs leading-5">
                    Tu teléfono, correo y dirección no se muestran en tu perfil público. {SELLER_REGISTRATION_PREVIEW&&'Los datos de vendedor pueden facilitarse ante un reclamo de quien compró o una solicitud de la autoridad competente. '}
                    {' '}El contacto entre compradores y vendedores se realiza únicamente por el chat de Mercaremate, incluso después de confirmar una venta o donación.
                  </p>
                </div>

                {!isEditing ? (
                  <button
                    type="button"
                    onClick={handleToggleEdit}
                    disabled={saving || isUserBlocked}
                    className="member-data-button member-edit-toggle"
                    title={isUserBlocked ? "Cuenta bloqueada" : "Editar"}
                  >
                    <Pencil size={16} />
                    Editar perfil
                  </button>
                ) : (
                  <>
                    <div className="member-form-actions">
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        disabled={saving || isUserBlocked}
                        className="member-data-button"
                      >
                        Cancelar
                      </button>

                      <button
                        type="submit"
                        disabled={saving || isUserBlocked}
                        className="member-data-button member-data-primary"
                        title={isUserBlocked ? "Cuenta bloqueada" : "Guardar"}
                      >
                        {saving ? <Loader2 className="animate-spin" size={16} /> : "Guardar"}
                      </button>
                    </div>

                  </>
                )}

                {isEditing ? (
                  <p className="text-[10px] text-gray-400 font-bold text-center uppercase tracking-tight">
                    Por seguridad, el nombre y el correo no se pueden editar.
                  </p>
                ) : null}
                  </form>
                </ProfileDisclosure>
                {personalOpened && <>
                  <AccountVerification key={user.id} userId={user.id} disabled={isUserBlocked} refreshKey={notificationTarget?.receiptId} />
                  <ProfileSellerRegistration key={`seller-${user.id}`} userId={user.id} disabled={isUserBlocked} />
                </>}
                <EmailDigestPreferences key={user.id} userId={user.id} />
                <ProfileDisclosure title="Gestión y cierre de cuenta" icon={LockKeyhole} className="member-account-close">
                  <p>Si ya presentaste una solicitud, consulta su radicado y estado en <a href="/datos-personales">Solicitudes de datos</a>.</p>
                  <button type="button" className="member-data-button" disabled={saving || isUserBlocked}
                    onClick={() => { setDeleteEmailInput(""); setDeleteModalOpen(true); }}>Solicitar cierre y supresión</button>
                </ProfileDisclosure>
              </div>
            </div>

          {section === 'creditos' && (
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <button type="button" className="member-data-button" aria-describedby="member-referral-summary"
                onClick={() => selectSection('referidos', true)}>
                <Gift size={16} aria-hidden="true" /> Invita y gana
              </button>
              <p id="member-referral-summary" className="text-sm text-[var(--text-muted)]">
                Gana hasta <strong>COP 15.000 en créditos de Mercaremate</strong>. Recibes un crédito por cada
                persona que se registre con tu invitación y confirme su correo.
              </p>
            </div>
          )}
          {referralView && (
            <>
              <button type="button" className="member-data-button mb-3" onClick={() => selectSection('creditos', true)}>
                <ArrowLeft size={16} aria-hidden="true" /> Volver a Mis créditos
              </button>
              <ProfileReferrals key={user.id} onBalance={refreshReferralBalance} />
            </>
          )}

          <ProfileCredits key={user.id} active={section === 'creditos'} userId={user.id} balance={cuposSaldo}
            held={donacionLimit?.heldCredits} blocked={isUserBlocked} refreshKey={rescatesReload} onReceipt={onOpenCreditReceipt}
            onConfirmed={balance => {
              setCuposSaldo(balance);
              notifyCreditBalance(user.id, balance);
              setRescatesReload(value => value + 1);
            }} />

            <div className="profile-activity-body py-4 space-y-4">
              {section === 'ventas' && <ProfileSales key={user.id} userId={user.id} target={salesTarget} now={publicationNow}
                readOnly={isUserBlocked || Date.parse(user.ban_until)>publicationNow}
                onOpenChat={onOpenChat} onRefreshCount={refreshSalesCount} />}
              {activeTab === "buzon" && (
                <>
                  {section !== 'soporte' && <div className="profile-inbox-tabs" role="tablist" aria-label="Secciones del buzón">
                    {inboxTabs.map(([tab,label,Icon,count])=>(
                      <button key={tab} type="button" role="tab" id={`${inboxTabId}-${tab}-tab`} aria-controls={`${inboxTabId}-${tab}-panel`} aria-selected={selectedInboxTab===tab} tabIndex={selectedInboxTab===tab?0:-1} data-inbox-tab={tab} onKeyDown={inboxTabKey} onClick={()=>changeInboxTab(tab)}>
                        {createElement(Icon, { size: 16, "aria-hidden": true })}<span>{label}</span>{count>0&&<span className="profile-inbox-count" aria-label={`${count} sin leer`}>{count}</span>}
                      </button>
                    ))}
                  </div>}
                  <div role="tabpanel" id={`${inboxTabId}-users-panel`} aria-labelledby={`${inboxTabId}-users-tab`}
                    hidden={section !== 'buzon' || selectedInboxTab !== 'users'} className="profile-inbox-panel member-message-grid">
                    <UserConversationInbox key={user.id} userId={user.id} isActive={section === 'buzon' && selectedInboxTab === 'users'}
                      onOpenChat={onOpenChat} selectedChatId={selectedChatId} notifications={chatNotifications} purchaseTarget={notificationTarget}
                      onOpenSales={row => {selectSection('ventas',true);setSalesTarget({purchaseChatId:row.chat_id});}}
                      suspended={Date.parse(user.ban_until)>publicationNow} now={publicationNow}/>
                    <div className="member-chat-slot">
                      {section === 'buzon' && selectedInboxTab === 'users' && (integratedChat || (
                        <div className="member-chat-empty"><MessageCircle size={26} aria-hidden="true" /><p>Selecciona una conversación</p></div>
                      ))}
                    </div>
                  </div>
                  <div role="tabpanel" id={`${inboxTabId}-system-panel`}
                    aria-labelledby={`${inboxTabId}-system-tab`} hidden={!systemInboxActive} className="profile-inbox-panel">
                  {notificationTarget?.receiptMessageId && !sysMsgsLoading && sysMsgsCargadosRef.current
                    && !sysMsgs.some(item => item.receipt_kind === 'system' && String(item.id) === String(notificationTarget.receiptMessageId))
                    && <p role="status" className="mb-3 text-sm text-gray-600">El recibo no está entre los avisos disponibles.</p>}
                  {/* ── Mensajes del sistema ──────────────────────────── */}
                  <div className="mb-3 flex items-center justify-between gap-3"><h3 className="text-xs font-bold text-gray-500">Avisos del sistema</h3><button type="button" aria-label="Actualizar buzón" title="Actualizar buzón" disabled={sysMsgsLoading} onClick={loadSysMsgs} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-600 disabled:opacity-40"><RefreshCw size={16} className={sysMsgsLoading?'animate-spin':''} /></button></div>
                  {sysMsgsLoading ? (
                    <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white border border-gray-100 shadow-sm mb-3">
                      <Loader2 size={14} className="animate-spin text-gray-400" />
                      <span className="text-xs text-gray-400 font-medium">Cargando mensajes…</span>
                    </div>
                  ) : sysMsgs.length > 0 ? (
                    <div className="space-y-2 mb-5">
                      {sysMsgs.map((m) => {
                        const isUnread = !m?.read_at;
                        const sevBadge = {
                          critical: { cls: "bg-gray-100 text-gray-700 ring-1 ring-gray-200", label: "URGENTE" },
                          warning:  { cls: "bg-gray-100 text-gray-700 ring-1 ring-gray-200", label: "AVISO"   },
                          info:     { cls: "bg-gray-100 text-gray-600 ring-1 ring-gray-200", label: "INFO"    },
                        }[m?.severity] || { cls: "bg-gray-100 text-gray-600 ring-1 ring-gray-200", label: "INFO" };
                        const dateStr = m?.created_at
                          ? new Date(m.created_at).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })
                          : "";
                        return (
                          <div
                            key={m.receipt_id}
                            className={`profile-inbox-message relative flex items-center gap-3 px-4 py-3 bg-white rounded-2xl shadow-sm border transition hover:shadow-md cursor-pointer ${isUnread ? "border-gray-300" : "border-gray-100 opacity-70"}`}
                            data-unread={isUnread}
                            onClick={() => {
                              setSysMsgModal(m);
                              if (isUnread) markReceipt(m.receipt_id, "read", m.receipt_kind);
                            }}
                          >
                            {/* punto no leído */}
                            {isUnread && (
                              <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                            )}

                            {/* contenido */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded-lg ${sevBadge.cls}`}>
                                  {sevBadge.label}
                                </span>
                                <span className="text-sm font-bold text-gray-800 truncate">
                                  {publicContactText(m?.title || "Mensaje del sistema")}
                                </span>
                              </div>
                              <span className="text-[10px] text-gray-400 font-medium">
                                {dateStr}
                              </span>
                            </div>

                            {/* botones derecha */}
                            <div className="shrink-0 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                title={isUnread ? "Marcar como leído" : "Marcar como no leído"}
                                onClick={() => markReceipt(m.receipt_id, isUnread ? "read" : "unread", m.receipt_kind)}
                                className={`p-2 rounded-xl transition ${isUnread ? "bg-forest-green/10 text-forest-green hover:bg-forest-green hover:text-white" : "bg-gray-100 text-gray-400 hover:bg-gray-200"}`}
                              >
                                <CheckCircle2 size={14} />
                              </button>
                              <button
                                type="button"
                                title="Borrar mensaje"
                                onClick={() => { if (window.confirm("¿Borrar este mensaje? No se puede deshacer.")) markReceipt(m.receipt_id, "delete", m.receipt_kind); }}
                                className="p-2 rounded-xl bg-gray-100 text-gray-700 hover:bg-red-50 hover:text-red-600 transition"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}

                  {/* ── Modal mensaje completo ─────────────────────────────── */}
                  {sysMsgModal && <SystemMessageDialog
                    key={sysMsgModal.receipt_id}
                    message={sysMsgModal}
                    onClose={() => setSysMsgModal(null)}
                    onToggleRead={() => {
                      markReceipt(sysMsgModal.receipt_id, sysMsgModal.read_at ? "unread" : "read", sysMsgModal.receipt_kind);
                      setSysMsgModal(previous => previous ? { ...previous, read_at: previous.read_at ? null : new Date().toISOString() } : null);
                    }}
                    onDelete={() => {
                      if (!window.confirm("¿Borrar este mensaje? No se puede deshacer.")) return;
                      markReceipt(sysMsgModal.receipt_id, "delete", sysMsgModal.receipt_kind);
                      setSysMsgModal(null);
                    }}
                  />}

                  {/* ── Buzón vacío ────────────────────────────────────────── */}
                  {sysMsgs.length === 0 && !sysMsgsLoading && (
                    <div className="text-center py-12">
                      <p className="text-gray-400 font-bold">
                        No tienes avisos del sistema.
                      </p>
                    </div>
                  )}
                  </div>
                  {supportInboxActive && <SupportInbox key={user.id} userId={user.id} isActive
                    targetThreadId={notificationTarget?.receiptKind === 'support' ? notificationTarget.receiptId : null} targetVersion={notificationTarget}
                    onRemoved={threadId=>onInboxReceiptChange?.(user.id,threadId,'delete','support')}
                    onSeen={(threadId,throughAt)=>onInboxReceiptChange?.(user.id,threadId,'read','support',throughAt)} />}
                </>
              )}

              {/* Nota: Las pestañas "publicaciones" y "rescates" se mantienen igual en tu archivo original.
                 Aquí, por tamaño, no vuelvo a pegar esos bloques completos. */}


              {activeTab === "publicaciones" && (
                <>
                  {archivedPublications && <p className="profile-publication-summary">
                    {activePublications.length} {donationView ? (activePublications.length === 1 ? 'donación activa' : 'donaciones activas') : (activePublications.length === 1 ? 'publicación activa' : 'publicaciones activas')}
                    <span aria-hidden="true"> · </span>
                    {featuredPublications} {featuredPublications === 1 ? 'destacada' : 'destacadas'}
                  </p>}
                  <ProfileListFilters archiveFilter donationOnly={donationView} value={offeredFilters} onChange={donationView ? changeDonationFilters : setPublicationFilters}
                    publicationAdministration={!donationView} count={filteredPublications.length} total={publications.length} />
                  {!archivedPublications ? (
                    <p role="status">{publicationArchiveLoadError || 'Consultando tus publicaciones…'}
                      {publicationArchiveLoadError && <button type="button" className="profile-row-message" onClick={()=>setPublicationArchiveRevision(value=>value+1)}>Reintentar</button>}
                    </p>
                  ) : filteredPublications.length === 0 ? (
                    <div className="text-center py-12">
                      <p className="text-gray-400 font-bold">
                        {publications.length ? "No hay publicaciones con esos filtros." : "Aún no has publicado nada. Publica tu primer artículo."}
                      </p>
                    </div>
                  ) : (
                    publicationListing.items.map((art0, idx) => {
                      const art = getArtEffective(art0);
                      const titulo = art?.titulo || art?.title || "Sin título";
                      const estado = normEstado(art?.estado || art?.status || "disponible");
                      const isReview = estado === "en_revision";
                      const isVencido = isPublicationUnavailable(art, publicationNow);
                      const tipo = getTipoPublicacion(art);

                      const currentId = getArticuloId(art);
                      const selectedId = getArticuloId(articuloSeleccionado);
                      const isLoadingThis =
                        cargandoSolicitudes && selectedId && selectedId === currentId;

                      const isEntregado = estado === "entregado";
                      const isPausado = estado === "pausado";
                      const isReservado = estado === "reservado";
                      const reservadoAt = art?.updated_at ? new Date(art.updated_at) : null;
                      const diasDesdeReserva = reservadoAt ? Math.floor((Date.now() - reservadoAt.getTime()) / 86400000) : 0;
                      const diasRestantes = isReservado ? Math.max(0, 7 - diasDesdeReserva) : 0;
                      const bloqueadoPorReserva = isReservado && diasRestantes > 0;
                      const isVenta = isVentaArticulo(art);
                      const articlePrice = Number(art?.price ?? art?.precio);
                      const articleValue = isVenta
                        ? Number.isFinite(articlePrice) && articlePrice > 0 ? formatCOP(articlePrice) : 'Sin precio'
                        : 'Gratis';

                      const hasPosts = currentId
                        ? hasPostulacionesByArticulo.get(String(currentId)) === true
                        : false;
                      const hasChatOwner = currentId
                        ? hasChatOwnerByArticulo.get(String(currentId)) === true
                        : false;

                      const ganadorId =
                        art?.ganador_id ||
                        art?.winner_id ||
                        art?.winnerUid ||
                        art?.recipient_id ||
                        null;
                      const hasWinner = !!ganadorId;

                      const canOpenMsgs =
                        donationView && !isReview &&
                        !isUserBlocked &&
                        hasChatOwner && typeof onOpenChat === "function";

                      const statusUI = badgeUIByStatus(isVencido ? 'vencido'
                        : accountMarketPaused(user, publicationNow) && !isEntregado && !isReservado ? 'sancionado' : estado);
                      const tipoUI = badgeUIByTipo(tipo);

                      const isDeletingThis =
                        currentId && eliminandoArticuloId === String(currentId);

                      const hasUnread = currentId
                        ? unreadByArticulo.get(String(currentId)) === true
                        : false;

                      const notif = currentId ? notifByArticulo?.[String(currentId)] : null;
                      const hasUnreadNotifications = donationView && (hasUnread || Number(notif?.total || 0) > 0);
                      const hasSolicitudes = donationView && !isVenta && (hasPosts || Number(notif?.newSolicitudes || 0) > 0);
                      const pendingRequest = donationView && hasPendingProfileRequest(art, { posts: hasPostulacionesByArticulo, notifications: notifByArticulo, now: publicationNow });
                      const canRate = !!currentId && canRateProfileArticle(art);
                      const ratingDue = canRate && !yaCalifique.has(String(currentId));
                      const pendingRating = donationView && ratingDue;
                      const activityLabel = pendingRequest ? 'Solicitud de donación'
                        : pendingRating ? 'Calificación pendiente' : hasUnreadNotifications ? 'Actividad pendiente' : null;
                      const isFeatured = art?.is_featured ?? false;
                      const editLocked = articleEditingLocked(art, currentId && hasPostulacionesByArticulo.has(String(currentId))
                        ? hasPostulacionesByArticulo.get(String(currentId)) : undefined);
                      const canPause = !isVencido && ["disponible", "pausado"].includes(estado);
                      const inventoryExhausted = isProfileInventoryExhausted(art);
                      const canFeature = !isEntregado && !isVencido && !hasWinner && !inventoryExhausted;
                      const canManage = !isUserBlocked && !isReview;
                      const canEditFields = canManage && !isReservado && !isEntregado && !editLocked;
                      const canEdit = canEditFields;
                      const edit = () => abrirEditar(art);
                      const canHighlight = canManage && canFeature && !isFeatured;
                      const canDelete = !isUserBlocked && !(donationView && isEntregado) && !(isVenta && (isReservado || isEntregado))
                        && !bloqueadoPorReserva && (!isEntregado || !ratingDue);
                      const canRenew = canManage && !isEntregado && (isVencido ||
                        (inventoryExhausted && (art.purchase_cycle_closed || art.inventory_added >= art.inventory_limit)));
                      const canReactivate = canManage && isPausado && canPause;
                      const canViewRequests = donationView && canManage && !isVenta && !isVencido && !isEntregado;
                      const editIsPrimary = isVenta && canEdit && !canRenew && !canReactivate;
                      const badgeStatus = isVencido ? 'vencido' : inventoryExhausted ? 'agotado'
                        : !isEntregado && !isReservado && accountMarketPaused(user, publicationNow) ? 'sancionado' : estado;
                      const unreadMessages = Number(notif?.unreadChats || 0);
                      const messages = canOpenMsgs && <button type="button" className={isEntregado && !pendingRating ? 'profile-row-primary' : 'profile-row-message'}
                        aria-label={isEntregado ? 'Ver historial del chat' : 'Ver mensajes'} title={isEntregado ? 'Ver historial del chat' : 'Ver mensajes'}
                        disabled={isLoadingThis} onClick={() => verMensajes(art)}>
                        {isLoadingThis ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <MessageCircle size={17} aria-hidden="true" />}
                        {isEntregado && !pendingRating && <span>Historial</span>}
                        {(hasUnread || unreadMessages > 0) && <span className="profile-row-unread" aria-label="Mensajes sin leer">{unreadMessages || '•'}</span>}
                      </button>;
                      const manage = () => {
                        if (isVencido && !isVenta) void republicar(art);
                        else abrirGestion(art);
                      };
                      const rate = () => openProfileRating(ganadorId, currentId, art);
                      const rowKey = `publication-${currentId || idx}`;
                      const rowExpanded = expandedProfileRow === rowKey;
                      const actionPanelId = `${profileRowPanelId}-publication-${rowKey}`;
                      const statusLabel = { vencido: 'Vencida', agotado: 'Agotada', pausado: 'Pausada' }[badgeStatus] ?? statusUI.label;

                      return (
                        <article key={currentId || idx} data-profile-article-id={currentId}
                          data-publication-active={isActivePublication(art) ? "true" : undefined}
                          data-profile-expired={isVencido ? 'true' : undefined}
                          data-pending-request={pendingRequest ? 'true' : undefined}
                          data-pending-rating={pendingRating ? 'true' : undefined}
                          data-unread-notification={hasUnreadNotifications ? 'true' : undefined}
                          tabIndex={-1} className="profile-compact-row profile-publication-accordion" data-expanded={rowExpanded}>
                          <ProfileAccordionToggle photo={getThumb(art)} title={titulo} price={articleValue}
                            typeLabel={tipoUI.label} statusLabel={statusLabel} status={badgeStatus}
                            activityLabel={activityLabel} featured={isFeatured}
                            expanded={rowExpanded} panelId={actionPanelId} onToggle={() => toggleProfileRow(rowKey)} />
                          <ProfileRowPhoto src={getThumb(art)} featured={isFeatured} />
                          <div className="profile-compact-content">
                            <h4>{titulo}</h4>
                            <div className="profile-row-summary">
                              <strong className="profile-row-price">{articleValue}</strong>
                              <span className="profile-state-chip" data-state={badgeStatus}>
                                {statusLabel}
                              </span>
                              <span className="profile-type-chip" data-type={tipoUI.label}>{tipoUI.label}</span>
                              {isFeatured && <span className="profile-feature-chip">Destacada</span>}
                            </div>
                            <div className="profile-row-metadata">
                              {isVenta && Number.isInteger(art.inventory_available) && <span>{art.inventory_available} {art.inventory_available === 1 ? 'disponible' : 'disponibles'}</span>}
                              {isVenta && Number.isInteger(art.inventory_reserved) && <span>{art.inventory_reserved} {art.inventory_reserved === 1 ? 'reservada' : 'reservadas'}</span>}
                              {isVenta && Number.isInteger(art.inventory_sold) && <span>{art.inventory_sold} {art.inventory_sold === 1 ? 'vendida' : 'vendidas'}</span>}
                              {art.article_view_totals?.view_count != null && <PublicationViews article={art} />}
                              <PublicationCountdown article={art} now={publicationNow} />
                              {pendingRating && <span data-rating-notice>Calificación pendiente</span>}
                              {pendingRequest ? <span className="profile-row-attention profile-row-request-label" data-label={activityLabel}><span>{activityLabel}</span></span>
                                : hasSolicitudes && <span className="profile-row-attention">Tiene solicitudes</span>}
                              {donationView && !canOpenMsgs && (hasUnread || unreadMessages > 0) && <span className="profile-row-attention">
                                {unreadMessages > 0 ? `${unreadMessages} ${unreadMessages === 1 ? 'mensaje' : 'mensajes'} sin leer` : 'Mensajes sin leer'}
                              </span>}
                              {donationView && notif?.total > 0 && <span className="profile-row-attention">{notif.total} {notif.total === 1 ? 'aviso' : 'avisos'}</span>}
                            </div>
                          </div>
                          <div id={actionPanelId} className={`profile-compact-actions${donationView ? " profile-donation-actions" : ""}`} aria-label="Acciones de la publicación">
                            {isEntregado && pendingRating && !isUserBlocked && <ProfileRatingAction rated={false} onClick={rate} />}
                            {canReactivate
                              ? <button type="button" className="profile-row-primary" onClick={() => togglePausado(art0)}>Reactivar</button>
                              : canRenew
                                ? <button type="button" className="profile-row-primary" disabled={!isVenta && republishingId !== null}
                                    onClick={manage}>{isVenta ? 'Renovar' : republishingId === currentId ? 'Republicando…' : 'Republicar'}</button>
                                : donationView && isReservado && canManage
                                  ? <button type="button" className="profile-row-primary" onClick={manage}>Reserva</button>
                                  : canViewRequests
                                    ? <button type="button" className="profile-row-primary" onClick={manage}>Ver solicitudes</button>
                                    : editIsPrimary && <button type="button" className="profile-row-primary" onClick={edit}>Editar</button>}
                            {messages}
                            {!isUserBlocked && currentId && canArchivePublication(art, publicationNow) && <button type="button" className="profile-row-message profile-sale-archive-action"
                              onClick={()=>{
                                setPurchaseArchiveError('');
                                setPurchaseArchive({publication:true,donation:donationView,userId:user.id,key:String(currentId),archived:!archivedPublications?.has(String(currentId))});
                              }}>
                              {archivedPublications?.has(String(currentId)) ? <><ArchiveRestore size={15} aria-hidden="true" />Desarchivar</>
                                : <><Archive size={15} aria-hidden="true" />Archivar</>}
                            </button>}
                            {(canEdit && !editIsPrimary || canHighlight || canDelete
                              || canViewRequests && canReactivate || canManage && canPause && !isPausado) && (
                              <ProfileRowActions name={profileRowPanelId} title={titulo}>
                                {canViewRequests && canReactivate && <button type="button" onClick={manage}>Ver solicitudes</button>}
                                {canEdit && !editIsPrimary && <button type="button" onClick={edit}>Editar</button>}
                                {canHighlight && <button type="button" disabled={!!destacandoId} onClick={() => toggleDestacado(art)}>Destacar</button>}
                                {canManage && canPause && !isPausado && <button type="button" onClick={() => togglePausado(art0)}>Pausar</button>}
                                {canDelete && <button type="button" className="profile-secondary-danger" disabled={!!isDeletingThis}
                                  onClick={() => {
                                    if (isReservado && !window.confirm("¿Ya entregaste el artículo?\n\nTe recomendamos marcarlo como Entregado antes de borrar, así quien recibió el artículo sabe que todo quedó bien.")) return;
                                    if (isEntregado && !window.confirm("¿Eliminar esta publicación del historial?")) return;
                                    void eliminarPublicacion(art);
                                  }}>Eliminar</button>}
                              </ProfileRowActions>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </>
              )}

              {activeTab === "publicaciones" && <ProfilePagination {...publicationListing}
                onChange={page => donationView ? setDonationPage({ key: donationPageKey, page }) : setPublicationPage({ key: publicationPageKey, page })} />}

              {activeTab === "rescates" && (
                <>
                  {!donationView && !cargandoRescates && !rescatesError && <p className="profile-publication-summary">
                    {activePurchaseCount} {activePurchaseCount === 1 ? 'compra activa' : 'compras activas'}
                    <span aria-hidden="true"> · </span>
                    {pendingPurchaseSummaryCount} {pendingPurchaseSummaryCount === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'}
                  </p>}
                  <ProfileListFilters archiveFilter donationOnly={donationView} value={purchaseFilters} onChange={donationView ? changeDonationFilters : setRescateFilters} rescates
                    count={filteredRescates.length} total={rescatesSorted.length} />

                  {cargandoRescates ? (
                    <div className="py-12 text-center text-gray-500 font-bold">
                      Cargando compras y solicitudes...
                    </div>
                  ) : rescatesError ? (
                    <div className="text-center py-12" role="alert">
                      <p className="text-red-700">{rescatesError}</p>
                      <button type="button" onClick={() => setRescatesReload(value => value + 1)}
                        className="mt-3 text-forest-green font-bold underline">
                        Reintentar
                      </button>
                    </div>
                  ) : filteredRescates.length === 0 ? (
                    <div className="text-center py-12">
                      <p className="text-gray-400 font-bold">
                        {rescatesSorted.length ? "No hay compras ni solicitudes con esos filtros." : "Aquí verás tus compras y solicitudes de donación."}
                      </p>
                    </div>
                  ) : (
                    rescateListing.items.map((r) => {
                      const art = r?.articulo || {};
                      const titulo = art?.titulo || art?.title || "Sin título";
                      const estado = normEstado(art?.estado || art?.status || "disponible");
                      const isReview = estado === "en_revision";
                      const tipo = getTipoPublicacion(art);
                      const thumb = getThumb(art);

                      const disableKey = r?.id || (r?.articulo_id || getArticuloId(r?.articulo));
                      const isDeletingMine = cancelandoId === `del:${disableKey}`;

                      const articuloId =
                        r?.articulo_id || r?.articuloId || getArticuloId(r?.articulo) || null;
                      const isVenta = isVentaArticulo(art);
                      const articlePrice = Number(art?.price ?? art?.precio);
                      const articleValue = isVenta
                        ? Number.isFinite(articlePrice) && articlePrice > 0 ? formatCOP(articlePrice) : 'Sin precio'
                        : 'Gratis';

                      const hasChatBuyer = articuloId
                        ? hasChatBuyerByArticulo.get(String(articuloId)) === true
                        : false;
                      const isBuyer = String(art?.buyer_id || "") === String(user.id);

                      const ganadorId =
                        art?.ganador_id ||
                        art?.winner_id ||
                        art?.winnerUid ||
                        art?.recipient_id ||
                        null;

                      const pendingRequest = hasPendingProfileRequest(art, { rescates: true, row: r, now: publicationNow });
                      const isEntregadoRescate = estado === "entregado";
                      const rejectedSale = saleCancellation(r)?.bySeller === true;
                      const acceptedPurchase = isVenta && (r._purchaseRequest?.outcome === 'accepted' || r._chatStatus === 'open');
                      const rejectedDonation = !!donationRejection(r);
                      const rejectedRescate = rejectedSale || rejectedDonation;
                      const canceledPurchase = !!(r.purchaseCanceled || rejectedSale);
                      const canRate = !!articuloId && !canceledPurchase && !rejectedRescate && canRateProfileArticle(art, { rescates: true, userId: user.id });
                      const pendingRating = canRate && !yaCalifique.has(String(articuloId));

                      // Donación cuya reserva fue cancelada: art volvió a disponible sin ganador
                      const fueReservadoYCancelado =
                        !isVenta &&
                        estado === "disponible" &&
                        r?._chatStatus === "closed" &&
                        !ganadorId;

                      // Para donaciones: chat solo si eres el ganador activo.
                      // hasChatBuyer NO aplica en donaciones porque el chat persiste
                      // aunque el vendedor cancele la reserva.
                      const canOpenMsgsRescate =
                        !isReview &&
                        !isUserBlocked &&
                        typeof onOpenChat === "function" &&
                        canOpenRescateChat(r, user.id, hasChatBuyer);
                      const awaitingPurchaseApproval = isVenta && !canceledPurchase
                        && (r._chatStatus === 'pending' || r._purchaseRequest?.outcome === 'pending');

                      const statusUI = badgeUIByStatus(estado);
                      const tipoUI = badgeUIByTipo(tipo);

                      const hasUnread = articuloId
                        ? unreadByArticulo.get(String(articuloId)) === true
                        : false;
                      const hasUnreadNotifications = hasUnread || Number(notifByArticulo[String(articuloId)]?.total || 0) > 0;
                      const openRescate = () => setPreviewRescateId(`${user.id}:${r.id || articuloId}`);
                      const canUseSafety = !isUserBlocked && isVenta && !r.purchaseCanceled && !isReview && (estado === "reservado" || isEntregadoRescate) && (r._chatId || isBuyer || hasChatBuyer);
                      const canRemove = !acceptedPurchase && !r.purchaseArchiveKey && !pendingRating && !isReview && !isUserBlocked && !rejectedDonation
                        && !(isVenta && isBuyer && isRescateSaleLocked(r));
                      const removeLabel = isVenta && isBuyer && estado === 'reservado' ? 'Cancelar compra'
                        : isEntregadoRescate || rejectedRescate ? 'Quitar del historial' : 'Retirar solicitud';
                      const openRating = () => {
                        setPreviewRescateId(null);
                        openProfileRating(art.owner_id, articuloId, art);
                      };
                      const openMessages = () => verMensajesRescate(r);
                      const chatBusy = cargandoChatRescate === articuloId;
                      const renderPurchaseChat = () => (canOpenMsgsRescate || awaitingPurchaseApproval) && <button type="button" className="profile-row-message"
                        disabled={!canOpenMsgsRescate || chatBusy || isDeletingMine}
                        title={awaitingPurchaseApproval ? 'Disponible cuando el vendedor acepte la compra' : undefined}
                        onClick={canOpenMsgsRescate ? openMessages : undefined}>
                        {chatBusy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <MessageCircle size={16} aria-hidden="true" />}
                        {isEntregadoRescate ? 'Historial del chat' : 'Mensajes'}
                        {hasUnread && <span className="profile-row-unread" aria-label="Mensajes sin leer">•</span>}
                      </button>;
                      const renderPurchaseArchive = () => r.purchaseArchiveKey && !isUserBlocked && <button type="button" className="profile-row-message"
                        onClick={()=>{setPurchaseArchiveError('');setPurchaseArchive({donation:donationView,userId:user.id,key:r.purchaseArchiveKey,archived:!r.purchaseArchived});}}>
                        {r.purchaseArchived ? <ArchiveRestore size={15} aria-hidden="true" /> : <Archive size={15} aria-hidden="true" />}
                        {r.purchaseArchived ? 'Desarchivar' : 'Archivar'}
                      </button>;
                      const renderPurchaseActions = () => (canUseSafety || canRemove) &&
                        <SaleSafetyButton articleId={articuloId} chatId={r._chatId || null} title={titulo}
                          label="Acciones" showSafety={canUseSafety} className="profile-row-message profile-purchase-action"
                          onOpenChat={canOpenMsgsRescate && !isDeletingMine && !chatBusy ? openMessages : undefined}
                          extraAction={canRemove ? {label:removeLabel,disabled:isDeletingMine,run:()=>eliminarRescate(r)} : undefined}
                          onUpdated={result => { if (result.article) { onArticuloReservado?.(result.article); setRescatesReload(value => value + 1); } }} />;
                      const renderDetailActions = () => !isUserBlocked &&
                        (canOpenMsgsRescate || awaitingPurchaseApproval || canUseSafety || canRemove || canRate || r.purchaseArchiveKey) && (
                        <fieldset data-profile-actions aria-label="Acciones de la compra o solicitud" className="rescate-detail-actions">
                          {!canceledPurchase && canRate && <ProfileRatingAction rated={!pendingRating} onClick={openRating} />}
                          {!canceledPurchase && renderPurchaseChat()}
                          {renderPurchaseArchive()}
                          {!canceledPurchase && renderPurchaseActions()}
                        </fieldset>
                      );
                      const rowKey = `purchase-${r?.id || `${articuloId}-${r?.created_at}`}`;
                      const rowExpanded = expandedProfileRow === rowKey;
                      const panelId = `${profileRowPanelId}-${rowKey}`;
                      const statusLabel = canceledPurchase || fueReservadoYCancelado ? 'Cancelada' : rejectedRescate ? 'No aprobada'
                        : pendingRequest ? 'Pendiente' : statusUI.label;
                      return (
                        <Fragment key={rowKey}>
                          <article data-profile-article-id={articuloId} className="profile-compact-row profile-publication-accordion" data-expanded={rowExpanded} tabIndex={-1}
                            data-purchase-canceled={canceledPurchase ? 'true' : undefined}
                            data-pending-request={pendingRequest && !canceledPurchase ? 'true' : undefined}
                            data-pending-rating={pendingRating ? 'true' : undefined}
                            data-unread-notification={hasUnreadNotifications && !canceledPurchase ? 'true' : undefined}>
                            <ProfileAccordionToggle photo={thumb} title={titulo} price={articleValue}
                              typeLabel={tipoUI.label} statusLabel={statusLabel} status={rejectedRescate || canceledPurchase || fueReservadoYCancelado ? 'cancelado' : estado}
                              expanded={rowExpanded} panelId={panelId} onToggle={() => toggleProfileRow(rowKey)} />
                            <ProfileRowPhoto src={thumb} />
                            <div className="profile-compact-content">
                              <h4>{titulo}</h4>
                              <div className="profile-row-summary">
                                <strong className="profile-row-price">{articleValue}</strong>
                                {canceledPurchase ? <span className="profile-state-chip" data-state="cancelado">Cancelada</span>
                                  : !rejectedRescate && <span className="profile-state-chip" data-state={estado}>{statusUI.label}</span>}
                                <span className="profile-type-chip" data-type={tipoUI.label}>{tipoUI.label}</span>
                                {!isVenta && String(ganadorId || "") === String(user?.id || "") && (estado === "reservado" || estado === "entregado") && (
                                  <span className="profile-state-chip profile-recipient-chip" data-state="disponible">{isEntregadoRescate ? '¡Recibiste esto!' : '¡Fuiste elegido!'}</span>
                                )}
                              </div>
                              <div className="profile-row-metadata">
                                {!canOpenMsgsRescate && hasUnread && <span className="profile-row-attention">Mensajes sin leer</span>}
                                {pendingRequest && <span className="profile-row-attention">Solicitud pendiente</span>}
                                {pendingRating && <span data-rating-notice>Calificación pendiente</span>}
                                {rejectedSale && <span>No aprobada por el vendedor.</span>}
                                {rejectedDonation && <span>Solicitud rechazada por el donante. Podrás volver a postularte 24 horas después del rechazo.</span>}
                                {fueReservadoYCancelado && <span>El vendedor canceló la reserva</span>}
                                {r?.created_at && <span>{isVenta ? 'Compra / contacto' : 'Postulación'}: {formatDateTime(r.created_at)}</span>}
                                <PublicationCountdown article={art} now={publicationNow} />
                                {r?.justificacion && <span>Tu mensaje: {r.justificacion}</span>}
                                {isVenta && r?._chatStatus === 'pending' && <span>El chat se habilita cuando el vendedor aprueba la compra.</span>}
                              </div>
                            </div>
                            <div id={panelId} className={`profile-compact-actions profile-purchase-actions${donationView ? " profile-donation-actions" : ""}`} aria-label="Acciones de la compra o solicitud">
                              {!canceledPurchase && (pendingRating && !isUserBlocked
                                ? <ProfileRatingAction rated={false} onClick={openRating} />
                                : <button type="button" className="profile-row-primary" onClick={openRescate}>Ver artículo</button>)}
                              {!canceledPurchase && renderPurchaseChat()}
                              {renderPurchaseArchive()}
                              {!canceledPurchase && pendingRating && !isUserBlocked && <button type="button" className="profile-row-message" onClick={openRescate}>Ver artículo</button>}
                              {!canceledPurchase && renderPurchaseActions()}
                            </div>
                          </article>
                        {!canceledPurchase && previewRescateId === `${user.id}:${r.id || articuloId}` && <RescateArticleDetail
                          row={r} user={user} actions={renderDetailActions()} busy={isDeletingMine}
                          onClose={() => setPreviewRescateId(null)} />}
                        </Fragment>
                      );
                    })
                  )}
                </>
              )}

              {activeTab === "rescates" && <ProfilePagination {...rescateListing}
                onChange={page => donationView ? setDonationPage({ key: donationPageKey, page }) : setRescatePage({ key: rescatePageKey, page })} />}
              {activeTab === "rescates" && <RescueLimits donacionLimit={donacionLimit} />}

            </div>
          </section>

          {/* \u2b50 Modal calificación */}
      {purchaseArchive?.userId === user?.id && purchaseArchive && <ReputationDialog
        title={`${purchaseArchive.archived ? 'Archivar' : 'Desarchivar'} ${purchaseArchive.donation ? (purchaseArchive.publication ? 'donación' : 'postulación') : purchaseArchive.publication ? 'publicación' : 'compra'}`}
        onClose={()=>{if(!purchaseArchiveBusy)setPurchaseArchive(null);}}>
        <p>{purchaseArchive.publication
          ? purchaseArchive.archived ? 'Podrás consultar esta publicación en Archivadas.' : 'La publicación volverá a la lista principal.'
          : purchaseArchive.archived ? 'Podrás consultar esta operación en Archivadas.' : 'La operación volverá a la lista principal.'}</p>
        {purchaseArchiveError && <p role="alert">{purchaseArchiveError}</p>}
        <div className="profile-compact-actions profile-sale-archive-footer">
          <button type="button" className="profile-row-message" disabled={purchaseArchiveBusy} onClick={()=>setPurchaseArchive(null)}>Cancelar</button>
          <button type="button" className="profile-row-primary" disabled={purchaseArchiveBusy} onClick={confirmPurchaseArchive}>
            {purchaseArchiveBusy ? 'Guardando…' : purchaseArchive.archived ? 'Archivar' : 'Desarchivar'}
          </button>
        </div>
      </ReputationDialog>}
      {calificarModal && <RatingExperience article={{
        id: calificarModal.articuloId,
        title: calificarModal.article?.title ?? calificarModal.article?.titulo ?? 'Artículo',
        image: calificarModal.article?.image_url ?? calificarModal.article?.imagen_url_principal,
      }} onClose={() => setCalificarModal(null)} onSubmitted={onRatingSubmitted} />}

      {typeof onOpenGestion !== "function" && (
            <ManageArticleModal
              isOpen={!!managingProduct}
              article={managingProduct}
              inventoryManagementOnly
              user={user}
              onClose={() => setManagingProduct(null)}
            />
          )}
        </div>
      </div>

      <ModalSolicitudes
        isOpen={modalSolicitudesAbierto}
        onClose={() => setModalSolicitudesAbierto(false)}
        articulo={articuloSeleccionado}
        solicitudes={solicitudesDelArticulo}
        loading={cargandoSolicitudes}
        userIdOwner={user?.id}
        onArticuloUpdated={(nuevoArticulo) => {
          const id = getArticuloId(nuevoArticulo);
          if (id) {
            setArticuloOverridesById((prev) => {
              const next = new Map(prev);
              next.set(String(id), nuevoArticulo);
              return next;
            });
          }
          setArticuloSeleccionado(nuevoArticulo);
          onArticuloReservado?.(nuevoArticulo);
        }}
        onAfterDecision={refreshSolicitudesArticuloSeleccionado}
        onOpenChat={onOpenChat}
        yaCalifique={yaCalifique}
        onAbrirCalificar={(data) => setCalificarModal({ ...data, article: articuloSeleccionado })}
      />

      {/* ✅ MODAL: Confirmar eliminación de cuenta */}
      {deleteModalOpen ? (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            onClick={() => {
              if (deletingAccount) return;
              setDeleteModalOpen(false);
            }}
            aria-label="Cerrar"
          />

          <div className="marketplace-surface marketplace-modal relative w-full max-w-md bg-white rounded-3xl shadow-xl border border-gray-100 overflow-hidden">
            <div className="p-5 border-b">
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">
                Solicitar cierre y supresión
              </p>
              <h3 className="text-lg font-black text-gray-900">Confirmación requerida</h3>
              <p className="mt-2 text-sm text-gray-600 font-medium">
                Registraremos tu solicitud para revisar el cierre y la supresión de datos. No ejecuta un borrado ni un bloqueo inmediato. Podrá conservarse información únicamente con un fundamento y plazo aplicables. Para confirmar, escribe tu correo:
              </p>
              <p className="mt-1 text-sm font-black text-gray-900 break-all">
                {emailReadonly || "—"}
              </p>
            </div>

            <div className="p-5 space-y-3">
              <label className="text-[10px] font-black uppercase text-gray-400 ml-2">
                Escribe tu correo para confirmar
              </label>

              <input
                value={deleteEmailInput}
                onChange={(e) => setDeleteEmailInput(e.target.value)}
                placeholder="tu-correo@ejemplo.com"
                className="w-full p-3 rounded-2xl bg-gray-50 border-none outline-none focus:ring-2 focus:ring-forest-green"
                disabled={deletingAccount}
                autoFocus
              />

              <p className="text-xs text-gray-500 font-bold">
                Esto borrará tu perfil y datos asociados.
              </p>

              <div className="pt-2 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (deletingAccount) return;
                    setDeleteModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-black uppercase transition"
                  disabled={deletingAccount}
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      setDeletingAccount(true);

                      const emailTyped = String(deleteEmailInput || "").trim().toLowerCase();
                      const emailReal = String(emailReadonly || "").trim().toLowerCase();

                      if (!emailTyped) {
                        alert("Escribe tu correo para confirmar.");
                        return;
                      }

                      if (emailTyped !== emailReal) {
                        alert("El correo no coincide.");
                        return;
                      }

                      // Registro trazable de la solicitud; no promete un borrado automático.
                      if(!deletionRequestRef.current)deletionRequestRef.current=crypto.randomUUID();
                      const { data, error } = await supabase.rpc("submit_data_request", {
                        p_request:deletionRequestRef.current,p_kind:'deletion',p_body:'Solicito el cierre de mi cuenta y la supresión de mis datos personales. Informen qué información se elimina o anonimiza y el fundamento y plazo de lo que deba conservarse.',
                      });



                      if (error) {
                        alert(error.message || "No se pudo registrar la solicitud. Inténtalo de nuevo o escribe al correo de atención.");
                        return;
                      }

                      if (!data) {
                        alert("No se pudo registrar: " + (data?.error || "Error desconocido"));
                        return;
                      }

                      alert(`Solicitud registrada. Radicado: ${data}. Puedes consultar su estado en Solicitudes de datos. La cuenta y sus datos todavía no se han eliminado.`);
                      setDeleteModalOpen(false);
                      window.location.href = '/datos-personales';
                    } catch (e) {
                      console.error(e);
                      alert("Error inesperado.");
                    } finally {
                      setDeletingAccount(false);
                    }
                  }}
                  disabled={
                    deletingAccount ||
                    String(deleteEmailInput || "").trim().toLowerCase() !==
                      String(emailReadonly || "").trim().toLowerCase()
                  }
                  className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-black uppercase hover:brightness-110 transition disabled:opacity-50"
                >
                  Registrar solicitud
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}


    </div>
  );
}
