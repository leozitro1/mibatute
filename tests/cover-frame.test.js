import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_COVER_FRAME,normalizeCoverFrame,coverFrameStyle,moveCoverFrame} from '../src/components/coverFrame.js';
import {imageKitVariant,responsiveArticleImage} from '../src/imagekit/imageUrls.js';

test('encuadre limita datos inválidos y conserva el modo',()=>{
 assert.deepEqual(normalizeCoverFrame({x:-4,y:200,scale:9,mode:'contain'}),{x:0,y:100,scale:3,mode:'contain'});
 assert.deepEqual(normalizeCoverFrame({x:NaN,scale:Infinity,mode:'bad'}),DEFAULT_COVER_FRAME);
 assert.equal(coverFrameStyle({x:20,y:80,scale:2,mode:'contain'}).transformOrigin,'20% 80%');
});
test('desplazamiento en fotos verticales, horizontales y cuadradas',()=>{
 const box={width:200,height:200};
 assert.equal(moveCoverFrame(DEFAULT_COVER_FRAME,0,30,box,{width:400,height:800}).y,35);
 assert.equal(moveCoverFrame(DEFAULT_COVER_FRAME,30,0,box,{width:800,height:400}).x,35);
 assert.deepEqual(moveCoverFrame(DEFAULT_COVER_FRAME,30,30,box,{width:400,height:400}),DEFAULT_COVER_FRAME);
 assert.equal(moveCoverFrame({...DEFAULT_COVER_FRAME,scale:2},30,0,box,{width:400,height:400}).x,35);
});
test('variantes seguras de ImageKit con transformaciones antiguas',()=>{
 const base='https://ik.imagekit.io/demo';
 const source=base+'/tr:w-500,q-auto:eco,f-auto/foto.webp?tr=w-1200%2Cq-80%2Cf-auto';
 assert.equal(imageKitVariant(source,320,base),base+'/tr:w-320,q-auto:eco,f-auto/foto.webp');
 const unsafe=base+'/tr:fo-face,w-500/foto.webp';
 assert.equal(imageKitVariant(unsafe,320,base),unsafe);
 const signed=base+'/foto.webp?ik-s=abc';
 assert.equal(imageKitVariant(signed,320,base),signed);
 assert.match(responsiveArticleImage(source,[224,320,480],'320px',320,base).srcSet,/480w/);
});
