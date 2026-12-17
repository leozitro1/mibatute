import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { metadataFor, SITE_URL, LEGAL_PATHS, PRIVATE_PATHS, siteStructuredData } from '../src/seo/metadata.js';

export const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export function renderHead(page) {
  const title = escapeHtml(page.title), description = escapeHtml(page.description), url = escapeHtml(`${SITE_URL}${page.path}`);
  return `<title>${title}</title>
    <meta name="description" content="${description}" />
    <meta name="robots" content="${page.index ? 'index, follow, max-image-preview:large' : 'noindex, follow'}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Mercaremate" />
    <meta property="og:locale" content="es_CO" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${url}" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    ${(page.path === '/' || LEGAL_PATHS.includes(page.path)) ? `<script id="site-structured-data" type="application/ld+json">${JSON.stringify(siteStructuredData).replace(/</g, '\\u003c')}</script>` : ''}`;
}
export async function buildSeo(directory = new URL('../dist/', import.meta.url)) {
  await Promise.all(['robots.txt','sitemap.xml'].map(file => rm(new URL(file,directory),{force:true})));
  const template = await readFile(new URL('index.html', directory), 'utf8');
  const render = path => template.replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/, `<!-- seo:start -->${renderHead(metadataFor(path))}<!-- seo:end -->`);
  await writeFile(new URL('index.html', directory), render('/'));
  await mkdir(new URL('seo/', directory), { recursive: true });
  for (const path of [...LEGAL_PATHS, ...PRIVATE_PATHS, '/publicidad']) await writeFile(new URL(`seo/${path.slice(1).replaceAll('/', '-')}.html`, directory), render(path));

}
// Leave the filesystem root free for Vercel's SEO rewrite.
export async function prepareSeoShell(directory = new URL('../dist/', import.meta.url)) {
  const index=new URL('index.html',directory);
  const html=await readFile(index,'utf8');
  const shell=html.replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/,
    `<!-- seo:start -->${renderHead({...metadataFor('/'),index:false})}<!-- seo:end -->`);
  await writeFile(new URL('seo/shell.html',directory),shell);
  await rm(index);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await buildSeo();
  await prepareSeoShell();
}
