export const INSTALL_DISMISSED_KEY = 'mb_install_suggestion_dismissed';
export const INSTALLED_MODE = '(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)';
export const MOBILE_WIDTH = '(max-width: 1023px)';
export const INSTALL_SNOOZED_UNTIL_KEY = 'mb_install_suggestion_snoozed_until';
export const INSTALL_SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

export function installSuggestionDevicePlatform(browser = globalThis.window, previewPlatform = null) {
  if (!browser || browser.navigator.standalone === true || browser.matchMedia(INSTALLED_MODE).matches
    || browser.document?.documentElement?.dataset?.localAppPreview === 'true') return null;
  if (['ios','android'].includes(previewPlatform)) return previewPlatform;
  if (!browser.matchMedia(MOBILE_WIDTH).matches) return null;
  const { userAgent = '', platform = '', maxTouchPoints = 0 } = browser.navigator;
  if (/iPhone|iPad|iPod/i.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)) return 'ios';
  return /Android/i.test(userAgent) ? 'android' : null;
}

export function installSuggestionPlatform(browser = globalThis.window, now = Date.now(), previewPlatform = null) {
  const device = installSuggestionDevicePlatform(browser, previewPlatform);
  if (!device) return null;
  if (['ios','android'].includes(previewPlatform)) return device;
  try { if (browser.sessionStorage.getItem(INSTALL_DISMISSED_KEY) === '1') return null; } catch { /* The hint still works when storage is unavailable. */ }
  try { if (Number(browser.localStorage?.getItem(INSTALL_SNOOZED_UNTIL_KEY)) > now) return null; } catch { /* Fall back to this session. */ }
  return device;
}

export function dismissInstallSuggestion(browser = globalThis.window, now = Date.now()) {
  try { browser?.sessionStorage.setItem(INSTALL_DISMISSED_KEY, '1'); } catch { /* Closing remains available. */ }
  try { browser?.localStorage.setItem(INSTALL_SNOOZED_UNTIL_KEY, String(now + INSTALL_SNOOZE_MS)); } catch { /* Session-only when storage is blocked. */ }
}

// One delayed attempt; if another panel is open, wait for its DOM change instead of polling.
export function scheduleInstallSuggestion(browser, onShow, delay = 4500) {
  let stopped = false, due = false, observer, frame;
  const document = browser.document;
  const tryShow = () => {
    if (stopped || !due || document.visibilityState === 'hidden' || document.body.style.position === 'fixed'
      || document.querySelector('dialog[open], [aria-modal="true"]')
      || document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) return;
    stopped = true; observer?.disconnect(); document.removeEventListener('visibilitychange', tryShow);
    document.removeEventListener('focusout', queueTryShow); onShow();
  };
  const queueTryShow = () => {
    if (stopped) return;
    if (frame) browser.cancelAnimationFrame(frame);
    frame = browser.requestAnimationFrame(tryShow);
  };
  const timer = browser.setTimeout(() => {
    due = true; tryShow();
    if (!stopped) {
      observer = new browser.MutationObserver(queueTryShow);
      observer.observe(document.body, {subtree:true,childList:true,attributes:true,attributeFilter:['open','aria-modal','style']});
    }
  }, delay);
  document.addEventListener('visibilitychange', tryShow);
  document.addEventListener('focusout', queueTryShow);
  return () => {
    stopped = true; browser.clearTimeout(timer); if (frame) browser.cancelAnimationFrame(frame);
    observer?.disconnect(); document.removeEventListener('visibilitychange', tryShow); document.removeEventListener('focusout', queueTryShow);
  };
}
