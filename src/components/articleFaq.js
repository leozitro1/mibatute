import { normalizePublicationText, publicationTextIssue } from './articleValidation.js';

export const FAQ_LIMIT = 5;
export const FAQ_QUESTION_LIMIT = 160;
export const FAQ_ANSWER_LIMIT = 600;
export const FAQ_SUGGESTIONS = [
  '¿Tiene garantía?', '¿Hace domicilios?', '¿Realiza envíos a otras ciudades?',
  '¿El precio es negociable?', '¿Dónde se puede recoger el producto?',
  '¿Se puede probar antes de comprar?', '¿Qué accesorios incluye?',
  '¿Tiene algún defecto o detalle?', '¿Cuenta con su empaque original?',
  '¿Tiene factura de compra?', '¿Cuánto tiempo de uso tiene?', '¿Por qué lo está vendiendo?',
  '¿Acepta cambios o permutas?', '¿Qué medios de pago acepta?',
  '¿Se puede ver personalmente antes de comprar?',
];

export const faqQuestionKey = question => normalizePublicationText(question).replace(/[\s¿?]+/g, '');
export const faqTextLength = text => [...text.trim()].length;

export function withoutArticleFaq(article) {
  const summary = { ...article };
  delete summary.faq;
  return summary;
}

export function cleanArticleFaq(faq) {
  return faq.map(({ question, answer }) => ({ question: question.trim(), answer: answer.trim() }));
}

function faqTextIssue(value, rules) {
  const folded = normalizePublicationText(value);
  const street = /\b(?:calle|carrera|avenida|diagonal|transversal|cra\.?|cll?\.?|av\.?|dg\.?|tv\.?)\s+\d+[a-z]?(?:\s*(?:bis|norte|sur|este|oeste))*\s*(?:#\s*\d|n(?:o|ro|umero)?[.°º]?\s*\d|\d+\s*[-–]\s*\d)/;
  const dwelling = /\b(?:apto\.?|apartamento|casa|torre|bloque|interior|porteria)\s*#?\s*\d+[a-z]?\b/;
  const coordinates = /[+-]?\d{1,3}\.\d{3,}\s*[,;]\s*[+-]?\d{1,3}\.\d{3,}/;
  if (street.test(folded) || dwelling.test(folded) || coordinates.test(folded)) {
    return 'Usa una ubicación general. Comparte direcciones exactas solo por el chat.';
  }
  return publicationTextIssue(value, rules);
}

export function articleFaqIssue(faq, rules = [], previous = []) {
  if (!Array.isArray(faq) || faq.length > FAQ_LIMIT) return 'Puedes agregar hasta cinco preguntas frecuentes.';
  const used = new Set();
  for (const [index, entry] of faq.entries()) {
    const { question, answer } = entry ?? {};
    const label = `Pregunta ${index + 1}`;
    if (Object.keys(entry ?? {}).length !== 2 || typeof question !== 'string' || !faqQuestionKey(question) || typeof answer !== 'string' || !normalizePublicationText(answer).trim()) {
      return `${label}: completa la pregunta y su respuesta, o elimínala.`;
    }
    if (faqTextLength(question) > FAQ_QUESTION_LIMIT) return `${label}: usa hasta 160 caracteres.`;
    if (faqTextLength(answer) > FAQ_ANSWER_LIMIT) return `${label}: usa hasta 600 caracteres en la respuesta.`;
    const key = faqQuestionKey(question);
    if (used.has(key)) return `${label}: esta pregunta ya está agregada.`;
    used.add(key);
    const questionIssue = question !== previous?.[index]?.question && faqTextIssue(question, rules);
    const issue = questionIssue || (answer !== previous?.[index]?.answer && faqTextIssue(answer, rules));
    if (issue) return (questionIssue ? label : 'Respuesta '+(index+1))+': '+issue;
  }
  return '';
}
