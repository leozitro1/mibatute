import ChatSaleInventory from './ChatSaleInventory.jsx';
import useProfilePhoto from '../imagekit/useProfilePhoto.js';
// src/components/ChatMessenger.jsx
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { ArrowLeft, Flag, ShieldCheck, Star, X } from 'lucide-react';
import { supabase } from "../supabase/supabaseClient";
import { submitChatReport } from '../supabase/reports.js';
import { detectarContenidoNoPermitido, enmascararContenido } from "../supabase/solicitudesService";
import { resolveChatBuyerId, chatParticipantRole } from "../supabase/articleContext";
import ChatPickupAgreement from "./ChatPickupAgreement";
import ChatArticleDescription from './ChatArticleDescription.jsx';
import ReputationDialog from './ReputationDialog.jsx';
import { ReputationDetail } from './ReputationSummary.jsx';
import ChatRetentionNotice from './ChatRetentionNotice.jsx';
import useChatRetentionClock from './useChatRetentionClock.js';
import { CHAT_MESSAGE_FIELDS, listenMarketSignals, mergeChatMessages, readChatMessages, singleFlight } from "./marketSignals.js";
import { trackChatViewport } from './chatViewport.js';
import { transactionChatReadOnly } from './chatAvailability.js';
import { attachChatPresence } from './chatPresence.js';
import { formatCOP } from '../config/creditPricing.js';
import './ChatPresence.css';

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

function normEstado(v) {
  const s = String(v || "").toLowerCase().trim();
  if (s === "available") return "disponible";
  if (s === "reserved") return "reservado";
  if (s === "delivered") return "entregado";
  return s || "disponible";
}

function getThumb(item) {
  if (typeof item?.imagen_url_principal === "string" && item.imagen_url_principal.trim())
    return item.imagen_url_principal.trim();
  if (typeof item?.imagen_url === "string" && item.imagen_url.trim()) return item.imagen_url.trim();
  if (typeof item?.image_url === "string" && item.image_url.trim()) return item.image_url.trim();

  if (Array.isArray(item?.imagenes) && item.imagenes.length) {
    const first = item.imagenes[0];
    if (typeof first === "string" && first.trim()) return first.trim();
  }

  if (Array.isArray(item?.articulo_imagenes) && item.articulo_imagenes.length) {
    const first = item.articulo_imagenes[0];
    if (first?.url && String(first.url).trim()) return String(first.url).trim();
  }

  return FALLBACK_SVG;
}

