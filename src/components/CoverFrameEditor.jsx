import {useRef,useState} from 'react';
import {Scan,Maximize,RotateCcw} from 'lucide-react';
import {DEFAULT_COVER_FRAME,normalizeCoverFrame,coverFrameStyle,moveCoverFrame} from './coverFrame.js';
import ProductCard from './ProductCard.jsx';
import StickerPicker from './StickerPicker.jsx';
import './CoverFrameEditor.css';

export function CoverPhoto({src,frame,...props}) {
  return <img {...props} src={src} style={coverFrameStyle(frame)}/>;
}
export default function CoverFrameEditor({src,value,onChange,sticker=null,onStickerChange,card={}}) {
  const frame=normalizeCoverFrame(value),drag=useRef(null),box=useRef(null);
  const [source,setSource]=useState(null);
  const [tab,setTab]=useState('frame');
  const start=e=>{
    if(!source)return;
    const rect=box.current.getBoundingClientRect();
    drag.current={x:e.clientX,y:e.clientY,frame,box:{width:rect.width,height:rect.height}};
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move=e=>{
    const d=drag.current;
    if(d)onChange(moveCoverFrame(d.frame,e.clientX-d.x,e.clientY-d.y,d.box,source));
  };
  return <section className="cover-editor" aria-label="Editor de portada">
    {onStickerChange&&<div className="cover-editor-tabs" role="group" aria-label="Personalizar portada">
      <button type="button" aria-pressed={tab==='frame'} onClick={()=>setTab('frame')}>Encuadre</button>
      <button type="button" aria-pressed={tab==='stickers'} onClick={()=>setTab('stickers')}>Stickers</button>
    </div>}
    {tab==='stickers'&&onStickerChange ? <StickerPicker value={sticker} onChange={onStickerChange}
      mode={card.mode} condition={card.condition} featured={card.isFeatured}/> : <>
    <p>Arrastra la foto para ajustar lo que se verá en el catálogo.</p>
    <div className="cover-editor-layout">
      <div ref={box} className="cover-editor-stage" onPointerDown={start} onPointerMove={move}
        onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
        <CoverPhoto src={src} frame={frame} alt="Encuadre de portada" draggable={false}
          onLoad={e=>setSource({width:e.currentTarget.naturalWidth,height:e.currentTarget.naturalHeight})}/>
      </div>
      <div className="cover-editor-controls">
        <div className="cover-editor-buttons">
          <button type="button" onClick={()=>onChange({...DEFAULT_COVER_FRAME,mode:'contain'})}><Scan size={16}/> Encajar</button>
          <button type="button" onClick={()=>onChange({...DEFAULT_COVER_FRAME})}><Maximize size={16}/> Rellenar</button>
          <button type="button" onClick={()=>onChange({...DEFAULT_COVER_FRAME})}><RotateCcw size={16}/> Restablecer</button>
        </div>
        <label>Zoom · {Math.round(frame.scale*100)}%
          <input type="range" min="1" max="3" step=".01" value={frame.scale}
            onChange={e=>onChange({...frame,scale:Number(e.target.value)})}/>
        </label>
        {['x','y'].map(axis=><label key={axis}>{axis==='x'?'Posición horizontal':'Posición vertical'}
          <input type="range" min="0" max="100" value={frame[axis]} onChange={e=>onChange({...frame,[axis]:Number(e.target.value)})}/>
        </label>)}
      </div>
    </div></>}
    <details className="cover-editor-preview" open={tab==='stickers'?true:undefined}><summary>Vista previa de la tarjeta</summary>
      <ProductCard title={card.title||'Tu publicación'} mode={card.mode||'venta'} price={card.price||0}
        location={card.location||''} image={src} coverFrame={frame} coverSticker={sticker}
        estadoProducto={card.condition} isFeatured={card.isFeatured} reserveFavoriteSpace/>
    </details>
  </section>;
}
