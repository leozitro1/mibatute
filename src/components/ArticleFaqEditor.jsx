import { useId, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { FAQ_ANSWER_LIMIT, FAQ_LIMIT, FAQ_QUESTION_LIMIT, FAQ_SUGGESTIONS, faqQuestionKey, faqTextLength } from './articleFaq.js';

const field = 'w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm';
const iconButton = 'inline-grid size-11 place-items-center rounded-lg text-forest-green hover:bg-green-50 disabled:opacity-40';

export default function ArticleFaqEditor({ faq, onChange, disabled = false, introduction = false, showTitle = true }) {
  const accordionId = useId();
  const [openIndex, setOpenIndex] = useState(null);
  const [customRows, setCustomRows] = useState([]);
  const keys = faq.map(entry => faqQuestionKey(entry.question));
  const update = (index, values) => onChange(faq.map((entry, row) => row === index ? { ...entry, ...values } : entry));
  const move = (index, offset) => {
    const target = index + offset;
    const reordered = [...faq];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    const movedIndex = row => row === index ? target : row === target ? index : row;
    setOpenIndex(movedIndex);
    setCustomRows(rows => rows.map(movedIndex));
    onChange(reordered);
  };
  const remove = index => {
    setOpenIndex(current => current === index ? null : current > index ? current - 1 : current);
    setCustomRows(rows => rows.filter(row => row !== index).map(row => row > index ? row - 1 : row));
    onChange(faq.filter((_, row) => row !== index));
  };
  return <fieldset className="min-w-0 space-y-3" disabled={disabled}>
    <legend className={showTitle ? 'text-sm font-semibold text-forest-green' : 'sr-only'}>Preguntas y respuestas frecuentes</legend>
    {introduction && <p className="text-sm text-gray-700">Anticípate a las dudas de tus compradores. Responde las preguntas más frecuentes, ahorra tiempo y facilita la venta de tus productos.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm font-semibold text-forest-green disabled:opacity-50"
        disabled={faq.length >= FAQ_LIMIT} onClick={() => {
          setOpenIndex(faq.length);
          onChange([...faq, { question: '', answer: '' }]);
        }}>
        <Plus size={16} aria-hidden="true" /> Agregar pregunta
      </button>
      <span className="text-xs tabular-nums text-gray-600" role="status">{faq.length} de {FAQ_LIMIT}</span>
    </div>
    {faq.map(({ question, answer }, index) => {
      const suggested = FAQ_SUGGESTIONS.includes(question);
      const custom = customRows.includes(index) || (!!question && !suggested);
      return <div key={index} className="min-w-0 rounded-xl border border-gray-200" role="group" aria-label={`Pregunta ${index + 1}`}>
        <div className="flex min-w-0 items-center gap-1 px-1">
          <button type="button" className="group flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-sm font-semibold text-gray-700"
            aria-controls={`${accordionId}-${index}`} aria-expanded={openIndex === index}
            onClick={() => setOpenIndex(current => current === index ? null : index)}>
            <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-forest-green group-aria-expanded:rotate-180" />
            <span className="truncate">{question.trim() || `Pregunta ${index + 1}`}</span>
          </button>
          <div className="flex shrink-0">
            <button type="button" className={iconButton} aria-label={`Subir pregunta ${index + 1}`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={16} aria-hidden="true" /></button>
            <button type="button" className={iconButton} aria-label={`Bajar pregunta ${index + 1}`} disabled={index === faq.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} aria-hidden="true" /></button>
            <button type="button" className={iconButton} aria-label={`Eliminar pregunta ${index + 1}`} onClick={() => remove(index)}><Trash2 size={16} aria-hidden="true" /></button>
          </div>
        </div>
        <div id={`${accordionId}-${index}`} hidden={openIndex !== index} className="space-y-3 border-t border-gray-200 p-3">
          <label className="grid min-w-0 gap-1 text-sm">Pregunta
            <select className={field} value={custom ? 'custom' : question} onChange={event => {
              const selected = event.target.value;
              if (selected === 'custom') {
                setCustomRows(rows => [...rows, index]);
              } else {
                setCustomRows(rows => rows.filter(row => row !== index));
                update(index, { question: selected });
              }
            }}>
              <option value="" disabled>Selecciona una pregunta</option>
              <option value="custom">Crear una pregunta personalizada</option>
              {FAQ_SUGGESTIONS.filter(suggestion =>
                !keys.some((key, row) => row !== index && key === faqQuestionKey(suggestion)))
                .map(suggestion => <option key={suggestion} value={suggestion}>{suggestion}</option>)}
            </select>
          </label>
          {custom && <label className="grid min-w-0 gap-1 text-sm">
            <span className="flex justify-between gap-2">Pregunta personalizada <span className={faqTextLength(question) > FAQ_QUESTION_LIMIT ? 'text-xs text-red-700' : 'text-xs text-gray-600'}>{faqTextLength(question)}/{FAQ_QUESTION_LIMIT}</span></span>
            <input className={field} value={question} onChange={event => update(index, { question: event.target.value })} />
          </label>}
          <label className="grid min-w-0 gap-1 text-sm">
            <span className="flex justify-between gap-2">Respuesta <span className={faqTextLength(answer) > FAQ_ANSWER_LIMIT ? 'text-xs text-red-700' : 'text-xs text-gray-600'}>{faqTextLength(answer)}/{FAQ_ANSWER_LIMIT}</span></span>
            <textarea className={field} rows={3} value={answer} onChange={event => update(index, { answer: event.target.value })} />
          </label>
        </div>
      </div>;
    })}
  </fieldset>;
}
