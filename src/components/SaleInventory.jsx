import PurchaseConfirmation from './PurchaseConfirmation.jsx';
import { commercialDate, creditLabel } from '../supabase/publicationCredits.js';
import { DAY_MS, isPublicationExpired } from './articleLifetime.js';
import { notifyCreditBalance } from './creditBalance.js';
import { preferLatestArticle } from './articleState.js';
import { useEffect, useState } from 'react';
import { supabase } from '../supabase/supabaseClient';

const buttons = 'rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-forest-green disabled:opacity-50';

export default function SaleInventory({ article, onChange, onAcquireCredits }) {
  const [current, setCurrent] = useState(null);
  const [quota, setQuota] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [creditRequired, setCreditRequired] = useState(false);
  const [renewal, setRenewal] = useState(null);
  const row = preferLatestArticle(article,current);
  const quantity = row.inventory_available;
  const limit = Math.min(5, quota?.units_limit ?? 5);
  const expired = isPublicationExpired(row);
  const renewable = row.inventory_reserved === 0 && (
    expired || (quantity === 0 && (row.purchase_cycle_closed || row.inventory_added >= row.inventory_limit))
  );
  const renewalQuantity = Math.max(1, quantity);
  useEffect(() => {
    let active = true;
    supabase.rpc('sale_publication_status').then(({data}) => { if (active && data) setQuota(data); });
    return () => { active = false; };
  }, []);
  async function applyResult(result, updateBalance) {
    if (result.error) throw result.error;
    const data = result.data;
    if (data?.code === 'CONFIRM_RENEWAL' || data?.code === 'CONFIRM_INVENTORY_UNLOCK') {
      setMessage('Cambió el costo. Revisa la operación y vuelve a confirmar.');
      return;
    }
    if (data?.code === 'INVENTORY_CYCLE_CHANGED') {
      setCurrent(data.article);
      setMessage('El ciclo cambió. Revisa el inventario antes de continuar.');
      return;
    }
    if (data?.code === 'FREE_SLOT_UNAVAILABLE' || data?.code === 'INSUFFICIENT_CREDITS') {
      setCreditRequired(data.code === 'INSUFFICIENT_CREDITS');
      setMessage(data.code === 'FREE_SLOT_UNAVAILABLE'
        ? 'Para renovar gratis, libera primero un cupo de venta.'
        : 'No tienes créditos suficientes para esta operación.');
      return;
    }
    setCreditRequired(false);
    const updated = data.article.inventory_cycle > row.inventory_cycle && !data.alreadyRenewed
      ? { ...data.article, purchase_cycle_closed: false }
      : data.article;
    setCurrent(updated);
    onChange?.(updated);
    if (updateBalance) {
      if (Number.isInteger(data.balance)) notifyCreditBalance(row.owner_id,data.balance);
      const refreshed = await supabase.rpc('sale_publication_status');
      if (refreshed.data) setQuota(refreshed.data);
    }
  }
  async function quoteRenewal() {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const params = {p_article:row.id,p_quantity:renewalQuantity,p_expected_cycle:row.inventory_cycle};
      const {data:offer,error} = await supabase.rpc('renew_sale_article',{...params,p_confirm:false});
      if (error) throw error;
      if (['CONFIRM_RENEWAL','CONFIRM_INVENTORY_UNLOCK','FREE_SLOT_UNAVAILABLE'].includes(offer.code)) {
        setRenewal({offer,params});
      } else {
        await applyResult({data:offer},true);
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  const renewalOffer = renewal?.offer;
  const renewalCost = renewalOffer?.cost ?? 0;
  const renewalBalance = renewalOffer?.balance ?? renewalOffer?.quote?.balance;
  const sufficient = Number.isInteger(renewalBalance) && renewalBalance >= renewalCost;
  const freeSlotUnavailable = renewalOffer?.code === 'FREE_SLOT_UNAVAILABLE';
  const renewalExpiry = renewalOffer?.expiresAt ?? renewalOffer?.quote?.featureUntil;
  const renewalDays = renewalOffer?.quote?.publication_days
    ?? Math.round((Date.parse(renewalExpiry) - Date.now()) / DAY_MS);
  const needsUnlock = renewalOffer?.code === 'CONFIRM_INVENTORY_UNLOCK' || renewalOffer?.unlockCost > 0;

  async function confirmRenewal() {
    if (!renewal || busy || !sufficient || freeSlotUnavailable) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await supabase.rpc('renew_sale_article',{
        ...renewal.params,p_confirm:true,p_max_cost:renewalCost,...(needsUnlock ? {p_unlock:true} : {}),
      });
      if (result.error) throw result.error;
      const offer = result.data;
      if (['CONFIRM_RENEWAL','CONFIRM_INVENTORY_UNLOCK','FREE_SLOT_UNAVAILABLE'].includes(offer.code)) {
        setRenewal({...renewal,offer});
      } else if (offer.code === 'INSUFFICIENT_CREDITS') {
        setRenewal({...renewal,offer:{...renewalOffer,quote:offer.quote,balance:offer.quote?.balance}});
      } else {
        setRenewal(null);
        await applyResult(result,true);
      }
    } catch (error) {
      setRenewal(null);
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <section className="my-3 flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2" aria-label="Cantidad" aria-busy={busy}>
      <span className="text-sm font-semibold">Cantidad</span>
      <output aria-label="Cantidad disponible" className="text-base font-semibold tabular-nums">{quantity}</output>
    </section>
    {renewable && <button type="button" className={buttons} disabled={busy || renewalQuantity > limit}
      onClick={quoteRenewal}>Renovar publicación</button>}
    {creditRequired && onAcquireCredits && <button type="button" className={buttons} onClick={onAcquireCredits}>Recargar créditos</button>}
    {renewal && <PurchaseConfirmation title="Renovar publicación" busy={busy}
      confirmLabel={!freeSlotUnavailable && !sufficient ? 'Adquirir créditos' : 'Confirmar renovación'}
      confirmDisabled={freeSlotUnavailable || (!sufficient && !onAcquireCredits)}
      onClose={() => setRenewal(null)} onConfirm={sufficient ? confirmRenewal : () => {
        setRenewal(null);
        onAcquireCredits?.();
      }}>
      {renewalExpiry && <p>La publicación se renovará {renewalDays > 0 ? <>por <strong>{renewalDays} {renewalDays === 1 ? 'día' : 'días'}</strong>, </> : ''}hasta el <strong>{commercialDate(renewalExpiry)}</strong>.</p>}
      {!freeSlotUnavailable && <dl className="grid grid-cols-2 gap-1">
        <dt>Unidades del nuevo ciclo</dt><dd>{renewal.params.p_quantity}</dd>
        {renewalOffer.carried > 0 && <><dt>Unidades que se trasladan</dt><dd>{renewalOffer.carried}</dd></>}
        <dt>Costo</dt><dd>{renewalCost === 0 ? 'Gratis' : creditLabel(renewalCost)}</dd>
        <dt>Saldo disponible</dt><dd>{Number.isInteger(renewalBalance) ? creditLabel(renewalBalance) : 'Sin confirmar'}</dd>
      </dl>}
      {freeSlotUnavailable ? <p>Para renovar gratis, primero libera un cupo de venta.</p>
        : !sufficient ? <p>Debes adquirir créditos para renovar.</p>
        : renewalCost > 0 && <p>Tienes créditos suficientes{needsUnlock ? ' para renovar y desbloquear el inventario' : ' para renovar'}.</p>}
    </PurchaseConfirmation>}
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
  </>;
}
