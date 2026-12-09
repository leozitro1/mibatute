/* global __ENV, __VU, __ITER */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const api = 'http://127.0.0.1:54321/rest/v1/rpc/home_article_page';
const key = __ENV.STAGE11_ANON_KEY;
const detail = 'http://127.0.0.1:54321/rest/v1/rpc/seo_article';
const expanded = __ENV.STAGE11_LARGE === 'true';
const catalogMs = new Trend('stage11_catalog_ms', true);
const detailMs = new Trend('stage11_detail_ms', true);
const catalogBytes = new Trend('stage11_catalog_body_bytes');
const detailBytes = new Trend('stage11_detail_body_bytes');
const bodyBytes = response => encodeURIComponent(response.body || '').replace(/%[0-9A-F]{2}/g, 'x').length;
const extended = __ENV.STAGE11_EXTENDED === 'true';
if (!key || __ENV.K6_NO_USAGE_REPORT !== 'true') throw new Error('Requiere clave local y telemetría desactivada.');

export const options = {
  maxRedirects: 0,
  summaryTrendStats: ['min', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: { http_req_failed: [{ threshold: 'rate<0.02', abortOnFail: true, delayAbortEval: extended ? '20s' : '5s' }],
    http_req_duration: [{ threshold: 'p(95)<2000', abortOnFail: true, delayAbortEval: extended ? '20s' : '5s' }] },
};

export default function () {
  if (extended && __ITER === 0) sleep((__VU % 40) / 10);
  const filters = [{}, { search: 'libros' }, { search: 'bicicleta' }, { search: 'mesa' }, { search: 'ropa' }];
  if (extended) filters.push({ city: 'Bogotá', locality: 'Suba' },
    { city: 'Todas las ciudades', kind: 'destacado' }, { city: 'Bogotá', category: 'Hogar, muebles y decoración' });
  if (expanded) filters.push({ city: 'Medellín', search: 'bicicleta' }, { city: 'Barranquilla' },
    { city: 'Todas las ciudades', category: 'Libros y educación' });
  const selected = filters[(__VU + __ITER) % filters.length];
  const params = { headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    timeout: '5s' };
  const response = http.post(api, JSON.stringify({ p_page: 1, p_filters: selected }), params);
  catalogMs.add(response.timings.duration);
  const catalogOK = check(response, { 'catálogo HTTP 200': result => result.status === 200 });
  if (catalogOK) catalogBytes.add(bodyBytes(response));
  if (expanded && catalogOK && (__VU + __ITER) % 4 === 0) {
    const { ids } = response.json();
    if (Array.isArray(ids) && ids.length) {
      const selectedId = ids[__VU % ids.length];
      const article = http.post(detail, JSON.stringify({ p_id: selectedId }), params);
      detailMs.add(article.timings.duration);
      if (check(article, { 'ficha HTTP 200': result => result.status === 200 })) detailBytes.add(bodyBytes(article));
    }
  }
  sleep(2 + (__VU % 4));
}
