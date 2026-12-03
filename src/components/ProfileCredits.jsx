import { useId, useRef, useState } from 'react';
import { CircleDollarSign, Clock3, LockKeyhole } from 'lucide-react';
import { LOCAL_WOMPI_SANDBOX } from '../config/availability.js';
import { supabase } from '../supabase/supabaseClient';
import ContactButton from './ContactButton.jsx';
import CreditBalanceValue from './CreditBalanceValue.jsx';
import CreditPackageCards from './CreditPackageCards.jsx';
import ProfileUsage from './ProfileUsage.jsx';
import useCreditPackageCatalog from './useCreditPackageCatalog.js';
import WompiTopupDialog from './WompiTopupDialog.jsx';
import WompiTopupHistory from './WompiTopupHistory.jsx';
import './ProfileCredits.css';

const tabs = [
  ['packages', 'Paquetes'], ['movements', 'Movimientos'], ['topups', 'Historial de recargas'],
];

const orderVersion = order => [order.reference, order.state, order.transaction_id, order.credited_at].join('|');

export default function ProfileCredits({ active, userId, balance, held, blocked, refreshKey, onConfirmed, onReceipt }) {
  const [tab, setTab] = useState('packages');
  const [checkout, setCheckout] = useState(null);
  const [historyRevision, setHistoryRevision] = useState(0);
  const lastOrder = useRef(null);
  const previousFocus = useRef(null);
  const id = useId();
  const enabled = LOCAL_WOMPI_SANDBOX;
  const { offers, error, reload } = useCreditPackageCatalog(active && tab === 'packages' && enabled && !blocked);

  const selectOffer = offer => {
    previousFocus.current = document.activeElement;
    lastOrder.current = null;
    setCheckout({ offer });
  };
  const inspectOrder = order => {
    previousFocus.current = document.activeElement;
    lastOrder.current = orderVersion(order);
    setCheckout({ order });
  };
  const onOrderChange = order => {
    const current = orderVersion(order);
    if (current === lastOrder.current) return;
    lastOrder.current = current;
    setHistoryRevision(value => value + 1);
  };
  const closeCheckout = () => {
    setCheckout(null);
    requestAnimationFrame(() => previousFocus.current?.focus({ preventScroll: true }));
  };
  const onTabKey = (event, index) => {
    const next = {
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0, End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const key = tabs[next][0];
    setTab(key);
    document.getElementById(`${id}-${key}-tab`)?.focus();
  };

  return <div className="profile-credits-center" hidden={!active}>
    <div className="credit-overview">
      <div className="credit-balance-card">
        <span><CircleDollarSign size={18} aria-hidden="true" /> {blocked ? 'Créditos bloqueados' : 'Saldo disponible'}</span>
        <div className="credit-balance-amount">
          {Number.isFinite(balance) ? <><CreditBalanceValue value={balance} />
            <span>{balance === 1 ? 'crédito' : 'créditos'}</span></> : <p role="status">Consultando saldo…</p>}
        </div>
        <p><Clock3 size={14} aria-hidden="true" /> Tus créditos comprados nunca vencen.</p>
      </div>
      {held > 0 && <div className="credit-overview-note">
        <LockKeyhole size={18} aria-hidden="true" />
        <div><strong>{held} {held === 1 ? 'crédito retenido' : 'créditos retenidos'}</strong><p>En solicitudes de donación pendientes.</p></div>
      </div>}
      {blocked && <div className="credit-overview-note">
        <LockKeyhole size={18} aria-hidden="true" />
        <div><strong>Cuenta bloqueada</strong><p>Tu saldo se conserva. Las recargas y el uso de créditos están deshabilitados.</p></div>
      </div>}
    </div>

    <ProfileUsage client={supabase} userId={userId} refreshKey={refreshKey} active={active}
      showMovements={tab === 'movements'} movementPanelId={`${id}-movements`}
      navigation={<div className="credit-tabs" role="tablist" aria-label="Mis créditos">
        {tabs.map(([key, label], index) => <button key={key} type="button" role="tab"
          id={`${id}-${key}-tab`} aria-controls={`${id}-${key}`} aria-selected={tab === key}
          tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)} onKeyDown={event => onTabKey(event, index)}>{label}</button>)}
      </div>}>
      <section role="tabpanel" id={`${id}-packages`} aria-labelledby={`${id}-packages-tab`} hidden={tab !== 'packages'}>
        <h3 className="credit-subtitle">Compra créditos</h3>
        <p className="credit-commercial-note">Utilízalos para publicar, renovar o destacar. Comprar y contactar vendedores es gratis.</p>
        <p className="credit-commercial-note">Mercaremate no cobra comisiones por tus ventas. Sin suscripciones ni cobros recurrentes.</p>
        {!enabled || blocked ? <p className="credit-commercial-note">Las recargas no están disponibles en este momento.</p>
          : error ? <div role="alert">{error} <button type="button" className="min-h-11 font-semibold text-forest-green" onClick={reload}>Reintentar</button></div>
          : offers ? <>
            <CreditPackageCards offers={offers} layout="grid" disabled={!!checkout} onSelect={selectOffer} />
            <div className="credit-payment-catalog-actions">
              <button type="button" onClick={reload} disabled={!!checkout}>Actualizar paquetes</button>
            </div>
          </>
          : <p role="status" className="credit-commercial-note">Consultando paquetes…</p>}
      </section>
      <section role="tabpanel" id={`${id}-topups`} aria-labelledby={`${id}-topups-tab`} hidden={tab !== 'topups'}>
        <WompiTopupHistory inline active={active && tab === 'topups'} environment={enabled ? 'test' : 'prod'}
          updatedAt={historyRevision} onReceipt={onReceipt} onInspect={enabled && !blocked ? inspectOrder : null} />
        <ContactButton className="credit-help-link" subject="Consulta sobre recargas">Ayuda con recargas</ContactButton>
      </section>
    </ProfileUsage>

    {active && checkout && !blocked && <WompiTopupDialog managed initialOffer={checkout.offer}
      reference={checkout.order?.reference} transactionId={checkout.order?.transaction_id}
      onClose={closeCheckout} onConfirmed={onConfirmed} onOrderChange={onOrderChange} />}
  </div>;
}
