const money=value=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(value||0);
export default function PrepaidBudgetFields({draft,change,rates,error,placement}) {
  const rate=rates?.rates, impression=placement==='sidebar'?rate?.sidebar_impression:rate?.listing_impression;
  const click=placement==='sidebar'?rate?.sidebar_click:rate?.listing_click, budget=Number(draft.daily_budget);
  return <fieldset><legend>Presupuesto y tarifas</legend>
    {error&&<p role="alert">{error}</p>}
    {rate&&<div className="advertising-payment-note">
      <p>Impresión válida: {money(impression)} · Clic válido: {money(click)}.</p>
      <p>Se cobran ambos conceptos cuando corresponda. Crear, editar, pausar y reactivar no tiene costo.</p>
      {!rates.enabled&&<p>El sistema financiero está deshabilitado. No se procesan recargas reales.</p>}
      {Number.isSafeInteger(budget)&&budget>0&&impression>0&&<p>Alcance orientativo diario si solo hay impresiones: hasta {Math.floor(budget/impression).toLocaleString('es-CO')} impresiones. Los clics reducen esa cantidad. No es una garantía.</p>}
    </div>}
    <div className="advertising-fields">
      <label>Presupuesto diario (COP)<input type="number" required min="1" max="1000000000" step="1" value={draft.daily_budget} onChange={e=>change('daily_budget',e.target.value)} /></label>
      <label>Presupuesto total (opcional, COP)<input type="number" min="1" max="100000000000" step="1" value={draft.total_budget} onChange={e=>change('total_budget',e.target.value)} /></label>
    </div>
    <details className="advertising-payment-note"><summary>Condiciones de pauta de prueba</summary>
      <p>Se descuentan del saldo compartido las impresiones y los clics validados, hasta los presupuestos aceptados. El límite diario se renueva a medianoche en Colombia. El saldo no vence.</p>
      <p>Las estimaciones son orientativas. La publicación requiere aprobación y habilitación. Versión de prueba prepaid-local-v1.</p>
    </details>
    <label className="advertising-consent"><input type="checkbox" required checked={draft.rate_consent} onChange={e=>change('rate_consent',e.target.checked)} />
      <span>Acepto las condiciones de pauta de prueba, las tarifas indicadas y el cobro combinado por impresiones y clics válidos.</span></label>
  </fieldset>;
}
