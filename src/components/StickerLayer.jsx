import {useStickerSettings} from './stickerSettingsContext.js';
import {visibleSticker,stickerAsset} from './publicationStickers.js';
import './StickerLayer.css';
// Artwork bounds inside the original SVG canvas, with a small transparent margin.
const artworkBounds={
  'como-nuevo':[33,224,538,339],
  'listo-para-entregar':[0,271,558,355],
  negociable:[53,188,481,319],
  'precio-fijo':[48,261,484,320],
  'venta-rapida':[44,218,465,343],
};
export default function StickerLayer({value,mode,condition,featured,hasAccessory=false,settings:override}){
  const settings=useStickerSettings();
  const sticker=visibleSticker(value,override??settings,{mode,condition,featured});
  const bounds=sticker&&artworkBounds[sticker.id];
  return <div className="cover-sticker-layer" aria-hidden="true">
    {bounds&&<span className={'cover-sticker cover-sticker--'+value.position+' cover-sticker--'+value.size}
      data-featured={featured?'true':undefined} data-accessory={hasAccessory?'true':undefined}
      style={{aspectRatio:`${bounds[2]} / ${bounds[3]}`}}>
      <img src={stickerAsset(sticker.id)} alt="" loading="lazy" decoding="async" draggable={false}
        style={{width:`${595.28/bounds[2]*100}%`,left:`${-bounds[0]/bounds[2]*100}%`,top:`${-bounds[1]/bounds[3]*100}%`}}/>
    </span>}
  </div>;
}
