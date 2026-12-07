import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Vercel serves direct client routes without intercepting API endpoints or assets',async()=>{
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  const staticRoutes=config.rewrites.filter(rule=>rule.destination.startsWith('/seo/'));
  const seoRoutes=config.rewrites.filter(rule=>rule.destination.startsWith('/api/public-seo?'));
  assert.deepEqual(staticRoutes.map(rule=>rule.source),['/publicidad','/gestion/:path*','/auth/callback','/reset-password','/terminos','/privacidad','/pagos','/cookies','/datos-personales','/normas']);
  assert.ok(staticRoutes.every(rule=>rule.destination.endsWith('.html')));
  assert.ok(['/','/:seoPath(producto(?:/.*)?)','/:seoPath(categoria(?:/.*)?)','/:seoPath(ciudad(?:/.*)?)','/sitemap.xml','/robots.txt'].every(path=>seoRoutes.some(rule=>rule.source===path)));
  assert.ok(config.rewrites.every(rule=>!rule.source.startsWith('/api')&&!rule.source.startsWith('/assets')));
});

test('all routes receive basic security headers without blocking integration scripts or connections', async () => {
  const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  const globalRule = config.headers.find(rule => rule.source.startsWith('/((?!advertising-preview'));
  const matches=new RegExp(`^${globalRule.source}$`);
  for(const path of ['/','/publicidad','/gestion/direccion','/api/imagekit-auth','/assets/app.js','/advertising-preview.html/other'])assert.equal(matches.test(path),true);
  assert.equal(matches.test('/advertising-preview.html'),false);
  const headers = Object.fromEntries(globalRule.headers.map(header => [header.key, header.value]));
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
  const directives = Object.fromEntries(headers['Content-Security-Policy'].split(';').map(value => {
    const [key, ...tokens] = value.trim().split(/\s+/);
    return [key, tokens.join(' ')];
  }));
  assert.equal(directives['frame-ancestors'], "'none'");
  assert.equal(directives['base-uri'], "'self'");
  assert.equal(directives['object-src'], "'none'");
  assert.equal(directives['script-src'], undefined);
  assert.equal(directives['connect-src'], undefined);
  const preview=Object.fromEntries(config.headers.find(rule=>rule.source==='/advertising-preview.html').headers.map(header=>[header.key,header.value]));
  assert.equal(preview['X-Frame-Options'],'SAMEORIGIN');
  assert.match(preview['Content-Security-Policy'],/frame-ancestors 'self'/);
  assert.equal(preview['X-Content-Type-Options'],'nosniff');
  assert.equal(preview['X-Robots-Tag'],'noindex, nofollow');
});

test('old-domain 308 keeps public paths and query strings and leaves authentication and its assets on the old host',async()=>{
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  assert.equal(config.redirects.length,1);
  const rule=config.redirects[0];
  assert.equal(rule.permanent,true);
  assert.equal(rule.destination,'https://mercaremate.com/:path*');
  const [host]=rule.has;
  assert.equal(host.type,'host');
  const hostPattern=new RegExp(host.value);
  const pathPattern=new RegExp('^'+rule.source.replace('/:path(', '/(')+'$');
  const destination=input=>{
    const url=new URL(input);
    const match=pathPattern.exec(url.pathname);
    return hostPattern.test(url.hostname)&&match
      ? rule.destination.replace(':path*',match[1])+url.search
      : null;
  };
  for(const domain of ['mibatute.com','www.mibatute.com']){
    for(const path of ['/', '/?articulo=abc&filtro=uno&filtro=dos',
      '/producto/mesa-123?origen=a%20b&x=%2F', '/ciudad/bogota/', '/sitemap.xml',
      '/api-publica', '/reset-password-guia']){
      assert.equal(destination(`https://${domain}${path}`),`https://mercaremate.com${path}`);
    }
    for(const path of ['/auth/callback?code=example', '/auth/callback/', '/reset-password?type=recovery',
      '/reset-password/', '/gestion/direccion?recovery=1', '/gestion/operaciones',
      '/api/wompi-events', '/api', '/assets/auth.js', '/fonts/InterVariable.woff2',
      '/app-version.json', '/advertising-preview.html', '/manifest.webmanifest']){
      assert.equal(destination(`https://${domain}${path}`),null,path);
    }
  }
  for(const domain of ['mercaremate.com','www.mercaremate.com','mibatute.com.example.org','preview.vercel.app']){
    assert.equal(destination(`https://${domain}/producto/mesa-123`),null);
  }
});
