export default function ArticleFaq({ faq }) {
  if (!faq?.length) return null;
  return <section className="article-faq" aria-label="Preguntas y respuestas frecuentes">
    <h3>Preguntas y respuestas frecuentes</h3>
    {faq.map(({ question, answer }) => <details key={question}>
      <summary>{question}</summary>
      <p>{answer}</p>
    </details>)}
  </section>;
}
