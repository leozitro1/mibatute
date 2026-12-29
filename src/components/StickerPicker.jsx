import {useStickerSettings} from './stickerSettingsContext.js';
import {availableStickers,stickerAsset,visibleSticker} from './publicationStickers.js';
export default function StickerPicker({value,onChange,mode,condition,featured}){
 const settings=useStickerSettings(),context={mode,condition,featured};
 const items=availableStickers(settings,context);
 const sizes=['small','medium'].filter(size=>settings?.sizes?.[size]);
 if(mode!=='venta')return <p>Los stickers están disponibles para ventas.</p>;
 return <div className="sticker-picker">
  {!items.length||!sizes.length?<p>No hay stickers disponibles para esta publicación.</p>:null}
  <div className="sticker-gallery" role="group" aria-label="Sticker">
   <button type="button" aria-pressed={!value} onClick={()=>onChange(null)}>Sin sticker</button>
   {items.map(item=><button key={item.id} type="button" disabled={!sizes.length}
    aria-pressed={value?.id===item.id} onClick={()=>onChange({id:item.id,position:value?.position||'bottom-left',size:sizes.includes(value?.size)?value.size:sizes[0]})}>
    <img src={stickerAsset(item.id)} alt="" loading="lazy"/>{item.name}</button>)}
  </div>
  {visibleSticker(value,settings,context)&&<>
   <label>Posición<select value={value.position} onChange={e=>onChange({...value,position:e.target.value})}>
    {[['top-left','Superior izquierda'],['top-right','Superior derecha'],['bottom-left','Inferior izquierda'],['bottom-right','Inferior derecha']].map(([id,label])=><option key={id} value={id}>{label}</option>)}
   </select></label>
   <label>Tamaño<select value={value.size} onChange={e=>onChange({...value,size:e.target.value})}>
    {sizes.map(size=><option key={size} value={size}>{size==='small'?'Pequeño':'Mediano'}</option>)}
   </select></label>
  </>}
 </div>;
}
