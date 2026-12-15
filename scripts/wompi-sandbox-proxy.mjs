import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { Readable } from 'node:stream';

const token = process.env.WOMPI_SANDBOX_PROXY_TOKEN || '';
if (!/^[a-f0-9]{64}$/.test(token)) throw new Error('Configura WOMPI_SANDBOX_PROXY_TOKEN antes de iniciar.');
const upstream = 'http://127.0.0.1:54321';
const postPaths = new Set([
  '/auth/v1/token',
  '/rest/v1/rpc/wompi_credit_packages',
  '/rest/v1/rpc/create_wompi_package_topup',
  '/rest/v1/rpc/wompi_topup_status',
  '/rest/v1/rpc/reconcile_wompi_sandbox',
  '/rest/v1/rpc/notification_inbox',
]);
const requestHeaders = ['authorization','apikey','accept','content-type','range','range-unit','prefer'];
const responseHeaders = ['content-type','content-range','range-unit','retry-after'];

createServer(async (request,response) => {
  const supplied = request.headers['x-mercaremate-sandbox-proxy'];
  if (typeof supplied !== 'string' || !/^[a-f0-9]{64}$/.test(supplied)
    || !timingSafeEqual(Buffer.from(token,'hex'),Buffer.from(supplied,'hex'))) {
    response.writeHead(401).end();
    return;
  }
  try {
    const target = new URL(request.url,upstream);
    const allowed = request.method === 'POST' && postPaths.has(target.pathname)
      || request.method === 'GET' && target.pathname === '/rest/v1/wompi_topups';
    if (target.origin !== upstream || !allowed) {
      response.writeHead(404).end();
      return;
    }
    const headers = new Headers();
    for (const key of requestHeaders) if (request.headers[key]) headers.set(key,request.headers[key]);
    const result = await fetch(target, {
      method:request.method,headers,redirect:'error',signal:AbortSignal.timeout(9000),
      ...(request.method==='POST'?{body:request,duplex:'half'}:{}),
    });
    for (const key of responseHeaders) if (result.headers.has(key)) response.setHeader(key,result.headers.get(key));
    response.setHeader('Cache-Control','no-store');
    response.statusCode=result.status;
    if(result.body) Readable.fromWeb(result.body).on('error',()=>response.destroy()).pipe(response);
    else response.end();
  } catch {
    response.writeHead(502).end();
  }
}).listen(8788,'127.0.0.1',()=>console.log('Proxy Wompi Sandbox listo en 127.0.0.1:8788.'));
