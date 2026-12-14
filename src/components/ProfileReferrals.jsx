import { useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase/supabaseClient';
import { referralShareLink } from '../supabase/referralLink';

const dates = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'America/Bogota' });
const deadlines = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' });
const statuses = {
  pending: 'Lista para compartir', awaiting: 'En espera de confirmación',
  complete: 'Registro confirmado', blocked: 'Registro sin recompensa', reversed: 'Recompensa revertida',
};

export default function ProfileReferrals({ onBalance }) {
  const [data, setData] = useState(null);
  const [revision, setRevision] = useState(0);
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(null);
  const linkInput = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    supabase.rpc('my_referrals').abortSignal(controller.signal).then(({ data, error }) => {
      if (controller.signal.aborted) return;
      if (error) setMessage('No pudimos consultar tus invitaciones.');
      else {
        setData(data);
        setLink(current => data.history.some(item => item.token
          && referralShareLink(window.location.origin, item.token) === current) ? current : '');
        onBalance(data.balance);
        setMessage('');
      }
    });
    return () => controller.abort();
  }, [revision, onBalance]);

  async function createInvitation() {
    if (busy) return;
    setBusy(true);
    setMessage('');
    request.current ??= crypto.randomUUID();
    try {
      const { data: result, error } = await supabase.rpc('create_referral_invitation', { p_request: request.current });
      if (error) throw error;
      request.current = null;
      setData(result.summary);
      onBalance(result.summary.balance);
      if (result.token) setLink(referralShareLink(window.location.origin, result.token));
    } catch (error) {
      setMessage(error.message || 'No pudimos generar la invitación. Puedes reintentar.');
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    try {
      await navigator.share({
        title: 'Te invito a Mercaremate',
        text: 'Descubre Mercaremate, un espacio para comprar, vender y donar. ¡Te invito a conocerlo!',
        url: link,
      });
    } catch (error) {
      if (error.name !== 'AbortError') setMessage('Puedes copiar el enlace y compartirlo por el canal que prefieras.');
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage('Enlace copiado.');
    } catch {
      linkInput.current?.select();
      setMessage('Selecciona y copia el enlace.');
    }
  }

  return <div className="member-data-block space-y-4">
    {message && <p role="status">{message}</p>}
    {!data && (message ? <button type="button" className="member-data-button" onClick={() => setRevision(value => value + 1)}>
      Reintentar
    </button> : <p role="status">Consultando invitaciones…</p>)}
    {data && <>
      <p>Invita a tus amigos a Mercaremate y gana {data.reward === 1 ? 'un crédito' : `${data.reward} créditos`} por cada persona que se registre y confirme su correo utilizando tu invitación. Puedes ganar hasta {data.limit} créditos gratis.</p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Invitaciones disponibles', data.available], ['Invitaciones pendientes', data.pending],
          ['Registros confirmados', data.confirmed], ['Créditos ganados', data.earned],
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="font-bold">{value}</dd></div>)}
      </dl>
      <label className="block">Progreso del beneficio <strong>{data.earned} de {data.limit} créditos</strong>
        <progress className="block w-full accent-forest-green" max={data.limit} value={Math.min(data.earned, data.limit)} />
      </label>
      {data.earned >= data.limit && <p>Has completado tu beneficio de referidos.</p>}
      {!data.enabled && <p>El programa está pausado.</p>}
      {data.enabled && !data.eligible && <p>Tu cuenta debe estar activa y tener el correo confirmado para participar.</p>}
      <button type="button" className="member-data-button" disabled={busy || !data.available} onClick={createInvitation}>
        {busy ? 'Generando enlace…' : 'Invitar a un amigo'}
      </button>
      {link && data.eligible && <div className="space-y-2">
        <label className="block">Enlace de invitación
          <input className="block w-full" ref={linkInput} value={link} readOnly />
        </label>
        <div className="flex flex-wrap gap-2">
          {navigator.share && <button className="member-data-button" type="button" onClick={share}>Compartir</button>}
          <button className="member-data-button" type="button" onClick={copyLink}>Copiar enlace</button>
        </div>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3>Historial de invitaciones</h3>
        <button type="button" className="member-data-button" disabled={busy} onClick={() => setRevision(value => value + 1)}>
          Actualizar invitaciones
        </button>
      </div>
      {data.history.length ? <ul className="space-y-2">
        {data.history.map((item, index) => <li key={index} className="flex flex-wrap items-center gap-2">
          <time dateTime={item.createdAt}>{dates.format(new Date(item.createdAt))}</time>
          <span>{statuses[item.status]}</span>
          {item.reservedUntil && <span>Reserva hasta el <time dateTime={item.reservedUntil}>
            {deadlines.format(new Date(item.reservedUntil))}
          </time> (hora de Bogotá)</span>}
          {item.token && <button type="button" className="member-data-button" onClick={() => {
            setMessage('');
            setLink(referralShareLink(window.location.origin, item.token));
          }}>Volver a compartir</button>}
        </li>)}
      </ul> : <p>Todavía no has generado invitaciones.</p>}
      <details>
        <summary>Condiciones del programa</summary>
        <p>Tu cuenta debe estar activa y confirmada. Tienes hasta {data.invitationLimit} invitaciones y puedes acumular hasta {data.limit} créditos durante la vida de la cuenta. Cada enlace admite un registro nuevo elegible y los cupos se conservan al pasar de mes o año.</p>
        <p>El enlace se reserva durante 72 horas desde el registro. Si el correo sigue sin confirmar, puedes volver a compartir el mismo enlace. Una confirmación posterior conserva los beneficios habituales de registro y la reserva vencida pierde la opción de recompensa. Quedan excluidas las cuentas ficticias, los autorreferidos, el fraude y los referidos indirectos.</p>
        <p>Los créditos son promocionales, se usan en Mercaremate y carecen de valor en efectivo. El programa puede pausarse o cambiar. Los créditos ya entregados se conservan y una reversión por fraude queda auditada. Las invitaciones pendientes se rigen por los límites vigentes al confirmar.</p>
      </details>
    </>}
  </div>;
}
