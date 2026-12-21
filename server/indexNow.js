import { OFFICIAL_SITE_ORIGIN } from '../src/seo/publicSite.js';

export const INDEXNOW_KEY = 'c886a00ac23e04e760a9c288a684a77e';
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const canonicalPath = /^\/(?:producto\/[a-z0-9-]+-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|ciudad\/[a-z0-9-]+|categoria\/[a-z0-9-]+(?:\/[a-z0-9-]+)?)$/;

export function indexNowEnabled(env) {
  return env.VERCEL_ENV === 'production' && env.VITE_PUBLIC_INDEX_ENABLED === 'true'
    && (!env.VITE_PUBLIC_SITE_URL || env.VITE_PUBLIC_SITE_URL.replace(/\/$/, '') === OFFICIAL_SITE_ORIGIN);
}

export async function deliverIndexNow({client, fetcher = fetch}) {
  try {
    const {data, error} = await client.rpc('indexnow_claim', {p_limit: 200});
    if (error) return {ok:false};
    const rows = data ?? [];
    if (!rows.length) return {ok:true, submitted:0};
    const valid = rows.filter(row => canonicalPath.test(row.path));
    let status = 0;
    if (valid.length) {
      try {
        const response = await fetcher(INDEXNOW_ENDPOINT, {
          method:'POST', headers:{'Content-Type':'application/json; charset=utf-8'},
          body:JSON.stringify({host:new URL(OFFICIAL_SITE_ORIGIN).hostname, key:INDEXNOW_KEY,
            keyLocation:OFFICIAL_SITE_ORIGIN+'/'+INDEXNOW_KEY+'.txt',
            urlList:valid.map(row=>OFFICIAL_SITE_ORIGIN+row.path)}),
          signal:AbortSignal.timeout(8000),
        });
        status=response.status;
      } catch { /* Retry via the existing schedule. */ }
    }
    const accepted=status===200 || status===202;
    const {error: finishError}=await client.rpc('indexnow_finish',{p_rows:rows,
      p_accepted:accepted, p_status:status});
    return {ok:accepted&&!finishError, submitted:accepted?valid.length:0,status};
  } catch { return {ok:false}; }
}
