import { useState } from 'react';
import { ctr } from '../sponsors/model.js';

const number = new Intl.NumberFormat('es-CO');
const day = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const metrics = { impressions: 'Impresiones', clicks: 'Clics' };

export default function AdvertisingPerformance({ campaign }) {
  const [metric, setMetric] = useState('impressions');
  const trend = campaign?.trend || [];
  const max = Math.max(1, ...trend.map(row => row[metric]));
  return <section className="advertising-performance" aria-labelledby="ad-performance-title">
    <h2 id="ad-performance-title">Rendimiento del anuncio</h2>
    <dl className="advertising-performance-totals" aria-label="Totales de la campaña">
      <div><dt>Impresiones</dt><dd>{number.format(campaign?.impressions ?? 0)}</dd></div>
      <div><dt>Clics</dt><dd>{number.format(campaign?.clicks ?? 0)}</dd></div>
      <div><dt>Tasa de clics</dt><dd>{ctr(campaign?.impressions, campaign?.clicks)}</dd></div>
    </dl>
    {trend.length > 0 ? <>
      <div className="advertising-performance-heading">
        <h3>Últimos 14 días</h3>
        <div className="advertising-preview-modes" role="group" aria-label="Métrica del gráfico">
          {Object.entries(metrics).map(([key, label]) => <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)}>{label}</button>)}
        </div>
      </div>
      <ol className="advertising-bars" aria-label={metrics[metric] + ' por día'}>
        {trend.map(row => {
          const date = day.format(new Date(row.day));
          const label = `${date} · ${number.format(row[metric])} ${metrics[metric].toLowerCase()}`;
          return <li key={row.day} aria-label={label} title={label}>
            <span aria-hidden="true" style={{ '--bar-height': `${row[metric] / max * 100}%` }} />
          </li>;
        })}
      </ol>
      <div className="advertising-bars-dates" aria-hidden="true">
        <span>{day.format(new Date(trend[0].day))}</span><span>{day.format(new Date(trend.at(-1).day))}</span>
      </div>
      {!trend.some(row => row[metric] > 0) && <p className="advertising-submission-note">Aún no hay {metrics[metric].toLowerCase()} en este período.</p>}
      <details className="advertising-performance-breakdown">
        <summary>Ver cifras por día</summary>
        <table>
          <thead><tr><th scope="col">Fecha</th><th scope="col">Impresiones</th><th scope="col">Clics</th></tr></thead>
          <tbody>{trend.map(row => <tr key={row.day}>
            <th scope="row">{day.format(new Date(row.day))}</th>
            <td>{number.format(row.impressions)}</td><td>{number.format(row.clicks)}</td>
          </tr>)}</tbody>
        </table>
      </details>
    </> : <p className="advertising-submission-note">Aquí verás el rendimiento cuando se publique el anuncio.</p>}
  </section>;
}
