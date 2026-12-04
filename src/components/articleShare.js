import { ARTICLE_ID, SITE_URL, productPath } from '../seo/publicSite.js';

export function sharedArticleId(href) {
  const url = new URL(href);
  const id = url.pathname.startsWith('/producto/') ? url.pathname.replace(/\/$/,'').slice(-36) : url.searchParams.get('articulo');
  return ARTICLE_ID.test(id || '') ? id : null;
}

export function articleShareUrl(id, href, slug) {
  if (!ARTICLE_ID.test(String(id || ''))) return null;
  const current = new URL(href);
  const origin = ['localhost','127.0.0.1','[::1]'].includes(current.hostname) ? current.origin : SITE_URL;
  if (slug && /^[a-z0-9-]+$/.test(slug)) return new URL(productPath(id,slug),origin).href;
  const url = new URL('/', origin);
  url.searchParams.set('articulo', id);
  return url.href;
}

export async function shareArticle({ id, title, slug, href, navigator: browser }) {
  const url = articleShareUrl(id, href, slug);
  if (!url) throw new Error('No se pudo crear el enlace.');
  if (typeof browser.share === 'function') {
    try {
      await browser.share({ title: `${title || 'Publicación'} · Mercaremate`, url });
      return { status: 'shared', url };
    } catch (error) {
      if (error?.name === 'AbortError') return { status: 'cancelled', url };
    }
  }
  try {
    if (!browser.clipboard?.writeText) return { status: 'manual', url };
    await browser.clipboard.writeText(url);
    return { status: 'copied', url };
  } catch {
    return { status: 'manual', url };
  }
}
