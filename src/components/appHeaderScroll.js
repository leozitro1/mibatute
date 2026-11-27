export function appHeaderScrollState(y = 0) {
  return { lastY: y, anchor: y, direction: 0, collapsed: false };
}

export function nextAppHeaderScroll(state, y, logoHeight) {
  const delta = y - state.lastY;
  if (!delta && y > 16) return state;
  const direction = delta > 0 ? 1 : delta < 0 ? -1 : state.direction;
  const anchor = direction === state.direction ? state.anchor : state.lastY;
  let collapsed = state.collapsed;
  if (y <= 16) collapsed = false;
  else if (direction === 1 && y >= Math.max(96, logoHeight + 16) && y - anchor >= 12) collapsed = true;
  else if (direction === -1 && anchor - y >= 8) collapsed = false;
  return { lastY: y, anchor, direction, collapsed };
}

export function attachAppHeaderScroll({ win, doc, header, slot }) {
  if (!header || !slot) return () => {};
  const position = () => Math.max(0, Math.min(win.scrollY || 0, Math.max(0, doc.documentElement.scrollHeight - win.innerHeight)));
  let state = appHeaderScrollState(position()), frame = null, logoHeight = 0;
  const apply = () => {
    const value = String(state.collapsed);
    if (header.dataset.appSearchCollapsed !== value) header.dataset.appSearchCollapsed = value;
  };
  const measure = () => {
    logoHeight = Math.max(0, Math.round(slot.offsetTop));
    header.style.setProperty('--app-logo-row-height', `${logoHeight}px`);
  };
  const update = () => {
    frame = null;
    const y = position();
    // Keyboard scrolling, modal body locks and pinch zoom must not move the search field.
    if (doc.body.style.position === 'fixed' || (win.visualViewport?.scale || 1) > 1 || header.contains(doc.activeElement) || doc.querySelector('dialog[open]')) {
      state = { ...appHeaderScrollState(y), collapsed: state.collapsed };
      return;
    }
    state = nextAppHeaderScroll(state, y, logoHeight);
    apply();
  };
  const scroll = () => { if (frame === null) frame = win.requestAnimationFrame(update); };
  const focus = event => {
    if (!slot.contains(event.target)) {
      state = appHeaderScrollState(position());
      apply();
    }
  };
  header.dataset.appScrollEnabled = 'true';
  measure(); apply();
  const observer = win.ResizeObserver ? new win.ResizeObserver(measure) : null;
  observer?.observe(header); observer?.observe(slot);
  win.addEventListener('scroll', scroll, { passive: true });
  win.addEventListener('resize', measure);
  header.addEventListener('focusin', focus);
  return () => {
    win.removeEventListener('scroll', scroll);
    win.removeEventListener('resize', measure);
    header.removeEventListener('focusin', focus);
    observer?.disconnect();
    if (frame !== null) win.cancelAnimationFrame(frame);
    delete header.dataset.appScrollEnabled;
    delete header.dataset.appSearchCollapsed;
    header.style.removeProperty('--app-logo-row-height');
  };
}
