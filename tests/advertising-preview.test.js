import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { advertisingPreviewContent, advertisingPreviewViewport, advertisingPreviewMessage, advertisingPreviewBounds, AD_WEB_PREVIEW_WIDTHS } from '../src/sponsors/advertisingPreview.js';

test('web preview matches supplied reference proportions and imports actual sidebar typography only for web', async () => {
  assert.deepEqual(AD_WEB_PREVIEW_WIDTHS, { sidebar: 252, listing: 229 });
  const css = await readFile(new URL('../src/sponsors/advertisingPreviewWeb.css', import.meta.url), 'utf8');
  assert.ok(css.includes("@import '../components/ProfileDesignProposal.css'"));
  assert.ok(css.includes('.advertising-frame-web .home-catalog > aside'));
  assert.ok(css.includes('grid-template-columns:var(--ad-listing-width)'));
  assert.ok(!css.includes('advertising-frame-mobile'));
  assert.ok(!css.includes('scale('));
  const source = await readFile(new URL('../src/components/AdvertisingPreviewFrame.jsx', import.meta.url), 'utf8');
  assert.match(source, /if \(!mobile\) import\('\.\.\/sponsors\/advertisingPreviewWeb.css'\)/);
  const typography = await readFile(new URL('../src/components/ProfileDesignProposal.css', import.meta.url), 'utf8');
  assert.match(typography, /\.mb-design-preview \.sponsor-carousel h4 \{[^}]*font-size: 16px/);
});

test('preview uses separate real desktop/mobile viewports, without scaling the card', () => {
  assert.equal(advertisingPreviewViewport('web', 1440), 1440);
  assert.equal(advertisingPreviewViewport('web', 1100), 1100);
  assert.equal(advertisingPreviewViewport('web', 375), 1280);
  assert.equal(advertisingPreviewViewport('mobile', 1440), 390);
  assert.equal(advertisingPreviewViewport('mobile', 375), 375);
});

test('preview passes live content to real cards and blocks unsafe destinations and image HTML', () => {
  const draft = { placement: 'listing', title: 'Mesa restaurada', brand: 'Taller Vuelta', description: 'Madera recuperada', city: 'Bogotá', locality: 'Suba', price: '80000', link: 'https://example.com/' };
  const result = advertisingPreviewContent(draft, 'blob:http://127.0.0.1:5173/example');
  assert.equal(result.title, draft.title); assert.equal(result.price, 80000);
  assert.equal(result.image, 'blob:http://127.0.0.1:5173/example');
  assert.equal(result.placement, 'listing');
  const unsafe = advertisingPreviewContent({ link: 'javascript:alert(1)', price: -50 }, 'data:image/svg+xml,<svg/>');
  assert.equal(unsafe.link, ''); assert.equal(unsafe.price, 0);
  assert.equal(unsafe.image, '/demo-furniture-sponsor.jpg');
  assert.equal(unsafe.placement, 'sidebar');
});

test('iframe handshake requires the same origin and exact frame window', () => {
  const frame = {}, origin = 'http://127.0.0.1:5173';
  const event = { source: frame, origin, data: { type: 'mb:ad-preview-size' } };
  assert.equal(advertisingPreviewMessage(event, frame, origin), true);
  assert.equal(advertisingPreviewMessage({ ...event, source: {} }, frame, origin), false);
  assert.equal(advertisingPreviewMessage({ ...event, origin: 'https://example.com' }, frame, origin), false);
  assert.equal(advertisingPreviewMessage({ ...event, data: { type: 'other' } }, frame, origin), false);
  assert.equal(advertisingPreviewMessage(event, null, origin), false);
});

test('measured card bounds must fit the reference viewport and remain finite', () => {
  const rect = { width: 214, height: 440, left: 360, top: 18 };
  assert.deepEqual(advertisingPreviewBounds(rect, 1280), rect);
  for (const patch of [{ width: NaN }, { width: -1 }, { height: 9000 }, { top: -10 }, { left: 1200 }, { height: Infinity }]) {
    assert.equal(advertisingPreviewBounds({ ...rect, ...patch }, 1280), null);
  }
});

