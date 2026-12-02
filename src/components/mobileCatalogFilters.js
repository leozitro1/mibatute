import { CATALOG_ORDER, EMPTY_PRICE_RANGE } from './catalogSearch.js';
export function patchMobileFilters(value, patch) {
  const next = {...value,...patch};
  if ('category' in patch && patch.category !== value.category) next.subcategory = '';
  if ('city' in patch && patch.city !== value.city) next.locality = 'Todas';
  return next;
}

export function resetMobileFilters(value) {
  return {...value,category:'Todo',subcategory:'',locality:'Todas',kind:'todo',onlyVerified:false,minCondition:0,sort:'random',hideOwn:false,...('minPrice' in value ? EMPTY_PRICE_RANGE : {})};
}

export function mobileFilterChips(value) {
  const chips = [];
  if (value.category !== 'Todo') chips.push({key:'category',label:value.subcategory || value.category,patch:{category:'Todo',subcategory:''}});
  if (value.locality !== 'Todas') chips.push({key:'locality',label:value.locality,patch:{locality:'Todas'}});
  if (value.kind !== 'todo') chips.push({key:'kind',label:({donacion:'Donaciones',venta:'Ventas',destacado:'Destacadas'})[value.kind],patch:{kind:'todo'}});
  if (value.minCondition > 0) chips.push({key:'condition',label:`Estado desde ${value.minCondition}/10`,patch:{minCondition:0}});
  if (value.onlyVerified) chips.push({key:'verified',label:'Solo cuentas verificadas',patch:{onlyVerified:false}});
  if (value.hideOwn) chips.push({key:'own',label:'Sin mis anuncios',patch:{hideOwn:false}});
  if (value.sort !== 'random') chips.push({key:'sort',label:CATALOG_ORDER.find(([key])=>key===value.sort)?.[1] || (value.sort === 'newest' ? 'Más recientes' : 'Más antiguas'),patch:{sort:'random'}});
  if(value.minPrice || value.maxPrice) chips.push({key:'price',label:'Precio aplicado',patch:EMPTY_PRICE_RANGE});
  return chips;
}
