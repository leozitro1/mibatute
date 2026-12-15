import { open, readFile, realpath } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const templates = new URL('../supabase/email-templates/', import.meta.url);

export async function loadAuthEmailConfig() {
 const manifest = JSON.parse(await readFile(new URL('manifest.json', templates), 'utf8'));
 const entries = await Promise.all(manifest.map(async item => {
  const suffix = Object.hasOwn(item, 'notification') ? item.key + '_notification' : item.key;
  const fields = [
   ['mailer_subjects_' + suffix, item.subject],
   ['mailer_templates_' + suffix + '_content', await readFile(new URL(item.file, templates), 'utf8')],
  ];
  if (Object.hasOwn(item, 'notification')) fields.push(['mailer_notifications_' + item.key + '_enabled', item.notification]);
  return fields;
 }));
 return Object.fromEntries(entries.flat());
}

function snapshot(config, schema, exact = false) {
 const keys = Object.keys(schema);
 if (!config || (exact && Object.keys(config).length !== keys.length)) throw new Error('Copia o configuración incompleta.');
 return Object.fromEntries(keys.map(key => {
  if (!Object.hasOwn(config,key) || (config[key] !== null && typeof config[key] !== typeof schema[key])) {
   throw new Error('Campo ausente o incompatible: ' + key);
  }
  return [key, config[key]];
 }));
}

function checkHostedActions(current, desired) {
 return Object.keys(desired).filter(key => {
  if (typeof current[key] !== 'string') return false;
  const actions = [...current[key].matchAll(/{{-?\s*([\s\S]*?)\s*-?}}/g)];
  // Preserve hosted custom Go expressions and workflow variables.
  if (actions.some(([,expression]) => !/^\.\w+$/.test(expression) || !desired[key].includes('{{ ' + expression + ' }}'))) return true;
  if (!key.startsWith('mailer_templates_') || key.endsWith('_notification_content')) return false;
  const links = value => [...value.matchAll(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)]
   .map(match => (match[1] ?? match[2] ?? match[3]).replace(/{{\s*\.ConfirmationURL\s*}}/g, '{{ .ConfirmationURL }}'));
  const oldLinks = links(current[key]);
  const newLinks = links(desired[key]);
  const confirmation = '{{ .ConfirmationURL }}';
  if (oldLinks.some(link => !newLinks.includes(link))) return true;
  if (newLinks.includes(confirmation) && !oldLinks.includes(confirmation)) return true;
  const token = /{{\s*\.Token\s*}}/;
  return token.test(current[key]) && token.test(desired[key]) && oldLinks.includes(confirmation) !== newLinks.includes(confirmation);
 });
}

async function saveBackup(path, project, fields) {
 if (!isAbsolute(path)) throw new Error('--backup requiere una ruta absoluta.');
 const parent = await realpath(dirname(path));
 const name = resolve(parent, basename(path));
 const local = relative(await realpath(root), name);
 if (local !== '..' && !local.startsWith('..' + sep)) throw new Error('Guarda el respaldo fuera del repositorio.');
 const file = await open(name, 'wx', 0o600);
 try {
  await file.writeFile(JSON.stringify({version:1, project, fields}, null, 2) + '\n');
  await file.sync();
 } finally {
  await file.close();
 }
}

export async function updateAuthEmail({project, token, apply = false, backup, restore, transport = fetch, log = console.log}) {
 if (!/^[a-z0-9]{20}$/.test(project ?? '') || !token) throw new Error('Indica --project y configura SUPABASE_ACCESS_TOKEN en la sesión.');
 if (apply && !backup) throw new Error('--apply requiere un archivo nuevo con --backup.');
 const schema = await loadAuthEmailConfig();
 let desired = schema;
 if (restore) {
  const archive = JSON.parse(await readFile(restore, 'utf8'));
  if (archive.version !== 1 || archive.project !== project) throw new Error('El respaldo no corresponde al proyecto o formato.');
  desired = snapshot(archive.fields, schema, true);
 }
 const url = 'https://api.supabase.com/v1/projects/' + project + '/config/auth';
 async function request(method, fields) {
  const response = await transport(url, {
   method, headers:{ Authorization:'Bearer ' + token, 'Content-Type':'application/json' },
   redirect:'error', signal:AbortSignal.timeout(15000), body:fields && JSON.stringify(fields),
  });
  if (!response.ok) throw new Error('Management API ' + method + ' respondió HTTP ' + response.status + '.');
  if (method === 'GET') return snapshot(await response.json(), schema);
  await response.body?.cancel();
 }
 const before = await request('GET');
 const updates = Object.fromEntries(Object.entries(desired).filter(([key,value]) => before[key] !== value));
 const keys = Object.keys(updates);
 const incompatible = restore ? [] : checkHostedActions(before, desired);
 log((apply ? 'Aplicación' : 'Simulación') + ': ' + keys.length + ' campos; ' + (keys.join(', ') || 'sin cambios') + '.');
 if (incompatible.length) {
  log('Revisión manual de acciones alojadas: ' + incompatible.join(', ') + '.');
  if (apply) throw new Error('Aplicación detenida para preservar el flujo de autenticación alojado.');
 }
 if (!apply || !keys.length) return;
 await saveBackup(backup, project, before);
 log('Respaldo privado guardado antes del PATCH.');
 await request('PATCH', updates);
 const after = await request('GET');
 if (Object.keys(desired).some(key => after[key] !== desired[key])) {
  throw new Error('Verificación posterior incompleta. Revisa mediante simulación antes de reintentar o restaurar.');
 }
 log('Cambios verificados mediante GET.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
 try {
  const {values} = parseArgs({options:{
   project:{type:'string'}, apply:{type:'boolean'}, backup:{type:'string'}, restore:{type:'string'},
  }});
  await updateAuthEmail({...values, token:process.env.SUPABASE_ACCESS_TOKEN});
 } catch (error) {
  // Network and parsing exceptions can include response fragments or local details.
  console.error(error.constructor === Error ? error.message : 'Operación interrumpida. Revisa argumentos, acceso y archivos privados.');
  process.exitCode = 1;
 }
}