test('isolated preview entry reuses real creatives with no tracking, auth or backend hooks', async () => {
  const source = await readFile(new URL('../src/components/AdvertisingPreviewFrame.jsx', import.meta.url), 'utf8');
  assert.ok(source.includes('<LocalSponsoredCard ad={content}'));
  assert.ok(source.includes('<SponsorCarouselCreative sponsor={sponsor}'));
  assert.ok(source.includes('<div inert'));
  assert.ok(!/supabase|useSponsorSlots|useSponsorImpression|recordSponsorClick/.test(source));
  const html = await readFile(new URL('../advertising-preview.html', import.meta.url), 'utf8');
  assert.ok(!/googletagmanager|gtag\(/.test(html));
});

test('sidebar creative has a square photo and advertising disclosure only in its heading', async () => {
  const source = await readFile(new URL('../src/components/SponsorCarouselCreative.jsx', import.meta.url), 'utf8');
  assert.ok(source.includes('sponsor-carousel-media relative aspect-square'));
  assert.ok(!source.includes('sponsor?.badge'));
  assert.equal((source.match(/>Publicidad<\/a>/g) || []).length, 1);
  const layout = await readFile(new URL('../src/components/CarouselLayout.css', import.meta.url), 'utf8');
  assert.match(layout, /\.mobile-app-catalog \.sponsor-carousel-media \{ aspect-ratio: 1; \}/);
});

test('desktop sidebar removes excess copy height while reserving room for title and description', async () => {
  const layout = await readFile(new URL('../src/components/CarouselLayout.css', import.meta.url), 'utf8');
  assert.match(layout, /@media \(min-width: 1024px\) \{[\s\S]*?\.sponsor-carousel-copy \{ height: 136px; \}/);
  assert.match(layout, /@media \(min-width: 1024px\) \{[\s\S]*?\.sponsor-carousel-copy > p:last-child \{ -webkit-line-clamp: 2; \}/);
  assert.equal(AD_WEB_PREVIEW_WIDTHS.sidebar + 46 + 136, 434);
});

test('web preview preserves the filter sibling so the sponsor never inherits filter padding', async () => {
  const source = await readFile(new URL('../src/components/AdvertisingPreviewFrame.jsx', import.meta.url), 'utf8');
  const placeholder = source.indexOf('data-preview-filter-placeholder');
  const sponsor = source.indexOf('className="home-catalog-sponsors');
  assert.ok(placeholder > 0 && placeholder < sponsor);
  assert.match(source, /!mobile && <div data-preview-filter-placeholder aria-hidden="true" style=\{\{ display: 'none' \}\}/);
});

test('advertising editor checks actual wrapped height and width for each preview', async () => {
  const { copyFits } = await import('../src/sponsors/advertisingCopy.js');
  const layout = { width: 180, lineHeight: '16px', lines: 2 };
  const mirror = { scrollHeight: 32, scrollWidth: 180 };
  assert.equal(copyFits(mirror, layout, '  Mesas y sillas  '), true);
  assert.equal(mirror.textContent, 'Mesas y sillas');
  assert.equal(copyFits(mirror, { ...layout, lines: 1 }, 'Mesas y sillas'), false);
  assert.equal(copyFits({ ...mirror, scrollHeight: 48 }, layout, 'Tres líneas'), false);
  assert.equal(copyFits({ ...mirror, scrollWidth: 190 }, layout, 'Palabra larga'), false);
});

test('listing copy uses the full desktop space and wraps onto a third mobile line', async () => {
  const { advertisingLineLimit, copyFits } = await import('../src/sponsors/advertisingCopy.js');
  const css = { whiteSpace: 'normal', webkitLineClamp: 'none' };
  assert.equal(advertisingLineLimit(css, 'listing', false), 2);
  assert.equal(advertisingLineLimit(css, 'listing', true), 3);
  assert.equal(advertisingLineLimit(css, 'sidebar', true), 2);
  const lines = advertisingLineLimit({ ...css, webkitLineClamp: '3' }, 'listing', true);
  const layout = { lines, width: 140, lineHeight: '16px' };
  assert.ok(copyFits({scrollWidth:140,scrollHeight:48}, layout, 'Tres líneas'));
  assert.equal(copyFits({scrollWidth:140,scrollHeight:64}, layout, 'Cuatro líneas'), false);
});
