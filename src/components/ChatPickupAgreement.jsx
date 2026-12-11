import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, X } from "lucide-react";
import { supabase } from "../supabase/supabaseClient";
import { singleFlight } from "./marketSignals.js";
import { bogotaDate, formatPickupSlot, pickupStatusLabel, validatePickupSlot, validatePickupPlace } from "./pickupAgreement";
import "./ChatPickupAgreement.css";

const fields = "id,chat_id,proposed_by,pickup_date,start_time,end_time,pickup_place,status,confirmed_by,confirmed_at,ended_by,ended_at,created_at";
export default function ChatPickupAgreement({ chatId, userId, sellerId, canAct, onActivityChange, target }) {
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [replaceConsent, setReplaceConsent] = useState(false);
  const alive = useRef(false);
  const request = useRef(0);
  const working = useRef(false);
  const dialog = useRef(null);
  const id = useId();
  const changedRows = useRef(new Map());
  const changeCallback = useRef(onActivityChange);
  changeCallback.current = onActivityChange;
  const mergeRows = rows => [...new Map(rows.map(row => [row.id, row])).values()]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id)).slice(0, 10);

  const load = useCallback(async () => {
    const version = ++request.current;
    // Overlay only events arriving during this request, not an old state from
    // before a disconnect that could overwrite the fresh database snapshot.
    changedRows.current.clear();
    try {
      const result = await supabase.from("chat_pickups").select(fields).eq("chat_id", chatId)
        .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(10);
      if (!alive.current || version !== request.current) return;
      if (result.error) throw result.error;
      setRows(mergeRows([...(result.data || []), ...changedRows.current.values()]));
      setLoaded(true);
      setError("");
    } catch {
      if (alive.current && version === request.current) {
        setLoaded(false);
        setError("No se pudo cargar la recogida.");
      }
    }
  }, [chatId]);

  useEffect(() => {
    alive.current = true;
    let subscribed = false;
    changedRows.current.clear();
    const refresh = singleFlight(load);
    const fallback = setTimeout(() => { if (!subscribed) refresh(); }, 2000);
    const channel = supabase.channel(`chat_pickups_${chatId}_${userId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "chat_pickups", filter: `chat_id=eq.${chatId}`,
      }, ({ eventType, new: row, old }) => {
        if (!alive.current) return;
        if (eventType === "DELETE") { changedRows.current.delete(old.id); setRows(previous => previous.filter(item => item.id !== old.id)); }
        else if (row?.id) {
          changedRows.current.set(row.id, row);
          setRows(previous => mergeRows([...previous, row]));
        }
      }).subscribe(status => {
        if (status === "SUBSCRIBED") { subscribed = true; clearTimeout(fallback); refresh(); }
      });
    return () => {
      clearTimeout(fallback);
      alive.current = false;
      request.current += 1;
      supabase.removeChannel(channel);
    };
  }, [chatId, userId, load]);

  const active = rows.find(row => row.status === "pending" || row.status === "confirmed");
  const displayed = active || (rows[0]?.status === "completed" ? rows[0] : null);
  const mine = active?.proposed_by === userId;
  const enabled = canAct && loaded && !busy;
  const canPropose = canAct && !!userId && userId === sellerId;
  const mutate = async (name, args) => {
    if (working.current || !enabled) return;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await supabase.rpc(name, args);
      if (result.error) throw result.error;
      if (!alive.current) return;
      setForm(null);
      changeCallback.current?.();
      if (result.data?.id) {
        changedRows.current.set(result.data.id, result.data);
        // A replacement ends the preceding active slot atomically.
        setRows(previous => mergeRows([...previous.map(row => row.id !== result.data.id && ["pending", "confirmed"].includes(row.status)
          && name === "propose_chat_pickup" ? { ...row, status: "replaced" } : row), result.data]));
      } else await load();
    } catch (failure) {
      if (!alive.current) return;
      await load();
      if (alive.current) setError(failure?.message || "No se pudo actualizar la recogida.");
    } finally {
      working.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const respond = action => mutate("respond_chat_pickup", { p_pickup_id: active.id, p_action: action });
  const openForm = () => {
    if (!canPropose || !enabled) return;
    setError("");
    setReplaceConsent(false);
    setForm({ date: "", start: "", end: "", place: active?.pickup_place || "", replaceId: active?.id || null });
  };
  const openDialog = () => {
    if (!displayed) openForm();
    dialog.current.showModal();
    setDialogOpen(true);
  };
  const propose = event => {
    event.preventDefault();
    if (!canPropose || !form) return;
    const message = validatePickupPlace(form.place) || validatePickupSlot(form.date, form.start, form.end);
    if (message) { setError(message); return; }
    if (form.replaceId && !replaceConsent) { setError("Confirma el reemplazo de la recogida anterior."); return; }
    mutate("propose_chat_pickup", {
      p_chat_id: chatId, p_date: form.date, p_start: form.start, p_end: form.end,
      p_replace_id: form.replaceId, p_place: form.place.trim(),
    });
  };

  if (!target || !(canPropose || displayed || (canAct && error) || dialogOpen)) return null;

  const showForm = !!form && canPropose;
  const triggerLabel = canPropose && !displayed && !error ? "Proponer recogida" : "Recogida";
  const status = displayed && pickupStatusLabel[displayed.status];
  const needsReply = canAct && active?.status === "pending" && !mine;

  return createPortal(<>
    <button type="button" className="chat-pickup-trigger" data-needs-reply={needsReply}
      aria-haspopup="dialog" aria-controls={`${id}-dialog`}
      aria-label={status ? `${triggerLabel}, ${status}` : triggerLabel}
      title={status ? `${triggerLabel}, ${status}` : triggerLabel}
      disabled={!loaded && !error && !displayed} onClick={openDialog}>
      <CalendarClock size={17} aria-hidden="true" /><span>{triggerLabel}</span>
    </button>
    <dialog ref={dialog} id={`${id}-dialog`} aria-labelledby={`${id}-title`} aria-busy={busy} className="chat-pickup-dialog"
      onClose={() => { setDialogOpen(false); setForm(null); }}
      onCancel={event => { if (working.current) event.preventDefault(); }}
      onKeyDown={event => event.stopPropagation()}>
      <header className="chat-pickup-heading">
        <h2 id={`${id}-title`}>{showForm ? (form.replaceId ? "Cambiar recogida" : "Proponer recogida") : "Recogida"}</h2>
        <button type="button" data-mobile-back className="chat-pickup-close" aria-label="Cerrar recogida"
          disabled={busy} onClick={() => dialog.current.close()}><X size={18} aria-hidden="true" /></button>
      </header>
      {showForm ? <form onSubmit={propose} className="chat-pickup-form">
        <label>Lugar
          <input type="text" required maxLength={200} value={form.place} disabled={busy}
            placeholder="Ej. entrada del parque" onChange={event => setForm({ ...form, place: event.target.value })} />
        </label>
        <label>Fecha
          <input type="date" required min={bogotaDate()} value={form.date} disabled={busy}
            onChange={event => setForm({ ...form, date: event.target.value })} />
        </label>
        <div className="chat-pickup-times">
          {[['start', 'Desde'], ['end', 'Hasta']].map(([key, label]) => (
            <label key={key}>{label}
              <input type="time" required step="60" value={form[key]} disabled={busy}
                onChange={event => setForm({ ...form, [key]: event.target.value })} />
            </label>
          ))}
          <p>Hora de Bogotá</p>
        </div>
        {form.replaceId && <label className="chat-pickup-consent">
          <input type="checkbox" required checked={replaceConsent} disabled={busy} onChange={event => setReplaceConsent(event.target.checked)} />
          Reemplazar la recogida anterior y pedir una nueva confirmación.
        </label>}
        {error && <p className="chat-pickup-error" role="alert">{error}</p>}
        <div className="chat-pickup-actions">
          <button type="button" disabled={busy} onClick={() => { setForm(null); setError(""); }}>Volver</button>
          <button type="submit" className="chat-pickup-primary" disabled={!enabled}>{busy ? "Enviando…" : "Enviar propuesta"}</button>
        </div>
      </form> : <>
        {displayed ? <div className="chat-pickup-summary" aria-live="polite">
          <strong>{formatPickupSlot(displayed)}</strong>
          {displayed.pickup_place && <p>{displayed.pickup_place}</p>}
          <p>{displayed.status === "pending" ? (mine ? "En espera de confirmación" : "Por confirmar") : status}</p>
        </div> : loaded && <p className="chat-pickup-empty">Sin recogida activa.</p>}
        {error && <p className="chat-pickup-error" role="alert">{error}</p>}
        <div className="chat-pickup-actions">
          {!loaded && <button type="button" disabled={busy} onClick={load}>Actualizar</button>}
          {canAct && active && <button type="button" disabled={!enabled} onClick={() => respond("cancel")}>Cancelar recogida</button>}
          {canPropose && <button type="button" disabled={!enabled} onClick={openForm}>{active ? "Cambiar recogida" : "Proponer recogida"}</button>}
          {needsReply && <>
            <button type="button" disabled={!enabled} onClick={() => respond("reject")}>Rechazar</button>
            <button type="button" className="chat-pickup-primary" disabled={!enabled} onClick={() => respond("confirm")}>Confirmar</button>
          </>}
        </div>
      </>}
    </dialog>
  </>, target);
}
