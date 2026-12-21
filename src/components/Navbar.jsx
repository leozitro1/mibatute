import { ALL_CITIES } from '../seo/publicSite.js';
import CatalogSearchAssist from './CatalogSearchAssist.jsx';
import { rememberSearch } from './catalogSearch.js';
import StyledSelect from "./StyledSelect.jsx";
// src/components/Navbar.jsx
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, MapPin, User, Home, ChevronDown, LogOut, Bell, X, Plus, Coins, Settings, LockKeyhole } from "lucide-react";
import './Navbar.css';
import useLocations from "../data/useLocations.js";
import { supabase } from "../supabase/supabaseClient";
import NotificationsDropdown from './NotificationsDropdown.jsx';
import { isBellUnread, sortBellNotifications } from './notificationPresentation.js';
import { CREDIT_BALANCE_CHANGED } from './creditBalance.js';
import useLocalAppNotices from './useLocalAppNotices.js';
import { LocalNoticeBanner, LocalNoticeSettings } from './LocalAppNotices.jsx';
import AppUpdateBanner from './AppUpdateBanner.jsx';
import MobileAppSettings from './MobileAppSettings.jsx';
import useMobileTextSize from './useMobileTextSize.js';
import { attachAppHeaderScroll } from './appHeaderScroll.js';

const BRAND_SLOGANS = [
  'Publica gratis. Vende sin comisiones.',
  'Publica, vende y quédate con el 100%.',
  'Tu producto, tu precio, tu ganancia.',
  'Vender no debería costarte una comisión.',
  'Un mercado libre de comisiones.',
  'Tú vendes. Tú ganas.',
  'Paga por publicar, no por vender.',
];

function selectBrandSlogan() {
  const key = 'mercaremate-navbar-slogan';
  try {
    const storedIndex = Number(sessionStorage.getItem(key));
    const index = Number.isInteger(storedIndex) && storedIndex >= 0 && storedIndex < BRAND_SLOGANS.length ? storedIndex : 0;
    sessionStorage.setItem(key, String((index + 1) % BRAND_SLOGANS.length));
    return BRAND_SLOGANS[index];
  } catch {
    return BRAND_SLOGANS[0];
  }
}

const brandSlogan = selectBrandSlogan();

function Badge({ count = 0 }) {
  const n = Number(count || 0);
  if (!n) return null;

  const label = n > 99 ? "99+" : String(n);

  return (
    <span
      className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white"
      aria-label={`${label} notificaciones`}
      title={`${label} notificaciones`}
    >
      {label}
    </span>
  );
}

function formatRemaining(ms) {
  const total = Math.max(0, Number(ms || 0));
  const sec = Math.ceil(total / 1000);

  const days = Math.floor(sec / 86400);
  const hrs = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = sec % 60;

  const parts = [];
  if (days) parts.push(`${days} día${days === 1 ? "" : "s"}`);
  if (hrs) parts.push(`${hrs} h`);
  if (mins) parts.push(`${mins} min`);
  if (!days && !hrs && !mins) parts.push(`${secs} s`);

  return parts.join(" ");
}

