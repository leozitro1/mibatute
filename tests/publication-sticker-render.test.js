import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
import {STICKERS,STICKER_POSITIONS,STICKER_SIZES} from '../src/components/publicationStickers.js';

test('tarjeta y vista previa usan una capa independiente sin transformar la foto',async()=>{
 const server=await createServer({configFile:false,server:{middlewareMode:true,ws:false},appType:'custom'});
 try{
  const {default:Card}=await server.ssrLoadModule('/src/components/ProductCard.jsx');
  const {default:Editor}=await server.ssrLoadModule('/src/components/CoverFrameEditor.jsx');
  const {StickerSettingsContext}=await server.ssrLoadModule('/src/components/stickerSettingsContext.js');
  const settings={enabled:true,sizes:{small:true,medium:true},items:Object.fromEntries(
   STICKERS.map((s,i)=>[s.id,{enabled:true,featuredOnly:false,order:i+1}]))};
  for(const [width,height,background] of [[600,900,'light'],[900,600,'dark'],[600,600,'light']]){
   const image=`/fixture-${background}-${width}x${height}.webp`;
   for(const position of STICKER_POSITIONS)for(const size of STICKER_SIZES){
    const html=renderToStaticMarkup(createElement(StickerSettingsContext.Provider,{value:settings},
     createElement(Card,{image,mode:'venta',estadoProducto:10,isFeatured:true,reserveFavoriteSpace:true,
      coverFrame:{x:20,y:80,scale:2,mode:'cover'},coverSticker:{id:'como-nuevo',position,size}})));
    assert.ok(html.includes(image));
    assert.ok(html.includes(`cover-sticker--${position} cover-sticker--${size}`));
    assert.ok(html.includes('/stickers/como-nuevo.svg'));
    assert.ok(html.includes('data-featured="true"'));
   }
  }
  const donation=renderToStaticMarkup(createElement(StickerSettingsContext.Provider,{value:settings},
   createElement(Card,{image:'/fixture.webp',mode:'donacion',coverSticker:{id:'negociable',position:'top-left',size:'small'}})));
  assert.ok(!donation.includes('/stickers/'));
  const preview=renderToStaticMarkup(createElement(StickerSettingsContext.Provider,{value:settings},
   createElement(Editor,{src:'/fixture.webp',onChange:()=>{},onStickerChange:()=>{},
    sticker:{id:'negociable',position:'bottom-right',size:'medium'},card:{mode:'venta'}})));
  assert.ok(preview.includes('Encuadre')&&preview.includes('Stickers')&&preview.includes('/stickers/negociable.svg'));
 }finally{await server.close();}
});
