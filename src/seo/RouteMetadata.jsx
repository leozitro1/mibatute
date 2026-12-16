import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { readPublicPage } from './readPublicPage.js';
import { metadataFor, SITE_URL, siteStructuredData, LEGAL_PATHS } from './metadata.js';

const seoFields='meta[name="description"],meta[name="robots"],meta[property^="og:"],meta[name^="twitter:"],link[rel="canonical"],script[data-public-seo-graph],#site-structured-data';
const initialSeo=globalThis.document?.getElementById('public-seo-page') ? {
 title:document.title, tags:Array.from(document.head.querySelectorAll(seoFields),tag=>tag.cloneNode(true)),
} : null;

export default function RouteMetadata() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (initialSeo && readPublicPage(pathname)) {
      document.title=initialSeo.title;
      document.head.querySelectorAll(seoFields).forEach(tag=>tag.remove());
      document.head.append(...initialSeo.tags.map(tag=>tag.cloneNode(true)));
      if (search) document.head.querySelector('meta[name="robots"]').content='noindex, follow';
      return;
    }
    const page = metadataFor(pathname);
    document.documentElement.lang = 'es-CO';
    document.title = page.title;
    const setMeta = (attribute, key, content) => {
      let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
      if (!element) { element = document.createElement('meta'); element.setAttribute(attribute, key); document.head.append(element); }
      element.content = content;
    };
    setMeta('name', 'description', page.description);
    setMeta('name', 'robots', page.index && !search ? 'index, follow, max-image-preview:large' : 'noindex, follow');
    for (const [key, value] of Object.entries({ title: page.title, description: page.description, url: `${SITE_URL}${page.path}` })) setMeta('property', `og:${key}`, value);
    setMeta('name', 'twitter:title', page.title);
    setMeta('name', 'twitter:description', page.description);
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.append(canonical); }
    canonical.href = `${SITE_URL}${page.path}`;
    document.getElementById('site-structured-data')?.remove();
    document.querySelectorAll('script[data-public-seo-graph],meta[property="og:image"], meta[name="twitter:image"]').forEach(element=>element.remove());
    setMeta('name','twitter:card','summary');
    if (pathname === '/' || LEGAL_PATHS.includes(pathname)) {
      const structured = document.createElement('script');
      structured.id = 'site-structured-data'; structured.type = 'application/ld+json';
      structured.textContent = JSON.stringify(siteStructuredData); document.head.append(structured);
    }
  }, [pathname, search]);
  return null;
}