function formatTime(value) {
  try {
    const d = new Date(value);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function formatDayLabel(value) {
  try {
    const d = new Date(value);
    if (isNaN(d.getTime())) return "";
    const now = new Date();

    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);

    const isYesterday =
      d.getFullYear() === yesterday.getFullYear() &&
      d.getMonth() === yesterday.getMonth() &&
      d.getDate() === yesterday.getDate();

    if (sameDay) return "Hoy";
    if (isYesterday) return "Ayer";

    return d.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return "";
  }
}

/** Agrupa por fecha y por bloques consecutivos del mismo usuario */
function buildBlocks(messages = []) {
  const sorted = [...messages].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

  const days = [];
  let currentDayKey = null;
  let currentDay = null;

  for (const m of sorted) {
    const dayKey = new Date(m.created_at).toDateString();
    if (dayKey !== currentDayKey) {
      currentDayKey = dayKey;
      currentDay = { dayLabel: formatDayLabel(m.created_at), blocks: [] };
      days.push(currentDay);
    }

    const lastBlock = currentDay.blocks[currentDay.blocks.length - 1];
    if (!lastBlock || String(lastBlock.sender_id) !== String(m.sender_id)) {
      currentDay.blocks.push({ sender_id: m.sender_id, items: [m] });
    } else {
      lastBlock.items.push(m);
    }
  }

  return days;
}

async function safeInsertChatMessage({ chat_id, sender_id, bodyText }) {
  const base = { chat_id, sender_id };

  const candidates = [
    { ...base, body: bodyText },
    { ...base, message: bodyText },
    { ...base, content: bodyText },
    { ...base, text: bodyText },
    { ...base, mensaje: bodyText },
  ];

  for (const payload of candidates) {
    const { data, error } = await supabase.from("chat_messages").insert(payload).select(CHAT_MESSAGE_FIELDS).single();
    if (!error) return { data, error: null };

    if (
      error?.code === "PGRST204" &&
      /Could not find the '(.+?)' column of 'chat_messages'/i.test(error.message || "")
    ) {
      continue;
    }

    return { error };
  }

  return {
    error: { message: "No se pudo insertar: ninguna columna de texto coincide con chat_messages." },
  };
}

async function fetchUserLite(userId) {
  const uid = String(userId || "").trim();
  if (!uid) return null;

  try {
    const { data, error } = await supabase
      .from("usuarios_publicos")
      .select("id,nombre,foto_url")
      .eq("id", uid)
      .maybeSingle();

    if (!error && data?.id) return data;
  } catch {
    // ignore
  }

  try {
    const { data, error } = await supabase
      .from("usuarios")
      .select("id,nombre,foto_url")
      .eq("id", uid)
      .maybeSingle();

    if (!error && data?.id) return data;
  } catch {
    // ignore
  }

  return null;
}

// ✅ OPT: cache en memoria — evita query a usuarios en cada sendMessage
const _blockCache = new Map(); // uid → { blocked, ts }
const _BLOCK_TTL_MS = 5 * 60 * 1000; // 5 minutos

async function isBlockedUser(uid) {
  const id = String(uid || "").trim();
  if (!id) return false;

  const cached = _blockCache.get(id);
  if (cached && Date.now() - cached.ts < _BLOCK_TTL_MS) return cached.blocked;

  try {
    const { data, error } = await supabase.from("usuarios_publicos").select("is_blocked").eq("id", id).maybeSingle();
    const blocked = !error ? !!data?.is_blocked : false;
    _blockCache.set(id, { blocked, ts: Date.now() });
    return blocked;
  } catch {
    return false;
  }
}

async function findChatRow({ articuloId, buyerId }) {
  if (!articuloId) return null;

  try {
    // ✅ OPT: columnas necesarias para chatRow
    let q = supabase.from("chats").select("id,articulo_id,buyer_id,seller_id,owner_id,usuario_id,status,created_at,direct_sale,interested_units").eq("articulo_id", articuloId);
    if (buyerId) q = q.eq("buyer_id", buyerId);

    const { data, error } = await q.order("created_at", { ascending: false }).maybeSingle();
    if (!error && data) return data;

    if (error?.message && /Could not find the 'buyer_id' column/i.test(error.message)) {
      // continue a fallback
    } else if (error) {
      return null;
    }
  } catch {
    // continue
  }

  try {
    // ✅ OPT: columnas mínimas (fallback sin buyerId)
    const { data, error } = await supabase
      .from("chats")
      .select("id,articulo_id,buyer_id,seller_id,owner_id,usuario_id,status,created_at")
      .eq("articulo_id", articuloId)
      .order("created_at", { ascending: false })
      .maybeSingle();

    if (!error && data) return data;
  } catch {
    // ignore
  }

  return null;
}

/**
 * ✅ Crea chat SOLO con buyer_id + seller_id + articulo_id
 * buyerId: el comprador (usuario actual o el “otro” dependiendo del flujo)
 * sellerId: dueño del artículo (article.owner_id / article.usuario_id / article.user_id)
 */
async function safeCreateChatRow({ articuloId, buyerId, sellerId }) {
  if (!articuloId || !buyerId || !sellerId) {
    return { data: null, error: { message: "Faltan datos para crear chat (articuloId/buyerId/sellerId)" } };
  }

  const payload = {
    articulo_id: articuloId,
    buyer_id: buyerId,
    seller_id: sellerId,
  };

  try {
    // ✅ OPT: solo columnas necesarias tras insert
    const { data, error } = await supabase.from("chats").insert(payload).select("id,articulo_id,buyer_id,seller_id,owner_id,usuario_id,status,created_at").maybeSingle();

    if (!error && data?.id) return { data, error: null };

    if (error?.code === "23505" || /duplicate key value/i.test(error?.message || "") || error?.status === 409) {
      // ya existe
      return { data: null, error: null };
    }

    // si RLS niega, lo tratamos arriba con uiError
    return { data: null, error };
  } catch (e) {
    return { data: null, error: { message: e?.message || "No se pudo crear chat" } };
  }
}

/** ✅ clave de visto por usuario/chat */
function seenKey(userId, chatId) {
  return `chat_seen_${String(userId || "").trim()}_${String(chatId || "").trim()}`;
}

/** ✅ guarda visto (ISO) */
function setSeen(userId, chatId, iso) {
  try {
    if (!userId || !chatId || !iso) return;
    localStorage.setItem(seenKey(userId, chatId), String(iso));
  } catch {
    // ignore
  }
}

/** ✅ lee visto (ms) */
function getSeenMs(userId, chatId) {
  try {
    const v = localStorage.getItem(seenKey(userId, chatId));
    if (!v) return 0;
    const t = new Date(v).getTime();
    return isNaN(t) ? 0 : t;
  } catch {
    return 0;
  }
}

export default function ChatMessenger({
  isOpen,
  integrated = false,
  drafts,
  onClose,
  userId,
  suspended = false,
  article,
  chat,
  otherUserId,
  otherUserProfile,
  role,
  errorMessage,
  otherUserFallbackName = "Usuario",
  onSeenChange,
  onActivityChange,
}) {
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [showArticleDescription,setShowArticleDescription] = useState(false);
  const [reputationPeerId, setReputationPeerId] = useState(null);
  const sendingRef = useRef(false);
  const [connectionStatus, setConnectionStatus] = useState("CONNECTING");
  const [peerPresence, setPeerPresence] = useState(null);
  const messagesRef = useRef([]);
  const seenCallbackRef = useRef(null);
  const messageSessionRef = useRef(null);

  const [chatRow, setChatRow] = useState(chat || null);
  const [messages, setMessages] = useState([]);

  const [otherUser, setOtherUser] = useState(null);
  const [otherUserLoading, setOtherUserLoading] = useState(false);

  const [uiError, setUiError] = useState("");
  const draftKey = chat?.id;
  const [text, setDraftText] = useState(() => drafts?.get(draftKey) || '');
  const draftText = useRef(text);
  const setText = useCallback(next => {
    const value = typeof next === 'function' ? next(draftText.current) : next;
    draftText.current = value;
    if (drafts && draftKey) {
      if (value) drafts.set(draftKey, value);
      else drafts.delete(draftKey);
    }
    setDraftText(value);
  }, [drafts, draftKey]);

  // 🚩 Reporte de chat (simple)
  const [showReport, setShowReport] = useState(false);
  const [pickupTarget, setPickupTarget] = useState(null);
  const [reportReason, setReportReason] = useState("acoso");
  const [reportDetails, setReportDetails] = useState("");
  const [sendingReport, setSendingReport] = useState(false);

  // ✅ bloqueo
  const [meBlocked, setMeBlocked] = useState(false);

  const endRef = useRef(null);
  const listRef = useRef(null);
  const overlayRef = useRef(null);
  const [compactPanel, setCompactPanel] = useState(() => integrated && window.matchMedia('(max-width: 900px)').matches);
  useEffect(() => {
    if (!integrated) return;
    const media = window.matchMedia('(max-width: 900px)');
    const update = () => setCompactPanel(media.matches);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, [integrated]);
  useEffect(() => {
    if (isOpen && integrated) overlayRef.current?.querySelector('[data-mobile-back]')?.focus({ preventScroll: true });
  }, [isOpen, integrated]);
  useEffect(() => {
    if (!isOpen || !overlayRef.current) return;
    return trackChatViewport(overlayRef.current);
  },[isOpen]);
  const userCacheRef = useRef(new Map());

  const articuloId = useMemo(
    () => article?.id || article?.articulo_id || article?.uuid || article?.product_id || null,
    [article]
  );

  const estado = useMemo(() => normEstado(article?.estado ?? article?.status ?? ""), [article?.estado, article?.status]);
  const isEntregado = estado === "entregado";

  const chatClosed = useMemo(() => {
    const s = String(chatRow?.status || "").toLowerCase().trim();
    return s === "closed";
  }, [chatRow?.status]);

  const chatPending = chatRow?.status === "pending";
  const readOnly = transactionChatReadOnly(chatRow?.direct_sale ? 'reservado' : estado, chatRow?.status, { suspended, blocked:meBlocked });
  const retentionNow = useChatRetentionClock(isOpen && (isEntregado || chatClosed));
  const [retention,setRetention] = useState(null);
  useEffect(()=>{
    if(!isOpen||!chatRow?.id)return;
    let active=true;
    const chatId=chatRow.id;
    const refresh=singleFlight(async()=>{
      const {data,error}=await supabase.rpc('chat_retention_status',{p_chat:chatId});
      if(active)setRetention({chatId,...(!error?data:{error:true})});
    });
    const visible=()=>{if(document.visibilityState==='visible')refresh();};
    refresh();document.addEventListener('visibilitychange',visible);
    const stop=listenMarketSignals(signal=>{
      if(signal.uid===userId&&(signal.kind==='reconnect'||signal.chat?.id===chatId||signal.article?.id===articuloId))refresh();
    });
    return()=>{active=false;stop();document.removeEventListener('visibilitychange',visible);};
  },[isOpen,chatRow?.id,userId,articuloId,isEntregado,chatClosed,showReport]);

  const title = useMemo(() => article?.titulo || article?.title || "Chat", [article]);

  const sellerIdFromArticle = useMemo(() => {
    return (
      article?.owner_id ||
      article?.usuario_id ||
      article?.user_id ||
      article?.seller_id ||
      null
    );
  }, [article]);

  const resolvedOtherUserId = useMemo(() => {
    if (otherUserId) return otherUserId;
    const me = String(userId || "").trim();
    if (!me) return null;

    const buyer = chatRow?.buyer_id || null;
    const seller = chatRow?.seller_id || null;

    const artOwner = sellerIdFromArticle;
    const artBuyer = article?.buyer_id || article?.buyerId || null;

    if (artBuyer && String(me) === String(artBuyer) && artOwner) return artOwner;
    if (artOwner && String(me) === String(artOwner) && artBuyer) return artBuyer;

    if (buyer && String(me) === String(buyer)) return seller || artOwner || null;
    if (seller && String(me) === String(seller)) return buyer || null;

    return artOwner || buyer || seller || null;
  }, [
    otherUserId,
    userId,
    chatRow?.buyer_id,
    chatRow?.seller_id,
    sellerIdFromArticle,
    article?.buyer_id,
    article?.buyerId,
  ]);

  // Buyer “objetivo” del chat: si viene otherUserId lo usamos (flujo rescate/venta),
  // si no, usamos buyer_id del artículo o del chat.
  const lookupBuyerId = useMemo(() => {
    return resolveChatBuyerId({ article, chat: chatRow, userId, otherUserId });
  }, [article, chatRow, userId, otherUserId]);
  const otherRole = chatParticipantRole({chat:chatRow || chat,article,participantId:resolvedOtherUserId})
    || (!resolvedOtherUserId ? (role === 'buyer' ? 'seller' : role === 'seller' ? 'buyer' : null) : null);

  const otherName = useMemo(() => {
    if (otherUserLoading) return "Cargando...";
    return otherUser?.nombre || otherUserFallbackName;
  }, [otherUser, otherUserFallbackName, otherUserLoading]);

  const otherAvatar = useProfilePhoto(isOpen && userId ? otherUser?.foto_url : '');

  const scrollToBottom = useCallback((smooth = true) => {
    try {
      const list = listRef.current;
      list?.scrollTo({top:list.scrollHeight,behavior:smooth ? 'smooth' : 'auto'});
    } catch {
      // ignore
    }
  }, []);

  // ✅ marca visto hasta el último mensaje
  const markSeenUpToLatest = useCallback(
    (msgs) => {
      const uid = String(userId || "").trim();
      const chatId = chatRow?.id;
      if (!uid || !chatId) return;

      const arr = Array.isArray(msgs) ? msgs : [];
      if (!arr.length) return;

      const last = arr[arr.length - 1];
      const lastIso = last?.created_at ? String(last.created_at) : "";
      if (!lastIso) return;

      const prevMs = getSeenMs(uid, chatId);
      const nextMs = new Date(lastIso).getTime();
      if (isNaN(nextMs)) return;

      if (nextMs > prevMs) {
        setSeen(uid, chatId, lastIso);
        try {
          onSeenChange?.(chatId, lastIso);
        } catch {
          // ignore
        }
      }
    },
    [userId, chatRow?.id, onSeenChange]
  );

  seenCallbackRef.current = markSeenUpToLatest;

  // ✅ al abrir: reset + chequear bloqueo
  useEffect(() => {
    if (!isOpen) return;

    setText(drafts?.get(draftKey) || "");
    setShowArticleDescription(false);
    setReputationPeerId(null);
    setMessages([]);
    setOtherUser(null);
    setOtherUserLoading(false);

    setChatRow(chat || null);
    setUiError(String(errorMessage || "").trim());
    setMeBlocked(false);

    // check bloqueo
    (async () => {
      const blocked = await isBlockedUser(userId);
      setMeBlocked(blocked);
      if (blocked) {
        setUiError("🚫 Tu cuenta está BLOQUEADA. No puedes usar chats por el momento.");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setChatRow(chat || null);
    setUiError(String(errorMessage || "").trim());
  }, [isOpen, chat, errorMessage]);

  useEffect(() => {
    if (!isOpen) return;

    const uid = String(resolvedOtherUserId || "").trim();
    if (!uid) {
      setOtherUser(null);
      setOtherUserLoading(false);
      return;
    }

    const cached = userCacheRef.current.get(uid);
    if (otherUserProfile?.id && String(otherUserProfile.id) === uid) {
      setOtherUser(otherUserProfile);
      userCacheRef.current.set(uid, otherUserProfile);
      setOtherUserLoading(false);
      return;
    }
    if (cached) {
      setOtherUser(cached);
      setOtherUserLoading(false);
      return;
    }

    let alive = true;

    (async () => {
      setOtherUserLoading(true);
      const data = await fetchUserLite(uid);

      if (!alive) return;

      if (data) {
        userCacheRef.current.set(uid, data);
        setOtherUser(data);
      } else {
        setOtherUser(null);
      }

      setOtherUserLoading(false);
    })();

    return () => {
      alive = false;
    };
  }, [isOpen, resolvedOtherUserId, otherUserProfile]);

  const ensureChatRow = useCallback(async () => {
    if (!isOpen) return;
    if (!articuloId) return;

    // ✅ si está bloqueado, ni intentes
    const blocked = await isBlockedUser(userId);
    setMeBlocked(blocked);
    if (blocked) {
      setChatRow(null);
      setMessages([]);
      setUiError("🚫 Tu cuenta está BLOQUEADA. No puedes usar chats por el momento.");
      return;
    }

    try {
      setLoading(true);

      let row = await findChatRow({ articuloId, buyerId: lookupBuyerId });

      // ✅ si no existe, lo creamos con buyer/seller reales
      if (!row?.id && lookupBuyerId && sellerIdFromArticle) {
        const createRes = await safeCreateChatRow({
          articuloId,
          buyerId: lookupBuyerId,
          sellerId: sellerIdFromArticle,
        });

        row = await findChatRow({ articuloId, buyerId: lookupBuyerId });

        if (!row?.id && createRes?.error) {
          console.log("Warn creando chat:", createRes.error);

          // si fue RLS, mostramos mensaje claro
          const msg = String(createRes?.error?.message || "");
          if (/row level security/i.test(msg) || /permission/i.test(msg) || /RLS/i.test(msg)) {
            setUiError("No tienes permiso para abrir este chat (RLS).");
          }
        }
      }

      setChatRow(row || null);

      if (!row?.id) {
        if (!String(uiError || "").trim()) {
          setUiError(
            "Este chat no existe o no tienes permiso. Pudo eliminarse al vencer su plazo de conservación o al retirar la publicación."
          );
        }
      } else {
        // si ya hay chat, limpiamos errores (si no estás bloqueado)
        if (!blocked) setUiError("");
      }
    } catch (e) {
      console.log("No se pudo asegurar chatRow:", e?.message || e);
      if (!String(uiError || "").trim()) {
        setUiError("No se pudo abrir el chat. Revisa permisos (RLS) o si el chat fue eliminado.");
      }
      setChatRow(null);
    } finally {
      setLoading(false);
    }
  }, [isOpen, articuloId, lookupBuyerId, userId, sellerIdFromArticle, uiError]);

  useEffect(() => {
    if (!isOpen) return;

    if (chat?.id) {
      setChatRow(previous => previous?.id === chat.id ? previous : chat);
      return;
    }

    ensureChatRow();
  }, [isOpen, chat, ensureChatRow]);

  // Subscribe before reading so inserts cannot fall between the initial read and
  // joining. The fallback shares its request with the join callback.
  useEffect(() => {
    if (!isOpen || !chatRow?.id || meBlocked) return;
    const chatId = chatRow.id;
    const session = { chatId };
    messageSessionRef.current = session;
    let active = true, loaded = false, latest = null;
    const received = new Map();
    const apply = rows => {
      if (!active) return;
      for (const row of rows) {
        received.set(String(row.id), row);
        if (!latest || Date.parse(row.created_at) > Date.parse(latest.created_at)
          || (Date.parse(row.created_at) === Date.parse(latest.created_at) && row.id > latest.id)) latest = row;
      }
      setMessages(previous => {
        const next = mergeChatMessages(previous, rows);
        messagesRef.current = next;
        return next;
      });
      if (document.visibilityState === 'visible') seenCallbackRef.current?.([...received.values()].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)));
    };
    const refresh = singleFlight(async () => {
      if (!active) return;
      setLoading(true);
      try {
        await readChatMessages(supabase, chatId, loaded ? latest : null, apply);
        if (active) { loaded = true; setUiError(''); }
      } catch {
        if (active) setUiError('No pudimos sincronizar el chat. Vuelve a abrirlo para reintentar.');
      } finally { if (active) setLoading(false); }
    });
    setConnectionStatus('CONNECTING');
    const fallback = setTimeout(() => refresh(), 2000);
    const sharePresence = chatRow.status === 'open' && !suspended && !!resolvedOtherUserId;
    const channel = supabase.channel(sharePresence ? `mb:chat:${chatId}` : `chat_messages_${chatId}`,
      sharePresence ? { config: { private: true } } : undefined);
    const presence = sharePresence ? attachChatPresence(channel, {
      userId, peerId: resolvedOtherUserId,
      onChange: online => setPeerPresence({ chatId, peerId: resolvedOtherUserId, online }),
    }) : null;
    channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `chat_id=eq.${chatId}` }, ({ new: row }) => {
        if (!active || !row?.id) return;
        apply([row]);
        setTimeout(() => { if (active) scrollToBottom(true); }, 0);
      }).subscribe(status => {
        if (!active) return;
        setConnectionStatus(status);
        presence?.status(status);
        if (status === 'SUBSCRIBED') { clearTimeout(fallback); refresh(); }
      });
    const onVisible = () => {
      if (!active || document.visibilityState !== 'visible') return;
      if (channel.state !== 'joined') refresh();
      else seenCallbackRef.current?.(messagesRef.current.filter(row => !row._optimistic));
    };
    document.addEventListener('visibilitychange', onVisible);
    const stop = listenMarketSignals(signal => {
      if (!active || signal.uid !== userId) return;
      if (signal.kind === 'chat' && signal.chat?.id === chatId) {
        if (signal.action === 'DELETE') { setMessages([]); onCloseRef.current?.(); }
        else setChatRow(previous => ({ ...previous, ...signal.chat }));
      }
    });
    return () => {
      active = false;
      messageSessionRef.current = null;
      clearTimeout(fallback);
      stop();
      presence?.dispose();
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
    };
  }, [isOpen, chatRow?.id, chatRow?.status, meBlocked, suspended, resolvedOtherUserId, userId, scrollToBottom]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (isOpen && messages.length) setTimeout(() => scrollToBottom(true), 0);
  }, [isOpen, messages.length, scrollToBottom]);
  const days = useMemo(() => buildBlocks(messages), [messages]);

  const sendMessage = async () => {
    if (readOnly || sendingRef.current) return;

    const chatId = chatRow?.id;
    if (!chatId) return alert("No se encontró chat_id para enviar mensajes.");
    if (!userId) return alert("No se encontró userId para enviar mensajes.");

    const bodyText = String(text || "").trim();
    if (!bodyText) return;

    // ✅ SOLO filtro de insultos/ofensivo (SE PERMITEN teléfonos/WhatsApp/correos/links)
    const v = detectarContenidoNoPermitido(bodyText);

    // intentamos detectar “ofensivo” de forma robusta (por si cambian nombres de flags)
    const hasOffensive =
      !!(v?.hasBadWords ?? v?.hasOffensive ?? v?.hasInsult ?? v?.hasProfanity) ||
      (!!v?.hasViolation && !v?.hasContact); // fallback: si la violación NO es contacto, asumimos ofensivo

    if (hasOffensive) {
      try {
        setText(enmascararContenido(bodyText));
      } catch { /* Conserva el texto si no se puede enmascarar; el envío sigue bloqueado. */ }
      alert("🚫 Tu mensaje contiene lenguaje ofensivo. Por favor ajústalo para poder enviarlo.");
      return;
    }

    sendingRef.current = true;
    const session = messageSessionRef.current;
    let optimisticId;
    try {
      setSending(true);

      // Optimista: aparece inmediatamente
      optimisticId = `optimistic-${crypto.randomUUID()}`;
      const optimisticMsg = {
        id: optimisticId,
        chat_id: chatId,
        sender_id: userId,
        body: bodyText, message: bodyText, content: bodyText, text: bodyText, mensaje: bodyText,
        created_at: new Date().toISOString(),
        _optimistic: true,
      };
      setMessages((prev) => [...prev, optimisticMsg]);
      setText("");
      setTimeout(() => scrollToBottom(true), 0);

      const { data, error } = await safeInsertChatMessage({
        chat_id: chatId,
        sender_id: userId,
        bodyText,
      });

      if (messageSessionRef.current !== session) return;
      if (error) {
        // Revertir si falló
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        setText(bodyText);
        console.log("Error insert chat_messages:", error);
        const msg = String(error?.message || "");
        if (/row level security/i.test(msg) || /permission/i.test(msg)) {
          alert("🚫 No tienes permiso para enviar mensajes (RLS).");
        } else {
          alert("No se pudo enviar. Revisa la consola.");
        }
        return;
      }
      setMessages(previous => {
        const next = mergeChatMessages(previous, [data], optimisticId);
        messagesRef.current = next;
        return next;
      });
      // INSERT returns the persisted row; confirmation does not depend on Realtime.
    } catch (e) {
      if (messageSessionRef.current === session) {
        setMessages(previous => previous.filter(row => row.id !== optimisticId));
        setText(previous => previous || bodyText);
        console.log(e);
        alert("No se pudo enviar el mensaje.");
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!sending) sendMessage();
    }
  };

  const sendChatReport = async () => {
    if(sendingReport)return;
    try {
      if (!userId || !otherUserId) {
        alert("No se pudo identificar al usuario.");
        return;
      }
      const details = String(reportDetails || "").trim();
      if (details.length < 5) {
        alert("Escribe un poco más de detalle (mínimo 5 caracteres).");
        return;
      }
      setSendingReport(true);

      const result=await submitChatReport(supabase,chat?.id,reportReason,details);
      alert(result.alreadyExists?"Tu denuncia de esta conversación ya está pendiente de revisión.":"Denuncia enviada al equipo de administración. Gracias por reportar.");
      setShowReport(false);
      setReportDetails("");
      setReportReason("acoso");
    } catch (e) {
      console.log(e);
      alert(e?.message||"No se pudo enviar la denuncia. Intenta de nuevo.");
    } finally {
      setSendingReport(false);
    }
  };

  if (!isOpen) return null;

  const peerOnline = !meBlocked && !suspended && chatRow?.status === 'open'
    && connectionStatus === 'SUBSCRIBED' && peerPresence?.online === true
    && peerPresence.chatId === chatRow?.id && peerPresence.peerId === resolvedOtherUserId;
  const presenceLabel = peerOnline ? 'Activo en esta conversación' : 'Sin presencia confirmada en esta conversación';
  const canViewPeerReputation = resolvedOtherUserId && String(resolvedOtherUserId) !== String(userId) && !otherUserLoading;

  const price = Number(article?.price ?? article?.precio);
  const availability = Number.isInteger(article?.inventory_available)
    ? `${article.inventory_available} ${article.inventory_available === 1 ? 'unidad disponible' : 'unidades disponibles'}` : null;

  return (
    <div ref={overlayRef} className={integrated ? "member-chat-frame" : "marketplace-chat-overlay fixed inset-0 z-[9999] flex"}>
      {!integrated && <button type="button" onClick={onClose} className="absolute inset-0 bg-black/40" aria-label="Cerrar chat" />}

      <div role={integrated && !compactPanel ? "region" : "dialog"} data-member-chat={integrated || undefined}
        data-mobile-back-block={!!text.trim() || sending || showReport} aria-modal={!integrated || compactPanel ? true : undefined}
        aria-label="Conversación" className="marketplace-surface marketplace-chat relative ml-auto h-full w-full max-w-xl bg-white shadow-2xl border-l border-gray-200 flex flex-col">
        {/* HEADER */}
        <div className="marketplace-chat-header sticky top-0 z-10 bg-white border-b border-gray-100 px-4 py-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            data-mobile-back
            className="h-10 px-3 rounded-2xl bg-gray-100 hover:bg-gray-200 text-xs font-black uppercase"
            aria-label={integrated ? 'Volver a conversaciones' : undefined}
          >
            {integrated ? <ArrowLeft size={18} aria-hidden="true" /> : 'Volver'}
          </button>

          <div className="chat-presence-avatar w-10 h-10 rounded-full bg-gray-100 border border-gray-200 shrink-0">
            <div className="chat-presence-avatar-photo">
              {otherAvatar ? (
                <img
                  key={otherAvatar}
                  src={otherAvatar}
                  referrerPolicy="no-referrer"
                  alt={otherName}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <span className="font-black text-gray-600">{String(otherName || "U").charAt(0).toUpperCase()}</span>
              )}
            </div>
            <span className="chat-presence-dot" data-online={peerOnline ? 'true' : 'false'} role="img" aria-label={presenceLabel} title={presenceLabel} />
          </div>

          <div className="min-w-0 flex-1">
            {canViewPeerReputation ? (
              <button type="button" className="chat-peer-reputation" aria-haspopup="dialog"
                aria-label={`Ver reputación de ${otherName}`} onClick={() => setReputationPeerId(resolvedOtherUserId)}>
                <span className="truncate">{otherName}</span>
                <Star size={14} aria-hidden="true" />
              </button>
            ) : <p className="font-black text-gray-900 truncate">{otherName}</p>}
            <p className="text-[10px] font-black uppercase text-gray-400">
              {estado} {chatClosed ? "· chat cerrado" : ""} {otherRole === 'buyer' ? '· Comprador' : otherRole === 'seller' ? '· Vendedor' : ''}
            </p>
          </div>

          <div ref={setPickupTarget} className="chat-pickup-toolbar" />
          <button type="button" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-200 text-red-700 disabled:opacity-40" aria-label="Denunciar conversación" title="Denunciar conversación" disabled={!chat?.id||!userId||!otherUserId} onClick={()=>setShowReport(true)}><Flag size={18} aria-hidden="true" /></button>
          {readOnly ? (
            <span className="text-[10px] font-black uppercase px-3 py-2 rounded-2xl bg-gray-100 text-gray-600">
              {meBlocked ? "Bloqueado" : "Solo lectura"}
            </span>
          ) : null}
        </div>

        {chatRow?.id && !chatRow.direct_sale && !meBlocked && (
          <ChatPickupAgreement key={`${chatRow.id}_${userId}`} target={pickupTarget} chatId={chatRow.id}
            userId={userId} sellerId={chatRow.seller_id} onActivityChange={onActivityChange}
            canAct={!readOnly && chatRow.status === "open" && estado === "reservado"} />
        )}
        {retention?.chatId===chatRow?.id&&<ChatRetentionNotice status={retention} now={retentionNow}/>}
        {/* CARD ARTÍCULO */}
        <div className="chat-article-wrap px-4 pt-4">
          <div className="marketplace-chat-article rounded-3xl border border-gray-100 bg-gray-50 p-4 flex gap-3">
            <img
              src={getThumb(article)}
              alt="art"
              className="w-14 h-14 rounded-2xl object-cover border border-gray-100 bg-white"
              onError={(e) => {
                if (e.currentTarget.dataset.fallbackApplied) return;
                e.currentTarget.dataset.fallbackApplied = "1";
                e.currentTarget.src = FALLBACK_SVG;
              }}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-black uppercase text-gray-400">Artículo</p>
              <button type="button" className="chat-article-link font-black text-gray-900 truncate" aria-label={`Ver detalle de ${title}`}
                title="Ver detalle del artículo" onClick={() => setShowArticleDescription(true)}>{title}</button>
              <p className="text-xs text-gray-600 mt-1">
                {integrated && Number.isFinite(price) && price > 0 && <strong>{formatCOP(price)} · </strong>}
                {chatClosed ? 'Conversación finalizada' : isEntregado ? 'Transacción cerrada'
                  : integrated && availability !== null ? availability
                  : estado === 'reservado' ? 'Reserva activa' : !integrated || estado === 'disponible' ? 'Disponible' : null}
              </p>
            </div>
          </div>
        </div>

        {/* BANNER ERROR */}
        {String(uiError || "").trim() ? (
          <div className="px-4 pt-4">
            <div className="rounded-3xl border border-yellow-200 bg-yellow-50 p-4">
              <p className="text-xs font-black uppercase text-yellow-800">Aviso</p>
              <p className="text-sm text-yellow-900 mt-1 font-bold leading-snug">{uiError}</p>

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={ensureChatRow}
                  className="px-4 py-2 rounded-2xl bg-gray-900 text-white text-[10px] font-black uppercase"
                  disabled={meBlocked}
                  title={meBlocked ? "Cuenta bloqueada" : "Reintentar"}
                >
                  Reintentar abrir chat
                </button>
                <button
                  type="button"
                  onClick={() => setUiError("")}
                  className="px-4 py-2 rounded-2xl bg-white border border-yellow-200 text-yellow-900 text-[10px] font-black uppercase"
                >
                  Ocultar
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* MENSAJES */}
        <div ref={listRef} data-chat-messages className="min-h-0 flex-1 overflow-auto overscroll-contain px-4 py-4 bg-gray-50">
          {loading ? (
            <div className="py-10 text-center text-gray-500 font-bold">Cargando chat...</div>
          ) : meBlocked ? (
            <div className="py-10 text-center text-gray-500 font-bold">
              🚫 Tu cuenta está bloqueada.
              <br />
              <span className="text-xs font-bold text-gray-400">No puedes usar chats por el momento.</span>
            </div>
          ) : !chatRow?.id ? (
            <div className="py-10 text-center text-gray-500 font-bold">
              Este chat ya no existe o no tienes permiso.
              <br />
              <span className="text-xs font-bold text-gray-400">
                El chat pudo eliminarse al vencer su plazo de conservación o al retirar la publicación.
              </span>

              <div className="mt-4">
                <button
                  type="button"
                  onClick={ensureChatRow}
                  className="px-5 py-3 rounded-3xl bg-gray-900 text-white text-xs font-black uppercase"
                >
                  Reintentar
                </button>
              </div>
            </div>
          ) : days.length === 0 ? (
            <div className="py-10 text-center text-gray-500 font-bold">
              No hay mensajes aún. {readOnly ? "Este chat está en solo lectura." : "Envía el primero."}
            </div>
          ) : (
            <div className="space-y-5">
              {days.map((day, idx) => (
                <div key={`${day.dayLabel}-${idx}`} className="space-y-4">
                  <div className="flex items-center justify-center">
                    <span className="text-[10px] font-black uppercase px-3 py-1 rounded-full bg-gray-200 text-gray-700">
                      {day.dayLabel}
                    </span>
                  </div>

                  {day.blocks.map((block, bIdx) => {
                    const isMe = String(block.sender_id) === String(userId);
                    const last = block.items[block.items.length - 1];

                    return (
                      <div
                        key={`${block.sender_id}-${bIdx}`}
                        className={`flex gap-2 ${isMe ? "justify-end" : "justify-start"}`}
                      >
                        {!isMe ? (
                          <div className="w-8 shrink-0">
                            <div className="w-8 h-8 rounded-full overflow-hidden bg-white border border-gray-200 flex items-center justify-center">
                              {otherAvatar ? (
                                <img
                                  key={otherAvatar}
                                  src={otherAvatar}
                                  referrerPolicy="no-referrer"
                                  alt={otherName}
                                  className="w-full h-full object-cover"
                                  onError={(e) => (e.currentTarget.style.display = "none")}
                                />
                              ) : (
                                <span className="font-black text-gray-600">
                                  {String(otherName || "U").charAt(0).toUpperCase()}
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="w-8 shrink-0" />
                        )}

                        <div className={`max-w-[82%] space-y-1 ${isMe ? "items-end" : "items-start"}`}>
                          {block.items.map((m, i) => {
                            const msgText = m.body || m.message || m.content || m.text || m.mensaje || "";
                            return (
                              <div
                                key={m.id || `${m.created_at}-${i}`}
                                data-own={isMe} className={`marketplace-chat-bubble px-3 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words shadow-sm ${
                                  isMe
                                    ? "bg-forest-green text-white rounded-br-md"
                                    : "bg-white text-gray-800 border border-gray-100 rounded-bl-md"
                                }`}
                              >
                                {msgText}
                              </div>
                            );
                          })}

                          <div className={`text-[10px] font-bold text-gray-400 ${isMe ? "text-right" : "text-left"}`}>
                            {formatTime(last?.created_at)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {isOpen && !['CONNECTING', 'SUBSCRIBED'].includes(connectionStatus) && <p role="status" className="shrink-0 bg-amber-50 px-4 py-2 text-xs text-amber-800">Reconectando el chat. Los mensajes guardados se recuperarán al volver la conexión.</p>}
        <div className="chat-bottom-panel border-t border-gray-100 bg-white">
          {chatRow?.direct_sale && !meBlocked && <ChatSaleInventory key={chatRow.id} chat={chatRow} article={article} userId={userId}
            canAct={!readOnly} pickupTarget={pickupTarget} onActivityChange={onActivityChange} />}
        <div data-chat-composer className="px-4 py-3">
          {readOnly ? (
            <div className="text-center text-xs font-bold text-gray-500">
              {meBlocked
                ? "Tu cuenta está bloqueada. No puedes enviar mensajes."
                : suspended ? 'Tu cuenta está suspendida. Puedes leer la conversación; podrás escribir cuando termine la sanción si la transacción sigue activa.'
                : chatPending ? "Para hablar con el vendedor, él debe aprobar la compra."
                : "Este chat está en solo lectura. No se pueden enviar más mensajes."}
            </div>
          ) : (
            <div className="chat-composer-row flex items-end gap-2">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                aria-label="Mensaje"
                placeholder="Escribe un mensaje..."
                className="min-w-0 flex-1 resize-none rounded-3xl border border-gray-200 bg-gray-50 px-4 py-3 outline-none focus:ring-2 focus:ring-forest-green text-sm"
              />
              <button
                type="button"
                onClick={sendMessage}
                disabled={sending || !String(text || "").trim()}
                className="h-12 px-5 rounded-3xl bg-forest-green text-white font-black uppercase text-xs disabled:opacity-50"
              >
                {sending ? "Enviando..." : "Enviar"}
              </button>
            </div>
          )}
          {!readOnly && <p className="chat-safety-reminder">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>Cuida tus datos: no compartas claves ni códigos. Evita anticipos y verifica el pago antes de entregar.</span>
          </p>}
        </div>
        </div>
      </div>

      {reputationPeerId && reputationPeerId === resolvedOtherUserId && (
        <ReputationDialog title={`Reputación de ${otherName}`} onClose={() => setReputationPeerId(null)}>
          <ReputationDetail userId={reputationPeerId} />
        </ReputationDialog>
      )}
      {showArticleDescription && <ChatArticleDescription article={article} onClose={() => setShowArticleDescription(false)} />}

      {/* MODAL DENUNCIA CHAT */}
      {showReport && (
        <div className="marketplace-overlay fixed inset-0 z-[500] bg-black/40 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-label="Denunciar conversación" className="marketplace-surface marketplace-modal w-full max-w-sm rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="p-4 border-b flex items-center justify-between">
              <div>
                <div className="text-xs font-black uppercase text-gray-500">Denunciar usuario</div>
                <div className="font-black text-gray-900 text-sm mt-1">¿Qué pasó en el chat?</div>
              </div>
              <button
                type="button"
                className="site-icon-close inline-flex items-center justify-center p-2 rounded-xl hover:bg-gray-100"
                onClick={() => setShowReport(false)}
                title="Cerrar"
                aria-label="Cerrar denuncia"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <label htmlFor="chat-report-reason" className="text-[11px] font-black uppercase text-gray-500">Motivo</label>
                <select
                  id="chat-report-reason"
                  className="mt-1 w-full border border-gray-200 rounded-2xl px-3 py-2 text-sm"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                >
                  <option value="acoso">Acoso</option>
                  <option value="estafa">Estafa</option>
                  <option value="ofensivo">Lenguaje ofensivo</option>
                  <option value="spam">Spam</option>
                  <option value="otro">Otro</option>
                </select>
              </div>

              <div>
                <label htmlFor="chat-report-details" className="text-[11px] font-black uppercase text-gray-500">Descripción</label>
                <textarea
                  id="chat-report-details"
                  className="mt-1 w-full border border-gray-200 rounded-2xl px-3 py-2 text-sm min-h-[90px]"
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Cuéntanos qué pasó (se adjuntan los últimos 20 mensajes automáticamente)."
                  maxLength={1000}
                  disabled={sendingReport}
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  className="flex-1 py-2 rounded-2xl border border-gray-200 font-black text-sm hover:bg-gray-50"
                  onClick={() => setShowReport(false)}
                  disabled={sendingReport}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="flex-1 py-2 rounded-2xl bg-red-600 text-white font-black text-sm hover:opacity-90 disabled:opacity-50"
                  onClick={sendChatReport}
                  disabled={sendingReport}
                >
                  {sendingReport ? "Enviando..." : "Enviar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
