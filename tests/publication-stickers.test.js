import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {STICKERS,STICKER_POSITIONS,STICKER_SIZES,availableStickers,visibleSticker,stickerAsset} from '../src/components/publicationStickers.js';
const settings=()=>({enabled:true,sizes:{small:true,medium:true},items:Object.fromEntries(STICKERS.map((s,i)=>[s.id,{enabled:true,featuredOnly:false,order:i+1}]))});
test('colección oficial y posiciones y tamaños permitidos',()=>{
 const cfg=settings();
 for(const s of STICKERS)for(const position of STICKER_POSITIONS)for(const size of STICKER_SIZES){
  assert.equal(visibleSticker({id:s.id,position,size},cfg,{mode:'venta',condition:9})?.id,s.id);
  assert.equal(stickerAsset(s.id),'/stickers/'+(s.id==='venta-rapida'?'venta_rapida':s.id)+'.svg');
 }
 assert.equal(stickerAsset('../otro'),null);
});
test('restricciones de condición, donación, tamaño, destacado y configuración',()=>{
 const cfg=settings(),v={id:'como-nuevo',position:'bottom-left',size:'small'};
 assert.equal(visibleSticker(v,cfg,{mode:'venta',condition:8}),null);
 assert.equal(visibleSticker(v,cfg,{mode:'donacion',condition:10}),null);
 cfg.items['como-nuevo'].featuredOnly=true;
 assert.equal(visibleSticker(v,cfg,{mode:'venta',condition:10,featured:false}),null);
 assert.ok(visibleSticker(v,cfg,{mode:'venta',condition:10,featured:true}));
 cfg.sizes.small=false;
 assert.equal(visibleSticker(v,cfg,{mode:'venta',condition:10,featured:true}),null);
 cfg.enabled=false;assert.deepEqual(availableStickers(cfg,{mode:'venta'}),[]);
});
test('orden y valores manipulados',()=>{
 const cfg=settings();cfg.items['venta-rapida'].order=0;
 assert.equal(availableStickers(cfg,{mode:'venta'})[0].id,'venta-rapida');
 for(const v of [{id:'x',position:'top-left',size:'small'},{id:'negociable',position:'center',size:'small'},{id:'negociable',position:'top-left',size:'large'}])
  assert.equal(visibleSticker(v,cfg,{mode:'venta'}),null);
});
test('SVG oficiales estáticos y sin contenido ejecutable o referencias externas',()=>{
 const allowed=new Set(['svg','defs','style','path','rect','polygon','g','circle','ellipse','line','polyline','clipPath']);
 for(const sticker of STICKERS){
  const svg=readFileSync('public'+stickerAsset(sticker.id),'utf8');
  assert.match(svg,/viewBox="0 0 595\.28 841\.89"/);
  assert.doesNotMatch(svg,/<(?:script|foreignObject)|\bon\w+\s*=|\b(?:href|src)\s*=|url\s*\(|@import|<!ENTITY|<!DOCTYPE/i);
  for(const [,tag] of svg.matchAll(/<\/?([A-Za-z][\w:-]*)\b/g))assert.ok(allowed.has(tag),tag);
  for(const [,css] of svg.matchAll(/<style>([\s\S]*?)<\/style>/g))
   assert.match(css,/^(?:\.[\w-]+\{fill:#[\da-f]{6};?\})+$/i);
 }
});
