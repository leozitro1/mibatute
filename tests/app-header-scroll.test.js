import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { appHeaderScrollState, nextAppHeaderScroll, attachAppHeaderScroll } from '../src/components/appHeaderScroll.js';

test('app header hides after a downward threshold, returns on upward intent and always expands at the top', () => {
  let state = appHeaderScrollState();
  for (const y of [2, 9, 16, 40, 70, 95]) state = nextAppHeaderScroll(state, y, 76);
  assert.equal(state.collapsed, false);
  state = nextAppHeaderScroll(state, 110, 76); assert.equal(state.collapsed, true);
  state = nextAppHeaderScroll(state, 108, 76); assert.equal(state.collapsed, true);
  state = nextAppHeaderScroll(state, 104, 76); assert.equal(state.collapsed, true);
  state = nextAppHeaderScroll(state, 101, 76); assert.equal(state.collapsed, false);
  state = nextAppHeaderScroll(state, 103, 76); assert.equal(state.collapsed, false);
  state = nextAppHeaderScroll(state, 120, 76); assert.equal(state.collapsed, true);
  assert.equal(nextAppHeaderScroll(state, 0, 76).collapsed, false);
});

function fixture() {
  const win = new EventTarget(), header = new EventTarget(), slot = { offsetTop: 76, contains: element => element?.search === true };
  const values = new Map(), frames = new Map(), observers = [];
  let nextFrame = 0;
  Object.assign(win, { scrollY: 0, innerHeight: 800, visualViewport: { scale: 1 }, requestAnimationFrame(fn) { frames.set(++nextFrame, fn); return nextFrame; }, cancelAnimationFrame(id) { frames.delete(id); },
    ResizeObserver: class { constructor(callback) { this.callback = callback; observers.push(this); } observe() {} disconnect() { this.disconnected = true; } } });
  Object.assign(header, { dataset: {}, style: { setProperty: (key, value) => values.set(key, value), removeProperty: key => values.delete(key) }, contains: element => element?.header === true });
  const doc = { documentElement: { scrollHeight: 3000 }, body: { style: {} }, activeElement: null, modal: false, querySelector() { return this.modal ? {} : null; } };
  const dispose = attachAppHeaderScroll({ win, doc, header, slot });
  const flush = () => { const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback()); };
  const scroll = y => { win.scrollY = y; win.dispatchEvent(new Event('scroll')); };
  return { win, doc, header, slot, frames, observers, values, dispose, flush, scroll };
}

test('scroll work is coalesced in one animation frame and measured header changes are respected', () => {
  const f = fixture();
  f.scroll(100); f.scroll(115); f.scroll(140);
  assert.equal(f.frames.size, 1); assert.equal(f.header.dataset.appSearchCollapsed, 'false');
  f.flush(); assert.equal(f.header.dataset.appSearchCollapsed, 'true');
  assert.equal(f.values.get('--app-logo-row-height'), '76px');
  f.slot.offsetTop = 90; f.observers[0].callback();
  assert.equal(f.values.get('--app-logo-row-height'), '90px');
  f.scroll(125); f.flush(); assert.equal(f.header.dataset.appSearchCollapsed, 'false');
  f.dispose();
});

test('modal locks, search focus and pinch zoom do not shift the search field', () => {
  for (const hold of [f => { f.doc.body.style.position = 'fixed'; }, f => { f.doc.activeElement = { header: true, search: true }; }, f => { f.win.visualViewport.scale = 2; }, f => { f.doc.modal = true; }]) {
    const f = fixture(); hold(f); f.scroll(150); f.flush();
    assert.equal(f.header.dataset.appSearchCollapsed, 'false'); f.dispose();
  }
  const f = fixture(); f.scroll(150); f.flush();
  f.doc.activeElement = { header: true, search: true }; f.scroll(120); f.flush();
  assert.equal(f.header.dataset.appSearchCollapsed, 'true');
  f.doc.activeElement = null; f.scroll(100); f.flush();
  assert.equal(f.header.dataset.appSearchCollapsed, 'false'); f.dispose();
});

test('iOS overscroll bounce does not falsely expand the logo row at the bottom', () => {
  const f = fixture(); f.scroll(2200); f.flush();
  f.scroll(2300); f.flush(); f.scroll(2200); f.flush();
  assert.equal(f.header.dataset.appSearchCollapsed, 'true');
  f.scroll(2180); f.flush(); assert.equal(f.header.dataset.appSearchCollapsed, 'false');
  f.scroll(-30); f.flush(); assert.equal(f.header.dataset.appSearchCollapsed, 'false'); f.dispose();
});

test('focusing hidden logo actions expands them; cleanup cancels pending work and restores the original header', () => {
  const f = fixture(); f.scroll(150); f.flush();
  const event = new Event('focusin'); Object.defineProperty(event, 'target', { value: { header: true } });
  f.header.dispatchEvent(event); assert.equal(f.header.dataset.appSearchCollapsed, 'false');
  f.scroll(200); assert.equal(f.frames.size, 1); f.dispose();
  assert.equal(f.frames.size, 0); assert.equal(f.values.size, 0);
  assert.equal(f.header.dataset.appScrollEnabled, undefined);
  assert.equal(f.header.dataset.appSearchCollapsed, undefined);
  assert.equal(f.observers[0].disconnected, true);
  f.scroll(250); assert.equal(f.frames.size, 0);
});

test('only app home enables the behavior and keeps one real search form through a portal', async () => {
  const navbar = await readFile(new URL('../src/components/Navbar.jsx', import.meta.url), 'utf8');
  assert.ok(navbar.includes('if (!appMode || !mobileCatalogHome || openNotifs || settingsOpen || showLogoutConfirm) return;'));
  const tools = await readFile(new URL('../src/components/MobileCatalogTools.jsx', import.meta.url), 'utf8');
  assert.equal((tools.match(/<form role="search"/g) || []).length, 1);
  assert.ok(tools.includes('createPortal(searchForm, searchHeaderTarget)'));
  const css = await readFile(new URL('../src/components/Navbar.css', import.meta.url), 'utf8');
  assert.ok(css.includes('@media(prefers-reduced-motion:reduce)'));
  assert.ok(css.includes("[data-app-search-collapsed='true']"));
});

test('app logo row explicitly reserves space for notifications and credits even before login', async () => {
  const source = await readFile(new URL('../src/components/Navbar.jsx', import.meta.url), 'utf8');
  assert.ok(source.includes("appMode ? ' navbar-app-mode'"));
  assert.ok(source.includes('(user || appMode) && <button type="button" className="navbar-mobile-balance"'));
  assert.ok(source.includes('onClick={user ? handleMessagesButton : onLoginClick}'));
  assert.ok(source.includes("user && (creditBalance === null ? '...'"));
  const css = await readFile(new URL('../src/components/Navbar.css', import.meta.url), 'utf8');
  assert.match(css, /\.navbar-app-mode \.navbar-actions \{ display:flex;grid-column:2;grid-row:1;/);
  assert.match(css, /\.navbar-app-mode \.navbar-account-actions \{ display:flex;/);
});
