import {formatCOP} from '../config/creditPricing.js';
import {creditLabel} from '../supabase/publicationCredits.js';

export function PackagePrice({offer}) {
 return <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-sm">
  <dt>Total</dt><dd className="text-right font-bold">{formatCOP(offer.totalCop)} COP</dd>
  <dt>Sin descuento</dt><dd className="text-right">{formatCOP(offer.listCop)} COP</dd>
  <dt>Descuento</dt><dd className="text-right">{offer.discountPct}%</dd>
  <dt>Por crédito</dt><dd className="text-right">{formatCOP(offer.unitCop,2)} COP</dd>
  <dt>Ahorro</dt><dd className="text-right font-semibold">{formatCOP(offer.savingCop)} COP</dd>
 </dl>;
}

export default function CreditPackageCards({offers,disabled,onSelect,layout = "list"}) {
 if (!offers.length) return <p role="status" className="my-4">No hay paquetes disponibles.</p>;
 if (layout === "grid") return <ul className="credit-package-grid">
  {offers.map(offer => <li className="credit-package-card" data-recommended={offer.recommended || undefined} key={offer.id}>
   {offer.recommended && <p className="credit-package-recommended">Recomendado</p>}
   <h4>{creditLabel(offer.credits)}</h4>
   <p className="credit-package-total">{formatCOP(offer.totalCop)} <span>COP</span></p>
   {offer.savingCop > 0 && <div className="credit-package-savings">
    <p><del>{formatCOP(offer.listCop)} COP</del> <span>{offer.discountPct}% de descuento</span></p>
    <p>Ahorras {formatCOP(offer.savingCop)} COP</p>
   </div>}
   <button type="button" disabled={disabled} onClick={() => onSelect(offer)}
    aria-label={`Comprar ${creditLabel(offer.credits)}`}>Comprar</button>
  </li>)}
 </ul>;
 return <ul className="my-4 space-y-2">
  {offers.map(offer=><li key={offer.id}>
   <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2 text-left text-sm hover:border-forest-green hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-forest-green disabled:opacity-50"
    disabled={disabled} onClick={()=>onSelect(offer)}>
    <span className="font-semibold text-forest-green">{creditLabel(offer.credits)}</span>
    <span className="shrink-0 font-bold">{formatCOP(offer.totalCop)} COP</span>
   </button>
  </li>)}
 </ul>;
}
