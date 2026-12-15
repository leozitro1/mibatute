import process from 'node:process';
import {Buffer} from 'node:buffer';
import {OFFICIAL_SITE_ORIGIN} from '../src/seo/publicSite.js';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export const sha256 = value => createHash('sha256').update(value).digest('hex');

export function wompiConfig(env = process.env) {
  const environment = env.WOMPI_ENVIRONMENT || 'test';
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const anonKey = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
  const configured = env.WOMPI_ENABLED === 'true' && environment === 'test' && !!url && !!anonKey
    && env.WOMPI_PUBLIC_KEY?.startsWith('pub_test_')
    && env.WOMPI_PRIVATE_KEY?.startsWith('prv_test_')
    && env.WOMPI_INTEGRITY_SECRET?.startsWith('test_integrity_')
    && env.WOMPI_EVENTS_SECRET?.startsWith('test_events_')
    && !!(env.SUPABASE_SERVICE_ROLE_KEY || env.WOMPI_SANDBOX_SUPABASE_SERVICE_ROLE_KEY);
  let localSandbox=false,returnOrigin=OFFICIAL_SITE_ORIGIN;
  try {
    const backend=new URL(url),origin=new URL(env.WOMPI_RETURN_ORIGIN||'http://127.0.0.1:5174');
    const loopback=host=>['127.0.0.1','localhost','[::1]'].includes(host);
    localSandbox=env.WOMPI_LOCAL_SANDBOX==='true'&&environment==='test'&&loopback(backend.hostname)&&loopback(origin.hostname)&&['http:','https:'].includes(origin.protocol);
    if(localSandbox)returnOrigin=origin.origin;
  }catch { /* Missing or invalid local configuration never enables the sandbox. */ }
  const hosted = !localSandbox && hostedSandboxConfig(env, url, anonKey);
  const enabled = !!configured && (localSandbox ? !!env.SUPABASE_SERVICE_ROLE_KEY : !!hosted);
  return { environment, configured: !!configured, checkoutEnabled: enabled, localSandbox, hosted, returnOrigin,
    url: hosted ? hosted.url : url, anonKey: hosted ? hosted.anonKey : anonKey,
    publicKey: env.WOMPI_PUBLIC_KEY, privateKey: env.WOMPI_PRIVATE_KEY,
    integritySecret: env.WOMPI_INTEGRITY_SECRET, eventsSecret: env.WOMPI_EVENTS_SECRET,
    serviceKey: hosted ? hosted.serviceKey : env.SUPABASE_SERVICE_ROLE_KEY,
    apiUrl: 'https://sandbox.wompi.co/v1' };
}

function hostedSandboxConfig(env, productionUrl, productionAnonKey) {
  if (env.WOMPI_HOSTED_SANDBOX !== 'true' || env.WOMPI_ENVIRONMENT !== 'test') return null;
  try {
    const production = new URL(productionUrl);
    const sandbox = new URL(env.WOMPI_SANDBOX_SUPABASE_URL);
    const anonKey = env.WOMPI_SANDBOX_SUPABASE_ANON_KEY;
    const serviceKey = env.WOMPI_SANDBOX_SUPABASE_SERVICE_ROLE_KEY;
    const proxyToken = env.WOMPI_SANDBOX_PROXY_TOKEN;
    const testerId = env.WOMPI_SANDBOX_TESTER_ID;
    const email = env.WOMPI_SANDBOX_ACCOUNT_EMAIL;
    const password = env.WOMPI_SANDBOX_ACCOUNT_PASSWORD;
    if (production.protocol !== 'https:' || !production.hostname.endsWith('.supabase.co')
        || sandbox.protocol !== 'https:' || !sandbox.hostname.endsWith('.trycloudflare.com')
        || sandbox.href !== sandbox.origin + '/' || sandbox.origin === production.origin
        || !/^[a-f0-9]{64}$/.test(proxyToken || '') || !anonKey || !serviceKey || anonKey === productionAnonKey || anonKey === serviceKey
        || serviceKey === env.SUPABASE_SERVICE_ROLE_KEY || !email || !password
        || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(testerId || '')) return null;
    return { productionUrl:production.origin, productionAnonKey, url:sandbox.origin, anonKey, serviceKey, proxyToken, testerId,email,password };
  } catch { return null; }
}