export default function Navbar({
  searchAccessory,
  onSearch,
  searchTerm,
  currentCity,
  allCities = false,
  onCityChange,

  categories = [],
  selectedCategory = "",
  onCategoryChange,
  selectedSubcategory = "",
  onSubcategoryChange,

  onPublishClick,
  user,
  onProfileClick,
  onCreditsClick,
  onLoginClick,
  onLogout,
  onGoHome,

  notifProfileCount = 0, // eslint-disable-line no-unused-vars
  notifChatCount = 0,
  onMessagesClick,

  notifications = [],
  onNotificationClick,
  onNotificationSeen,
  onMarkAllNotificationsRead,
  onNotificationsOpen,
  isProfile = false,
  profileHeaderRef,
  appSearchHeaderRef,
  mobileCatalogHome = false,
  appMode = false,
  activeChatId = null,
  realtimeStatus = "CONNECTING",
}) {
  const sloganId = useId();
  const { ACTIVE_COLOMBIA_DATA } = useLocations();
  useEffect(() => {
    if (!(allCities && currentCity===ALL_CITIES) && ACTIVE_COLOMBIA_DATA.length && !ACTIVE_COLOMBIA_DATA.some(item => item.city === currentCity)) {
      onCityChange(ACTIVE_COLOMBIA_DATA[0].city);
    }
  }, [ACTIVE_COLOMBIA_DATA, allCities, currentCity, onCityChange]);
  const displayName = user?.nombre?.trim() || user?.displayName?.trim() || user?.email?.trim() || "";
  const avatarLetter = (displayName?.[0] || "U").toUpperCase();

  const [localSearchValue, setSearchValue] = useState("");
  const searchValue = searchTerm ?? localSearchValue;
  const searchInputRef = useRef(null);
  const [searchFocused,setSearchFocused]=useState(false);
  const chooseSearch=value=>{ setSearchValue(value);onSearch?.(value);setSearchFocused(false); };
  const [credits, setCredits] = useState({ uid: null, saldo: null });
  const liveStatusRef = useRef(realtimeStatus);
  liveStatusRef.current = realtimeStatus;

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    let pending = false;
    let lastRefresh = 0;
    let version = 0;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      const requestVersion = version;
      try {
        const { data, error } = await supabase.from("cupos").select("saldo")
          .eq("usuario_id", user.id).maybeSingle();
        if (active && requestVersion === version) {
          lastRefresh = Date.now();
          setCredits({ uid: user.id, saldo: error ? null : Number(data?.saldo ?? 0) });
        }
      } finally { pending = false; }
    };
    const onVisible = () => {
      if (liveStatusRef.current !== "SUBSCRIBED" && document.visibilityState === "visible" && Date.now() - lastRefresh >= 60000) refresh();
    };
    const onBalanceChanged = ({ detail }) => {
      if (detail?.uid !== user.id || !Number.isFinite(detail.saldo) || detail.saldo < 0) return;
      version++;
      lastRefresh = Date.now();
      setCredits({ uid: user.id, saldo: detail.saldo });
    };
    refresh();
    window.addEventListener(CREDIT_BALANCE_CHANGED, onBalanceChanged);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.removeEventListener(CREDIT_BALANCE_CHANGED, onBalanceChanged);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user?.id]);
  const creditBalance = credits.uid === user?.id ? credits.saldo : null;

  const [banUntil, setBanUntil] = useState(user?.ban_until || null);
  useEffect(() => { setBanUntil(user?.ban_until || null); }, [user?.id, user?.ban_until]);
  const [isBlocked, setIsBlocked] = useState(false);
  useEffect(()=>{setIsBlocked(!!(user?.is_blocked||user?.bloqueado));},[user?.id,user?.is_blocked,user?.bloqueado]);
  const [remainingMs, setRemainingMs] = useState(0);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const isBanned = useMemo(() => {
    if (!banUntil) return false;
    const t = new Date(banUntil).getTime();
    return Number.isFinite(t) && t > Date.now();
  }, [banUntil]);

  useEffect(() => {
    if (!banUntil) {
      setRemainingMs(0);
      return;
    }

    const tick = () => {
      const t = new Date(banUntil).getTime();
      const ms = Math.max(0, t - Date.now());
      setRemainingMs(ms);
      if (ms <= 0) setBanUntil(null);
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [banUntil]);



  const handleLogoClick = () => {
    if (typeof onGoHome === "function") return onGoHome();
  };

  const categoriesNormalized = Array.isArray(categories)
    ? categories
        .map((c) => {
          if (typeof c === "string") return { key: c, label: c, subs: [] };
          if (c && typeof c === "object") {
            const key = c.key || c.label || "";
            const label = c.label || c.key || "";
            const subs = Array.isArray(c.subs)
              ? c.subs.map((s) => ({
                  key: s.key || s.label || s,
                  label: s.label || s.key || s,
                }))
              : [];
            return { key, label, subs };
          }
          return null;
        })
        .filter(Boolean)
    : [];

  const selectedCatObj = categoriesNormalized.find((c) => String(c.key) === String(selectedCategory)) || null;
  const subcategoriesNormalized = useMemo(() => {
    return (selectedCatObj?.subs || []).map((s) => (typeof s === "string" ? s : s?.key || s?.label || "")).filter(Boolean);
  }, [selectedCatObj]);

  const msgBtnRef = useRef(null);
  const [openNotifs, setOpenNotifs] = useState(false);
  const [settingsOpen,setSettingsOpen] = useState(false);
  const appHeader = useRef(null), appSearchSlot = useRef(null);
  const setAppSearchSlot = useCallback(node => {
    appSearchSlot.current = node;
    appSearchHeaderRef?.(node);
  }, [appSearchHeaderRef]);
  useEffect(() => {
    if (!appMode || !mobileCatalogHome || openNotifs || settingsOpen || showLogoutConfirm) return;
    return attachAppHeaderScroll({ win: window, doc: document, header: appHeader.current, slot: appSearchSlot.current });
  }, [appMode, mobileCatalogHome, openNotifs, settingsOpen, showLogoutConfirm]);
  const mobileText = useMobileTextSize(appMode);
  const localNotices = useLocalAppNotices({uid:user?.id,active:appMode && !isBlocked && !user?.is_blocked && !user?.bloqueado,items:notifications,activeChatId});
  const [markingNotifications,setMarkingNotifications]=useState(false);
  const [notificationMarkError,setNotificationMarkError]=useState('');
  const markingRef=useRef(false);
  const markAllNotifications=async()=>{
    if(markingRef.current)return;markingRef.current=true;setMarkingNotifications(true);setNotificationMarkError('');
    try{await onMarkAllNotificationsRead?.();}
    catch{setNotificationMarkError('No se pudieron marcar. Inténtalo de nuevo.');}
    finally{markingRef.current=false;setMarkingNotifications(false);}
  };

  useEffect(() => {
    setOpenNotifs(false);
  }, [user?.id]);

  // Read state is independent of whether an item remains in the recent history.
  const visibleNotifs = useMemo(() => sortBellNotifications(notifications), [notifications]);
  const dropdownCount = Array.isArray(notifications)
    ? visibleNotifs.filter(isBellUnread).length : Number(notifChatCount || 0);

  const handleMessagesButton = () => {
    if (user && isBlocked) {
      alert("🚫 Tu cuenta está BLOQUEADA.\n\nNo puedes usar chats.");
      return;
    }

    const hasList = Array.isArray(notifications);
    if (!hasList) {
      onMessagesClick?.();
      return;
    }
    setOpenNotifs((v) => !v);
    if (!openNotifs) {
      onNotificationsOpen?.();
    }
  };

  const handleNotifClick = async (item) => {
    setOpenNotifs(false);

    try {
      await onNotificationSeen?.(item);
    } catch { /* Opening the destination must remain possible if marking fails. */ }
    try {
      await onNotificationClick?.(item);
    } catch { /* Destination handlers report their own errors. */ }
  };

  const handlePublish = () => {
    if (!user) {
      onLoginClick?.();
      return;
    }

    if (isBlocked) {
      alert("🚫 Tu cuenta está BLOQUEADA.\n\nNo puedes publicar ni usar chats.");
      return;
    }

    if (isBanned) {
      alert(`🚫 Estás sancionado.\n\nPuedes publicar en: ${formatRemaining(remainingMs)}`);
      return;
    }

    onPublishClick?.();
  };

  const accountUnverified = !!user && user.accountStatusVerified !== true;
  const publishDisabled = !!user && (isBlocked || isBanned || accountUnverified);
  const publishTitle = !user
    ? "Publica gratis"
    : isBlocked
    ? "Cuenta bloqueada"
    : isBanned
    ? `Sancionado. Puedes publicar en ${formatRemaining(remainingMs)}`
    : accountUnverified
    ? 'No se pudo verificar tu cuenta. Vuelve a cargar la app.'
    : "Publica gratis";
  const balanceLabel = isBlocked ? `${creditBalance ?? '...'} créditos bloqueados` : creditBalance === null ? 'Saldo no disponible' : `${creditBalance} créditos disponibles`;

  return (
    <>
      <AppUpdateBanner active appMode={appMode} />
      <LocalNoticeBanner notice={settingsOpen && localNotices.banner?.preview ? null : localNotices.banner} onClose={localNotices.dismissBanner} onView={() => {
        const notice = localNotices.banner;
        const target = !notice?.preview && notifications.find(item => localNotices.matchesBanner(item));
        localNotices.dismissBanner();
        if (target && onNotificationClick) { void handleNotifClick(target); return; }
        setOpenNotifs(true);onNotificationsOpen?.();msgBtnRef.current?.focus({preventScroll:true});
      }} />
      {user && !['CONNECTING', 'SUBSCRIBED'].includes(realtimeStatus) && <p role="status" className="bg-amber-50 px-4 py-2 text-center text-xs text-amber-800">
        {realtimeStatus === 'RECOVERING' ? 'Actualizando tus avisos…' : 'Reconectando tus notificaciones…'}
      </p>}
      <nav ref={appHeader} data-app-header-held-open={openNotifs || settingsOpen || showLogoutConfirm ? 'true' : undefined} className={`bg-white border-b border-gray-200 sticky top-0 z-50${appMode ? ' navbar-app-mode' : ''}${isProfile ? ' navbar-profile' : ''}${mobileCatalogHome ? ' navbar-mobile-catalog' : ''}`}>

        <div className="navbar-layout max-w-7xl mx-auto px-3 sm:px-4 py-3 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2 sm:gap-4">
          {isProfile && <div ref={profileHeaderRef} className="navbar-profile-identity" />}
          <button
            type="button"
            className="navbar-brand flex max-w-full shrink-0 items-center text-left cursor-pointer"
            onClick={handleLogoClick}
            aria-label="Mercaremate BETA, ir al inicio"
            aria-describedby={sloganId}
            title="Ir al inicio"
          >
            <div className="min-w-0">
              <span className="flex flex-wrap items-center gap-1 sm:gap-2">
                <img src="/mercaremate-logo-verde.svg" alt="" width="224" height="73" className="navbar-wordmark" />
                <span className="navbar-beta" title="Versión en desarrollo">BETA</span>
              </span>
              <span id={sloganId} className="navbar-slogan">
                {brandSlogan}
              </span>

              {user && isBlocked ? (
                <span className="mt-1 text-[11px] font-black text-red-700">Cuenta BLOQUEADA</span>
              ) : null}
              {user && !isBlocked && isBanned ? (
                <span className="mt-1 text-[11px] font-black text-orange-700">
                  Sanción: {formatRemaining(remainingMs)}
                </span>
              ) : null}
            </div>
          </button>

          <div className={`navbar-search-region order-3 basis-full xl:order-none xl:basis-auto flex-1 min-w-0 relative${isProfile ? " opacity-40 pointer-events-none select-none" : ""}`}>
            <div className="navbar-search-field flex min-w-0 items-center rounded-xl border border-gray-200 bg-gray-100 focus-within:ring-2 focus-within:ring-forest-green">
              <div className="relative min-w-0 flex-1"
                onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setSearchFocused(false);}}>
                <input
                  ref={searchInputRef}
                  type="text" maxLength={160} autoComplete="off"
                  onFocus={()=>setSearchFocused(true)}
                  onKeyDown={event=>{
                    if(event.key==='Escape')setSearchFocused(false);
                    if(event.key==='Enter'){rememberSearch(searchValue);setSearchFocused(false);}
                  }}
                  value={searchValue}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSearchFocused(true);
                    setSearchValue(v);
                    onSearch?.(v);
                  }}
                  placeholder="¿Qué estás buscando?"
                  className="navbar-search-input w-full min-w-0 bg-transparent py-3 pl-10 pr-11 outline-none text-sm"
                  aria-label="Buscar"
                />
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} aria-hidden="true" />
                {searchValue?.trim()?.length > 0 ? (
                  <button type="button"
                    onClick={() => {
                      setSearchValue("");
                      onSearch?.("");
                      requestAnimationFrame(() => searchInputRef.current?.focus());
                    }}
                    className="site-icon-close inline-flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 h-11 w-11 rounded-lg text-gray-500 hover:text-forest-green transition"
                    aria-label="Borrar búsqueda" title="Borrar búsqueda">
                    <X size={16} />
                  </button>
                ) : null}
                {searchFocused && <CatalogSearchAssist term={searchValue} city={currentCity} onChoose={chooseSearch} />}
              </div>
              {searchAccessory}
              <div className="navbar-search-city relative flex min-h-11 shrink-0 items-center gap-1.5 border-l border-gray-200 pl-2 pr-2 sm:pl-3">
                <MapPin size={15} className="shrink-0 text-forest-green" aria-hidden="true" />
                <StyledSelect searchable align="end" value={currentCity} onChange={(e) => onCityChange?.(e.target.value)}
                  className="min-h-11 min-w-0 max-w-28 bg-transparent pr-4 text-xs font-medium text-gray-700 outline-none appearance-none cursor-pointer focus-visible:outline-2 focus-visible:outline-forest-green"
                  aria-label="Seleccionar ciudad">
                  {allCities&&<option value={ALL_CITIES}>Todas</option>}
                  {ACTIVE_COLOMBIA_DATA.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
                </StyledSelect>
              </div>
            </div>
            {categoriesNormalized.length > 0 ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <div className="relative flex items-center gap-1 bg-white border border-gray-200 rounded-full px-3 py-1 shadow-sm hover:border-forest-green transition-colors cursor-pointer group">
                    <span className="text-[10px] font-black uppercase text-gray-400">Cat</span>
                    <select
                      value={selectedCategory || ""}
                      onChange={(e) => {
                        const v = e.target.value;
                        onCategoryChange?.(v);
                      }}
                      className="bg-transparent text-[11px] font-bold text-gray-600 outline-none appearance-none cursor-pointer pr-6"
                      aria-label="Filtrar por categoría"
                    >
                      <option value="Todo">Todas</option>
                      {categoriesNormalized.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={12}
                      className="absolute right-2 text-gray-400 group-hover:text-forest-green pointer-events-none"
                    />
                  </div>

                  {subcategoriesNormalized.length > 0 ? (
                    <div className="relative flex items-center gap-1 bg-white border border-gray-200 rounded-full px-3 py-1 shadow-sm hover:border-forest-green transition-colors cursor-pointer group">
                      <span className="text-[10px] font-black uppercase text-gray-400">Sub</span>
                      <select
                        value={selectedSubcategory || ""}
                        onChange={(e) => onSubcategoryChange?.(e.target.value)}
                        className="bg-transparent text-[11px] font-bold text-gray-600 outline-none appearance-none cursor-pointer pr-6"
                        aria-label="Filtrar por subcategoría"
                      >
                        <option value="">Todas</option>
                        {subcategoriesNormalized.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        size={12}
                        className="absolute right-2 text-gray-400 group-hover:text-forest-green pointer-events-none"
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
          </div>

          <div className="navbar-actions flex shrink-0 items-center gap-1 sm:gap-3">
            <button
              type="button"
              onClick={handlePublish}
              disabled={publishDisabled}
              title={publishTitle}
              aria-label={publishTitle}
              className={`navbar-publish-button inline-flex items-center justify-center h-9 w-9 sm:h-auto sm:w-auto sm:px-5 sm:py-2 rounded-lg text-xs sm:text-sm font-black transition shadow-md ${
                publishDisabled
                  ? "bg-gray-200 text-gray-500 cursor-not-allowed"
                  : "bg-forest-green text-white hover:bg-opacity-90"
              }`}
            >
              <Plus size={19} className="sm:hidden" aria-hidden="true" />
              <span className="navbar-publish-mobile-label" aria-hidden="true">Publicar</span>
              <span className="navbar-publish-desktop-label hidden sm:inline">{user && isBlocked
                ? "Publicar (bloqueado)"
                : user && isBanned
                ? `Publicar (${formatRemaining(remainingMs)})`
                : accountUnverified
                ? 'Verifica tu cuenta'
                : "Publica gratis"}</span>
            </button>

            <div className="navbar-account-actions">
            {(user || appMode) && <button type="button" className="navbar-mobile-balance"
              onClick={user ? () => onCreditsClick?.(creditBalance) : onLoginClick}
              disabled={!!user && isBlocked}
              title={user ? balanceLabel : 'Inicia sesión para ver tus créditos'}
              aria-label={user ? balanceLabel : 'Inicia sesión para ver tus créditos'}>
              {isBlocked ? <LockKeyhole size={16} aria-hidden="true" /> : <Coins size={16} aria-hidden="true" />}
              {user && (creditBalance === null ? '...' : creditBalance.toLocaleString('es-CO'))}
            </button>}
            {user || appMode ? (
              <div className="relative">
                <button
                  ref={msgBtnRef}
                  type="button"
                  onClick={user ? handleMessagesButton : onLoginClick}
                  disabled={!!user && isBlocked}
                  className={`relative p-2 rounded-xl transition ${
                    isBlocked ? "bg-gray-200 cursor-not-allowed" : "bg-gray-100 hover:bg-gray-200"
                  }`}
                  title={isBlocked ? "Cuenta bloqueada" : "Notificaciones"}
                  aria-label="Notificaciones"
                  aria-expanded={openNotifs}
                  aria-haspopup="dialog"
                >
                  <Bell size={18} className={isBlocked ? "text-gray-400" : "text-gray-700"} />
                  {user && !isBlocked ? <Badge count={dropdownCount} /> : null}
                </button>

                {user && openNotifs && !isBlocked && <NotificationsDropdown
                  key={user.id}
                  anchorRef={msgBtnRef}
                  onClose={() => setOpenNotifs(false)}
                  items={visibleNotifs}
                  onItemClick={handleNotifClick}
                  onMarkAllRead={onMarkAllNotificationsRead?markAllNotifications:undefined}
                  marking={markingNotifications}
                  markError={notificationMarkError}
                  localPreferences={appMode && user ? <LocalNoticeSettings controller={localNotices} inline /> : null}
                />}
              </div>
            ) : null}

            {user ? (
              <div className="navbar-desktop-account flex items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  onClick={onProfileClick}
                  className="relative flex items-center gap-2 cursor-pointer bg-gray-50 p-1 rounded-full sm:pr-3 border border-gray-100 hover:border-forest-green transition"
                  title="Ver perfil"
                  aria-label="Ver perfil"
                >
                  <div className="relative w-8 h-8">
                    <div className="w-8 h-8 bg-forest-green text-white rounded-full flex items-center justify-center font-black text-xs">
                      {avatarLetter}
                    </div>
                  </div>

                  <span className="text-xs font-bold text-gray-700 hidden sm:block max-w-[140px] truncate">
                    {displayName}
                  </span>
                  <span className="credit-balance inline-flex items-center gap-1 px-1.5 text-xs font-semibold tabular-nums"
                    title={balanceLabel}
                    aria-label={balanceLabel}>
                    {isBlocked ? <LockKeyhole size={16} className="shrink-0 text-gray-400" aria-hidden="true" /> : <Coins size={16} className="shrink-0" aria-hidden="true" />}
                    {creditBalance === null ? '...' : creditBalance.toLocaleString('es-CO')}
                  </span>
                </button>

            <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowLogoutConfirm(true);
                  }}
                  className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 transition"
                  title="Salir"
                  aria-label="Salir"
                >
                  <LogOut size={16} className="text-gray-600" />
                </button>
              </div>
            ) : (
              <div className="navbar-desktop-account flex items-center gap-1 sm:gap-2">
            {/* ✅ TyC siempre visible (abre en nueva pestaña) */}


                <button
                  type="button"
                  onClick={onLoginClick}
                  className="p-2 rounded-xl hover:bg-gray-100 transition"
                  aria-label="Ingresar"
                  title="Ingresar"
                >
                  <User className="text-gray-400 hover:text-forest-green transition" />
                </button>
                 <a
              href="/terminos"
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 transition inline-flex items-center justify-center"
              title="Términos y condiciones"
              aria-label="Términos y condiciones"
            >
              <span className="text-[11px] font-black text-gray-400 leading-none">TC</span>
            </a>
              </div>
            )}
            </div>
          </div>
        </div>
        {appMode && mobileCatalogHome && <div ref={setAppSearchSlot} className="navbar-app-search-slot" />}
      </nav>

      <nav className="mobile-app-nav" aria-label="Navegación de la app">
        <button type="button" onClick={isProfile ? handleLogoClick : user ? onProfileClick : onLoginClick}
          aria-label={isProfile ? 'Inicio' : user ? 'Perfil' : 'Ingresar'} title={isProfile ? 'Inicio' : user ? 'Perfil' : 'Ingresar'}>
          {isProfile ? <Home size={24} aria-hidden="true" /> : <User size={24} aria-hidden="true" />}
        </button>
        <button type="button" onClick={user ? () => onCreditsClick?.(creditBalance) : onLoginClick} disabled={isBlocked}
          aria-label="Créditos: recargar e historial de recargas" title="Créditos y recargas">
          <Coins size={24} aria-hidden="true" />
        </button>
        <button type="button" className="mobile-app-publish" onClick={handlePublish} disabled={publishDisabled}
          aria-label={`Publicar: ${publishTitle}`} title={publishTitle}>
          <Plus size={22} aria-hidden="true" /><span>Publicar</span>
        </button>
        <button type="button" className="mobile-app-settings" onClick={() => {setOpenNotifs(false);setSettingsOpen(true);}} aria-label="Configuración" title="Configuración">
          <Settings size={24} aria-hidden="true" />
        </button>
        <button type="button" onClick={user ? () => setShowLogoutConfirm(true) : handleLogoClick}
          aria-label={user ? 'Salir' : 'Inicio'} title={user ? 'Salir' : 'Inicio'}>
          {user ? <LogOut size={23} aria-hidden="true" /> : <Home size={24} aria-hidden="true" />}
        </button>
      </nav>

      {settingsOpen && appMode && <MobileAppSettings textSize={mobileText.size} onTextSize={mobileText.setSize}
        notices={localNotices} userId={user?.id} onLogin={onLoginClick} onClose={() => setSettingsOpen(false)} />}

      {showLogoutConfirm && (
        <div className="marketplace-overlay fixed inset-0 z-[300] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-label="Confirmar salida" className="marketplace-surface marketplace-modal w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden animate-in zoom-in duration-150">
            <div className="p-5 border-b">
              <div className="font-black text-gray-800 uppercase tracking-widest text-sm">Confirmar salida</div>
              <div className="text-sm text-gray-600 mt-1">¿Seguro que quieres salir?</div>
            </div>

            <div className="p-5 flex gap-3">
              <button
                type="button"
                className="flex-1 py-3 rounded-2xl font-black uppercase tracking-widest border-2 border-gray-200 text-gray-700 hover:bg-gray-50 transition"
                onClick={() => setShowLogoutConfirm(false)}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="flex-1 py-3 rounded-2xl font-black uppercase tracking-widest bg-forest-green text-white hover:opacity-90 transition"
                onClick={() => {
                  setShowLogoutConfirm(false);
                  onLogout?.();
                }}
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
