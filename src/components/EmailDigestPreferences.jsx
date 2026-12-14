import { useEffect, useState } from 'react';
import { Mail } from 'lucide-react';
import ProfileDisclosure from './ProfileDisclosure.jsx';
import { supabase } from '../supabase/supabaseClient';

const defaults = { unread_digest: true, expiry_digest: true };
const fields = [
  ['unread_digest', 'Resumen diario de mensajes sin leer'],
  ['expiry_digest', 'Recordatorios de vencimiento'],
];

export default function EmailDigestPreferences({ userId }) {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    supabase.from('email_digest_preferences').select('unread_digest,expiry_digest').eq('user_id', userId).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) { setMessage('No se pudieron consultar tus preferencias de correo.'); return; }
        setSaved(data ?? defaults);
        setDraft(data ?? defaults);
      });
    return () => { active = false; };
  }, [userId]);

  async function save(event) {
    event.preventDefault();
    if (busy || !draft) return;
    setBusy(true);
    const { error } = await supabase.from('email_digest_preferences').upsert({ user_id: userId, ...draft });
    if (!error) setSaved(draft);
    setMessage(error ? 'No se pudieron guardar tus preferencias.' : 'Preferencias guardadas.');
    setBusy(false);
  }

  return <ProfileDisclosure title="Preferencias de correo" icon={Mail}>
    <form onSubmit={save}>
      {draft && <fieldset className="grid gap-2" disabled={busy}>
        {fields.map(([key, label]) => <label key={key} className="block">
          <input type="checkbox" checked={draft[key]} onChange={event => {
            setDraft({ ...draft, [key]: event.target.checked });
            setMessage('');
          }}/> {label}
        </label>)}
        <button type="submit" className="member-data-button justify-self-start"
          disabled={fields.every(([key]) => draft[key] === saved[key])}>Guardar preferencias</button>
      </fieldset>}
      {message && <p role="status">{message}</p>}
    </form>
  </ProfileDisclosure>;
}
