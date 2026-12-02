import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryFields, taxonomyError } from '../src/data/productTaxonomy.js';

const tree = [{ key:'Telefonía', condition:'optional', attributes:[
  { id:'marca', name:'Marca', type:'text', required:true, position:10 },
  { id:'ram', name:'RAM', type:'number', position:20 },
], children:[{ key:'Celulares', attributes:[
  { id:'ram', name:'RAM física', type:'number', required:true, position:5 },
  { id:'sim', name:'SIM', type:'multiple', options:['SIM','eSIM'] },
  { id:'libre', name:'Libre', type:'boolean' },
]}] }];
const draft = { category:'Telefonía', subcategory:'Celulares', conditionScore:null, catalogAttributes:{ marca:'Ejemplo', ram:8, sim:['SIM','eSIM'], libre:false } };

test('subcategory overrides keep stable attribute identifiers and respect order', () => {
  assert.deepEqual(categoryFields(tree,'Telefonía','Celulares').slice(0,2).map(field=>field.id), ['sim','libre']);
  assert.equal(categoryFields(tree,'Telefonía','Celulares').find(field=>field.id==='ram').name,'RAM física');
});

test('required values, enumerations, booleans and optional condition are validated', () => {
  assert.equal(taxonomyError(tree,draft),'');
  assert.match(taxonomyError(tree,{...draft,catalogAttributes:{...draft.catalogAttributes,ram:null}}),/Completa.*RAM/);
  assert.match(taxonomyError(tree,{...draft,catalogAttributes:{...draft.catalogAttributes,sim:['inexistente']}}),/SIM/);
  assert.match(taxonomyError(tree,{...draft,catalogAttributes:{...draft.catalogAttributes,libre:'false'}}),/Libre/);
  assert.match(taxonomyError(tree,{...draft,conditionScore:11}),/1 y 10/);
  assert.match(taxonomyError(tree.map(row=>({...row,condition:'required'})),draft),/1 y 10/);
  assert.equal(taxonomyError(tree.map(row=>({...row,condition:'none'})),draft),'');
});

test('subcategory overrides can hide inherited attributes', () => {
  const parent = { ...tree[0], children: [{ key:'Fundas', attributes:[{ id:'ram', active:false }] }] };
  assert.deepEqual(categoryFields([parent],'Telefonía','Fundas').map(field=>field.id), ['marca']);
});

test('selectors accept known options, historic storage and moderated custom values', () => {
  const category = { key:'Teléfonos', condition:'optional', attributes:[
    { id:'marca', name:'Marca', type:'select', options:['Samsung','Otra'] },
    { id:'almacenamiento', name:'Almacenamiento', type:'select', options:['128','256','Otra'] },
    { id:'formato', name:'Formato', type:'select', options:['Físico'] },
  ] };
  const validate = catalogAttributes => taxonomyError([category],
    { category:'Teléfonos', catalogAttributes }, value => value.includes('@') ? 'Inválido' : '');
  assert.equal(validate({ marca:'Otra', almacenamiento:128, formato:'Físico' }), '');
  assert.equal(validate({ marca:'Google', almacenamiento:'750' }), '');
  assert.match(validate({ marca:'tienda@ejemplo.com' }), /Marca/);
  assert.match(validate({ formato:'Digital' }), /Formato/);
  assert.match(validate({ almacenamiento:-1 }), /Almacenamiento/);
});
