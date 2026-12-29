import { createHash } from 'node:crypto';

// PostgreSQL deparses these seven equivalent OR expressions with different parentheses.
const equivalentPolicies = new Set([
  'chat_messages.Borrar mensajes de chats propios', 'chat_messages.Enviar mensajes como remitente',
  'chat_messages.Mensajes visibles para participantes del chat', 'chats.Actualizar chats como participante',
  'chats.Borrar chats como participante', 'chats.Chats visibles para participantes',
  'chats.Crear chats como participante',
]);

export function schemaFingerprint(rows) {
  const statements = rows.map(([phase, name, statement]) => JSON.stringify([
    phase,
    phase === 85 && equivalentPolicies.has(name) ? statement.replace(/[()\s]/g, '') : statement,
  ])).sort();
  return createHash('sha256').update(statements.join('\n')).digest('hex');
}
