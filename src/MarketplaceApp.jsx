import {OfferOptions} from './components/offerContext.js';
import { productCondition } from './components/productCondition.js';
import { formatCOP } from './config/creditPricing.js';
import {createFavoriteRefresh,FAVORITES_CHANGE_KEY} from './components/favoriteRefresh.js';
import { ALL_CITIES, OFFICIAL_SITE_ORIGIN } from './seo/publicSite.js';
import { initialArticleFaq, readPublicPage } from './seo/readPublicPage.js';
import { CATALOG_ORDER, EMPTY_PRICE_RANGE, rememberSearch } from './components/catalogSearch.js';
import { assertArticleEditable } from './supabase/articleEditing.js';
import { isCatalogReservationHidden, isPurchaseReserved } from './components/catalogVisibility.js';
import { cleanCatalogFavorites, favoriteLifecycle, isFavoriteFinished, isFavoriteRestricted } from './components/catalogFavorites.js';
// src/App.jsx
import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useState, useCallback, useRef } from "react";
import { Routes, Route } from "react-router-dom";
import { Clock, Heart, ImageOff, Trash2, Eye, EyeOff, ChevronLeft, ChevronRight, ChevronDown, LayoutGrid, MapPin, SlidersHorizontal, Gift, Tag, Star, BadgeCheck, RotateCcw, Ticket } from "lucide-react";
import { articleShareUrl, sharedArticleId } from "./components/articleShare.js";
import Navbar from "./components/Navbar";
import Footer from './components/Footer.jsx';
import {CatalogPagination,CatalogContinuation} from './seo/CatalogDiscovery.jsx';
import InstallSuggestion from './components/InstallSuggestion.jsx';
import LegalConsentDialog from './components/LegalConsentDialog.jsx';
import { notifyCreditBalance } from './components/creditBalance.js';
import { publicationDeletionStatus, publicationDeletionMessage } from './supabase/publicationDeletion.js';
import FilterSection from "./components/FilterSection";
import ProductCard from "./components/ProductCard";
import useReferralArrival from './supabase/useReferralArrival.js';
import {pickImageSrc} from "./components/productCardImage.js";
import SellerCatalogHeader from './components/SellerCatalogHeader.jsx';
import { localSponsoredInsertionIndex } from './components/localSponsoredPreview.js';
import { useSponsorSlots } from './sponsors/publicSponsors.js';
import { listingCampaignMatches } from './sponsors/listingCampaign.js';
import { cardImageUrl, responsiveArticleImage } from "./imagekit/imageUrls.js";
import usePublicationClock from './components/usePublicationClock.js';
import usePublicArticleFaq from './components/usePublicArticleFaq.js';
import { withoutArticleFaq } from './components/articleFaq.js';
import useDetailScroll from './components/useDetailScroll.js';
import useMobileApp from './components/useMobileApp.js';
import useMobileBackGesture from './components/useMobileBackGesture.js';
import MobileCatalogTools from './components/MobileCatalogTools.jsx';
import { subscribeVisibleCatalog } from './components/catalogSubscription.js';
import { createListingCache } from './components/listingCache.js';
import { readNotificationHistory, writeNotificationHistory, mergeNotificationHistory,
  markNotificationHistoryRead, markNotificationBellRead, NOTIFICATION_STATE_LIMIT } from './components/notificationHistory.js';
import { rememberNotificationSeen, forgetNotificationSeen } from './components/notificationSeen.js';
import { acknowledgeNotificationBell } from './components/notificationBellSync.js';
import { profileNotificationBadges,profileInboxBadges,mergeInboxNotifications,updateInboxNotification,mergeActivitySnapshot,settleMissingNotifications } from './components/profileNotificationBadges.js';
import { subscribeStaffInbox } from './components/staffInboxSignals.js';
import { catalogTopic, dispatchMarketSignal, noticeFromSignal, notificationCounts } from './components/marketSignals.js';
import { isPublicationExpired } from './components/articleLifetime.js';
import { fetchActivityNotifications, publicationExpiryNotifications, activityDestination, CONVERSATION_NOTIFICATION_TYPES } from './components/activityNotifications.js';
import HeroBanner from "./components/HeroBanner";
import FeaturedTicker from "./components/FeaturedTicker";
import SponsorCarousel from "./components/SponsorCarousel";
import SocialBar from './components/SocialBar';
import './components/HomeCatalog.css';
import './components/DesignProposal.css';
import './components/ProfileDesignProposal.css';
import './components/MarketplaceSurfaces.css';
import CategoryIcon from './components/CategoryIcon';
import { transitionSale } from "./supabase/saleTransaction";
import { readArticleContext, donationNotificationTarget, readNotificationChatContext, resolveChatBuyerId, validateTransactionChat } from "./supabase/articleContext";
import { saleDeletionBlocked, isSaleApproved } from './components/articleState.js';
import { queryArticlesWithCondition } from "./supabase/articleQuery";

import useProductTaxonomy from "./data/useProductTaxonomy.js";
import useLocations from "./data/useLocations.js";
import { explicitCatalogCity, readCityPreference, resolveCatalogCity, saveCityPreference } from "./seo/citySelection.js";
import { supabase } from "./supabase/supabaseClient";
import { readAccountProfile, publicationAccessError, articleOwnerMarketPaused } from './supabase/accountProfile.js';
import { searchMetric } from './analytics/metrics.js';
import { recordMarketMetric } from './analytics/publicMetrics.js';


import { crearPostulacionConLimite } from "./supabase/solicitudesService";

const WompiReturnDialog = lazy(()=>import('./components/WompiTopupDialog.jsx'));
const ListingSponsoredCampaign = lazy(() => import('./components/ListingSponsoredCampaign.jsx'));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Terms = lazy(() => import("./pages/Terms"));
const PublishModal = lazy(() => import("./components/PublishModal"));
const AuthModal = lazy(() => import("./components/AuthModal"));
const UserProfile = lazy(() => import("./components/UserProfile"));
const ProductDetail = lazy(() => import("./components/ProductDetail"));
const HowItWorks = lazy(() => import("./components/HowItWorks"));
const ManageArticleModal = lazy(() => import("./components/ManageArticleModal"));
const EditArticleModal = lazy(() => import("./components/EditArticleModal"));
const ChatMessenger = lazy(() => import("./components/ChatMessenger"));

const inferSellerIdFromArticle = (article) => {
  return article?.seller_id || article?.owner_id || article?.usuario_id || null;
};

const safeGetOtherUserId = (uid, chatRow) => {
  const buyerId = chatRow?.buyer_id ?? null;
  const sellerId =
    chatRow?.seller_id ??
    chatRow?.owner_id ??
    chatRow?.usuario_id ??
    chatRow?.sellerUid ??
    null;

  if (String(uid) === String(sellerId)) return buyerId;
  if (String(uid) === String(buyerId)) return sellerId;
  return sellerId || buyerId || null;
};

const readChatByArticuloAndBuyer = async ({ articuloId, buyerId }) => {
  const { data, error } = await supabase
    .from("chats")
    .select("id,articulo_id,buyer_id,seller_id,owner_id,usuario_id,status,created_at,last_message_at")
    .eq("articulo_id", articuloId)
    .eq("buyer_id", buyerId)
    .maybeSingle();

  return { data, error };
};

const ensureChatExists = async ({ article, articuloId, buyerId }) => {
  const sellerId = inferSellerIdFromArticle(article);

  if (!sellerId || !buyerId) {
    return { chat: null, errorMessage: "No se pudo crear chat: falta sellerId o buyerId." };
  }

  const existing = await readChatByArticuloAndBuyer({ articuloId, buyerId });
  if (existing.error) return { chat: null, errorMessage: existing.error.message };
  if (existing.data?.id) return { chat: existing.data, errorMessage: null };
  const assigned = article.buyer_id || article.ganador_id || article.winner_id || article.recipient_id;
  const state = normEstado(article.estado || article.status);
  if (String(assigned || "") !== String(buyerId) || state !== "reservado") {
    return { chat: null, errorMessage: "No hay una reserva activa para crear este chat." };
  }

  const payload1 = { articulo_id: articuloId, seller_id: sellerId, buyer_id: buyerId, status: "open" };
  let upsertErr = null;

  const r1 = await supabase.from("chats").upsert(payload1, { onConflict: "articulo_id,buyer_id" });

  if (r1?.error) {
    upsertErr = r1.error;

    if (r1.error?.message && /Could not find the 'seller_id' column/i.test(r1.error.message)) {
      const payload2 = { articulo_id: articuloId, owner_id: sellerId, buyer_id: buyerId, status: "open" };
      const r2 = await supabase.from("chats").upsert(payload2, { onConflict: "articulo_id,buyer_id" });

      if (r2?.error) {
        upsertErr = r2.error;

        if (r2.error?.message && /Could not find the 'owner_id' column/i.test(r2.error.message)) {
          const payload3 = { articulo_id: articuloId, usuario_id: sellerId, buyer_id: buyerId, status: "open" };
          const r3 = await supabase.from("chats").upsert(payload3, { onConflict: "articulo_id,buyer_id" });
          if (r3?.error) upsertErr = r3.error;
          else upsertErr = null;
        }
      } else {
        upsertErr = null;
      }
    }
  } else {
    upsertErr = null;
  }

  const { data: chatRow, error: readErr } = await readChatByArticuloAndBuyer({ articuloId, buyerId });

  if (!chatRow?.id) {
    const msg = readErr?.message || upsertErr?.message || "No se pudo abrir el chat (no existe o RLS).";
    return { chat: null, errorMessage: msg };
  }

  return { chat: chatRow, errorMessage: null };
};

