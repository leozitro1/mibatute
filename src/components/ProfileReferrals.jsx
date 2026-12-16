import { Coins, Copy, Share2, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase/supabaseClient';
import { referralShareLink } from '../supabase/referralLink';
import './ProfileReferrals.css';

export default function ProfileReferrals({ onBalance }) {
  const [data, setData] = useState(null);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const linkInput = useRef(null);
  const link = data?.token ? referralShareLink(window.location.origin, data.token) : '';

  useEffect(() => {
    const controller = new AbortController();
    supabase.rpc('my_referrals').abortSignal(controller.signal).then(({ data, error }) => {
      if (controller.signal.aborted) return;
      if (error) setMessage('No pudimos consultar tus invitaciones.');
      else {
        setData(data);
        onBalance(data.balance);
        setMessage('');
      }
    });
    return () => controller.abort();
  }, [revision, onBalance]);

  async function createLink() {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const { data: result, error } = await supabase.rpc('create_referral_invitation', { p_request: crypto.randomUUID() });
      if (error) throw error;
      setData(result.summary);
      onBalance(result.summary.balance);
      requestAnimationFrame(() => linkInput.current?.focus());
    } catch (error) {
      setMessage(error.message || 'No pudimos crear tu enlace. Puedes reintentar.');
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

  return <div className="member-referral-content">
    {message && <p role="status">{message}</p>}
    {!data && (message ? <button type="button" className="member-data-button" onClick={() => setRevision(value => value + 1)}>
      Reintentar
    </button> : <p role="status">Consultando invitaciones…</p>)}
    {data && <>
      <p className="member-referral-intro">
        Gana {data.reward === 1 ? 'un crédito' : `${data.reward} créditos`} por cada persona que se registre con tu enlace y confirme su correo.
        Usa el mismo enlace para invitar a varias personas.
        {data.limit === 6 && <> Puedes ganar hasta <strong>6 créditos de Mercaremate, equivalentes a COP 15.000</strong> al precio individual de referencia.</>}
      </p>

      <dl className="member-referral-counts">
        <div><dt>Invitaciones usadas</dt><dd><Users size={19} aria-hidden="true" />{data.used ?? data.history?.length ?? data.confirmed}</dd></div>
        <div><dt>Créditos ganados</dt><dd><Coins size={19} aria-hidden="true" />{data.earned}</dd></div>
      </dl>
      {(data.earned + data.reward > data.limit || data.confirmed >= data.invitationLimit)
        ? <p>Ya alcanzaste el máximo de recompensas por referidos.</p>
        : data.eligible && data.available === 0 && <p>Tus cupos están reservados por personas que aún deben confirmar su correo.</p>}
      {!data.enabled && <p>El programa está pausado.</p>}
      {data.enabled && !data.eligible && <p>Tu cuenta debe estar activa y tener el correo confirmado para participar.</p>}

      <div className="member-referral-share">
        {!link && data.eligible && <button type="button" className="member-data-button member-data-primary" disabled={busy} onClick={createLink}>
          {busy ? 'Creando enlace…' : 'Crear mi enlace'}
        </button>}
        {link && data.eligible && <div className="member-referral-link">
          <label>Tu enlace para invitar
            <input ref={linkInput} value={link} readOnly />
          </label>
          <div className="member-form-actions">
            {navigator.share && <button className="member-data-button" type="button" onClick={share}><Share2 size={16} aria-hidden="true" />Compartir</button>}
            <button className="member-data-button member-data-primary" type="button" onClick={copyLink}><Copy size={16} aria-hidden="true" />Copiar enlace</button>
          </div>
        </div>}
      </div>

      <details>
        <summary>Condiciones del programa</summary>
        <p>Tu cuenta debe estar activa y confirmada. Tu enlace puede recompensar hasta {data.invitationLimit} registros nuevos y puedes acumular hasta {data.limit} créditos durante la vida de la cuenta. Los cupos acumulados no se reinician al cambiar de mes o año.</p>
        <p>Cada persona que se registra con tu enlace reserva un cupo durante 72 horas. Si tarda más en confirmar, su reserva vence y el cupo vuelve a estar disponible para otra persona. La persona que confirma tarde conserva los beneficios habituales de registro. Quedan excluidas las cuentas ficticias, los autorreferidos, el fraude y los referidos indirectos.</p>
        <p>Los créditos son promocionales, se usan en Mercaremate y carecen de valor en efectivo. El programa puede pausarse o cambiar. Los créditos ya entregados se conservan y una reversión por fraude queda auditada. Las invitaciones pendientes se rigen por los límites vigentes al confirmar.</p>
      </details>
    </>}
  </div>;
}