export function checkoutUrl(order, config) {
  const url = new URL('https://checkout.wompi.co/p/');
  const signature = sha256(`${order.reference}${order.amount_in_cents}${order.currency}${order.expires_at}${config.integritySecret}`);
  for (const [key,value] of Object.entries({ 'public-key': config.publicKey, currency: order.currency,
    'amount-in-cents': order.amount_in_cents, reference: order.reference,
    'expiration-time': order.expires_at, 'signature:integrity': signature })) url.searchParams.set(key,String(value));
  const redirect=new URL('/',config.returnOrigin||OFFICIAL_SITE_ORIGIN);redirect.searchParams.set('wompi_return','1');redirect.searchParams.set('reference',order.reference);
  if(!config.localSandbox)url.searchParams.set('redirect-url',redirect.href);
  return url.href;
}

export function verifyWompiEvent(event, secret) {
  try {
    const properties = event?.signature?.properties;
    const checksum = event?.signature?.checksum;
    if (!secret || !Array.isArray(properties) || properties.length < 1 || properties.length > 30
      || !Number.isSafeInteger(event.timestamp) || !/^[a-f0-9]{64}$/i.test(checksum || '')) return false;
    const values = properties.map(path => {
      if (typeof path !== 'string' || !/^[a-zA-Z0-9_.]+$/.test(path)) throw new Error('Invalid path');
      let value = event.data;
      for (const key of path.split('.')) {
        if (['__proto__','constructor','prototype'].includes(key) || !Object.hasOwn(value || {},key)) throw new Error('Missing value');
        value = value[key];
      }
      if (!['string','number','boolean'].includes(typeof value)) throw new Error('Invalid value');
      return String(value);
    });
    const expected = sha256(`${values.join('')}${event.timestamp}${secret}`);
    return timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(checksum,'hex'));
  } catch { return false; }
}

export function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type','application/json');
  res.setHeader('Cache-Control','no-store');
  res.end(JSON.stringify(body));
}

export async function authenticatedClient(req, config) {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  const auth = { persistSession: false, autoRefreshToken: false };
  const hosted = config.hosted;
  const client = createClient(hosted ? hosted.productionUrl : config.url,
    hosted ? hosted.productionAnonKey : config.anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } }, auth,
    });
  const { data,error } = await client.auth.getUser(token);
  if (error || !data?.user?.id) return null;
  if (!hosted) return client;
  if (data.user.id !== hosted.testerId || !data.user.email_confirmed_at) return null;

  // Production Auth identifies the tester. All package, order and ledger operations
  // use the isolated account and its own project keys.
  const sandbox = createClient(config.url,config.anonKey,{auth,global:{fetch:sandboxFetch(hosted)}});
  const result = await sandbox.auth.signInWithPassword({email:hosted.email,password:hosted.password});
  if (result.error || !result.data.session) throw new Error('Sandbox session unavailable');
  return sandbox;
}

function sandboxFetch(hosted) {
  return async (url, options={}) => {
    if (new URL(url).origin!==hosted.url) throw new Error('Unexpected Sandbox destination');
    const headers=new Headers(options.headers);
    headers.set('x-mercaremate-sandbox-proxy',hosted.proxyToken);
    return fetch(url,{...options,headers,redirect:'error',signal:options.signal??AbortSignal.timeout(10000)});
  };
}

export function validWompiTransactionId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
}

export async function verifySandboxPayment(config, transactionId, expectedReference=null) {
  if (!config.checkoutEnabled || (!config.localSandbox && !config.hosted)) {
    throw new Error('Sandbox settlement requires an isolated backend');
  }
  const response = await fetch(`${config.apiUrl}/transactions/${encodeURIComponent(transactionId)}`, {
    headers: { Authorization: `Bearer ${config.privateKey}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Wompi verification failed');
  const {data:transaction} = await response.json();
  if (transaction?.id !== transactionId) throw new Error('Wompi returned another transaction');
  const admin = createClient(config.url,config.serviceKey,{auth:{persistSession:false,autoRefreshToken:false},
    ...(config.hosted?{global:{fetch:sandboxFetch(config.hosted)}}:{})});
  const {data,error} = await admin.rpc('reconcile_wompi_sandbox',{
    p_order_reference: expectedReference ?? transaction.reference ?? null,
    p_provider_reference: transaction.reference ?? null,
    p_tx: transactionId,
    p_amount: Number.isSafeInteger(transaction.amount_in_cents) ? transaction.amount_in_cents : null,
    p_currency: typeof transaction.currency==='string' ? transaction.currency : null,
    p_status: typeof transaction.status==='string' ? transaction.status : null,
  });
  if (error) throw new Error('Wompi reconciliation failed');
  return {...data,status:transaction.status};
}
