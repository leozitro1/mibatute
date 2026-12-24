// Keep the portable expressions in sync with the SQL policy (tested in both engines).
export const POLICY_VERSION = '17B.2';
const digits = 'cero uno dos tres cuatro cinco seis siete ocho nueve'.split(' ');
const network = '(?:whats?\\s*app|wasap|guasap|wsp|wpp|telegram|instagram|insta|facebook|tiktok|twitter|discord|linkedin|snapchat|ig|fb|messenger|signal)';
export const patterns = {
  correo: /[a-z0-9_%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}\b/,
  enlace: /\b(?:https?:\/\/|www\.)\S|\b[a-z0-9-]+\.(?:com|co|net|org|io|me|link|app|xyz|site|online|es|info|ly|dev|shop|store|biz|cc|tv|gg|cloud|tech|pro|mx|us|cl|ar|pe|gl|be|to|top|pages|web|digital|lat|eu|uk|ai)\b/,
  usuario: /(?:^|[\s(])@[a-z0-9_]/,
  red: new RegExp('\\b(?:'+network+'\\s*[:@/]\\s*[a-z0-9]|'+network+'\\s+(?:usuario|perfil|es mi|al numero)\\b|(?:mi|buscame|sigueme|agregame|contactame|escribeme|hablame|llamame|mandame|hablemos|contacto|mensaje|escribe|escribir|envia|envio fotos|te paso|te escribo|pasame|pasemos|hablamos)(?:\\s+(?:por|a|al|en|mi|tu|el|un|mensaje)){0,3}\\s+'+network+'\\b)'),
  indirecto: /\b(?:buscame|busqueme|escribeme|escribame|escribenos|escribanme|contactame|contacteme|contactanos|agregame|agregueme|sigueme|hablame|hablemos|hablamos|llamame|mandame|enviame|te escribo|nos vemos|nos hablamos|pasemos|negociemos|coordinemos)(?: (?:un mensaje|las fotos|mejor|directamente|por privado))? (?:en|por|a|via|usando) (?:la |el )?(?:(?:aplicacion|app|red|chat) (?:verde|del (?:avioncito|avion|avioncito de papel))|del avioncito)\b/,
  externo: /\b(?:negociemos|negociar|paguemos|pagar|paga|comprame|compra|hablemos|hablar|arreglemos|hagamos el trato|cerremos|vendeme|te vendo|te pago)\s+(?:directamente\s+)?(?:por fuera|fuera de (?:mercaremate|la plataforma|la pagina|la app)|sin intermediarios)\b/,
  contexto: /\b(?:tel|telefono|cel|celular|movil|llamame|llamar|whatsapp|wsp|contacto|escribeme|marcame|mi numero|fijo|comunicate)\b/,
  referencia: /(?:\b(?:serie|serial|sku|modelo|ref|referencia|precio|valor|cop|codigo|ean|cantidad|medida|dimensiones|fecha|peso|capacidad)|\$)\s*(?:es|de|no)?[\s:#.$-]*$/,
  ambiguo: /\b(?:pasame tu numero|dame tu telefono|por interno te doy mi numero|te paso mi numero|escribeme por privado fuera|buscame en redes|hablamos por otro medio|te dejo mi contacto|mi numero es|contactame fuera|mi correo es|mi usuario es|mi numero de contacto)\b/,
  insulto: /\b(?:hp|hpta|hijueputa|marica|maricon|gonorrea|pirobo|perra|puta|mierda|verga)\b/,
};
export function normalizePublicationText(value=''){
 return String(value).normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\u00ad]|\ufe0f|\u20e3/g,'')
  .replace(/[аесорхуіјѕοα]/g,char=>({'а':'a','е':'e','с':'c','о':'o','р':'p','х':'x','у':'y','і':'i','ј':'j','ѕ':'s','ο':'o','α':'a'})[char]);
}
function key(text){
 return text.replace(/\b(?:[a-z0-9][. _-]+){2,}[a-z0-9]\b/g,part=>part.replace(/[. _-]/g,''))
  .replace(/[431057!@$]/g,char=>'aeiostias'['431057!@$'.indexOf(char)]).replace(/[^a-z0-9]+/g,' ').trim();
}
function compact(text){
 return text.replace(/\b(?:[a-z][. *_-]+){2,}[a-z]\b/g,part=>part.replace(/[. *_-]/g,''));
}
function address(text){
 return text.replace(/[()[\]]/g,' ').replace(/\b(?:arr[o0]ba|at)\b/g,'@').replace(/\b(?:punto|dot)\b/g,'.').replace(/\s*([@.])\s*/g,'$1');
}
function numeric(text){
 return text.replace(/\b(?:cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g,w=>digits.indexOf(w));
}
function reason(raw,module,rules){
 const folded=normalizePublicationText(raw);
 const text=compact(folded);
 const mail=address(text.replace(/\.\s+me\b/g,'; me'));
 if(patterns.correo.test(mail))return 'correo';
 if(patterns.enlace.test(mail))return 'enlace';
 if(patterns.usuario.test(text))return 'usuario';
 const social=text.replace(/[431057]/g,c=>'aeiost'['431057'.indexOf(c)]);
 if(patterns.red.test(social))return 'red';
 const phrase=social.replace(/\bno\s+(?:me\s+)?[a-z]+\b/g,' ').replace(/[\s,.:;!¡¿?_-]+/g,' ');
 if(patterns.indirecto.test(phrase))return 'externo';
 if(patterns.externo.test(social))return 'externo';
 const numbers=numeric(text);
 let pending=/\b(?:cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?:\s+(?:cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieci[a-z]+|veinti[a-z]+|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)){3,}\b/.test(text);
 for(const match of numbers.matchAll(/(?<![a-z0-9])\+?[0-9](?:[^a-z0-9]{0,8}[0-9]){6,14}(?![a-z0-9])/g)){
  const number=match[0].replace(/\D/g,'');
  const before=numbers.slice(Math.max(0,match.index-55),match.index);
  const contact=patterns.contexto.test(before);
  if(!contact && (patterns.referencia.test(before)||/^\s*(?:pesos|cop|unidades|mm|cm|kg|gb|hz)\b/.test(numbers.slice(match.index+match[0].length))))continue;
  if(/^(?:57)?(?:3\d{9}|60[1245678]\d{7})$/.test(number)||/^(?:\+|00)/.test(match[0])&&number.length>=8||contact)return 'telefono';
  if(number.length>=10&&/[\s*#-]/.test(match[0]))pending=true;
 }
 if(module==='donacion'&&patterns.insulto.test(key(folded).replace(/\bhp\s+(?:laserjet|pavilion|deskjet)\b/g,'')))return 'insulto';
 if(['publicacion','faq'].includes(module)&&rules.length){
  const words=' '+key(folded)+' ';
  if(rules.some(term=>{const k=key(normalizePublicationText(term));return k&&words.includes(' '+k+' ');}))return 'termino';
 }
 return pending||patterns.ambiguo.test(text)?'duda':'limpio';
}
export function classifyContent(value,module='publicacion',rules=[]){
 const motivo=reason(value??'',module,rules);
 return {version:POLICY_VERSION,motivo,estado:motivo==='limpio'?'permitido':motivo==='duda'?'requiere_revision':'bloqueado'};
}
export function contentIssue(value,module,rules){
 const {motivo}=classifyContent(value,module,rules);
 if(motivo==='limpio')return null;
 if(motivo==='duda')return 'No pudimos verificar este texto. Reformúlalo sin referencias de contacto externo.';
 if(motivo==='termino')return 'El texto contiene una palabra o frase no permitida. Corrígelo antes de publicar.';
 if(motivo==='insulto')return 'Evita el lenguaje ofensivo en tu justificación.';
 return 'No incluyas datos de contacto, correos, enlaces ni invitaciones a negociar fuera de Mercaremate.';
}
export const seamPhone=/(?:^|[^a-z0-9])([0-9](?:[^a-z0-9]{0,6}[0-9]){0,9})[^a-z0-9]{0,4}$/;
export const seamStart=/^[^a-z0-9]{0,4}([0-9](?:[^a-z0-9]{0,6}[0-9]){0,9})(?![a-z0-9])/;
export const seamMail=/(?:[a-z0-9_%+-]+@(?:[a-z0-9-]+\.?)?|\b[a-z0-9-]+\.)$/;
export function combinedIssue({title,description,faq=[]},previous={}){
 const parts=data=>[data.title,data.description,...(data.faq??[]).flatMap(row=>[row.question,row.answer])];
 const old=parts(previous);
 const fields=parts({title,description,faq});
 const inputs=fields.map(value=>numeric(address(normalizePublicationText(value??''))).trim());
 for(const [i,left] of inputs.entries()){
  const end=left.match(seamPhone)?.[1];
  if(!end&&!seamMail.test(left))continue;
  for(const [j,right] of inputs.entries()){
   if(i===j||!right||fields[i]===old[i]&&fields[j]===old[j])continue;
   const start=right.match(seamStart)?.[1];
   const joined=left.slice(-60)+right.slice(0,60);
   if(end&&start&&/^(?:57)?(?:3\d{9}|60[1245678]\d{7})$/.test((end+start).replace(/\D/g,''))||
      seamMail.test(left)&&(patterns.correo.test(joined)||patterns.enlace.test(joined))){
    return 'Revisa el título, la descripción y las preguntas. No repartas datos de contacto entre campos.';
   }
  }
 }
 return null;
}
