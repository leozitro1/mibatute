import { wompiConfig, verifyWompiEvent, sendJson, validWompiTransactionId, verifySandboxPayment } from '../server/wompi.js';

export default async function handler(req,res) {
  if (req.method!=='POST') {
    res.setHeader('Allow','POST');
    return sendJson(res,405,{error:'Método inválido.'});
  }
  const config=wompiConfig();
  if (!config.localSandbox || !config.configured) return sendJson(res,503,{error:'Wompi Sandbox no está disponible en local.'});
  const event=req.body;
  if (event?.environment!=='test' || !verifyWompiEvent(event,config.eventsSecret)) {
    return sendJson(res,401,{error:'Evento no auténtico.'});
  }
  if (event.event!=='transaction.updated') return sendJson(res,200,{received:true});
  const transactionId=event.data?.transaction?.id;
  if (!validWompiTransactionId(transactionId) || !event.signature.properties.includes('transaction.id')) {
    return sendJson(res,400,{error:'Transacción inválida.'});
  }
  try {
    await verifySandboxPayment(config,transactionId);
    return sendJson(res,200,{received:true});
  } catch {
    return sendJson(res,503,{error:'No se pudo verificar el pago.'});
  }
}
