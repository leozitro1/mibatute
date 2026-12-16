const storageKey = 'mercaremate.referral';
const invitationPattern = /^#invitacion=([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})$/i;

function compactToken(token) {
  const bytes = token.replaceAll('-', '').match(/../g).map(pair => String.fromCharCode(parseInt(pair, 16)));
  return btoa(bytes.join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function referralFromHash(hash) {
  const legacy = invitationPattern.exec(hash);
  if (legacy) return legacy[1].toLowerCase();
  const code = /^#i=([A-Za-z0-9_-]{22})$/.exec(hash)?.[1];
  if (!code) return null;
  const bytes = atob(code.replaceAll('-', '+').replaceAll('_', '/') + '==');
  const hex = Array.from(bytes, byte => byte.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  const token = hex.replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
  return compactToken(token) === code ? token : null;
}

export function referralShareLink(origin, token) {
  const url = new URL('/', origin);
  url.hash = `i=${compactToken(token)}`;
  return url.href;
}

let remembered = null;

export function captureReferral(location = window.location, history = window.history) {
  if (!location.hash.startsWith('#invitacion=') && !location.hash.startsWith('#i=')) return;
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
