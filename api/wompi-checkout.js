import { wompiConfig, checkoutUrl, sendJson, authenticatedClient, validWompiTransactionId, verifySandboxPayment } from '../server/wompi.js';

const uuid = value => typeof value==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
export function validPackageOrder(body) {
  return !!body && Object.keys(body).length===5 && uuid(body.packageId) && uuid(body.requestId)
    && Number.isSafeInteger(body.revision) && body.revision>0
    && Number.isSafeInteger(body.totalCop) && body.totalCop>0
    && Number.isSafeInteger(body.listCop) && body.listCop>=body.totalCop;
}

function signedCheckout(order,config) {
  return order?.state==='pending' && !order.transaction_id && Date.parse(order.expires_at)>Date.now()
    ? checkoutUrl(order,config) : null;
}

export default async function handler(req,res) {
  if (!['GET','POST'].includes(req.method)) {
    res.setHeader('Allow','GET, POST');
    return sendJson(res,405,{error:'Método inválido.'});
  }
  const config=wompiConfig();
  if (!config.checkoutEnabled) {
    return sendJson(res,req.method==='GET'?200:503,{configured:false,error:'Wompi Sandbox no está disponible.'});
  }
  try {
    const client=await authenticatedClient(req,config);
    if (!client) return sendJson(res,401,{error:'Inicia sesión para recargar.'});
    if (req.method==='POST') {
      const order=req.body;
      if (!validPackageOrder(order)) return sendJson(res,400,{error:'Solicitud de paquete inválida.'});
      const {data,error}=await client.rpc('create_wompi_package_topup',{
        p_package:order.packageId,p_request:order.requestId,p_revision:order.revision,
        p_expected_cop:order.totalCop,p_expected_list_cop:order.listCop,
      });
      if (error) return sendJson(res,error.code==='22023'?409:400,{error:error.code==='22023'?error.message:'No se pudo preparar la recarga.'});
      return sendJson(res,200,{order:data,environment:'test', checkoutUrl:signedCheckout(data,config)});
    }
    const params=new URL(req.url,'http://localhost').searchParams;
    if (config.hosted && params.get('view')==='packages') {
      const {data,error}=await client.rpc('wompi_credit_packages');
      if (error) throw error;
      return sendJson(res,200,{configured:true,offers:data});
    }
    if (config.hosted && params.get('view')==='history') {
      const page=Number(params.get('page')||0);
      if (!Number.isInteger(page)||page<0||page>100) return sendJson(res,400,{error:'Página inválida.'});
      const {data,error}=await client.from('wompi_topups')
        .select('id,reference,credits,amount_in_cents,currency,state,created_at,credited_at,expires_at,package_id,transaction_id')
        .eq('environment','test').order('created_at',{ascending:false}).order('id',{ascending:false})
        .range(page*5,(page+1)*5);
      if (error) throw error;
      return sendJson(res,200,{configured:true,orders:data});
    }
    const reference=params.get('reference');
    const suppliedId=params.get('transaction_id');
    if ((reference && (!reference.startsWith('MB-') || !uuid(reference.slice(3))))
      || (suppliedId && (!reference || !validWompiTransactionId(suppliedId)))) {
      return sendJson(res,400,{error:'Referencia o transacción inválida.'});
    }
    const read=()=>client.rpc('wompi_topup_status',{p_environment:'test',p_reference:reference});
    let {data,error}=await read();
    if (error) return sendJson(res,503,{error:'No se pudo consultar la recarga.'});
    if (reference && !data.order) return sendJson(res,404,{error:'La recarga no está en tu cuenta.'});
    const transactionId=suppliedId || data.order?.transaction_id;
    let paymentStatus=null;
    if (transactionId) {
      const verified=await verifySandboxPayment(config,transactionId,data.order.reference);
      if (!verified.accepted) return sendJson(res,409,{error:'El pago requiere revisión. No vuelvas a pagar esta orden.'});
      paymentStatus=verified.status;
      ({data,error}=await read());
      if (error) return sendJson(res,503,{error:'El pago se verificó. Actualiza para consultar tu saldo.'});
    }
    let receipt=null;
    if (config.hosted && data.order?.credited_at) {
      const result=await client.rpc('notification_inbox');
      if (!result.error && Array.isArray(result.data)) {
        receipt=result.data.find(message=>message.id===data.order.id)?.message??null;
      }
    }
    return sendJson(res,200,{...data,...(config.hosted?{receipt}:{}),paymentStatus,configured:true,environment:'test',checkoutUrl:signedCheckout(data.order,config)});
  } catch {
    return sendJson(res,503,{error:'No se pudo verificar la recarga. Si ya pagaste, consulta su estado antes de reintentar.'});
  }
}
