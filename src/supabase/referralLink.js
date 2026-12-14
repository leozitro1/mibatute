const storageKey = 'mercaremate.referral';
const invitationPattern = /^#invitacion=([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})$/i;

export function referralFromHash(hash) {
  return invitationPattern.exec(hash)?.[1].toLowerCase() ?? null;
}

export function referralShareLink(origin, token) {
  const url = new URL('/', origin);
  url.hash = `invitacion=${token}`;
  return url.href;
}

let remembered = null;

export function captureReferral(location = window.location, history = window.history) {
  if (!location.hash.startsWith('#invitacion=')) return;
  remembered = referralFromHash(location.hash);
  try {
    if (remembered) window.sessionStorage.setItem(storageKey, remembered);
    else window.sessionStorage.removeItem(storageKey);
  } catch { /* Private browsing may limit storage. */ }
  history.replaceState(history.state, '', location.pathname + location.search);
}

export function storedReferral() {
  try {
    return remembered ?? window.sessionStorage.getItem(storageKey);
  } catch {
    return remembered;
  }
}

export function forgetReferral() {
  remembered = null;
  try { window.sessionStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
  window.dispatchEvent(new Event('mercaremate:referral-cleared'));
}