function DeferredPanel({ active, children }) {
  const [opened, setOpened] = useState(active);
  if (active && !opened) setOpened(true);
  // Keep mounted after first use to preserve drafts and existing close behavior.
  if (!active && !opened) return null;
  return (
    <Suspense fallback={<div role="status" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40"><span className="rounded-lg bg-white px-6 py-4 text-sm font-semibold">Cargando...</span></div>}>
      {children}
    </Suspense>
  );
}

const HOME_QUERY_LIMIT = 100;
const NOTIFICATION_POST_LIMIT = 80;
const NOTIFICATION_MESSAGE_LIMIT = 100;
const NOTIFICATION_REFRESH_MS = 60 * 1000;
const HOME_REFRESH_MS = 10 * 60 * 1000;
const CATALOG_SAVES_KEY = 'mibatute-catalog-saves-v1';
const FAVORITES_LIMIT = 10;

function readCatalogSaves() {
  try {
    const saved = JSON.parse(localStorage.getItem(CATALOG_SAVES_KEY));
    if (Array.isArray(saved?.favorites) && Array.isArray(saved?.searches)) {
      return { ...saved, favorites: saved.favorites.slice(0, FAVORITES_LIMIT) };
    }
  } catch {
    // Storage can be disabled in the browser.
  }
  return { favorites: [], searches: [] };
}

const PUBLICATION_TYPES = [
  { key: "todo", label: "Todas", icon: <LayoutGrid size={16} aria-hidden="true" /> },
  { key: "venta", label: "Ventas", icon: <Tag size={16} aria-hidden="true" /> },
  { key: "destacado", label: "Destacadas", icon: <Star size={16} aria-hidden="true" /> },
  { key: "donacion", label: "Donaciones", icon: <Gift size={16} aria-hidden="true" /> },
];
// ✅ helper: id robusto
function getArticuloId(item) {
  return item?.id || item?.articulo_id || item?.uuid || item?.product_id || null;
}

// ✅ Normaliza estado
function normEstado(v) {
  const s = String(v || "").toLowerCase().trim();
  if (s === "available") return "disponible";
  if (s === "reserved") return "reservado";
  if (s === "delivered") return "entregado";
  return s || "disponible";
}

// ✅ Normaliza tipo publicación (regalo->donacion)
function normTipo(v) {
  const s = String(v || "").toLowerCase().trim();
  if (!s) return "";
  if (s.includes("don")) return "donacion";
  if (s.includes("regal")) return "donacion";
  if (s.includes("venta")) return "venta";
  return s;
}

// ✅ Normaliza strings para comparar (evita fallos por mayúsculas/espacios)
function normStr(v) {
  return String(v ?? "").trim().toLowerCase();
}

// ✅ Lee categoría/subcategoría aunque cambie el nombre de la columna
function getCategoria(item) {
  return (
    item?.category ??
    item?.categoria ??
    item?.categoria_es ??
    item?.category_name ??
    ""
  );
}

function getSubcategoria(item) {
  return (
    item?.subcategory ??
    item?.subcategoria ??
    item?.sub_category ??
    item?.subcategoria_es ??
    item?.subcategory_name ??
    ""
  );
}

// ✅ BLOQUEO REVISIÓN: detecta "en revisión" (soporta varios nombres/campos)
function isInReview(article) {
  const raw = String(
    article?.estado ??
      article?.status ??
      article?.review_status ??
      article?.approval_status ??
      article?.moderation_status ??
      article?.revision_status ??
      ""
  )
    .toLowerCase()
    .trim();

  return (
    raw === "revision" ||
    raw === "revisión" ||
    raw === "en revision" ||
    raw === "en revisión" ||
    raw === "review" ||
    raw === "pending_review" ||
    raw === "pending" ||
    raw === "en_revision" ||
    raw === "under_review"
  );
}

export default function MarketplaceApp() {
  const CATEGORY_TREE = useProductTaxonomy();
  const { ACTIVE_COLOMBIA_DATA: COLOMBIA_DATA, ready: locationsReady } = useLocations();
  const mobileApp = useMobileApp();
  const publicationNow = usePublicationClock();
  const [products, setProducts] = useState([]);

  const [currentUser, setCurrentUser] = useState(null);
  const referralToken = useReferralArrival(Boolean(currentUser));
  const [loading, setLoading] = useState(true);

  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  const [currentView, setCurrentView] = useState("home"); // home | profile | how-it-works
  const catalogProposal = currentView === 'home';
  const [catalogSaves, setCatalogSaves] = useState(readCatalogSaves);
  const [catalogStorageError, setCatalogStorageError] = useState(false);

  const updateCatalogSaves = useCallback((next) => {
    if (next.favorites.length > FAVORITES_LIMIT) {
      alert(`Puedes guardar hasta ${FAVORITES_LIMIT} favoritos en este navegador. Quita uno para guardar otra publicación.`);
      return;
    }
    setCatalogSaves(next);
    try {
      localStorage.setItem(CATALOG_SAVES_KEY, JSON.stringify(next));
      setCatalogStorageError(false);
    } catch {
      setCatalogStorageError(true);
    }
  }, []);

  const [accountFavorites, setAccountFavorites] = useState({ uid: null, items: [] });
  const [favoriteError, setFavoriteError] = useState('');
  const [favoriteReadError, setFavoriteReadError] = useState(null);
  const [refreshFavorites] = useState(() => createFavoriteRefresh(async uid => {
    const result = await supabase.rpc('my_article_favorites');
    if (notificationUidRef.current === uid) {
      setFavoriteReadError(result.error ? { uid, message: 'No se pudieron cargar tus favoritos.' } : null);
    }
    return result;
  }, setAccountFavorites));
  const uidForFavorites = currentUser?.id;
  const favorites = uidForFavorites
    ? (accountFavorites.uid === uidForFavorites ? accountFavorites.items : [])
    : catalogSaves.favorites;

  useEffect(() => {
    if (!uidForFavorites) return;
    let active = true, dirty = false;
    const refresh = () => {
      if (document.hidden) return;
      const force=dirty;
      dirty=false;
      void refreshFavorites(uidForFavorites,{force});
    };
    const changed = event => {
      if (event.key === FAVORITES_CHANGE_KEY && event.newValue?.startsWith(uidForFavorites+':')) {
        dirty=true;
        refresh();
      }
    };
    async function sync() {
      const guest = readCatalogSaves();
      const ids = guest.favorites.map(item => item.id).filter(id => articleShareUrl(id, window.location.href));
      if (ids.length) {
        const { error } = await supabase.rpc('merge_article_favorites', { p_articles: ids });
        if (!active) return;
        if (!error) updateCatalogSaves({ ...readCatalogSaves(), favorites: [] });
        else setFavoriteError('No se pudieron importar los favoritos locales.');
      }
      void refreshFavorites(uidForFavorites,{force:ids.length>0});
    }
    void sync();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('storage',changed);
    return () => {
      active=false;
      void refreshFavorites(null);
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('storage',changed);
    };
  }, [uidForFavorites, refreshFavorites, updateCatalogSaves]);

  useEffect(()=>{
    const sync=event=>{if(event.key===CATALOG_SAVES_KEY)setCatalogSaves(readCatalogSaves());};
    window.addEventListener('storage',sync);
    return()=>window.removeEventListener('storage',sync);
  },[]);

  async function toggleFavorite(favorite, remove) {
    if (!uidForFavorites) {
      updateCatalogSaves({ ...catalogSaves, favorites: remove
        ? favorites.filter(item => item.id !== favorite.id) : [...favorites, favorite] });
      return;
    }
    setFavoriteError('');
    const table = supabase.from('article_favorites');
    const result = remove ? await table.delete().eq('user_id', uidForFavorites).eq('article_id', favorite.id)
      : await table.insert({ user_id: uidForFavorites, article_id: favorite.id });
    if (getActiveUid()!==uidForFavorites) return;
    if (!result.error || result.error.code === '23505') {
      try { localStorage.setItem(FAVORITES_CHANGE_KEY,`${uidForFavorites}:${crypto.randomUUID()}`); }
      catch { /* Other devices can refresh on focus. */ }
    }
    if ((result.error && result.error.code !== '23505') || await refreshFavorites(uidForFavorites,{force:true})) {
      setFavoriteError('No se pudieron actualizar los favoritos.');
    }
  }

  useLayoutEffect(() => {
    if (currentView === 'profile') window.scrollTo({ top: 0, behavior: 'instant' });
  }, [currentView]);

  const mobileViewHistory = useRef(['home']);
  useEffect(() => {
    const history = mobileViewHistory.current;
    if (currentView === 'home') mobileViewHistory.current = ['home'];
    else if (history.at(-1) !== currentView) history.push(currentView);
  }, [currentView]);
  const goBackOnMobile = useCallback(() => {
    const history = mobileViewHistory.current;
    if (history.length > 1) history.pop();
    setCurrentView(history.at(-1) || 'home');
  }, []);
  useMobileBackGesture(mobileApp && window.location.pathname === '/', currentView !== 'home' ? goBackOnMobile : null);
  const [mobileProfileHeader, setMobileProfileHeader] = useState(null);
  const [mobileSearchHeader, setMobileSearchHeader] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [faqRevision, setFaqRevision] = useState(0);
  const openFaqArticle = useRef(null);
  openFaqArticle.current = selectedProduct?.id;
  const invalidateOpenFaq = useCallback(articleId => {
    if (openFaqArticle.current && (!articleId || articleId === openFaqArticle.current)) {
      setFaqRevision(previous => previous + 1);
    }
  }, []);
  useEffect(() => {
    const favorites = cleanCatalogFavorites(catalogSaves.favorites,
      selectedProduct ? [...products, selectedProduct] : products, publicationNow, { retainUnavailable: true });
    if (favorites !== catalogSaves.favorites) updateCatalogSaves({ ...catalogSaves, favorites });
  }, [catalogSaves, products, selectedProduct, publicationNow, updateCatalogSaves]);
  const seoPage=readPublicPage(window.location.pathname);
  const sharedArticleRef = useRef(sharedArticleId(window.location.href));
  const [sharedArticleError, setSharedArticleError] = useState("");
  const directArticleRef=useRef(null);
  useEffect(()=>{
    directArticleRef.current=seoPage?.article?.id===selectedProduct?.id ? selectedProduct?.id : null;
  },[seoPage?.article?.id,selectedProduct?.id]);
  const viewedArticleId = selectedProduct && currentUser?.id !== (selectedProduct.owner_id || selectedProduct.usuario_id) ? selectedProduct.id : null;
  useEffect(() => {
    if (!viewedArticleId || document.visibilityState !== 'visible') return;
    const timer = setTimeout(() => {
      if (document.visibilityState === 'visible') recordMarketMetric({ kind:'view',id:viewedArticleId });
    }, 1000);
    return () => clearTimeout(timer);
  }, [viewedArticleId]);
  useDetailScroll(!!selectedProduct);

  function openCatalogArticle(item) {
    rememberSearch(searchTerm);
    if (!isUserBlocked) {
      setFaqRevision(previous => previous + 1);
      setSelectedProduct(item);
    }
  }

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedSeller, setSelectedSeller] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(seoPage?.filters?.category ?? "Todo");
  const [selectedSubcategory, setSelectedSubcategory] = useState(seoPage?.filters?.subcategory ?? "");
  const [expandedCategory, setExpandedCategory] = useState(null);

  const [rememberedCity, setRememberedCity] = useState(readCityPreference);
  const [manualCity, setManualCity] = useState('');
  const seoContinuation=seoPage?.pagination?.page > 1 && currentView === 'home' && !manualCity;
  const cityReady = locationsReady && !loading;
  const selectedCity = resolveCatalogCity({
    cities: COLOMBIA_DATA, manualCity,
    explicitCity: explicitCatalogCity(seoPage, new URL(window.location.href)),
    rememberedCity, profileCity: currentUser?.ciudad, ipCity: seoPage?.ipCity,
    allowAll: !!seoPage?.filters?.category,
  });
  const setSelectedCity = city => {
    setManualCity(city);
    setRememberedCity(city);
    saveCityPreference(city);
  };
  const [preferredLocality, setSelectedLocality] = useState("Todas");
  const selectedLocality = COLOMBIA_DATA.find(row=>row.city===selectedCity)?.localities.includes(preferredLocality)
    ? preferredLocality : "Todas";

  const [offers,setOffers]=useState(false);
  const showOffersFilter = !selectedSeller && (selectedCategory !== 'Todo' || !!selectedSubcategory
    || !!explicitCatalogCity(seoPage, new URL(window.location.href)) || !!manualCity && manualCity !== ALL_CITIES);
  useEffect(() => {
    if (!showOffersFilter) setOffers(false);
  }, [showOffersFilter]);
  const [quickTipo, setQuickTipo] = useState("todo"); // todo | donacion | venta | destacado
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [minCondition, setMinCondition] = useState(0);
  const [conditionDraft, setConditionDraft] = useState(0);
  const draftCondition = conditionDraft > 0 ? productCondition(conditionDraft) : null;
  const [hiddenAdsOwnerId, setHiddenAdsOwnerId] = useState(null);
  const [sortOrder, setSortOrder] = useState("random");
  const [priceRange,setPriceRange] = useState(EMPTY_PRICE_RANGE);
  const [mobileCatalog, setMobileCatalog] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const update = () => setMobileCatalog(media.matches);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, []);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [featuredSeed] = useState(() => String(Math.random()));
  const [pageSelection, setPageSelection] = useState({ key: "", page: 1 });
  const [homePage, setHomePage] = useState({ ids: [], featuredIds: [], total: 0, page: 1 });
  const [homeBusy, setHomeBusy] = useState(true);
  const [homeError, setHomeError] = useState("");
  const [catalogChanged, setCatalogChanged] = useState(false);
  const catalogVersionRef = useRef(0);
  const realtimeReadyRef = useRef(false);
  const [realtimeStatus, setRealtimeStatus] = useState("CONNECTING");
  const [realtimeRevision, setRealtimeRevision] = useState(0);
  const reconnectTimerRef = useRef(null);
  const homeRequestRef = useRef(0);
  const homeSearchAbort = useRef(null);
  const listingCacheRef = useRef(null);
  if (!listingCacheRef.current) listingCacheRef.current = createListingCache();
  const personalArticlesRef = useRef({ uid: null, rows: null });
  const listingRef = useRef(null);
  const hasCatalogFilters = selectedCategory !== 'Todo' || !!selectedSubcategory || selectedLocality !== 'Todas'
    || offers || quickTipo !== 'todo' || onlyVerified || minCondition > 0 || sortOrder !== 'random' || !!selectedSeller || !!priceRange.minPrice || !!priceRange.maxPrice
    || (!!currentUser?.id && hiddenAdsOwnerId === currentUser.id);
  const resetCatalogFilters = () => {
    setSelectedCategory('Todo');setSelectedSubcategory('');setExpandedCategory(null);
    setOffers(false);setSelectedLocality('Todas');setQuickTipo('todo');setOnlyVerified(false);
    setMinCondition(0);setConditionDraft(0);setSortOrder('random');setPriceRange(EMPTY_PRICE_RANGE);setHiddenAdsOwnerId(null);
    setSelectedSeller(null);setPageSelection({key:'',page:1});
  };

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const listingCampaigns = useSponsorSlots('listing', {city:selectedCity,locality:selectedLocality,category:selectedCategory}, cityReady && currentView==='home' && !selectedSeller);
  const mobileListing = mobileCatalog || mobileApp;
  const visibleCampaigns = listingCampaigns.filter(campaign => (!mobileListing || campaign.badge !== 'desktop-local-preview') && listingCampaignMatches(campaign, debouncedSearch))
    .slice(0, mobileListing ? 1 : 2);
  const sponsorSlotCount = visibleCampaigns.length;
  const homeFilters = useMemo(() => ({
    offers, sellerId: selectedSeller?.id || null,
    ...priceRange,
    search: debouncedSearch, category: selectedCategory, subcategory: selectedSubcategory,
    city: selectedCity, locality: selectedLocality, kind: quickTipo, onlyActive: false, onlyVerified, minCondition,
    hideOwn: !!currentUser?.id && hiddenAdsOwnerId === currentUser.id, sort: sortOrder, featuredSeed,
    layout: mobileListing ? 'mobile' : 'desktop',
    desktopPageSize: mobileListing ? 12 - sponsorSlotCount : 20 - sponsorSlotCount, mobilePageRows: mobileApp ? 10 : 4, mobileUniformGrid: true,
  }), [debouncedSearch, selectedCategory, selectedSubcategory, selectedCity, selectedLocality,
    offers, quickTipo, onlyVerified, minCondition, hiddenAdsOwnerId, sortOrder, priceRange, featuredSeed, currentUser?.id, mobileListing, mobileApp, sponsorSlotCount, selectedSeller]);
  const homeFilterKey = JSON.stringify([homeFilters, currentUser?.id]);
  useEffect(() => {
    if (!cityReady || seoContinuation || homeBusy || homeError || searchTerm !== debouncedSearch || currentView !== 'home' || document.visibilityState !== 'visible') return;
    const timer = setTimeout(() => {
      if (document.visibilityState === 'visible') recordMarketMetric(searchMetric(homeFilters, homePage.total));
    }, 1200);
    return () => clearTimeout(timer);
  }, [homeFilters, homePage.total, homeBusy, homeError, searchTerm, debouncedSearch, currentView, seoContinuation, cityReady]);
  // Reset even when returning to a filter combination visited on another page.
  if (pageSelection.key !== homeFilterKey) {
    setPageSelection({ key: homeFilterKey, page: 1 });
  }
  const requestedPage = pageSelection.key === homeFilterKey ? pageSelection.page : 1;

  const [isManageOpen, setIsManageOpen] = useState(false);
  const [manageArticle, setManageArticle] = useState(null);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editArticle, setEditArticle] = useState(null);
  const [editInventoryOnly, setEditInventoryOnly] = useState(false);


  // ✅ Chat global
  const [chatOpen, setChatOpen] = useState(null);
  const draftSession = useMemo(() => ({ userId: currentUser?.id, drafts: new Map() }), [currentUser?.id]);
  const chatOpenRequest = useRef(0);
  const integratedChatRequest = useRef(0);
  const closeIntegratedChat = useCallback(() => {
    integratedChatRequest.current++;
    setChatOpen(current => current?.integrated ? null : current);
  }, []);
  useEffect(() => {
    if (currentView !== 'profile') closeIntegratedChat();
  }, [currentView, closeIntegratedChat]);
  const [mobileCreditsUser, setMobileCreditsUser] = useState(null);
  const [wompiReturn,setWompiReturn]=useState(()=>{
    const query=new URLSearchParams(window.location.search);
    const fromCheckout = query.get('wompi_return')==='1';
    const hosted = window.location.origin===OFFICIAL_SITE_ORIGIN
      && import.meta.env.VITE_WOMPI_HOSTED_SANDBOX==='true'
      && (fromCheckout||query.get('wompi_sandbox')==='1');
    return fromCheckout||hosted ? {hosted,reference:query.get('reference'),transactionId:query.get('id')} : null;
  });
  // chatOpen = { article, chat, otherUserId, role, errorMessage? }

  // ✅ Notificaciones
  const [notifChatCount, setNotifChatCount] = useState(0);
  const [notifProfileCount, setNotifProfileCount] = useState(0);
  // notifByArticulo[id] = { unreadChats, newSolicitudes, pendingVentas, total }
  const [notifByArticulo, setNotifByArticulo] = useState({});
  // ✅ lista para dropdown (Navbar)
  const [notifications, setNotifications] = useState([]);
  const notificationsRef = useRef([]);
  const historyUidRef = useRef(null);
  const notificationUidRef = useRef(null);
  const notificationRefreshRef = useRef({ uid: null, at: 0, pending: null });
  const activityRefreshRef = useRef({ uid: null, at: 0, pending: null, items: [] });
  const [profileNotificationTarget, setProfileNotificationTarget] = useState(null);
  const [emailDestination, setEmailDestination] = useState(() => new URLSearchParams(window.location.search).get('aviso'));
  useEffect(() => {
    const target = {
      mensajes: { tab: 'buzon', inboxView: 'users' },
      ventas: { tab: 'ventas' },
      compras: { tab: 'rescates' },
      buzon: { tab: 'buzon', inboxView: 'system' },
      publicaciones: { tab: 'publicaciones' },
      creditos: { tab: 'creditos' },
      cuenta: { tab: 'datos' },
    }[emailDestination];
    if (loading || !Object.hasOwn({mensajes:1,buzon:1,publicaciones:1,creditos:1,cuenta:1,ventas:1,compras:1},emailDestination)) return;
    if (!currentUser?.id) { setIsAuthOpen(true); return; }
    const purchaseChatId = new URLSearchParams(window.location.search).get('solicitud');
    setProfileNotificationTarget(purchaseChatId && /^[a-f0-9-]{36}$/i.test(purchaseChatId) ? {...target,purchaseChatId} : target);
    setCurrentView('profile');
    const url = new URL(window.location.href);
    url.searchParams.delete('aviso');
    url.searchParams.delete('solicitud');
    window.history.replaceState(window.history.state,'',url);
    setEmailDestination(null);
  }, [loading,currentUser?.id,emailDestination]);
  const [inboxRevision,setInboxRevision]=useState(0);

  const saveNotificationHistory = useCallback((items, uid) => {
    if (!uid || uid !== notificationUidRef.current) return;
    const next = rememberNotificationSeen(localStorage, uid, items);
    notificationsRef.current = next;
    historyUidRef.current = uid;
    writeNotificationHistory(localStorage, uid, next);
    setNotifications(next);
    const counts = notificationCounts(next);
    setNotifChatCount(counts.chats);
    setNotifProfileCount(counts.profile);
    setNotifByArticulo(counts.byArticle);
  }, []);

  const syncInboxNotifications = useCallback((uid, messages, startedAt) => {
    if (uid !== notificationUidRef.current) return;
    saveNotificationHistory(mergeInboxNotifications(historyUidRef.current === uid ? notificationsRef.current : [], messages, startedAt), uid);
  }, [saveNotificationHistory]);
  const removedSupportRef=useRef({uid:null,ids:new Set()});
  const syncInboxReceipt = useCallback((uid, receiptId, action, kind, throughAt=null) => {
    if (uid !== notificationUidRef.current || historyUidRef.current !== uid) return;
    if (action === 'unread') forgetNotificationSeen(localStorage, uid, receiptId, kind);
    if(kind==='support'&&action==='delete'){
      if(removedSupportRef.current.uid!==uid)removedSupportRef.current={uid,ids:new Set()};
      removedSupportRef.current.ids.add(String(receiptId));
    }
    saveNotificationHistory(updateInboxNotification(notificationsRef.current, receiptId, action, kind, throughAt), uid);
  }, [saveNotificationHistory]);

  const markRecentNotificationsRead = useCallback(criteria => {
    const uid = notificationUidRef.current;
    if (!uid) return;
    const previous = notificationsRef.current;
    const next = markNotificationHistoryRead(previous, criteria, NOTIFICATION_STATE_LIMIT);
    saveNotificationHistory(next, uid);
  }, [saveNotificationHistory]);

  const getActiveUid = useCallback(() => currentUser?.id === notificationUidRef.current ? currentUser.id : null, [currentUser?.id]);
  const isUserBlocked = !!(currentUser?.is_blocked || currentUser?.bloqueado);
  const publicFaqId = !isUserBlocked && !isInReview(selectedProduct) && selectedProduct?.id;
  const initialFaq = initialArticleFaq(seoPage, publicFaqId, faqRevision);
  const publicFaq = usePublicArticleFaq(supabase, publicFaqId, currentUser?.id, faqRevision, initialFaq);


  // =========================================================
  // ✅ LocalStorage helpers (visto/no visto por chat y por solicitudes)
  // =========================================================

  const lsKeyChats = useCallback((uid) => `mb_seen_chats_${uid}`, []);
  const lsKeyPosts = useCallback((uid) => `mb_seen_posts_${uid}`, []);

  const readSeenMap = (key) => {
    try {
      const raw = localStorage.getItem(key);
      const obj = raw ? JSON.parse(raw) : {};
      return obj && typeof obj === "object" ? obj : {};
    } catch {
      return {};
    }
  };

  const writeSeenMap = (key, mapObj) => {
    try {
      localStorage.setItem(key, JSON.stringify(mapObj || {}));
    } catch { /* Optional state unavailable. */ }
  };

  const markAllNotificationsRead=async()=>{
    const uid=getActiveUid();
    if(!uid||historyUidRef.current!==uid)return;
    const snapshot=notificationsRef.current.filter(item=>!item.read&&!item.bellRead&&item.unreadCount>0);
    if(!snapshot.length)return;
    try { await acknowledgeNotificationBell(supabase, snapshot); }
    catch (error) { alert(error.message); return; }
    if (uid !== notificationUidRef.current || historyUidRef.current !== uid) return;
    saveNotificationHistory(markNotificationBellRead(notificationsRef.current,snapshot),uid);
  };

  const markChatSeen = useCallback(
    (chatId, through = new Date().toISOString()) => {
      const uid = getActiveUid();
      if (!uid || !chatId) return;
      const key = lsKeyChats(uid);
      const map = readSeenMap(key);
      map[String(chatId)] = through;
      writeSeenMap(key, map);
      markRecentNotificationsRead({ chatId, through });
    },
    [getActiveUid, lsKeyChats, markRecentNotificationsRead]
  );

  const markSolicitudesSeenForArticulo = useCallback(
    (articuloId, through = new Date().toISOString()) => {
      const uid = getActiveUid();
      if (!uid || !articuloId) return;
      const key = lsKeyPosts(uid);
      const map = readSeenMap(key);
      if (!(Date.parse(map[String(articuloId)]) >= Date.parse(through))) map[String(articuloId)] = through;
      writeSeenMap(key, map);
      markRecentNotificationsRead({ articleId: articuloId, through: map[String(articuloId)] });
    },
    [getActiveUid, lsKeyPosts, markRecentNotificationsRead]
  );

  // =========================================================
  // ✅ CHATS: helpers robustos (seller_id / owner_id / usuario_id)
  // =========================================================

  // =========================================================
  // ✅ Notificaciones: cargar y calcular globos + lista dropdown
  // =========================================================

  const buildArticleThumb = (article) => {
    if (!article) return "";
    const img =
      article.image_url ||
      article.imagen_url_principal ||
      (Array.isArray(article.imagenes) ? article.imagenes?.[0] : null) ||
      (Array.isArray(article.imagenes_db) ? article.imagenes_db?.[0] : null) ||
      "";
    return img || "";
  };

  // ✅ chats fetch robusto (seller_id -> owner_id -> usuario_id)
  const fetchChatsForUid = useCallback(async (uid) => {
    let res = await supabase
      .from("chats")
      .select("id, articulo_id, buyer_id, seller_id, status, created_at, last_message_at")
      .or(`buyer_id.eq.${uid},seller_id.eq.${uid}`)
      .order('last_message_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }).limit(50);

    if (res?.error?.message && /Could not find the 'seller_id' column/i.test(res.error.message)) {
      res = await supabase
        .from("chats")
        .select("id, articulo_id, buyer_id, owner_id, status, created_at, last_message_at")
        .or(`buyer_id.eq.${uid},owner_id.eq.${uid}`)
        .order('last_message_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }).limit(50);
    }

    if (res?.error?.message && /Could not find the 'owner_id' column/i.test(res.error.message)) {
      res = await supabase
        .from("chats")
        .select("id, articulo_id, buyer_id, usuario_id, status, created_at, last_message_at")
        .or(`buyer_id.eq.${uid},usuario_id.eq.${uid}`)
        .order('last_message_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }).limit(50);
    }

    return { data: Array.isArray(res?.data) ? res.data : [], error: res?.error || null };
  }, []);

  // ✅ Ref espejo de products — loadNotifications lo lee sin crear dependencia circular
  const productsRef = useRef([]);
  useEffect(() => { productsRef.current = products; }, [products]);

  const loadActivityNotifications = useCallback(async function loadActivity({ force = false } = {}) {
    const uid = getActiveUid();
    if (!uid) return [];
    const cache = activityRefreshRef.current;
    if (cache.uid === uid && cache.pending) {
      if (force) cache.dirty = true;
      return cache.pending;
    }
    if (!force && cache.uid === uid && Date.now() - cache.at < NOTIFICATION_REFRESH_MS) return cache.items;
    const pending = (async () => {
      try {
        const snapshotStartedAt=Date.now();
        const snapshot = await fetchActivityNotifications(supabase, uid);
        const incoming=snapshot.filter(item=>item.receipt_kind!=='support'||removedSupportRef.current.uid!==uid||!removedSupportRef.current.ids.has(String(item.receipt_id)));
        if (notificationUidRef.current !== uid) return [];
        const latestReads = readSeenMap(lsKeyChats(uid));
        const items = incoming.map(item => CONVERSATION_NOTIFICATION_TYPES.has(item.type)
          && Date.parse(latestReads[String(item.chat_id)] || '') >= Date.parse(item.created_at)
          ? { ...item, read: true, unreadCount: 0 } : item);
        if(items.some(item=>item.receipt_kind==='staff'&&!notificationsRef.current.some(previous=>previous.receipt_kind==='staff'&&previous.receipt_id===item.receipt_id)))setInboxRevision(value=>value+1);
        saveNotificationHistory(mergeActivitySnapshot(notificationsRef.current,items,snapshotStartedAt), uid);
        return items;
      } catch (error) {
        console.error('No se pudo actualizar la actividad de notificaciones:', error);
        return cache.uid === uid ? cache.items : [];
      }
    })();
    activityRefreshRef.current = { uid, at: 0, pending, items: cache.uid === uid ? cache.items : [] };
    const items = await pending;
    if (activityRefreshRef.current.pending === pending && notificationUidRef.current === uid) {
      const changedDuringRead = activityRefreshRef.current.dirty;
      activityRefreshRef.current = { uid, at: Date.now(), pending: null, items };
      if (changedDuringRead) return loadActivity({ force: true });
    }
    return items;
  }, [getActiveUid, saveNotificationHistory, lsKeyChats]);

  const loadNotifications = useCallback(async ({ reuseCached = false } = {}) => {
    const uid = getActiveUid();
    if (!uid) {
      setNotifChatCount(0);
      setNotifProfileCount(0);
      setNotifByArticulo({});
      setNotifications([]);
      return;
    }
    const refresh = notificationRefreshRef.current;
    if (refresh.uid === uid && refresh.pending) return refresh.pending;
    if (reuseCached && refresh.uid === uid && Date.now() - refresh.at < NOTIFICATION_REFRESH_MS) return;
    const pending = (async () => {

    // ✅ Usa ref en vez de closure sobre products — rompe la dependencia circular
    const snapshotStartedAt = Date.now();
    const sourceScopes = [];
    const currentProducts = productsRef.current;

    // Para títulos/imagenes rápidos
    const articleById = Object.fromEntries((currentProducts || []).map((p) => [String(getArticuloId(p) || ""), p]));

    const activityItems = await loadActivityNotifications({ force: !reuseCached });
    const dropdownItems = [...activityItems, ...publicationExpiryNotifications(currentProducts, uid)];
    sourceScopes.push({ type:'venta', field:'articulo_id', ids:currentProducts.map(getArticuloId).filter(Boolean) });
    const personal = personalArticlesRef.current;
    if (personal.uid === uid && personal.rows && personal.rows.length < HOME_QUERY_LIMIT) {
      const existing = new Set(personal.rows.map(row => String(getArticuloId(row))));
      for (const type of ['postulacion','venta']) sourceScopes.push({ type, field:'articulo_id',
        ids:notificationsRef.current.filter(item => item.type === type && !existing.has(String(item.articulo_id))).map(item => item.articulo_id) });
    }

    // 1) Ventas pendientes (desde products ya cargados)
    try {
      const mine = (currentProducts || []).filter((p) => String(p?.owner_id || p?.usuario_id || "") === String(uid));
      for (const it of mine) {
        const estado = normEstado(it?.estado || it?.status || "");
        const tipo = normTipo(it?.mode || it?.tipo || "");
        const buyerId = it?.buyer_id || it?.buyerId || null;
        const artId = getArticuloId(it);

        if (tipo === "venta" && estado === "reservado" && buyerId) {
          const approved = isSaleApproved(it);


          dropdownItems.push({
            id: `venta-${String(artId)}`,
            type: "venta",
            articulo_id: artId,
            buyer_id: buyerId,
            created_at: it?.reserved_at || it?.updated_at || it?.created_at || new Date().toISOString(),
            title: approved ? 'Venta en curso' : "Venta pendiente",
            subtitle: `${it?.title || it?.titulo || "Artículo"} · ${approved ? 'Compra aprobada.' : 'Solicitud de compra recibida.'}`,
            thumb: buildArticleThumb(it),
            read: approved,
            unreadCount: approved ? 0 : 1,
          });
        }
      }
    } catch { /* Optional state unavailable. */ }

    // 2) Solicitudes nuevas (postulaciones) para MIS artículos
    const solicitudesAgg = {}; // { [artId]: { count, latestAt } }
    try {
      const myArticuloIds = Array.from(
        new Set(
          (currentProducts || [])
            .filter((p) => String(p?.owner_id || p?.usuario_id || "") === String(uid))
            .map((p) => getArticuloId(p))
            .filter(Boolean)
        )
      );

      if (myArticuloIds.length) {
        const seenKey = lsKeyPosts(uid);
        const seenMap = readSeenMap(seenKey);

        const { data: posts, error: postErr } = await supabase
          .from("postulaciones")
          .select("id, articulo_id, created_at")
          .in("articulo_id", myArticuloIds)
          .order("created_at", { ascending: false })
          .limit(NOTIFICATION_POST_LIMIT);

        if (!postErr && Array.isArray(posts)) {
          sourceScopes.push({ type:'postulacion', field:'articulo_id', ids:myArticuloIds,
            oldest: posts.length < NOTIFICATION_POST_LIMIT ? 0 : Math.min(...posts.map(row => Date.parse(row.created_at))) });
          for (const p of posts) {
            const artId = p?.articulo_id;
            const createdAtMs = p?.created_at ? new Date(p.created_at).getTime() : 0;
            const seenAtStr = seenMap[String(artId)];
            const seenAtMs = seenAtStr ? new Date(seenAtStr).getTime() : 0;
            solicitudesAgg[String(artId)] = solicitudesAgg[String(artId)] || { count: 0, unread: 0, latestAt: 0 };
            solicitudesAgg[String(artId)].count += 1;
            solicitudesAgg[String(artId)].latestAt = Math.max(solicitudesAgg[String(artId)].latestAt, createdAtMs);

            if (createdAtMs && createdAtMs > seenAtMs) {
              solicitudesAgg[String(artId)].unread += 1;
            }
          }
        }
      }
    } catch { /* Optional state unavailable. */ }

    // push solicitudes agg a dropdown
    try {
      for (const [artIdStr, agg] of Object.entries(solicitudesAgg)) {
        const art = articleById[artIdStr];
        const title = art?.title || art?.titulo || "Tu publicación";
        dropdownItems.push({
          id: `post-${artIdStr}`,
          type: "postulacion",
          articulo_id: art?.id || Number(artIdStr) || artIdStr,
          created_at: new Date(agg.latestAt || Date.now()).toISOString(),
          title: "Solicitudes recibidas",
          subtitle: `${agg.count} solicitud(es) en: ${title}.`,
          thumb: buildArticleThumb(art),
          read: agg.unread === 0,
          unreadCount: agg.unread,
        });
      }
    } catch { /* Optional state unavailable. */ }

    // 3) Mensajes no vistos (chat_messages) usando seenMap por chatId
    const unreadChatAgg = {}; // { [chatId]: { count, latestAt, chatRow } }

    try {
      const chatsRes = await fetchChatsForUid(uid);
      const chats = Array.isArray(chatsRes?.data) ? chatsRes.data : [];
      const chatIds = chats.map((c) => c?.id).filter(Boolean);
      if (!chatsRes.error && chats.length < 50) {
        const available = new Set(chatIds.map(String));
        sourceScopes.push({ type:'chat', field:'chat_id', ids:notificationsRef.current
          .filter(item => item.type === 'chat' && !available.has(String(item.chat_id))).map(item => item.chat_id) });
      }

      if (chatIds.length) {
        const seenKey = lsKeyChats(uid);
        const seenMap = readSeenMap(seenKey);

        const [{ data: msgs, error: msgErr }, { data: reads, error: readErr }] = await Promise.all([supabase
          .from("chat_messages")
          .select("id, chat_id, sender_id, created_at")
          .in("chat_id", chatIds)
          .neq('sender_id', uid)
          .order("created_at", { ascending: false })
          .limit(NOTIFICATION_MESSAGE_LIMIT),
          supabase.from('chat_reads').select('chat_id,last_read_at').eq('user_id',uid).in('chat_id',chatIds)]);
        if (!readErr) for (const row of reads || []) {
          if (Date.parse(row.last_read_at) > Date.parse(seenMap[String(row.chat_id)] || '1970-01-01'))
            seenMap[String(row.chat_id)] = row.last_read_at;
        }
        if (!readErr) {
          const latestSeen = readSeenMap(seenKey);
          for (const [chatId, at] of Object.entries(latestSeen))
            if (Date.parse(at) > Date.parse(seenMap[chatId] || '1970-01-01')) seenMap[chatId] = at;
          writeSeenMap(seenKey,seenMap);
        }

        if (!msgErr && Array.isArray(msgs)) {
          sourceScopes.push({ type:'chat', field:'chat_id', ids:chatIds,
            oldest:msgs.length < NOTIFICATION_MESSAGE_LIMIT ? 0 : Math.min(...msgs.map(row => Date.parse(row.created_at))) });
          const chatById = Object.fromEntries(chats.map((c) => [String(c.id), c]));

          for (const m of msgs) {
            const chatId = m?.chat_id;
            const senderId = m?.sender_id;
            if (!chatId) continue;
            if (String(senderId) === String(uid)) continue;

            const createdAt = m?.created_at ? new Date(m.created_at).getTime() : 0;
            const seenAtStr = seenMap[String(chatId)];
            const seenAt = seenAtStr ? new Date(seenAtStr).getTime() : 0;
            unreadChatAgg[String(chatId)] = unreadChatAgg[String(chatId)] || {
              count: 0, unread: 0, latestAt: 0, chatRow: chatById[String(chatId)] || null,
            };
            unreadChatAgg[String(chatId)].count += 1;
            unreadChatAgg[String(chatId)].latestAt = Math.max(unreadChatAgg[String(chatId)].latestAt, createdAt);

            if (createdAt && createdAt > seenAt) {
              unreadChatAgg[String(chatId)].unread += 1;
            }
          }
        }

        for (const [chatIdStr, agg] of Object.entries(unreadChatAgg)) {
          const chatRow = agg.chatRow;
          const artId = chatRow?.articulo_id;
          const art = articleById[String(artId)];
          const artTitle = art?.title || art?.titulo || "Artículo";

          dropdownItems.push({
            id: `chat-${chatIdStr}`,
            type: "chat",
            chat_id: chatRow?.id,
            articulo_id: artId,
            buyer_id: chatRow?.buyer_id,
            created_at: new Date(agg.latestAt || Date.now()).toISOString(),
            title: "Mensajes recibidos",
            subtitle: `${agg.count} mensaje(s) en: ${artTitle}.`,
            thumb: buildArticleThumb(art),
            read: agg.unread === 0,
            unreadCount: agg.unread,
          });
        }
      }
    } catch { /* Optional state unavailable. */ }

    // 4) Elegido como ganador de donación/rescate
    try {
      const lsKeyGanador = `mb_seen_ganador_${uid}`;
      const seenGanador = readSeenMap(lsKeyGanador);
      const allProducts = Array.isArray(currentProducts) ? currentProducts : [];
      for (const p of allProducts) {
        const ganadorId = p?.ganador_id || p?.winner_id || p?.winnerUid || p?.recipient_id || null;
        if (!ganadorId || String(ganadorId) !== String(uid)) continue;
        const tipo = normTipo(p?.mode || p?.tipo || "");
        if (tipo === "venta") continue; // ventas ya se manejan arriba
        const estado = normEstado(p?.estado || p?.status || "");
        if (estado !== "reservado" && estado !== "entregado") continue;
        const artId = getArticuloId(p);
        if (!artId) continue;
        if ([...activityItems, ...notificationsRef.current].some(item => item.type === 'donation_accepted'
          && String(item.articulo_id) === String(artId))) continue;
        const updatedAt = p?.reserved_at || p?.updated_at || p?.created_at || new Date().toISOString();
        const updatedMs = new Date(updatedAt).getTime();
        const seenMs = seenGanador[String(artId)] ? new Date(seenGanador[String(artId)]).getTime() : 0;
        dropdownItems.push({
          id: `ganador-${String(artId)}`,
          type: "ganador",
          articulo_id: artId,
          created_at: updatedAt,
          title: "¡Fuiste elegido! 🎉",
          subtitle: `${p?.titulo || p?.title || "Artículo"} — Abre el chat para coordinar la entrega.`,
          thumb: buildArticleThumb(p),
          read: updatedMs <= seenMs,
          unreadCount: updatedMs > seenMs ? 1 : 0,
        });
      }
    } catch { /* Optional state unavailable. */ }

    const sortedDropdown = [...dropdownItems].sort((a, b) => {
      const ta = a?.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b?.created_at ? new Date(b.created_at).getTime() : 0;
      return tb - ta;
    });

    if (notificationUidRef.current !== uid) return;
    const latestChatReads = readSeenMap(lsKeyChats(uid));
    const latestPostReads = readSeenMap(lsKeyPosts(uid));
    for (const item of sortedDropdown) {
      const seen = item.type === 'chat' ? latestChatReads[String(item.chat_id)]
        : item.type === 'postulacion' ? latestPostReads[String(item.articulo_id)] : null;
      if (!seen || Date.parse(seen) < Date.parse(item.created_at) || item.read) continue;
      item.read = true;
      item.unreadCount = 0;
    }
    const settled = sourceScopes.reduce((previous, scope) => settleMissingNotifications(previous, sortedDropdown,
      { ...scope, startedAt:snapshotStartedAt }), notificationsRef.current);
    const history = mergeNotificationHistory(settled, sortedDropdown, NOTIFICATION_STATE_LIMIT);
    saveNotificationHistory(history, uid);
    })();
    notificationRefreshRef.current = { uid, at: refresh.uid === uid ? refresh.at : 0, pending };
    try { await pending; }
    finally {
      if (notificationRefreshRef.current.pending === pending) {
        notificationRefreshRef.current = { uid, at: Date.now(), pending: null };
      }
    }
  }, [getActiveUid, lsKeyChats, lsKeyPosts, fetchChatsForUid, saveNotificationHistory, loadActivityNotifications]);

  useEffect(() => {
    if (currentView === 'profile' && currentUser?.id) void loadNotifications({ reuseCached:true });
  }, [currentView, currentUser?.id, loadNotifications]);

  // =========================================================
  // ✅ helper: abrir chat por articulo + buyerId
  // =========================================================

  const openChatByArticleAndBuyer = useCallback(
    async ({ article: requestedArticle, buyerId: requestedBuyerId, expectedChatId = null, fromInbox = false, integrated = false }) => {
      const uid = getActiveUid();
      const articuloId = getArticuloId(requestedArticle);
      if (!uid) return alert("Debes iniciar sesión.");
      if (!articuloId) return alert("Este artículo no tiene ID válido.");
      if (isUserBlocked) return alert("Tu cuenta está bloqueada. No puedes acceder a chats.");
      const request = ++chatOpenRequest.current;
      const profileRequest = integratedChatRequest.current;
      const isCurrent = () => notificationUidRef.current === uid && request === chatOpenRequest.current
        && (!integrated || profileRequest === integratedChatRequest.current);
      try {
        const article = expectedChatId
          ? await readNotificationChatContext(supabase, { chatId: expectedChatId, articleId: articuloId, userId: uid })
          : await readArticleContext(supabase, articuloId);
        if (!isCurrent()) return;
        const historicalChat = expectedChatId && article.transaction_chat?.status === 'closed';
        const acceptedPurchaseChat = article.transaction_chat?.status === 'open'
          && article.transaction_chat?.purchase_request?.outcome === 'accepted';
        const inboxChat = (fromInbox || acceptedPurchaseChat) && expectedChatId && article.transaction_chat;
        if (isInReview(article) && !inboxChat) return alert("Este artículo está en revisión. Puedes consultar su historial desde el buzón.");
        const isSale = normTipo(article.mode || article.tipo) === "venta";
        const purchaseRequest = article.transaction_chat?.purchase_request;
        if (isSale && purchaseRequest && purchaseRequest.outcome !== 'accepted') {
          return alert('El chat se habilita cuando el vendedor acepta la compra.');
        }
        const buyerId = resolveChatBuyerId({ article, chat: expectedChatId ? article.transaction_chat : null, userId: uid, otherUserId: requestedBuyerId });
        if (!historicalChat && !inboxChat && isSale && (!article.buyer_id || !["reservado", "entregado"].includes(normEstado(article.estado || article.status)))) {
          return alert("Esta venta no tiene una reserva activa. Actualiza tus publicaciones.");
        }
        let finalChat = historicalChat || inboxChat ? article.transaction_chat : validateTransactionChat(article, uid);
        if (!inboxChat && isSale && finalChat?.status === "pending") {
          if (String(uid) !== String(article.owner_id)) {
            return alert("Para hablar con el vendedor, él debe aprobar la compra. Tu solicitud está pendiente de aprobación.");
          }
          const approved = await transitionSale(supabase, articuloId, "approve_chat");
          finalChat = approved.chat;
          article.transaction_chat = finalChat;
        }
        if (!finalChat && !isSale) {
          const ensured = await ensureChatExists({ article, articuloId, buyerId });
          if (!ensured.chat?.id) throw new Error(ensured.errorMessage || "No se pudo abrir el chat.");
          finalChat = ensured.chat;
        }
        if (!isCurrent()) return;
        if (!finalChat) throw new Error("No se encontró el chat de esta reserva o no tienes permiso para abrirlo.");
        const otherUserId = safeGetOtherUserId(uid, finalChat);
        if (!historicalChat) {
          const listing = withoutArticleFaq(article);
          setProducts(previous => previous.map(item => String(item.id) === String(article.id) ? { ...item, ...listing } : item));
          setManageArticle(previous => previous?.id === article.id ? { ...previous, ...article } : previous);
        }
        setChatOpen({
          article, chat: finalChat, otherUserId, integrated, userId: uid,
          otherUserProfile: String(otherUserId) === String(article.owner_id) ? article.owner_public : article.buyer_public,
          role: String(uid) === String(finalChat.buyer_id) ? "buyer" : "seller",
          errorMessage: null,
        });
        markChatSeen(finalChat.id);
      } catch (error) {
        if (!isCurrent()) return;
        console.error("Error abriendo chat:", error);
        if (expectedChatId) {
          alert(error.message || 'No se pudo abrir la conversación. Intenta nuevamente.');
          return;
        }
        alert(error.message || "No se pudo abrir el chat. Intenta nuevamente.");
      }
    },
    [getActiveUid, markChatSeen, isUserBlocked]
  );

  const openChatFromArticle = useCallback(
    article => openChatByArticleAndBuyer({ article }),
    [openChatByArticleAndBuyer]
  );



  // =========================================================
  // ✅ Sesión Supabase + merge con tabla usuarios
  // =========================================================

  useEffect(() => {
    let alive = true;
    let requestedUid;
    let hydrationVersion = 0;

    const clearPrivateSession = () => {
      notificationUidRef.current = null;
      historyUidRef.current = null;
      notificationsRef.current = [];
      notificationRefreshRef.current = { uid: null, at: 0, pending: null };
      activityRefreshRef.current = { uid: null, at: 0, pending: null, items: [] };
      homeRequestRef.current++;
      homeSearchAbort.current?.abort();
      listingCacheRef.current.clear();
      personalArticlesRef.current = { uid: null, rows: null };
      productsRef.current = [];
      chatOpenRequest.current++;
      integratedChatRequest.current++;
      setProducts([]);
      setNotifications([]);
      setNotifChatCount(0);
      setNotifProfileCount(0);
      setNotifByArticulo({});
      setProfileNotificationTarget(null);
      setAccountFavorites({ uid: null, items: [] });
      setFavoriteError('');
      setFavoriteReadError(null);
      setMobileCreditsUser(null);
      setWompiReturn(null);
      const url = new URL(window.location.href);
      if (url.searchParams.get('wompi_return') === '1' || url.searchParams.get('wompi_sandbox') === '1') {
        ['wompi_return', 'wompi_sandbox', 'reference', 'id'].forEach(key => url.searchParams.delete(key));
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      }
      setSelectedProduct(null);
      setFaqRevision(previous => previous + 1);
      setIsPublishOpen(false);
      setIsManageOpen(false);
      setManageArticle(null);
      setIsEditOpen(false);
      setEditArticle(null);
      setChatOpen(null);
    };

    const hydrateUser = async (session, force = false) => {
      const sbUser = session?.user || null;
      const uid = sbUser?.id || null;
      if (!force && requestedUid === uid) return;
      requestedUid = uid;
      const version = ++hydrationVersion;
      try {
        if (!alive || version !== hydrationVersion) return;
        if (notificationUidRef.current && notificationUidRef.current !== uid) {
          setLoading(true);
          clearPrivateSession();
        }

        if (!sbUser) {
          setCurrentUser(null);
          setCurrentView("home");
          setIsAuthOpen(false);
          setLoading(false);
          return;
        }

        const { data: verified, error: verifyError } = await supabase.auth.getUser();
        if (!alive || version !== hydrationVersion) return;
        const verifiedUser = verified?.user || null;

        if (verifyError || !verifiedUser || verifiedUser.id !== sbUser.id) {
          if (notificationUidRef.current) clearPrivateSession();
          await supabase.auth.signOut();
          if (!alive || version !== hydrationVersion) return;
          setCurrentUser(null);
          setCurrentView("home");
          setLoading(false);
          return;
        }

        let merged = { ...verifiedUser, email: verifiedUser.email };

// 1) intenta DB pero SIN romper si no hay fila o RLS
const dbRes = await readAccountProfile(supabase, verifiedUser.id);

if (!dbRes?.error && dbRes?.data) {
  merged = { ...merged, ...dbRes.data };
} else {
  merged.accountStatusVerified = false;
  console.warn('No se pudo verificar el estado de la cuenta:', dbRes.error?.message);
}

// 2) fallback SIEMPRE desde metadata (esto te salva cuando DB no responde)
const m = verifiedUser?.user_metadata || {};
const metaFoto = m.foto_url || m.avatar_url || m.photo_url || "";

if (!merged.foto_url && metaFoto) merged.foto_url = metaFoto;
if (!merged.nombre && (m.nombre || m.full_name || m.name)) merged.nombre = m.nombre || m.full_name || m.name;

        if (!alive || version !== hydrationVersion) return;
        notificationUidRef.current = uid;
        setCurrentUser(merged);
        setLoading(false);
      } catch (e) {
        console.error("Error cargando sesión/perfil:", e);
        if (!alive || version !== hydrationVersion) return;
        if (notificationUidRef.current) clearPrivateSession();
        setCurrentUser(null);
        setLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data }) => { if (!hydrationVersion) hydrateUser(data?.session); });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') return;
      hydrateUser(session, event === 'USER_UPDATED');
    });

    return () => {
      alive = false;
      listener?.subscription?.unsubscribe?.();
    };
  }, []);

  // =========================================================
  // ✅ Loader artículos + owner_name/photo + ✅ interested_count
  // =========================================================

  const load = useCallback(async ({ refreshPersonal = false, reuseCached = false } = {}) => {
    if (!cityReady) return;
    const request = ++homeRequestRef.current;
    homeSearchAbort.current?.abort();
    const controller = new AbortController();
    homeSearchAbort.current = controller;
    const catalogVersion = catalogVersionRef.current;
    const cacheKey = JSON.stringify([homeFilters, requestedPage, currentUser?.id || null]);
    if (!reuseCached || refreshPersonal) listingCacheRef.current.clear();
    const cached = reuseCached && !refreshPersonal ? listingCacheRef.current.get(cacheKey) : null;
    if (cached) {
      setHomePage(cached.page);
      productsRef.current = cached.products;
      setProducts(cached.products);
      setHomeError("");
      setHomeBusy(false);
      return;
    }
    setHomeBusy(true);
    setHomeError("");
    try {
    const { data: pageData, error: pageError } = await supabase.rpc("home_article_page", {
      p_filters: homeFilters, p_page: requestedPage,
    }).abortSignal(controller.signal);
    if (controller.signal.aborted || request !== homeRequestRef.current) return;
    if (pageError) throw pageError;
    if (homeFilters.offers && pageData.offerOptions?.filter===false) setOffers(false);
    if (homeFilters.sellerId && pageData?.sellerId !== homeFilters.sellerId) throw new Error('Falta activar el filtro de vendedor en el catálogo.');
    const sharedId = sharedArticleRef.current;
    // Resolve a shared link in the existing catalog request, even on another page/city.
    const directId=directArticleRef.current;
    const pageIds = [...new Set([...pageData.ids, ...pageData.featuredIds, ...[sharedId,directId].filter(Boolean)])];
    // ✅ Solo columnas necesarias para el listado — sin select("*")
    const columns = `article_view_totals(view_count),id,seo_slug,titulo,title,mode,tipo,estado,status,size_class,
         city,locality,description,catalog_attributes,cover_frame,cover_sticker,inventory_available,inventory_reserved,price,sale_offer:sale_offers(amount,original,rate),interested_count,usuario_id,owner_id,
         updated_at,created_at,publication_expires_at,image_url,imagen_url_principal,imagenes,is_featured,
         category,categoria,subcategory,subcategoria,articulo_imagenes(id,url,position)`;
    const uid = currentUser?.id || null;
    if (refreshPersonal || personalArticlesRef.current.uid !== uid || !personalArticlesRef.current.rows) {
      const personal = uid ? await supabase.rpc("article_context", {p_article_id:null}) : {data:[]};
      if (personal.error) throw personal.error;
      if (request !== homeRequestRef.current) return;
      personalArticlesRef.current = { uid, rows: personal.data || [] };
    }
    const { data, error } = pageIds.length ? await queryArticlesWithCondition(columns, selection =>
      supabase.from("articulos").select(selection).in("id", pageIds)
        .order("position", { foreignTable: "articulo_imagenes", ascending: true })
        .abortSignal(controller.signal)) : { data: [] };

    if (error) {
      throw error;
    }

    const articlesById = new Map(personalArticlesRef.current.rows.map(item => [item.id,item]));
    for (const row of data || []) {
      articlesById.set(row.id,{...articlesById.get(row.id),...row});
    }
    const raw = [...articlesById.values()];
    const ownerIds = Array.from(new Set(raw.flatMap(it => [it?.usuario_id || it?.owner_id, it?.buyer_id]).filter(Boolean)));

    let ownersMap = {};
    if (ownerIds.length) {
      const { data: owners, error: ownersErr } = await supabase
        .from("usuarios_publicos")
        .select("id,nombre,foto_url,ciudad,localidad,account_verified,seller_registered,is_blocked,bloqueado,ban_until,member_since")
        .in("id", ownerIds)
        .abortSignal(controller.signal);

      if (ownersErr) console.log("Error cargando usuarios_publicos:", ownersErr);
      else ownersMap = Object.fromEntries((owners || []).map((u) => [u.id, u]));
    }

    // ✅ Normaliza artículos
    const openPurchaseIds = new Set(pageData.openPurchaseIds || []);
    if (sharedId && !pageData.ids.includes(sharedId) && !pageData.featuredIds.includes(sharedId)) {
      const { data: hasOpenPurchase } = await supabase.rpc('has_open_purchase', { p_article: sharedId })
        .abortSignal(controller.signal);
      if (hasOpenPurchase) openPurchaseIds.add(sharedId);
    }
    const normalized = raw.map((it) => {
      const imgsRel = Array.isArray(it.articulo_imagenes) ? it.articulo_imagenes : [];
      const imgsRelUrls = imgsRel.map((x) => x?.url).filter(Boolean);
      const imgsDb = Array.isArray(it.imagenes) ? it.imagenes.filter(Boolean) : [];

      const ownerId = it?.usuario_id || it?.owner_id;
      const ownerPublic = ownerId ? ownersMap[ownerId] : null;

      return {
        ...it,
        price:it.sale_offer && it.sale_offer.active!==false && !it.sale_offer.retired ? it.sale_offer.amount : it.price,
        has_open_purchase: it.has_open_purchase ?? openPurchaseIds.has(it.id),
        isFeatured: !!(it?.isFeatured ?? it?.is_featured ?? it?.destacado ?? it?.featured ?? false),
        articulo_imagenes: imgsRel,
        imagenes_db: imgsDb,
        imagenes: imgsRelUrls.length ? imgsRelUrls : imgsDb,
        owner_name_from_user_table: ownerPublic?.nombre || "",
        owner_photo: ownerPublic?.foto_url || "",
        owner_public: ownerPublic || it.owner_public || null,
        buyer_public: ownersMap[it.buyer_id] || it.buyer_public || null,
        interested_count: Number(it.interested_count || 0),
      };
    });

    // The database already maintains interested_count; no applicants read is needed.
    if (request !== homeRequestRef.current) return;
    if (pageData.reuseSafe !== false) listingCacheRef.current.set(cacheKey, { page: pageData, products: normalized });
    if (catalogVersion === catalogVersionRef.current) setCatalogChanged(false);
    setHomePage(pageData);
    productsRef.current = normalized;
    setProducts(normalized);

    if (sharedId && sharedArticleRef.current === sharedId) {
      sharedArticleRef.current = null;
      const shared = normalized.find(article => String(article.id) === sharedId);
      const visible = shared && ['disponible', 'reservado', 'entregado', 'available', 'reserved', 'delivered'].includes(shared.estado || shared.status)
        && ![shared.review_status, shared.approval_status, shared.moderation_status, shared.revision_status].some(value => ['pending', 'en_revision', 'rejected', 'rechazado'].includes(value));
      if (isUserBlocked) setSharedArticleError("Tu cuenta está bloqueada. No puedes abrir publicaciones.");
      else if (visible) setSelectedProduct(shared);
      else setSharedArticleError("Esta publicación ya no está disponible o no se puede consultar.");
      const url = new URL(window.location.href);
      url.searchParams.delete('articulo');
      window.history.replaceState(window.history.state, '', url);
    }

    setSelectedProduct((prev) => {
      if (!prev?.id) return prev;
      const updated = normalized.find((x) => x.id === prev.id);
      if (directId===prev.id && !updated) return null;
      return updated ? { ...prev, ...updated } : prev;
    });
    } catch (error) {
      if (request !== homeRequestRef.current) return;
      console.error("Error cargando articulos:", error);
      setHomeError("No pudimos cargar las publicaciones. Intenta nuevamente.");
    } finally {
      if (request === homeRequestRef.current) setHomeBusy(false);
    }
  }, [homeFilters, requestedPage, currentUser?.id, isUserBlocked, cityReady]);

  // ✅ Carga inicial única — sin polling agresivo
  // Se recarga solo cuando el usuario vuelve a la pestaña (visibilitychange)
  // y solo si pasó suficiente tiempo para ahorrar lecturas
  const lastLoadRef = useRef(0);

  useEffect(() => {
    if (!cityReady) return;
    let alive = true;

    const run = async (refreshPersonal = false) => {
      if (!alive) return;
      if (seoContinuation) setHomeBusy(false);
      else await load({ refreshPersonal, reuseCached: !refreshPersonal });
      if (!alive) return;
      lastLoadRef.current = Date.now();
      if (getActiveUid()) await loadNotifications({ reuseCached: !refreshPersonal });
    };

    run();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        const elapsed = Date.now() - lastLoadRef.current;
        if (elapsed > HOME_REFRESH_MS) {
          run(true);
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    const cancelPending=()=>{
      homeRequestRef.current++;
      homeSearchAbort.current?.abort();
    };
    return () => {
      alive = false;
      cancelPending();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, cityReady, seoContinuation]);

  // One receive-only private user topic serves bell, profile, balance and chat state.
  // Keep callbacks current without tearing down a channel on every UI update.
  const liveHandlersRef = useRef({});
  liveHandlersRef.current = {
    market: signal => {
      const uid = notificationUidRef.current;
      if (!uid) return;
      let foregroundNotice = null;
      if (signal.kind === 'balance') notifyCreditBalance(uid, Number(signal.saldo));
      if (signal.notice) {
        let notice = signal.notice;
        if (['chat', 'postulacion'].includes(notice.type)) {
          const key = notice.type === 'chat' ? lsKeyChats(uid) : lsKeyPosts(uid);
          const seenAt = readSeenMap(key)[String(notice.chat_id || notice.articulo_id)];
          notice = noticeFromSignal(signal, notificationsRef.current.find(item => item.id === notice.id), seenAt);
        } else {
          const seenAt = readSeenMap(lsKeyChats(uid))[String(notice.chat_id)];
          if (CONVERSATION_NOTIFICATION_TYPES.has(notice.type) && Date.parse(seenAt || '') >= Date.parse(notice.created_at))
            notice = { ...notice, read: true, unreadCount: 0 };
        }
        saveNotificationHistory(mergeNotificationHistory(notificationsRef.current, [notice], NOTIFICATION_STATE_LIMIT), uid);
        foregroundNotice = notice;
        if (notice.type === 'system_notice') setInboxRevision(value => value + 1);
      }
      if (signal.kind === 'application' && Number.isInteger(signal.interested_count)) {
        const update = rows => rows.map(article => String(article.id) === String(signal.articulo_id)
          ? { ...article, interested_count: signal.interested_count } : article);
        productsRef.current = update(productsRef.current);
        setProducts(productsRef.current);
        if (personalArticlesRef.current.rows) personalArticlesRef.current.rows = update(personalArticlesRef.current.rows);
        listingCacheRef.current.clear();
        if (signal.action === 'DELETE') {
          saveNotificationHistory(notificationsRef.current.map(item => {
            if (item.id !== `post-${signal.articulo_id}`) return item;
            const unreadCount = Math.min(item.unreadCount || 0, signal.interested_count);
            return { ...item, unreadCount, read: unreadCount === 0 };
          }), uid);
        }
      }
      if (signal.kind === 'article' && signal.article?.id) {
        const article = signal.article;
        if (signal.action === 'DELETE') saveNotificationHistory(notificationsRef.current.map(item =>
          String(item.articulo_id) === String(article.id) && ['chat','postulacion','venta'].includes(item.type)
            ? { ...item, read:true, unreadCount:0 } : item), uid);
        const update = rows => signal.action === 'DELETE' ? rows.filter(row => row.id !== article.id)
          : rows.some(row => row.id === article.id)
            ? rows.map(row => row.id === article.id ? { ...row, ...article, isFeatured: !!article.is_featured } : row)
            : article.owner_id === uid ? [...rows, { ...article, isFeatured: !!article.is_featured }] : rows;
        productsRef.current = update(productsRef.current);
        setProducts(productsRef.current);
        if (personalArticlesRef.current.rows) personalArticlesRef.current.rows = update(personalArticlesRef.current.rows);
        listingCacheRef.current.clear();
        const patch = row => row?.id === article.id ? (signal.action === 'DELETE' ? null : { ...row, ...article }) : row;
        setSelectedProduct(patch);
        setManageArticle(patch);
        setChatOpen(previous => previous?.article?.id === article.id
          ? (signal.action === 'DELETE' ? null : { ...previous, article: { ...previous.article, ...article } }) : previous);
        if (article.owner_id === uid && article.mode === 'venta') {
          if (signal.action !== 'DELETE' && article.status === 'reservado' && article.buyer_id) {
            const existing = notificationsRef.current.find(item => item.id === `venta-${article.id}`);
            const notice = { id: `venta-${article.id}`, type: 'venta', articulo_id: article.id, buyer_id: article.buyer_id,
              created_at: article.reserved_at || article.updated_at, title: 'Venta pendiente',
              subtitle: `${article.title || 'Artículo'} · Solicitud de compra recibida.`,
              thumb: buildArticleThumb(article), read: existing?.read === true, unreadCount: existing?.read ? 0 : 1 };
            saveNotificationHistory(mergeNotificationHistory(notificationsRef.current, [notice], NOTIFICATION_STATE_LIMIT), uid);
            foregroundNotice = notice;
          } else {
            saveNotificationHistory(notificationsRef.current.map(item => item.id === `venta-${article.id}`
              ? { ...item, read: true, unreadCount: 0 } : item), uid);
          }
        }
      }
      if (signal.kind === 'chat' && signal.action === 'DELETE') {
        saveNotificationHistory(notificationsRef.current.map(item => String(item.chat_id) === String(signal.chat?.id)
          ? { ...item, read:true, unreadCount:0 } : item), uid);
      }
      if (signal.kind === 'chat' && signal.chat?.status === 'open') {
        saveNotificationHistory(notificationsRef.current.map(item => item.id === `venta-${signal.chat.articulo_id}`
          ? { ...item, title: 'Venta en curso', read: true, unreadCount: 0 } : item), uid);
      }
      dispatchMarketSignal({ ...signal, uid, foregroundNotice });
    },
    reconnect: () => {
      // Coalesce socket flaps. Recover missed personal state, then notifications;
      // this runs only after rejoining, never on a repeating interval.
      clearTimeout(reconnectTimerRef.current);
      const uid = notificationUidRef.current;
      reconnectTimerRef.current = setTimeout(async () => {
        if (!uid || notificationUidRef.current !== uid) return;
        setRealtimeStatus('RECOVERING');
        try {
          const [account, balance] = await Promise.all([
            readAccountProfile(supabase, uid),
            supabase.from('cupos').select('saldo').eq('usuario_id', uid).maybeSingle(),
          ]);
          if (notificationUidRef.current !== uid) return;
          if (!account.error && account.data) setCurrentUser(previous => previous?.id === uid ? { ...previous, ...account.data } : previous);
          else setCurrentUser(previous => previous?.id === uid ? { ...previous, accountStatusVerified:false } : previous);
          if (!balance.error) notifyCreditBalance(uid, Number(balance.data?.saldo || 0));
          await load({ refreshPersonal: true });
          if (notificationUidRef.current !== uid) return;
          await loadNotifications();
          dispatchMarketSignal({ kind: 'reconnect', uid });
          setRealtimeRevision(value => value + 1);
          setRealtimeStatus(realtimeReadyRef.current ? 'SUBSCRIBED' : 'CHANNEL_ERROR');
        } catch (error) {
          if (notificationUidRef.current === uid) setRealtimeStatus('CHANNEL_ERROR');
          console.error('No se pudieron sincronizar los avisos:', error);
        }
      }, 400);
    },
  };

  useEffect(() => {
    realtimeReadyRef.current = false;
    let firstJoin = true;
    const stop = subscribeStaffInbox(supabase, { id: currentUser?.id, created_at: currentUser?.created_at }, notice => {
      const uid = notificationUidRef.current;
      if (!uid) return;
      if (notice.receipt_kind!=='support'&&!notificationsRef.current.some(item => item.receipt_kind === 'staff' && item.receipt_id === notice.receipt_id)) setInboxRevision(value => value + 1);
      saveNotificationHistory(mergeNotificationHistory(notificationsRef.current, [notice], NOTIFICATION_STATE_LIMIT), uid);
    }, profile => {
      const uid = notificationUidRef.current;
      setCurrentUser(previous => previous?.id === uid ? { ...previous, ...profile } : previous);
      if (profile.is_blocked || profile.bloqueado) { setIsPublishOpen(false); setChatOpen(null); setSelectedProduct(null); }
      else if (Date.parse(profile.ban_until) > Date.now()) setIsPublishOpen(false);
    }, {
      onSupportRemoved: threadId=>syncInboxReceipt(notificationUidRef.current,threadId,'delete','support'),
      onMarketSignal: signal => liveHandlersRef.current.market(signal),
      onReconnect: () => liveHandlersRef.current.reconnect(),
      onStatus: status => {
        realtimeReadyRef.current = status === 'SUBSCRIBED'; setRealtimeStatus(status);
        if (status === 'SUBSCRIBED') {
          // A slow first join may happen after the initial HTTP snapshot.
          if (firstJoin && notificationRefreshRef.current.at > 0) liveHandlersRef.current.reconnect();
          firstJoin = false;
        }
      },
    });
    return () => { clearTimeout(reconnectTimerRef.current); stop(); };
  }, [currentUser?.id, currentUser?.created_at, saveNotificationHistory,syncInboxReceipt]);

  const catalogLoadRef = useRef(load);
  catalogLoadRef.current = load;
  const detailCity = selectedProduct?.city || selectedProduct?.ciudad;
  const detailCategory = selectedProduct?.category || selectedProduct?.categoria;
  const catalogSignalTopic = detailCity && (detailCity !== selectedCity ||
    (selectedCategory !== 'Todo' && detailCategory !== selectedCategory))
    ? catalogTopic(detailCity, detailCategory || 'Todo')
    : catalogTopic(selectedCity, selectedCategory);
  useEffect(() => {
    if (!cityReady || currentView !== 'home') return;
    let active = true, refreshTimer;
    const stop = subscribeVisibleCatalog(supabase, {
      topic: catalogSignalTopic,
      onChange: payload => {
        if (!active || !payload?.id || !['INSERT', 'UPDATE', 'DELETE'].includes(payload.action)) return;
        catalogVersionRef.current++;
        listingCacheRef.current.clear();
        setCatalogChanged(true);
        invalidateOpenFaq(payload.id);
        if (payload.owner_state_changed === true) {
          clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            if (active) void catalogLoadRef.current({ refreshPersonal: true }).catch(error => console.warn('No se pudo actualizar la disponibilidad:', error));
          }, 250);
        }
      },
      onReconnect: () => {
        invalidateOpenFaq();
        catalogVersionRef.current++;
        listingCacheRef.current.clear();
        setCatalogChanged(true);
      },
    });
    return () => { active = false; clearTimeout(refreshTimer); stop(); };
  }, [currentView, catalogSignalTopic, invalidateOpenFaq, cityReady]);

  useEffect(() => {
    notificationRefreshRef.current = { uid: null, at: 0, pending: null };
    activityRefreshRef.current = { uid: null, at: 0, pending: null, items: [] };
    if (currentUser?.id) {
      saveNotificationHistory(readNotificationHistory(localStorage, currentUser.id), currentUser.id);
    } else {
      setNotifChatCount(0);
      setNotifProfileCount(0);
      setNotifByArticulo({});
      setNotifications([]);
      notificationsRef.current = [];
      historyUidRef.current = null;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  const currentCityData = useMemo(() => {
    return COLOMBIA_DATA.find((c) => c.city === selectedCity);
  }, [selectedCity, COLOMBIA_DATA]);

  const handlePublishClick = () => {
    if (!CATEGORY_TREE.some(category => category.subs.length)) return alert("El catálogo aún no está disponible. Recarga e intenta de nuevo.");
    if (!currentUser) return setIsAuthOpen(true);
    const error = publicationAccessError(currentUser);
    if (error) return alert(error);
    setIsPublishOpen(true);
  };

  const handleProfileClick = () => {
    if (!currentUser) return setIsAuthOpen(true);
    setProfileNotificationTarget(null);
    setCurrentView("profile");
  };

  const handleLogout = async () => {
    setMobileCreditsUser(null);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (e) {
      console.error("LOGOUT ERROR:", e);
      alert("No se pudo cerrar sesión.");
    }
  };

  const handleAddProduct = (newItem) => {
    if (newItem?.id) {
      const listing = withoutArticleFaq(newItem);
      setProducts(previous => [listing, ...previous]);
    }
    setIsPublishOpen(false);
    personalArticlesRef.current.rows = null;
    setPageSelection({ key: homeFilterKey, page: 1 });
    load({ refreshPersonal: true });
  };

  // ✅ APPLY (donación/regalo)
  const handleApply = async (productId, message, useCredit = false) => {
    const uid = getActiveUid();

    if (!uid) {
      setIsAuthOpen(true);
      return { success: false, error: "Debes iniciar sesion para solicitar." };
    }

    const p = products.find((x) => x.id === productId);
    const estadoActual = normEstado(p?.estado || p?.status || "disponible");

    // ✅ BLOQUEO REVISIÓN (opcional pero coherente)
    if (p && isInReview(p)) {
      return { success: false, error: "Este articulo esta en revision." };
    }

    if (estadoActual === "entregado") {
      return { success: false, error: "Este articulo ya fue entregado." };
    }

    if (p && estadoActual !== "disponible") {
      return { success: false, error: "Este articulo ya no esta disponible para nuevas solicitudes." };
    }

    const ownerId = p?.owner_id || p?.usuario_id || null;
    if (ownerId && ownerId === uid) {
      return { success: false, error: "No puedes postularte a tu propio articulo." };
    }

    try {
      const res = await crearPostulacionConLimite({ articuloId: productId, usuarioId: uid, justificacion: message || "", useCredit });
      if (res && res.success === false) {
        if (res.code) return res;
        throw new Error(res.error || "No se pudo enviar tu solicitud.");
      }

      alert("¡Solicitud enviada! El vendedor decidirá a quién entregárselo.");
      notifyCreditBalance(uid, res.balance);
      // ✅ Actualización local del contador — sin recargar todo
      setProducts((prev) =>
        prev.map((it) =>
          String(getArticuloId(it)) === String(productId) && !res.alreadyExists
            ? { ...it, interested_count: (Number(it.interested_count) || 0) + 1 }
            : it
        )
      );
      return res;
    } catch (err) {
      console.error("Error enviando postulación:", err);
      return { success: false, error: err?.message || "Error enviando la solicitud. Intenta de nuevo." };
    }
  };

  const applyArticleUpdate = (article) => {
    const id = getArticuloId(article);
    const listing = withoutArticleFaq(article);
    setProducts(previous => previous.some(item => String(getArticuloId(item)) === String(id))
      ? previous.map(item => String(getArticuloId(item)) === String(id) ? { ...item, ...listing } : item)
      : [...previous, listing]);
    setSelectedProduct(previous => previous && String(getArticuloId(previous)) === String(id)
      ? { ...previous, ...article } : previous);
    setManageArticle(previous => previous && String(getArticuloId(previous)) === String(id)
      ? { ...previous, ...article } : previous);
    load({ refreshPersonal: true });
  };

  const handleSaleContact = async (item, quantity, price, message) => {
    if (!getActiveUid()) {
      setSelectedProduct(null);
      setIsAuthOpen(true);
      return { success: true };
    }
    const { data, error } = await supabase.rpc('request_sale_purchase', {
      p_article: getArticuloId(item), p_quantity: quantity, p_price: price, p_message: message || null,
    });
    if (error) return { success: false, error: error.message };
    setSelectedProduct(null);
    setProfileNotificationTarget({ tab: 'buzon', inboxView: 'users', purchaseChatId: data.id });
    setCurrentView('profile');
    return { success: true };
  };

  // ✅ ELIMINAR PUBLICACIÓN
  const deleteArticle = async (articleId) => {
    const uid = getActiveUid();
    if (!uid) {
      alert("Debes iniciar sesión.");
      throw new Error("no-auth");
    }

    try {
      const freshArticle = await readArticleContext(supabase, articleId);
      if (saleDeletionBlocked(freshArticle)) {
        throw new Error("No puedes eliminar esta venta. Se retira del historial siete días después de confirmar la entrega.");
      }
      const deletionStatus = await publicationDeletionStatus(supabase, articleId);
      if (!confirm(publicationDeletionMessage(deletionStatus))) return false;
      const { deleteArticleImages } = await import("./supabase/articleService");
      const cleanup = await deleteArticleImages(articleId);
      if (!cleanup.success) throw new Error(cleanup.error);
      try {
        const { data: chats, error: chErr } = await supabase.from("chats").select("id").eq("articulo_id", articleId);
        if (!chErr && Array.isArray(chats) && chats.length) {
          const chatIds = chats.map((c) => c?.id).filter(Boolean);
          if (chatIds.length) {
            await supabase.from("chat_messages").delete().in("chat_id", chatIds);
          }
        }
      } catch { /* Optional state unavailable. */ }

      try {
        await supabase.from("chats").delete().eq("articulo_id", articleId);
      } catch { /* Optional state unavailable. */ }

      try {
        await supabase.from("postulaciones").delete().eq("articulo_id", articleId);
      } catch { /* Optional state unavailable. */ }

      try {
        await supabase.from("articulo_imagenes").delete().eq("articulo_id", articleId);
      } catch { /* Optional state unavailable. */ }

      const { error } = await supabase.from("articulos").delete().eq("id", articleId);
      if (error) throw error;

      setProducts((prev) => prev.filter((x) => x?.id !== articleId));
      setSelectedProduct((prev) => {
        const pid = getArticuloId(prev);
        return pid === articleId ? null : prev;
      });

      setIsManageOpen(false);
      setManageArticle(null);
      setIsEditOpen(false);
      setEditArticle(null);

      alert("✅ Publicación eliminada.");
      await load({ refreshPersonal: true });
      return true;
    } catch (e) {
      console.error("DELETE ERROR:", e);
      alert("No se pudo eliminar: " + (e?.message || "Error inesperado"));
      throw e;
    }
  };

  const filteredProducts = useMemo(() => {
    const uid = getActiveUid();

    const base = products.filter((item) => {
      if (!homePage.ids.includes(item.id) || (item.inventory_available === 0 && !(item.inventory_reserved > 0))) return false;
      if (articleOwnerMarketPaused(item, currentUser, publicationNow)) return false;
      if (isPublicationExpired(item, publicationNow) && !isPurchaseReserved(item, publicationNow)) return false;
      if (isCatalogReservationHidden(item, publicationNow)) return false;
      const estadoActual = normEstado(item?.estado || item?.status || "");
      const tipo = normTipo(item?.mode || item?.tipo || "");

      const ownerId = item?.usuario_id || item?.owner_id || null;
      if (selectedSeller && String(ownerId) !== String(selectedSeller.id)) return false;
      const isOwner = uid && ownerId && String(uid) === String(ownerId);

      if (isOwner && hiddenAdsOwnerId === uid) return false;
      if (estadoActual === "pausado") return false;

      if (estadoActual === "entregado") return false;
      if (onlyVerified && item.owner_public?.account_verified !== true) return false;

      if (quickTipo === "destacado") {
        // ✅ Muestra SOLO los artículos marcados como destacados
        if (!item?.isFeatured || isPurchaseReserved(item, publicationNow)) return false;
      } else if (quickTipo !== "todo") {
        // Donación o Venta
        if (tipo !== quickTipo) return false;
      }

      const matchesCategory =
        selectedCategory === "Todo" || normStr(getCategoria(item)) === normStr(selectedCategory);

      const matchesSub =
        !selectedSubcategory || normStr(getSubcategoria(item)) === normStr(selectedSubcategory);

      const matchesCity = !!selectedSeller || selectedCity === ALL_CITIES || (item.city || item.ciudad) === selectedCity;
      const matchesLocality = selectedLocality === "Todas" || (item.locality || item.localidad_es) === selectedLocality;

      return matchesCategory && matchesSub && matchesCity && matchesLocality;
    });

    return base.sort((a, b) => homePage.ids.indexOf(a.id) - homePage.ids.indexOf(b.id));
  }, [
    products,
    selectedCategory,
    selectedSubcategory,
    selectedCity,
    selectedLocality,
    getActiveUid,
    quickTipo,
    onlyVerified,
    hiddenAdsOwnerId,
    homePage.ids,
    publicationNow,
    currentUser,
    selectedSeller,
  ]);

  // ✅ Artículos destacados (filtrados por búsqueda/categoría/ciudad igual que la lista principal)
  const featuredProducts = useMemo(() => {
    return products.filter(p => homePage.featuredIds.includes(p.id) && p.isFeatured && p.inventory_available !== 0
      && (!selectedSeller || String(p.usuario_id || p.owner_id) === String(selectedSeller.id))
      && !articleOwnerMarketPaused(p, currentUser, publicationNow)
      && !isPublicationExpired(p, publicationNow)
      && ![p.estado, p.status].some(value => normEstado(value || "") === "reservado")
      && normEstado(p.estado || p.status || "") !== "entregado")
      .sort((a,b)=>homePage.featuredIds.indexOf(a.id)-homePage.featuredIds.indexOf(b.id));
  }, [products, homePage.featuredIds, publicationNow, currentUser, selectedSeller]);

  const hasSecondSponsor = visibleCampaigns.length > 1 && filteredProducts.length >= 7;
  const sponsoredIndex = localSponsoredInsertionIndex({
    count: filteredProducts.length - (hasSecondSponsor ? 2 : 0), layout: homeFilters.layout,
    seed: `${homeFilterKey}:${homePage.page}`,
  });
  const sponsoredByIndex = new Map();
  if (sponsoredIndex !== null && visibleCampaigns.length) {
    sponsoredByIndex.set(sponsoredIndex, visibleCampaigns[0]);
    if (hasSecondSponsor) {
      const secondIndex = Math.min(filteredProducts.length - 2, Math.max(sponsoredIndex + 2, Math.floor(filteredProducts.length * 0.72)));
      sponsoredByIndex.set(secondIndex, visibleCampaigns[1]);
    }
  }
  const displayedCatalogCount = filteredProducts.length + sponsoredByIndex.size;
  const totalPages = homePage.pageCount ?? Math.max(1, Math.ceil(homePage.total / homeFilters.desktopPageSize));
  const changeHomePage = page => {
    setPageSelection({ key: homeFilterKey, page });
    listingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };


  const myProducts = useMemo(() => {
    const uid = getActiveUid();
    if (!uid) return [];
    return products.filter((p) => p.owner_id === uid || p.usuario_id === uid);
  }, [products, getActiveUid]);
  const profileBadges = useMemo(() => profileNotificationBadges(
    historyUidRef.current === currentUser?.id ? notifications : [], currentUser?.id, myProducts
  ), [notifications, currentUser?.id, myProducts]);

  const donationPublicationBadge = useMemo(() => profileNotificationBadges(
    historyUidRef.current === currentUser?.id ? notifications.filter(item=>item.type==='postulacion') : [], currentUser?.id,
  ).publicaciones,[notifications,currentUser?.id]);
  const inboxCategoryCounts=useMemo(()=>profileInboxBadges(historyUidRef.current===currentUser?.id?notifications:[],currentUser?.id),[notifications,currentUser?.id]);

  const savedSearchFilters = {
    term: searchTerm.trim(), city: selectedCity, locality: selectedLocality,
    category: selectedCategory, subcategory: selectedSubcategory, kind: quickTipo,
    onlyVerified, minCondition, sort: sortOrder, ...priceRange,
  };
  const savedSearchId = JSON.stringify(savedSearchFilters);
  const loadedPublicItems = useMemo(()=>catalogProposal ? products.filter(item =>
    (homePage.ids.includes(item.id) || homePage.featuredIds.includes(item.id))
    && normEstado(item.estado || item.status) === 'disponible'
    && ![item.review_status, item.approval_status, item.moderation_status, item.revision_status]
      .some(status => ['pending', 'en_revision', 'rejected', 'rechazado'].includes(status))
    && !articleOwnerMarketPaused(item, currentUser, publicationNow)
    && !isPublicationExpired(item, publicationNow)
  ) : [],[catalogProposal,products,homePage.ids,homePage.featuredIds,currentUser,publicationNow]);
  function openSavedSearch(search) {
    setSelectedSeller(null);
    setSearchTerm(search.term);
    setSelectedCity(search.city);
    setSelectedLocality(search.locality);
    setSelectedCategory(search.category);
    setSelectedSubcategory(search.subcategory);
    setExpandedCategory(null);
    setQuickTipo(search.kind);
    setOnlyVerified(search.onlyVerified);
    setMinCondition(search.minCondition);
    setConditionDraft(search.minCondition);
    setSortOrder(search.sort);
    setPriceRange({minPrice:search.minPrice || '',maxPrice:search.maxPrice || ''});
  }

  function countSavedSearchMatches(search) {
    const normalize = value => normStr(value).normalize('NFD').replace(/\p{M}/gu, '');
    const term = normalize(search.term);
    return loadedPublicItems.filter(item => {
      const title = normalize(item.title || item.titulo);
      const text = [title, normalize(item.description || item.descripcion), normalize(getCategoria(item))].join(' ');
      return Date.parse(item.published_at || item.created_at) > search.savedAt
        && (item.city || item.ciudad) === search.city
        && (search.locality === 'Todas' || (item.locality || item.localidad_es) === search.locality)
        && (search.category === 'Todo' || normStr(getCategoria(item)) === normStr(search.category))
        && (!search.subcategory || normStr(getSubcategoria(item)) === normStr(search.subcategory))
        && (search.kind === 'todo' || (search.kind === 'destacado' ? item.isFeatured : normTipo(item.mode || item.tipo) === search.kind))
        && (!search.onlyVerified || item.owner_public?.account_verified === true)
        && (!search.minCondition || Number(item.estado_producto) >= search.minCondition)
        && (!term || term.split(/\s+/).every(word => text.includes(word)));
    }).length;
  }

  const articleSuggestions = useMemo(() => {
    if (!catalogProposal || !selectedProduct || isUserBlocked) return [];
    const category = normStr(getCategoria(selectedProduct));
    const city = selectedProduct.city || selectedProduct.ciudad;
    const candidates = loadedPublicItems.filter(item => item.id !== selectedProduct.id
      && (item.city || item.ciudad) === city && !isInReview(item));
    const featured = candidates.filter(item => item.isFeatured && category
      && normStr(getCategoria(item)) === category).slice(0, 2);
    const other = candidates.filter(item => !featured.some(pick => pick.id === item.id));
    // A stable order for each article, so a render does not shuffle the cards.
    const score = item => {
      let hash = 0;
      for (const character of `${selectedProduct.id}:${item.id}`) hash = Math.imul(31, hash) + character.charCodeAt(0) | 0;
      return hash;
    };
    other.sort((left, right) => score(left) - score(right));
    return [
      { title: 'Publicaciones destacadas de la categoría', items: featured },
      { title: 'Otras publicaciones en la ciudad', items: other.slice(0, 2) },
    ].filter(group => group.items.length);
  }, [catalogProposal, isUserBlocked, selectedProduct, loadedPublicItems]);

  if (!cityReady) {
    return <div className="h-screen flex items-center justify-center font-black uppercase">Cargando Mercaremate...</div>;
  }

  const activeChat = chatOpen && chatOpen.userId === currentUser?.id ? chatOpen : null;
  const chatPanel = activeChat && <Suspense fallback={<p className="p-4 text-sm" role="status">Cargando conversación…</p>}>
  <ChatMessenger
    key={`${activeChat.userId}:${activeChat.chat?.id}`}
    isOpen
    integrated={activeChat.integrated}
    drafts={activeChat.integrated ? draftSession.drafts : undefined}
    onClose={activeChat.integrated ? closeIntegratedChat : () => setChatOpen(null)}
    userId={currentUser.id}
    suspended={Date.parse(currentUser.ban_until) > publicationNow}
    chat={activeChat.chat}
    article={activeChat.article}
    otherUserId={activeChat.otherUserId}
    otherUserProfile={activeChat.otherUserProfile}
    role={activeChat.role}
    errorMessage={activeChat.errorMessage}
    onSeenChange={markChatSeen}
  /></Suspense>;
  const favoriteReadFailure = favoriteReadError && favoriteReadError.uid === uidForFavorites ? favoriteReadError.message : '';
  const favoritesLoading = uidForFavorites && accountFavorites.uid !== uidForFavorites && !favoriteReadFailure;
  const renderFavorites = (inProfile = false) => {
    const knownArticles = new Map(products.map(item => [String(getArticuloId(item)), item]));
    const publicArticles = new Map(loadedPublicItems.map(item => [String(getArticuloId(item)), item]));
    const visibleFavorites = inProfile ? favorites.filter(favorite => {
      const known = knownArticles.get(String(favorite.id));
      return !isFavoriteRestricted(favorite, known) && !(known && articleOwnerMarketPaused(known, currentUser, publicationNow));
    }) : favorites;
    return (
      <>
        {favoritesLoading ? <p role="status">Cargando favoritos…</p>
          : inProfile && !favoriteReadFailure && visibleFavorites.length > 0 && <p>{uidForFavorites
            ? `${visibleFavorites.length} ${visibleFavorites.length === 1 ? 'artículo guardado' : 'artículos guardados'}`
            : `${favorites.length}/${FAVORITES_LIMIT} guardados en este navegador`}</p>}
        {!favoritesLoading && !favoriteReadFailure && !visibleFavorites.length && (inProfile ?
          <div className="member-favorites-empty">
            <span className="member-favorites-empty-icon"><Heart size={28} aria-hidden="true" /></span>
            <h3>Tus favoritos estarán aquí</h3>
            <p>Guarda los artículos que te gusten para encontrarlos fácilmente después.</p>
            <a href="/" className="member-favorites-explore">Ver publicaciones</a>
          </div> : <p className="catalog-favorites-empty"><Heart size={14} aria-hidden="true" />Usa tu corazón para guardar algo bueno.</p>)}
        {favoriteReadFailure && <p role="alert">{favoriteReadFailure} <button type="button"
          onClick={() => void refreshFavorites(uidForFavorites)}>Reintentar</button></p>}
        <ul>
          {visibleFavorites.map(favorite => {
            const article = publicArticles.get(String(favorite.id));
            const loadedImage = article?.image_url || article?.imagen_url_principal || article?.imagenes || article?.imagenes_db;
            const image = favorite.image || (loadedImage ? pickImageSrc(loadedImage) : null);
            const location = favorite.location || [article?.city || article?.ciudad, article?.locality || article?.localidad_es]
              .filter(Boolean).join(', ');
            const life = favorite.lifecycle || {};
            const available = ['disponible', 'available'].includes(life.status);
            const favoriteState = isPurchaseReserved(life, publicationNow) ? 'Reservado' : { 'no-disponible': 'No disponible', agotado: 'Agotado', pausado: 'Pausado', paused: 'Pausado',
              reservado: 'Reservado', reserved: 'Reservado', vendido: 'Vendido', sold: 'Vendido', entregado: 'Vendido', delivered: 'Vendido' }[life.status]
              || (isFavoriteFinished(life, publicationNow) ? 'Vencido' : inProfile && available ? 'Disponible' : '');
            const publicPrice = article?.price ?? article?.precio ?? favorite.price;
            const donation = article ? normTipo(article.mode || article.tipo) === 'donacion' : favorite.price === 0;
            const price = !inProfile ? '' : donation ? 'Gratis'
              : Number.isFinite(Number(publicPrice)) && Number(publicPrice) > 0 ? `${formatCOP(publicPrice)} COP` : '';
            const content = <>
              <span className="catalog-saved-thumbnail" aria-hidden="true">
                <ImageOff size={20} />
                {image && <img key={image} {...responsiveArticleImage(image, [56, 112, 168], "56px")} alt="" width="56" height="56" loading="lazy"
                  onError={event => { event.currentTarget.hidden = true; }} />}
              </span>
              <span className="catalog-saved-item-copy">
                <strong className={inProfile ? undefined : "catalog-favorite-title"} title={favorite.title}>{favorite.title}</strong>
                {price && <span className="member-favorite-price">{price}</span>}
                {location && <small><MapPin size={13} aria-hidden="true" />{location}</small>}
                {favoriteState && <small className="member-favorite-state">{favoriteState}</small>}
              </span>
            </>;
            return <li key={favorite.id} className="catalog-saved-item">
              {isUserBlocked ? <span className="catalog-saved-item-link">{content}</span>
                : <a className="catalog-saved-item-link" href={`/?articulo=${encodeURIComponent(favorite.id)}&design=catalogo`}>{content}</a>}
              <button type="button" className="catalog-saved-remove" title="Quitar de favoritos"
                aria-label={`Quitar de favoritos: ${favorite.title}`} onClick={() => void toggleFavorite(favorite, true)}>
                {inProfile ? <Heart size={18} fill="currentColor" aria-hidden="true" /> : <Trash2 size={17} aria-hidden="true" />}
              </button>
            </li>;
          })}
        </ul>
        {favoriteError && <p role="alert">{favoriteError}</p>}
        {catalogStorageError && <p role="status">El navegador no permitió conservar los cambios al cerrar la página.</p>}
      </>
    );
  };

  const favoritesMenu = catalogProposal && (
    <details className="catalog-saves catalog-saves--favorites" onToggle={event=>{
      if(event.currentTarget.open&&uidForFavorites) void refreshFavorites(uidForFavorites);
    }}>
      <summary aria-label="Favoritos" title="Favoritos">
        <Heart size={19} aria-hidden="true" />
        {favorites.length > 0 && <span>{favorites.length}</span>}
      </summary>
        <section className="catalog-saves-panel">
        <h2>Favoritos</h2>
        {renderFavorites()}
      </section>
    </details>
  );

  const savedSearchMenu = catalogProposal && searchTerm.trim() !== "" && (
    <details className="catalog-saves catalog-saves--search">
      <summary aria-label="Búsquedas guardadas" title="Búsquedas guardadas">
        <Clock size={15} aria-hidden="true" />
      </summary>
      <section className="catalog-saves-panel">
        <h2>Búsquedas guardadas</h2>
        <p className="catalog-saved-search-hint">Verás coincidencias nuevas mientras exploras el catálogo.</p>
        <button type="button" className="catalog-save-search" disabled={catalogSaves.searches.some(search => Object.keys(savedSearchFilters).every(key => search[key] === savedSearchFilters[key]))}
          onClick={() => updateCatalogSaves({ ...catalogSaves,
            searches: [...catalogSaves.searches, { ...savedSearchFilters, id: savedSearchId, savedAt: Date.now() }] })}>
          Guardar búsqueda actual
        </button>
        <ul className="catalog-saved-search-list">
          {catalogSaves.searches.map(search => {
            const matches = countSavedSearchMatches(search);
            const filters = [search.category !== 'Todo' && search.category, search.subcategory, search.city,
              search.locality !== 'Todas' && search.locality, PUBLICATION_TYPES.find(type => type.key === search.kind)?.label]
              .filter(Boolean).join(' · ');
            return (
              <li key={search.id} className="catalog-saved-item">
                <button type="button" className="catalog-saved-item-link" onClick={event => {
                  openSavedSearch(search);
                  const disclosure = event.currentTarget.closest('details');
                  disclosure.open = false;
                  disclosure.querySelector('summary').focus();
                }}>
                  <span className="catalog-saved-item-copy">
                    <strong>{search.term || 'Todos los artículos'}</strong>
                    <small>{filters}</small>
                    {matches > 0 && <small className="catalog-search-matches" role="status">
                      {matches} {matches === 1 ? 'coincidencia nueva' : 'coincidencias nuevas'}
                    </small>}
                  </span>
                </button>
                <button type="button" className="catalog-saved-remove" title="Quitar búsqueda"
                  aria-label={`Quitar búsqueda: ${search.term || filters}`}
                  onClick={() => updateCatalogSaves({ ...catalogSaves,
                    searches: catalogSaves.searches.filter(item => item.id !== search.id) })}>
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
        {catalogStorageError && <p role="status">El navegador no permitió conservar los cambios al cerrar la página.</p>}
      </section>
    </details>
  );

  const showHomeBanner = searchTerm.trim() === "" && (!mobileApp || (
    selectedCategory === 'Todo' && quickTipo === 'todo' && selectedLocality === 'Todas' && !minCondition && !onlyVerified
  ));
  const homeBanner = showHomeBanner && (
    <div className="rounded-3xl">
      <HeroBanner
        sponsorFilters={{ city: selectedCity, locality: selectedLocality, category: selectedCategory }}
        onLearnMore={() => setCurrentView("how-it-works")}
        onExplore={() => listingRef.current?.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          block: 'start',
        })}
      />
    </div>
  );

  function catalogFavoriteButton(item) {
    const id = getArticuloId(item);
    if (isFavoriteFinished(item, publicationNow)) return null;
    if ([item?.estado, item?.status].some(value => normEstado(value) === 'reservado')) return null;
    if (!catalogProposal || isUserBlocked || !articleShareUrl(id, window.location.href)) return null;
    const title = item.title || item.titulo || 'Artículo';
    const isFavorite = favorites.some(favorite => favorite.id === id);
    const image = item.image_url || item.imagen_url_principal || item.imagenes || item.imagenes_db;
    const location = [item.city || item.ciudad, item.locality || item.localidad_es].filter(Boolean).join(', ');
    return (
      <button type="button" className="catalog-favorite" aria-pressed={isFavorite}
        aria-label={`${isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}: ${title}`}
        onClick={() => void toggleFavorite({ id, title, location, image: image ? cardImageUrl(pickImageSrc(image)) : null, lifecycle: favoriteLifecycle(item) }, isFavorite)}>
        <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
    );
  }

  const catalogPagination = !homeError && totalPages > 1 && (
    <nav aria-label="Paginación de publicaciones" className="mt-8 flex flex-wrap items-center justify-center gap-3">
      <button type="button" title="Página anterior" aria-label="Página anterior"
        disabled={homeBusy || homePage.page <= 1}
        onClick={() => changeHomePage(homePage.page - 1)}
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:border-forest-green disabled:opacity-40 disabled:cursor-not-allowed">
        <ChevronLeft size={20} />
      </button>
      <span aria-live="polite" className="text-sm font-semibold text-gray-600">Página {homePage.page} de {totalPages}</span>
      <button type="button" title="Página siguiente" aria-label="Página siguiente"
        disabled={homeBusy || homePage.page >= totalPages}
        onClick={() => changeHomePage(homePage.page + 1)}
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:border-forest-green disabled:opacity-40 disabled:cursor-not-allowed">
        <ChevronRight size={20} />
      </button>
    </nav>
  );

  const articleRecommendations = articleSuggestions.length > 0 && (
    <section className="catalog-article-related" aria-labelledby="catalog-related-heading">
      <h2 id="catalog-related-heading">Sigue explorando</h2>
      <div>
        {articleSuggestions.flatMap(group => group.items).map(item => {
          const title = item.title || item.titulo || 'Artículo';
          const url = articleShareUrl(item.id, window.location.href);
          const image = item.image_url || item.imagen_url_principal || item.imagenes || item.imagenes_db;
          return (
            <a key={item.id} href={url ? `${url}&design=catalogo` : undefined} onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              openCatalogArticle(item);
            }}>
              <img {...responsiveArticleImage(pickImageSrc(image), [160, 240, 360, 480], "auto, 200px", 240)} alt="" loading="lazy" decoding="async" />
              <strong>{normTipo(item.mode || item.tipo) === 'venta'
                ? Number(item.price || 0).toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
                : 'Gratis'}</strong>
              <span>{title}</span>
              {item.isFeatured && <small>Destacado</small>}
            </a>
          );
        })}
      </div>
    </section>
  );

  const productDetail = (
    <ProductDetail
      item={selectedProduct}
      faq={publicFaq}
      recommendations={articleRecommendations}
      favoriteAction={catalogFavoriteButton(selectedProduct)}
      isOpen={!!selectedProduct}
      onClose={() => {
        if (!seoPage?.path.startsWith('/producto/')) {
          setSelectedProduct(null);
          return;
        }
        const from = new URL(document.referrer || '/', window.location.origin);
        const fromCatalog = document.referrer && from.origin === window.location.origin
          && (from.pathname === '/' || /^\/(categoria|ciudad)\//.test(from.pathname));
        if (fromCatalog && window.history.length > 1) window.history.back();
        else window.location.replace('/');
      }}
      user={currentUser}
      onOpenSeller={seller => {
        setSelectedSeller(seller);
        setSearchTerm('');setDebouncedSearch('');
        setSelectedCategory('Todo');setSelectedSubcategory('');setExpandedCategory(null);
        setSelectedLocality('Todas');setQuickTipo('todo');setOnlyVerified(false);
        setMinCondition(0);setConditionDraft(0);setHiddenAdsOwnerId(null);setSortOrder('newest');
        setCurrentView('home');setSelectedProduct(null);
        requestAnimationFrame(()=>{
          listingRef.current?.scrollIntoView({behavior:'instant',block:'start'});
          listingRef.current?.focus({preventScroll:true});
        });
      }}
      onContactSeller={handleSaleContact}
      onSolicitar={async (item, message, useCredit = false) => {
        const id = getArticuloId(item);
        if (!id) return alert("Este artículo no tiene id válido.");

        const applyRes = await handleApply(id, message, useCredit);
        if (applyRes?.success) setSelectedProduct(null);
        return applyRes;
      }}
      onOpenChat={async (item) => {
        // ✅ BLOQUEO REVISIÓN (detalle)
        if (isInReview(item)) {
          alert("Este artículo está en revisión. El chat está deshabilitado temporalmente.");
          return;
        }
        await openChatFromArticle(item);
      }}
      onCategoryClick={(catKey) => {
        setSelectedCategory(String(catKey || "Todo"));
        setSelectedSubcategory("");
        setSearchTerm("");
        setCurrentView("home");
        setSelectedProduct(null);
      }}
      onSubcategoryClick={(catKey, subKey) => {
        if (catKey) setSelectedCategory(String(catKey));
        else setSelectedCategory("Todo");
        setSelectedSubcategory(String(subKey || ""));
        setSearchTerm("");
        setCurrentView("home");
        setSelectedProduct(null);
      }}
    />
  );

  return (
    <OfferOptions.Provider value={homePage.offerOptions}><Suspense fallback={<div role="status" className="min-h-screen flex items-center justify-center">Cargando...</div>}>
    <Routes>
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route
        path={seoPage ? window.location.pathname : "/"}
        element={
          <div className={`marketplace-shell min-h-screen bg-smoke-white mb-design-preview${catalogProposal ? ' catalog-proposal' : ''}`} data-realtime-state={realtimeStatus} data-realtime-revision={realtimeRevision}>
            <InstallSuggestion />
            <Navbar
              searchAccessory={mobileApp ? null : savedSearchMenu}
              onSearch={setSearchTerm}
              searchTerm={searchTerm}
              currentCity={selectedCity}
              allCities={!!seoPage?.filters?.category}
              onCityChange={(city) => {
                setSelectedSeller(null);
                setSelectedCity(city);
                setSelectedLocality("Todas");
              }}
              onPublishClick={handlePublishClick}
              user={currentUser}
              onProfileClick={handleProfileClick}
              onCreditsClick={balance => {
                if (!currentUser) return setIsAuthOpen(true);
                if (currentView === 'profile') {
                  setProfileNotificationTarget({ tab: 'creditos' });
                  return;
                }
                if (!isUserBlocked) setMobileCreditsUser({id:currentUser.id,balance});
              }}
              onLoginClick={() => setIsAuthOpen(true)}
              onLogout={handleLogout}
              onGoHome={() => setCurrentView("home")}
              notifProfileCount={notifProfileCount}
              notifChatCount={notifChatCount}
              isProfile={currentView === "profile"}
              mobileCatalogHome={mobileApp && currentView === 'home'}
              appMode={mobileApp}
              activeChatId={activeChat?.chat?.id || null}
              profileHeaderRef={setMobileProfileHeader}
              appSearchHeaderRef={setMobileSearchHeader}
              notifications={historyUidRef.current === currentUser?.id ? notifications.map(item=>({...item,read:item.read||!!item.bellRead})) : []}
              onNotificationsOpen={() => { if (!realtimeReadyRef.current) loadNotifications({ reuseCached: true }); }}
              realtimeStatus={realtimeStatus}
              onMarkAllNotificationsRead={markAllNotificationsRead}
              onNotificationClick={async (item) => {
                const uid = getActiveUid();
                if (!uid) {
                  setIsAuthOpen(true);
                  return;
                }

                if (item?.type === 'purchase_request') {
                  const received = item.buyer_id && String(item.buyer_id)!==String(uid);
                  setProfileNotificationTarget(received
                    ? {tab:'ventas',purchaseChatId:item.chat_id,articleId:item.articulo_id,buyerId:item.buyer_id}
                    : {tab:'buzon',inboxView:'users',purchaseChatId:item.chat_id});
                  setCurrentView('profile');
                  return;
                }
                if (!['chat', 'postulacion', 'ganador', 'venta'].includes(item?.type)) {
                  const destination = activityDestination(item?.type);
                  if (destination === 'chat' && item?.articulo_id) {
                    await openChatByArticleAndBuyer({ article: { id: item.articulo_id }, buyerId: item.buyer_id || uid, expectedChatId: item.chat_id });
                  } else {
                    const owned = products.some(p => String(p.id) === String(item.articulo_id) && String(p.owner_id) === String(uid));
                    setProfileNotificationTarget({ id: item.id, articleId: item.articulo_id, receiptId: item.receipt_id, receiptKind:item.receipt_kind,
                      tab: owned ? 'publicaciones' : destination });
                    setCurrentView('profile');
                  }
                  return;
                }

                if (item?.type === "chat") {
                  const integrated = currentView === 'profile' && !!item.chat_id;
                  if (integrated) setProfileNotificationTarget({ id: item.id, tab: 'buzon', inboxView: 'users' });
                  await openChatByArticleAndBuyer({ article: { id: item.articulo_id }, buyerId: item?.buyer_id || uid,
                    expectedChatId: item.chat_id, integrated });
                  return;
                }

                if (item?.type === "postulacion") {
                  try {
                    const target = await donationNotificationTarget(supabase, { articleId: item.articulo_id, userId: uid, notificationId: item.id });
                    setIsManageOpen(false);
                    setManageArticle(null);
                    setProfileNotificationTarget({...target,tab:'donaciones'});
                    setCurrentView("profile");
                  } catch (error) { alert(error.message); }
                  return;
                }

                if (item?.type === "ganador") {
                  const uid2 = getActiveUid();
                  if (uid2 && item?.articulo_id) {
                    try {
                      const lsKeyGanador = `mb_seen_ganador_${uid2}`;
                      const m = readSeenMap(lsKeyGanador);
                      m[String(item.articulo_id)] = new Date().toISOString();
                      writeSeenMap(lsKeyGanador, m);
                    } catch { /* Optional state unavailable. */ }
                  }
                  await openChatByArticleAndBuyer({ article: { id: item.articulo_id }, buyerId: uid });
                  return;
                }

                if (item?.type === "venta") {
                  setProfileNotificationTarget({tab:'ventas',purchaseChatId:item.chat_id,articleId:item.articulo_id,buyerId:item.buyer_id});
                  setCurrentView('profile');
                  return;
                }

                setCurrentView("profile");
              }}
              onNotificationSeen={async (item) => {
                markRecentNotificationsRead({ id: item.id, through: item.created_at });
                if (item?.type === "chat" && item?.chat_id) {
                  markChatSeen(item.chat_id);
                  return;
                }
                if (item?.type === "postulacion" && item?.articulo_id) {
                  markSolicitudesSeenForArticulo(item.articulo_id);
                  return;
                }
              }}
              onMessagesClick={() => {
                if (!currentUser) return setIsAuthOpen(true);
                setProfileNotificationTarget({ tab: 'buzon', inboxView: 'users' });
                setCurrentView("profile");
              }}
            />

            <main className={`marketplace-main mx-auto ${currentView === "profile" ? "member-main" : "max-w-7xl px-4 py-8"}`}>
              {referralToken && currentView === 'home' && <p className="mb-3 text-sm text-forest-green" role="status">
                Te invitaron a Mercaremate. Explora el mercado o crea tu cuenta cuando quieras.
              </p>}
              <Suspense fallback={<div role="status" className="py-12 text-center">Cargando...</div>}>
              {currentView === "home" && (seoContinuation ? (
                <CatalogContinuation page={seoPage} items={seoPage.seoItems || []} pagination={seoPage.pagination}
                  cities={mobileApp ? (seoPage.filters?.category ? [{city:ALL_CITIES},...COLOMBIA_DATA] : COLOMBIA_DATA) : undefined}
                  selectedCity={selectedCity} onCityChange={city=>{setSelectedCity(city);setSelectedLocality("Todas");}} />
              ) : (
                <div className={`animate-in fade-in duration-500${mobileApp ? ' mobile-app-catalog' : ''}`}>
                  {mobileApp && <MobileCatalogTools search={searchTerm} onSearch={setSearchTerm}
                    searchHeaderTarget={mobileSearchHeader}
                    searchAccessory={savedSearchMenu}
                    filterAccessory={favoritesMenu}
                    value={{category:selectedCategory,subcategory:selectedSubcategory,city:selectedCity,locality:selectedLocality,
                      kind:quickTipo,onlyVerified,minCondition,sort:sortOrder,...priceRange,hideOwn:!!currentUser?.id && hiddenAdsOwnerId === currentUser.id}}
                    onChange={next => {
                      if(next.city!==selectedCity||next.locality!==selectedLocality)setSelectedSeller(null);
                      setSelectedCategory(next.category);setSelectedSubcategory(next.subcategory);setExpandedCategory(null);
                      if(next.city!==selectedCity)setSelectedCity(next.city);setSelectedLocality(next.locality);setQuickTipo(next.kind);
                      setOnlyVerified(next.onlyVerified);setMinCondition(next.minCondition);setConditionDraft(next.minCondition);
                      setSortOrder(next.sort);setPriceRange(previous => previous.minPrice === next.minPrice && previous.maxPrice === next.maxPrice ? previous : {minPrice:next.minPrice,maxPrice:next.maxPrice});setHiddenAdsOwnerId(next.hideOwn ? currentUser?.id : null);
                    }}
                    categories={CATEGORY_TREE} cities={seoPage?.filters?.category ? [{city:ALL_CITIES,localities:[]},...COLOMBIA_DATA] : COLOMBIA_DATA} signedIn={!!currentUser?.id}
                    onSubmitSearch={() => listingRef.current?.scrollIntoView({behavior:'smooth',block:'start'})} />}
                  {!catalogProposal && homeBanner}
                  {catalogProposal && (
                    <div className="catalog-proposal-bar">
                      {!selectedSeller&&<h1>{(seoPage?.filters?.city && seoPage.filters.city!==selectedCity ? null : seoPage?.label) || `Encuentra lo que buscas en ${selectedCity}`}</h1>}
                      <div className="catalog-proposal-types" role="group" aria-label="Tipo de publicación">
                        {PUBLICATION_TYPES.map(({ key, label, icon }) => (
                          <button key={key} type="button" aria-pressed={quickTipo === key} onClick={() => setQuickTipo(key)}>
                            {icon}<span>{label}</span>
                          </button>
                        ))}
                        {showOffersFilter && homePage.offerOptions?.filter && <button className="offers-toggle" type="button" aria-pressed={offers} onClick={()=>setOffers(!offers)}><Ticket size={17} aria-hidden="true" /> Ofertas</button>}
                        {hasCatalogFilters && <button type="button" className="catalog-reset-filters" onClick={resetCatalogFilters}>
                          <RotateCcw size={16} aria-hidden="true" /><span>Limpiar filtros</span>
                        </button>}
                      </div>
                      {!mobileApp && <div className="catalog-favorites-desktop">{favoritesMenu}</div>}
                    </div>
                  )}

                  <div data-initial-loading={homeBusy && homePage.pageCount == null ? 'true' : undefined}
                    className={`home-catalog flex flex-col lg:flex-row gap-4 lg:gap-8${displayedCatalogCount === 12 && !homeBusy && !homeError ? ' home-catalog--full' : ''}${totalPages > 1 && !homeError ? ' home-catalog--paginated' : ''}`}>
                    {homeBusy && homePage.pageCount == null && <p className="catalog-boot-status" role="status">Cargando publicaciones...</p>}
                    <aside className="contents lg:block lg:w-1/4 shrink-0 min-w-0" aria-label="Filtros del catálogo">
                      <div className="order-1 min-w-0">
                      {catalogProposal && !mobileApp && <div className="catalog-favorites-mobile">{favoritesMenu}</div>}
                      {/* Categorías */}
                      <FilterSection id="category-filters" title="Categorías" icon={<LayoutGrid size={18} className="shrink-0 text-forest-green" aria-hidden="true" />}
                        summary={selectedCategory === "Todo" ? "Todas las categorías" : [selectedCategory, selectedSubcategory].filter(Boolean).join(' / ')}
                        action={(selectedCategory !== "Todo" || selectedSubcategory) && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCategory("Todo");
                                setSelectedSubcategory("");
                                setExpandedCategory(null);
                              }}
                              className="text-[10px] font-black uppercase text-gray-500 hover:text-forest-green"
                            >
                              Limpiar
                            </button>
                          )}>

                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCategory("Todo");
                              setSelectedSubcategory("");
                              setExpandedCategory(null);
                            }}
                            className={`w-full text-left text-sm min-h-11 py-2 px-3 rounded-md transition border ${
                              selectedCategory === "Todo"
                                ? "bg-forest-green text-white font-bold border-forest-green"
                                : "bg-white text-gray-600 border-gray-200 hover:border-forest-green"
                            }`}
                          >
                            Todo
                          </button>

                          {CATEGORY_TREE.map((cat) => {
                            const isActive = selectedCategory === cat.key;
                            const isExpanded = expandedCategory === cat.key;
                            const panelId = `category-subs-${cat.id}`;
                            return (
                              <div key={cat.key} className="pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExpandedCategory(isExpanded ? null : cat.key);
                                    if (!isActive) {
                                      setSelectedCategory(cat.key);
                                      setSelectedSubcategory("");
                                    }
                                  }}
                                  aria-expanded={isExpanded}
                                  aria-controls={panelId}
                                  aria-pressed={isActive}
                                  className={`w-full flex items-center gap-2 text-left text-sm min-h-11 py-2 px-3 rounded-md transition border ${
                                    isActive
                                      ? "bg-gray-900 text-white font-bold border-gray-900"
                                      : "bg-white text-gray-600 border-gray-200 hover:border-forest-green"
                                  }`}
                                >
                                  <CategoryIcon category={cat.key} icon={cat.icon} />
                                  <span className="min-w-0 flex-1 break-words">{cat.label}</span>
                                  <ChevronDown size={16} className={`shrink-0 transition-transform motion-reduce:transition-none ${isExpanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                                </button>

                                  <div id={panelId} className={`${isExpanded ? 'block' : 'hidden'} mt-2 ml-3 space-y-1 pl-2 border-l-2 border-gray-200`}>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedSubcategory("")}
                                      aria-pressed={!selectedSubcategory && isActive}
                                      className={`w-full text-left text-[13px] min-h-11 py-2 px-3 rounded-md transition border flex items-center gap-2 ${
                                        !selectedSubcategory
                                          ? "bg-forest-green text-white font-bold border-forest-green"
                                          : "bg-white text-gray-600 border-gray-200 hover:border-forest-green"
                                      }`}
                                    >
                                      <span className={`text-[10px] ${!selectedSubcategory ? "text-white/90" : "text-gray-400"}`}>•</span>
                                      <span className="truncate">Todas</span>
                                    </button>

                                    {cat.subs.map((sub) => (
                                      <button
                                        key={sub}
                                        type="button"
                                        onClick={() => setSelectedSubcategory(sub)}
                                        aria-pressed={selectedSubcategory === sub && isActive}
                                        className={`w-full text-left text-[13px] min-h-11 py-2 px-3 rounded-md transition border flex items-center gap-2 ${
                                          selectedSubcategory === sub
                                            ? "bg-forest-green text-white font-bold border-forest-green"
                                            : "bg-white text-gray-600 border-gray-200 hover:border-forest-green"
                                        }`}
                                      >
                                        <span className={`text-[10px] ${selectedSubcategory === sub ? "text-white/90" : "text-gray-400"}`}>•</span>
                                        {cat.children.find(child => child.key === sub)?.icon &&
                                          <CategoryIcon icon={cat.children.find(child => child.key === sub).icon} />}
                                        <span className="truncate">{cat.children.find(child => child.key === sub)?.label || sub}</span>
                                      </button>
                                    ))}
                                  </div>
                              </div>
                            );
                          })}
                        </div>
                      </FilterSection>

                      {/* Localidades */}
                      {!selectedSeller && selectedCity!==ALL_CITIES && <FilterSection id="locality-filters" title={`Localidades en ${selectedCity}`} icon={<MapPin size={18} className="shrink-0 text-forest-green" aria-hidden="true" />}
                        summary={selectedLocality === "Todas" ? "Todas las localidades" : selectedLocality}>

                        <div className="flex max-h-64 flex-col gap-2">
                          <button
                            type="button"
                            aria-pressed={selectedLocality === "Todas"}
                            onClick={() => setSelectedLocality("Todas")}
                            className={`w-full shrink-0 text-left text-sm min-h-11 py-2 px-3 rounded-md transition ${
                              selectedLocality === "Todas"
                                ? "bg-forest-green text-white font-bold"
                                : "text-gray-500 hover:bg-gray-100"
                            }`}
                          >
                            Todas las localidades
                          </button>

                          <div className="min-h-0 space-y-2 overflow-y-auto pr-2">
                          {(currentCityData?.localities ?? []).map((loc) => (
                            <button
                              key={loc}
                              type="button"
                              aria-pressed={selectedLocality === loc}
                              onClick={() => setSelectedLocality(loc)}
                              className={`w-full text-left text-sm min-h-11 py-2 px-3 rounded-md transition ${
                                selectedLocality === loc
                                  ? "bg-forest-green text-white font-bold"
                                  : "text-gray-500 hover:bg-gray-100"
                              }`}
                            >
                              {loc}
                            </button>
                          ))}
                          </div>
                        </div>

                      </FilterSection>}

                      <FilterSection id="publication-filters" title="Tipo de publicación"
                        icon={<SlidersHorizontal size={18} className="shrink-0 text-forest-green" aria-hidden="true" />}
                        summary={PUBLICATION_TYPES.find(type => type.key === quickTipo)?.label}>
                        <div className="space-y-4">
                          {showOffersFilter && homePage.offerOptions?.filter && <label><input type="checkbox" checked={offers} onChange={()=>setOffers(!offers)}/> Ofertas</label>}
                          <div role="radiogroup" aria-label="Tipo de publicación" className="grid grid-cols-2 gap-2">
                            {PUBLICATION_TYPES.map(type => (
                              <label key={type.key} className="relative cursor-pointer min-w-0">
                                <input type="radio" name="publication-type" value={type.key}
                                  checked={quickTipo === type.key} onChange={() => setQuickTipo(type.key)}
                                  className="peer sr-only" />
                                <span className="flex min-h-11 items-center gap-2 rounded-md border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-600 transition hover:border-forest-green peer-checked:border-forest-green peer-checked:bg-forest-green peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-forest-green">
                                  <span className="shrink-0">{type.icon}</span>
                                  <span className="min-w-0 break-words">{type.label}</span>
                                </span>
                              </label>
                            ))}
                          </div>
                          <label className="flex items-center justify-between gap-3">
                            <span className="text-sm font-semibold text-gray-700">Orden</span>
                            <select aria-label="Orden de publicaciones" value={sortOrder} onChange={event => setSortOrder(event.target.value)}
                              className="min-w-0 min-h-11 max-w-[70%] rounded-md border border-gray-200 bg-white px-2 py-2 text-sm text-gray-700 focus-visible:outline-2 focus-visible:outline-forest-green">
                              {CATALOG_ORDER.map(([value,label])=><option key={value} value={value}>{label}</option>)}
                            </select>
                          </label>
                        </div>
                      </FilterSection>
                      <FilterSection id="condition-filters" title="Estado del artículo"
                        icon={<BadgeCheck size={18} className="shrink-0 text-forest-green" aria-hidden="true" />}
                        summary={minCondition === 0 ? "Todos los estados" : `Desde ${minCondition}/10`}
                        action={minCondition > 0 && <button type="button" onClick={() => {
                          setConditionDraft(0);
                          setMinCondition(0);
                        }} className="min-h-11 text-xs font-semibold text-gray-500 hover:text-forest-green">Limpiar</button>}>
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <label htmlFor="condition-minimum" className="font-semibold text-gray-700">Estado mínimo</label>
                          <output htmlFor="condition-minimum" className="font-bold tabular-nums text-forest-green">{conditionDraft === 0 ? 'Todos' : `${conditionDraft}/10`}</output>
                        </div>
                        <input id="condition-minimum" type="range" min="0" max="10" step="1" value={conditionDraft}
                          aria-valuetext={draftCondition ? `Desde ${conditionDraft} de 10, ${draftCondition.label}` : 'Todos los estados'}
                          aria-describedby="condition-description"
                          onChange={event => setConditionDraft(Number(event.target.value))}
                          onPointerUp={event => setMinCondition(Number(event.currentTarget.value))}
                          onKeyUp={event => setMinCondition(Number(event.currentTarget.value))}
                          onBlur={event => setMinCondition(Number(event.currentTarget.value))}
                          className="mt-2 block h-11 w-full cursor-pointer accent-forest-green" />
                        <div className="flex justify-between text-xs text-gray-500"><span>0 · Todos</span><span>10 · Nuevo</span></div>
                        <p id="condition-description" className="mt-2 text-xs leading-5 text-gray-600">
                          {draftCondition ? <><strong>{draftCondition.label}.</strong> {draftCondition.description}</>
                            : 'Se muestran artículos de todos los estados.'}
                        </p>
                      </FilterSection>
                      </div>
                      <div className="home-catalog-sponsors order-3 min-w-0 lg:mt-6">
                        <SponsorCarousel sponsorFilters={{city:selectedCity,locality:selectedLocality,category:selectedCategory}} />
                        {!catalogProposal && <SocialBar />}
                      </div>
                    </aside>

                    <div className="home-catalog-results order-2 min-w-0 lg:w-3/4">
                      {!selectedSeller && <FeaturedTicker
                        key={JSON.stringify([searchTerm.trim().toLowerCase(), selectedCategory, selectedSubcategory, selectedCity, selectedLocality, quickTipo, onlyVerified, hiddenAdsOwnerId, currentUser?.id])}
                        items={featuredProducts}
                        preserveOrder={!!debouncedSearch.trim() || sortOrder !== 'random'}
                        category={selectedCategory}
                        onItemClick={openCatalogArticle}
                      />}
                      <div ref={listingRef} tabIndex={-1} className="mb-4 flex flex-wrap justify-between items-center gap-3 scroll-mt-24">
                        {selectedSeller?<SellerCatalogHeader seller={selectedSeller} user={currentUser} total={homePage.total} busy={homeBusy} onBack={()=>setSelectedSeller(null)}/>:<>
                        <h2 className="text-lg font-black text-gray-800">
                          {searchTerm.trim() ? `Resultados para "${searchTerm.trim()}"` : 'Publicaciones'}
                          {selectedCategory !== 'Todo' && ` en ${selectedCategory}${selectedSubcategory ? ` / ${selectedSubcategory}` : ''}`}
                          {selectedLocality !== 'Todas' && `${selectedCategory !== 'Todo' ? ' · ' : ' en '}${selectedLocality}`}
                        </h2>
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-xs font-bold text-gray-400">
                            {homePage.total} {homePage.total === 1 ? 'publicación encontrada' : 'publicaciones encontradas'}
                          </span>
                          {currentUser?.id && (
                            <button
                              type="button"
                              aria-pressed={hiddenAdsOwnerId === currentUser.id}
                              onClick={() => setHiddenAdsOwnerId(hiddenAdsOwnerId === currentUser.id ? null : currentUser.id)}
                              className="home-own-filter inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 hover:border-forest-green hover:text-forest-green transition"
                            >
                              {hiddenAdsOwnerId === currentUser.id ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />}
                              {hiddenAdsOwnerId === currentUser.id ? "Mostrar mis anuncios" : "Ocultar mis anuncios"}
                            </button>
                          )}
                        </div>
                        </>}
                      </div>

                      {catalogChanged && <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-forest-green">
                        <span>Hay novedades en las publicaciones.</span>
                        <button type="button" disabled={homeBusy} onClick={() => load()} className="shrink-0 font-bold underline disabled:opacity-50">Actualizar</button>
                      </div>}
                      {sharedArticleError && <p role="status" className="mb-4 rounded-xl border border-green-100 bg-green-50 p-3 text-sm text-forest-green">{sharedArticleError}</p>}
                      {homeError ? (
                        <div role="alert" className="py-12 text-center">
                          <p className="text-sm text-red-600">{homeError}</p>
                          <button type="button" onClick={() => load()} className="mt-3 text-sm font-bold text-forest-green">Reintentar</button>
                        </div>
                      ) : homeBusy || searchTerm !== debouncedSearch ? (
                        <div role="status" className="py-20 text-center text-sm text-gray-500">Cargando publicaciones...</div>
                      ) : filteredProducts.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6" data-testid="home-listings">
                          {filteredProducts.map((item, index) => {
                            const resolvedImage =
                              item.image_url ||
                              item.imagen_url_principal ||
                              (Array.isArray(item.imagenes) ? item.imagenes : item.imagenes_db) ||
                              "";

                            const resolvedLocation = `${item.city || item.ciudad || ""}${
                              item.locality || item.localidad_es
                                ? `, ${item.locality || item.localidad_es}`
                                : ""
                            }`;

                            const artId = getArticuloId(item);
                            const notif = artId ? notifByArticulo[String(artId)] : null;

                            const interestedCount = Number(item?.interested_count || 0) || 0;

                            const reservedPurchase = isPurchaseReserved(item, publicationNow);
                            return (
  <Fragment key={item.id}>
  <div className={`home-listing ${item.isFeatured && !reservedPurchase ? 'home-listing--featured' : ''} ${isUserBlocked ? "cursor-not-allowed" : "cursor-pointer"}`}>
    <ProductCard
      photoAccessory={catalogFavoriteButton(item)}
      title={item.title || item.titulo || "Sin título"}
      description={item.description || item.descripcion || ''}
      location={resolvedLocation}
      category={CATEGORY_TREE.find(category => category.key === getCategoria(item))?.label || getCategoria(item)}
      mode={normTipo(item.mode || item.tipo || "donacion")}
      offer={item.sale_offer} price={item.price || 0}
      inventoryAvailable={item.inventory_available}
      image={resolvedImage}
      coverFrame={item.cover_frame}
      coverSticker={item.cover_sticker}
      priority={index===0}
      isFeatured={item.isFeatured && !reservedPurchase}
      showReservedDetails={reservedPurchase}
      ownerVerified={item.owner_public?.account_verified===true}
      ownerSellerRegistered={item.owner_public?.seller_registered===true}
      status={reservedPurchase || (item.inventory_available === 0 && item.inventory_reserved > 0) ? "reservado" : item.estado || item.status || "disponible"}
      estadoProducto={typeof item?.estado_producto === "number" ? item.estado_producto : (item?.estado_producto ? Number(item.estado_producto) : null)}
      interestedCount={interestedCount}
      notifTotal={notif?.total || 0}
      notifChats={notif?.unreadChats || 0}
      notifSolicitudes={notif?.newSolicitudes || 0}
      notifVentas={notif?.pendingVentas || 0}

      // ✅ NUEVO: bloquea abrir desde la lista
      isUserBlocked={isUserBlocked}
      onBlockedClick={() => alert("🚫 Tu cuenta está BLOQUEADA. No puedes abrir artículos ni acceder a chats por el momento.")}
      onClick={() => {
        if (isUserBlocked) return; // por seguridad
        openCatalogArticle(item);
      }}
    />
  </div>
  {sponsoredByIndex.has(index) && <Suspense fallback={null}><ListingSponsoredCampaign key={sponsoredByIndex.get(index).id} campaign={sponsoredByIndex.get(index)} /></Suspense>}
  </Fragment>
);

                          })}
                        </div>
                      ) : (
                        <div className="text-center py-20">
                          <p className="text-gray-400 font-bold">
                            No encontramos publicaciones que coincidan con tu búsqueda y filtros.
                          </p>
                        </div>
                      )}
                      {!catalogProposal && catalogPagination}
                    </div>
                  </div>
                  {catalogProposal && (
                    <div className="catalog-proposal-bottom">
                      {catalogPagination}
                      <SocialBar />
                    </div>
                  )}
                  <CatalogPagination pagination={manualCity ? undefined : seoPage?.pagination} />
                </div>
              ))}

              {currentView === "profile" && (
                <UserProfile
                  key={currentUser?.id}
                  integratedChat={activeChat?.integrated ? chatPanel : null}
                  selectedChatId={activeChat?.integrated ? activeChat.chat?.id : null}
                  onExitConversations={closeIntegratedChat}
                  chatNotifications={notifications}
                  onOpenCreditReceipt={messageId => setProfileNotificationTarget({ tab: 'buzon', receiptMessageId: messageId })}
                  renderProfileFavorites={() => <div className="catalog-saves-panel member-favorites">{renderFavorites(true)}</div>}
                  onOpenFavorites={() => { if (uidForFavorites) void refreshFavorites(uidForFavorites); }}
                  onLogout={() => { if (window.confirm("¿Cerrar sesión en Mercaremate?")) void handleLogout(); }}
                  mobileHeaderTarget={mobileProfileHeader}
                  notificationTarget={profileNotificationTarget}
                  onNotificationHandled={target => setProfileNotificationTarget(previous => previous === target ? null : previous)}
                  user={currentUser}
                  myProducts={myProducts}
                  notifByArticulo={notifByArticulo}
                  notificationBadges={{...profileBadges,publicaciones:donationPublicationBadge}}
                  inboxCategoryCounts={inboxCategoryCounts}
                  onInboxNotifications={syncInboxNotifications}
                  onInboxReceiptChange={syncInboxReceipt}
                  inboxRevision={inboxRevision}
                  onArticuloSeen={(articuloId, through) => {
                    if (articuloId) markSolicitudesSeenForArticulo(articuloId, through);
                  }}
                  onBack={() => setCurrentView("home")}
                  onOfferSaved={() => load({refreshPersonal:true})}
                  onArticuloDestacado={(article) => {
                    const listing = withoutArticleFaq(article);
                    setProducts(prev => prev.map(item =>
                      String(getArticuloId(item)) === String(article.id) ? { ...item, ...listing, isFeatured: true } : item));
                    load({ refreshPersonal: true });
                  }}
                  onOpenEdit={async (art, { inventoryOnly = false } = {}) => {
                    try {
                      if (!inventoryOnly) await assertArticleEditable(supabase, getArticuloId(art));
                      setEditInventoryOnly(inventoryOnly);
                      setEditArticle(art);
                      setIsEditOpen(true);
                    } catch (error) { alert(error.message); }
                  }}
                  onOpenGestion={async (art) => {
                    try {
                      const fresh = await readArticleContext(supabase, getArticuloId(art));
                      if (isInReview(fresh)) return alert("Este artículo está en revisión. No puedes gestionarlo por ahora.");
                      markSolicitudesSeenForArticulo(fresh.id);
                      const listing = withoutArticleFaq(fresh);
                      setProducts(previous => previous.map(item => item.id === fresh.id ? { ...item, ...listing } : item));
                      setManageArticle(fresh);
                      setIsManageOpen(true);
                    } catch (error) { alert(error.message); }
                  }}
                  onOpenChat={async ({ article, buyerId, chatId, fromInbox, integrated = fromInbox }) => {
                    if(chatId){await openChatByArticleAndBuyer({article,buyerId,expectedChatId:chatId,fromInbox,integrated});return;}
                    // ✅ BLOQUEO REVISIÓN (perfil)
                    if (isInReview(article)) {
                      alert("Este artículo está en revisión. El chat está deshabilitado temporalmente.");
                      return;
                    }

                    if (buyerId) {
                      await openChatByArticleAndBuyer({ article, buyerId });
                      return;
                    }
                    await openChatFromArticle(article);
                  }}
                  onDelete={async (art) => {
                    const id = getArticuloId(art);
                    if (!id) return alert("Este artículo no tiene id válido.");
                    return await deleteArticle(id);
                  }}
                  onArticuloReservado={(articuloActualizado) => {
                    const id = getArticuloId(articuloActualizado);
                    if (!id) return;
                    const listing = withoutArticleFaq(articuloActualizado);
                    setProducts((prev) =>
                      prev.map((p) =>
                        String(getArticuloId(p)) === String(id)
                          ? { ...p, ...listing }
                          : p
                      )
                    );
                    load({ refreshPersonal: true });
                  }}
                />
              )}

              {currentView === "how-it-works" && <HowItWorks reuseImpact={homePage.reuseImpact} onBack={() => setCurrentView("home")} />}
              </Suspense>
            </main>
            {!(mobileApp && currentView === 'profile') && <Footer hideBrand={mobileApp && currentView === 'home'} onHowItWorks={() => {
              setCurrentView("how-it-works");
              window.scrollTo(0, 0);
            }} />}

            <DeferredPanel active={isAuthOpen}>
            <AuthModal
              isOpen={isAuthOpen}
              referralToken={referralToken}
              onClose={() => setIsAuthOpen(false)}
              onLogin={() => setIsAuthOpen(false)}
            />
            </DeferredPanel>

            <DeferredPanel active={isPublishOpen}>
            <PublishModal
              isOpen={isPublishOpen}
              onClose={() => setIsPublishOpen(false)}
              onPublish={handleAddProduct}
              currentCity={selectedCity===ALL_CITIES ? undefined : selectedCity}
              user={currentUser}
              categories={CATEGORY_TREE}
            />
            </DeferredPanel>

            <DeferredPanel active={!!selectedProduct}>{productDetail}</DeferredPanel>

            <DeferredPanel active={isManageOpen}>
            <ManageArticleModal
              isOpen={isManageOpen}
              article={manageArticle}
              inventoryManagementOnly
              user={currentUser}
              onClose={() => {
                setIsManageOpen(false);
                setManageArticle(null);
              }}
              onAcquireCredits={() => {
                setIsManageOpen(false);
                setManageArticle(null);
                setMobileCreditsUser({ id:currentUser.id, balance:currentUser.saldo });
              }}
              onCancelSaleSuccess={async (updatedArticle) => {
                const id = getArticuloId(updatedArticle || manageArticle);
                const fresh = updatedArticle
                  ? { success: true, data: updatedArticle }
                  : await (await import("./supabase/articleService")).getArticleWithImages(id);
                if (!fresh.success) throw new Error(fresh.error);
                applyArticleUpdate(fresh.data);
                await loadNotifications();
              }}
              onOpenChat={async ({ article, buyerId }) => {
                // ✅ BLOQUEO REVISIÓN (gestión)
                if (isInReview(article)) {
                  alert("Este artículo está en revisión. El chat está deshabilitado temporalmente.");
                  return;
                }
                await openChatByArticleAndBuyer({ article, buyerId });
              }}
            />
            </DeferredPanel>

            <DeferredPanel active={isEditOpen}>
            <EditArticleModal
              categories={CATEGORY_TREE}
              isOpen={isEditOpen}
              article={editArticle}
              inventoryOnly={editInventoryOnly}
              onAcquireCredits={() => {
                setIsEditOpen(false);
                setEditArticle(null);
                setMobileCreditsUser({ id:currentUser.id, balance:currentUser.saldo });
              }}
              onClose={() => {
                setIsEditOpen(false);
                setEditArticle(null);
              }}
              onUpdateSuccess={async (updated) => {
                if (updated?.id) invalidateOpenFaq(updated.id);
                // ✅ Recarga completa solo cuando se edita un artículo (datos pueden haber cambiado)
                await load({ refreshPersonal: true });
              }}
            />
            </DeferredPanel>

            {!activeChat?.integrated && chatPanel}

          </div>
        }
      />

      {['/terminos','/privacidad','/pagos','/cookies','/datos-personales','/normas'].map(path=><Route key={path} path={path} element={<Terms key={path} path={path}/>} />)}
      </Routes>
      {mobileCreditsUser && mobileCreditsUser.id === currentUser?.id && !isUserBlocked && !wompiReturn &&
        <WompiReturnDialog key={`mobile-credits-${mobileCreditsUser.id}`} accountCredits={mobileCreditsUser} onClose={() => setMobileCreditsUser(null)}
          onConfirmed={balance => notifyCreditBalance(currentUser.id,balance)} />}
      {wompiReturn&&currentUser?.id&&<WompiReturnDialog key={`wompi-return-${currentUser.id}`} reference={wompiReturn.reference} transactionId={wompiReturn.transactionId} hosted={wompiReturn.hosted}
        onConfirmed={wompiReturn.hosted?undefined:balance=>notifyCreditBalance(currentUser?.id,balance)} onClose={()=>{
          const url=new URL(window.location.href);for(const key of ['wompi_return','wompi_sandbox','reference','id'])url.searchParams.delete(key);
          window.history.replaceState(null,'',url.pathname+url.search+url.hash);setWompiReturn(null);
        }}/>}
      <LegalConsentDialog key={currentUser?.id||'anonymous'} userId={currentUser?.id} onLogout={handleLogout}/>
    </Suspense></OfferOptions.Provider>
  );
}
