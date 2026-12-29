export const STICKERS=Object.freeze([
  {id:'como-nuevo',name:'Como nuevo',condition:9},
  {id:'listo-para-entregar',name:'Listo para entregar'},
  {id:'negociable',name:'Negociable'},
  {id:'precio-fijo',name:'Precio fijo'},
  {id:'venta-rapida',name:'Venta rápida'},
]);
export const STICKER_POSITIONS=['top-left','top-right','bottom-left','bottom-right'];
export const STICKER_SIZES=['small','medium'];
export function availableStickers(settings,{mode,condition,featured}={}) {
  if(!settings?.enabled||!['venta','sale'].includes(String(mode).toLowerCase()))return [];
  return STICKERS.filter(s=>{
    const rule=settings.items?.[s.id];
    return rule?.enabled && (!rule.featuredOnly||featured) &&
      (!s.condition||[9,10].includes(Number(condition)));
  }).sort((a,b)=>settings.items[a.id].order-settings.items[b.id].order);
}
export function visibleSticker(value,settings,context) {
  if(!value||!STICKER_POSITIONS.includes(value.position)||!STICKER_SIZES.includes(value.size)||
    !settings?.sizes?.[value.size])return null;
  return availableStickers(settings,context).find(s=>s.id===value.id)||null;
}
export function stickerAsset(id) {
  return STICKERS.some(s=>s.id===id)?'/stickers/'+(id==='venta-rapida'?'venta_rapida':id)+'.svg':null;
}
