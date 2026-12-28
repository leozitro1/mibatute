import test from 'node:test';
import assert from 'node:assert/strict';
import {offerAmount} from '../src/components/offerAmount.js';
import {renderActivityEmail} from '../src/email/templates.js';

test('Ofertas en COP, redondeo y cantidades inválidas',()=>{
 for(const rate of [5,10,15,20])assert.equal(offerAmount(10000,rate),10000-rate*100);
 assert.equal(offerAmount(15,10),14);
 for(const amount of [1,0,-3,12.55,Infinity])assert.equal(offerAmount(amount,20),null);
 assert.equal(offerAmount(2000,50),null);
});
test('Correo de oferta con invitación solo para productos sin destacar',()=>{
 for(const featured of [true,false]){
 const email=renderActivityEmail({kind:'published',title:'¡Tu producto ahora está en oferta!',offer:{featured,id:'abc',name:'Ana',product:'Mesa',original:10000,rate:10,amount:9000,image:'https://ik.imagekit.io/demo/mibatute/articulos/a/b.jpg'}});
 assert.equal(email.subject,'¡Tu producto ahora está en oferta!');
 assert.equal(email.text.includes('por un crédito'),!featured);
 for(const part of ['Ana','Mesa','10 %','articulo=abc','b.jpg'])assert.ok(email.html.includes(part),part);
 }
});
