import test from 'node:test';
import assert from 'node:assert/strict';
import { FAQ_SUGGESTIONS, articleFaqIssue, cleanArticleFaq } from '../src/components/articleFaq.js';
import { PUBLICATION_STEPS, publicationStepError } from '../src/components/publicationSteps.js';
const data=()=>({selectedMode:'venta',formData:{title:'Licuadora para repuestos',price:12_345_678_901,category:'Hogar',subcategory:'Electrodomésticos',conditionScore:3,description:'El motor no enciende. El vaso está completo.',city:'Bogotá',locality:'Suba',locationReference:'Cerca al parque'},files:[{}],categories:[{key:'Hogar',subs:['Electrodomésticos']}]});

test('publication steps require an explicit choice and cropped photos; failed steps do not mutate the draft',()=>{
 assert.equal(PUBLICATION_STEPS[0].title,'¿Qué quieres publicar?');
 const draft=data(),before=structuredClone(draft);
 assert.ok(publicationStepError(0,{...draft,selectedMode:null}));assert.equal(publicationStepError(0,draft),'');
 assert.ok(publicationStepError(1,{...draft,files:[]}));assert.ok(publicationStepError(1,{...draft,files:Array(5).fill({})}));assert.equal(publicationStepError(1,draft),'');
 assert.deepEqual(draft,before);
});
test('sale details accept prices above the old cap while donations have no sale price requirement',()=>{
 const draft=data();assert.equal(publicationStepError(2,draft),'');
 for(const price of [0,-1,'not a number',Infinity])assert.match(publicationStepError(2,{...draft,formData:{...draft.formData,price}}),/precio/);
 assert.equal(publicationStepError(2,{...draft,selectedMode:'donacion',formData:{...draft.formData,price:''}}),'');
 for(const field of ['title','description','subcategory'])assert.ok(publicationStepError(2,{...draft,formData:{...draft.formData,[field]:''}}));
 assert.match(publicationStepError(2,{...draft,formData:{...draft.formData,description:'Escríbeme a prueba@example.com'}}),/correo/);
 assert.match(publicationStepError(2,{...draft,formData:{...draft.formData,conditionScore:11}}),/estado/);
});
test('location must belong to its city and later validation cannot skip an earlier missing photo or type',()=>{
 const draft=data();assert.equal(publicationStepError(3,draft),'');
 assert.match(publicationStepError(3,{...draft,formData:{...draft.formData,city:''}}),/ciudad/);
 assert.match(publicationStepError(3,{...draft,formData:{...draft.formData,locality:'Unknown'}}),/localidad/);
 const missing={...draft,selectedMode:null,files:[]};
 assert.equal([0,1,2,3].find(step=>publicationStepError(step,missing)),0);
 assert.equal([0,1,2,3].find(step=>publicationStepError(step,{...missing,selectedMode:'donacion'})),1);
});

test('the optional FAQ step keeps the same draft for review and accepts five complete questions',()=>{
 const draft=data();
 assert.deepEqual(PUBLICATION_STEPS.map(step=>step.label),['Tipo','Fotos','Artículo','Ubicación','Preguntas y respuestas frecuentes','Revisión']);
 assert.equal(publicationStepError(4,draft),'');
 const faq=FAQ_SUGGESTIONS.slice(0,4).map(question=>({question,answer:'  Sí.  '}));
 faq.push({question:'  ¿Se puede desarmar?  ',answer:'Sí, por partes.'});
 draft.formData.faq=faq;
 for(const step of [4,5,3,4,5]) assert.equal(publicationStepError(step,draft),'');
 assert.equal(draft.formData.faq,faq);
 assert.deepEqual(cleanArticleFaq(faq).at(-1),{question:'¿Se puede desarmar?',answer:'Sí, por partes.'});
 assert.match(articleFaqIssue([...faq,faq[0]]),/cinco/);
});

test('FAQ validation covers duplicates, limits, contact details and exact addresses',()=>{
 const pair=(question,answer='Punto de encuentro cerca al parque.')=>({question,answer});
 assert.match(articleFaqIssue([pair(' ¿Tiene garantía? '),pair('TIENE   GARANTIA')]),/ya está/);
 assert.match(articleFaqIssue([pair('¿Tiene garantía?',' ')]),/completa/);
 assert.match(articleFaqIssue([pair('x'.repeat(161))]),/160/);
 assert.match(articleFaqIssue([pair('¿Tiene garantía?','x'.repeat(601))]),/600/);
 for(const text of ['WhatsApp: 300 123 4567','escribe a prueba@example.com','https://example.com','Calle 45 # 12-27','apartamento 402','4.6490, -74.0610']){
  assert.ok(articleFaqIssue([pair('¿Dónde se puede recoger?',text)]),text);
 }
 assert.equal(articleFaqIssue([pair('¿Dónde se puede recoger?','Cerca al parque por la calle 45.')]),'');
 assert.ok(articleFaqIssue([pair('¿Tiene garantía?','Frase eliminada')],['frase eliminada']));
});
