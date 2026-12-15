import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { emailButton, emailCallout, emailParagraph, renderEmailLayout } from '../src/email/layout.js';
import { DELIVERY_PREVIEWS, renderActivityEmail } from '../src/email/templates.js';

const directory = new URL('../supabase/email-templates/', import.meta.url);
const auth = JSON.parse(readFileSync(new URL('manifest.json', directory), 'utf8'));
const actionURL = '{{ .ConfirmationURL }}';
const examples = {
 ConfirmationURL:'https://example.invalid/auth/confirm', Token:'123456',
 NewEmail:'nuevo@example.invalid', Email:'cuenta@example.invalid', OldEmail:'anterior@example.invalid',
 Phone:'+1 202 555 0102', OldPhone:'+1 202 555 0101', Provider:'Proveedor de ejemplo', FactorType:'Aplicación autenticadora',
};
const substitute = value => value.replace(/{{\s*\.(\w+)\s*}}/g, (_, key) => {
 if (!Object.hasOwn(examples, key)) throw new Error('Variable de vista previa desconocida');
 return examples[key];
});

const previews = auth.map(item => {
 const html = renderEmailLayout({
  subject:item.subject, title:item.title, label:'notification' in item ? 'Seguridad de tu cuenta' : '',
  body:[
   emailParagraph(item.detail),
   item.action ? emailButton(item.action, actionURL) : '',
   item.action ? emailParagraph('Si el botón no funciona, copia este enlace en tu navegador:') + emailParagraph(actionURL) : '',
   item.otp ? emailCallout('Código de verificación', '{{ .Token }}') : '',
   emailCallout('¿No reconoces esta actividad?', item.note),
  ].join('\n'),
 });
 const file = new URL(item.file, directory);
 if (process.argv.includes('--write-auth')) writeFileSync(file, html + '\n');
 if (process.argv.includes('--check-auth') && readFileSync(file, 'utf8') !== html + '\n') throw new Error('Plantilla desactualizada: ' + item.file);
 return { group:'Supabase Auth', label:item.title, html:substitute(html), subject:substitute(item.subject) };
});

if (!process.argv.includes('--check-auth')) {
 for (const item of DELIVERY_PREVIEWS) {
  const preview = renderActivityEmail(item);
  previews.push({ group:'Resend', label:item.label || item.title, html:preview.html, subject:preview.subject });
 }
 // The standalone preview works offline. Disable navigation and substitute only the logo.
 const logo = readFileSync(new URL('../public/mercaremate-192.png', import.meta.url)).toString('base64');
 for (const item of previews) {
  item.html = item.html.replace(/ href="([^"]*)"/g, ' title="$1" role="link"')
   .replace('https://mercaremate.com/mercaremate-192.png', 'data:image/png;base64,' + logo);
 }
 // Store one copy of the logo in the preview and inject it into the selected frame.
 const data = JSON.stringify(previews).replaceAll('data:image/png;base64,' + logo, 'data:image/png;base64,LOGO').replaceAll('<', '\\u003c');
 const output = resolve(tmpdir(), 'mercaremate-vista-previa-correos.html');
 writeFileSync(output, `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Correos de Mercaremate</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#e9f0e9;color:#163728;font:16px/1.45 Arial,sans-serif}
main{max-width:1080px;margin:auto;padding:28px 16px}h1{font-size:clamp(25px,4vw,38px);line-height:1.15;margin:0 0 12px}
label{font-weight:bold}select,button{font:inherit;color:inherit;background:white;border:1px solid #718e79;border-radius:6px;padding:9px;max-width:100%}
button[aria-pressed=true]{background:#176b40;color:white}select{display:block;margin:5px 0 12px}
.controls{display:flex;flex-wrap:wrap;gap:7px}h2{font-size:16px;margin-top:20px}
iframe{display:block;width:100%;height:930px;margin:auto;border:1px solid #a1b7a7;border-radius:7px;background:#eff4ef}
iframe.mobile{max-width:375px}
</style><main><h1>Correos de Mercaremate</h1><p>Datos ficticios. Pasa el cursor sobre un enlace para ver su destino.</p>
<label for="email">Correo</label><select id="email"></select>
<div class="controls"><button id="desktop" type="button" aria-pressed="true">Escritorio</button><button id="mobile" type="button" aria-pressed="false">Móvil</button></div>
<h2 id="subject" aria-live="polite"></h2><iframe id="message" title="Contenido del correo" sandbox></iframe></main>
<script>
const items=${data};
const logo=${JSON.stringify(logo)};
const select=document.getElementById('email'), frame=document.getElementById('message');
for(const group of ['Supabase Auth','Resend']){
 const options=document.createElement('optgroup');options.label=group;
 items.forEach((item,index)=>{if(item.group===group)options.append(new Option(item.label,index))});
 select.append(options);
}
function render(){
 const item=items[Number(select.value)];
 document.getElementById('subject').textContent='Asunto: '+item.subject;
 frame.srcdoc=item.html.replace('data:image/png;base64,LOGO','data:image/png;base64,'+logo);
}
const desktop=document.getElementById('desktop'), mobile=document.getElementById('mobile');
function size(isMobile){
 frame.classList.toggle('mobile',isMobile);
 desktop.setAttribute('aria-pressed',String(!isMobile));mobile.setAttribute('aria-pressed',String(isMobile));
}
desktop.onclick=()=>size(false);mobile.onclick=()=>size(true);select.onchange=render;render();
</script></html>\n`);
 console.log(output);
}
