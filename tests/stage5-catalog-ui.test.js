import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { catalogPriceError, readRecentSearches, rememberSearch, writeRecentSearches } from '../src/components/catalogSearch.js';
import { mobileFilterChips, resetMobileFilters } from '../src/components/mobileCatalogFilters.js';

test('recent queries can be recalled, deduplicated, removed or cleared on the device',()=>{
 const cache=new Map();
 const storage={getItem:key=>cache.get(key),setItem:(key,value)=>cache.set(key,value)};
 rememberSearch('  Xbox   Series S  ',storage);
 rememberSearch('Taladro',storage);
 rememberSearch('xbox series s',storage);
 assert.deepEqual(readRecentSearches(storage),['xbox series s','Taladro']);
 writeRecentSearches(readRecentSearches(storage).filter(term=>term!=='Taladro'),storage);
 assert.deepEqual(readRecentSearches(storage),['xbox series s']);
 writeRecentSearches([],storage);
 assert.deepEqual(readRecentSearches(storage),[]);
 for(let i=0;i<10;i++)rememberSearch(`búsqueda ${i}`,storage);
 assert.equal(readRecentSearches(storage).length,8);
});

test('unit price filters reject invalid or reversed ranges and reset on mobile',()=>{
 assert.equal(catalogPriceError({minPrice:'50000',maxPrice:'500000000'}),'');
 assert.match(catalogPriceError({minPrice:'-50000'}),/pesos/);
 assert.match(catalogPriceError({minPrice:'9007199254740993',maxPrice:'9007199254740992'}),/mínimo/);
 const filters={city:'Bogotá',locality:'Todas',category:'Todo',kind:'todo',minCondition:0,sort:'price-asc',minPrice:'50000',maxPrice:''};
 assert.deepEqual(mobileFilterChips(filters).map(chip=>chip.label),['Menor precio','Precio aplicado']);
 assert.equal(resetMobileFilters(filters).minPrice,'');
});

test('desktop and mobile render unit price controls and preserve the condition scale',async()=>{
 const server=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'silent'});
 try {
  const {CatalogPriceEditor}=await server.ssrLoadModule('/src/components/CatalogPriceFields.jsx');
  const {default:MobileCatalogTools}=await server.ssrLoadModule('/src/components/MobileCatalogTools.jsx');
  const value={city:'Bogotá',locality:'Todas',category:'Todo',subcategory:'',kind:'todo',
   minCondition:7,sort:'price-desc',minPrice:'50000',maxPrice:'100000',onlyVerified:false};
  const desktop=renderToStaticMarkup(createElement(CatalogPriceEditor,{value,onApply(){}}));
  assert.match(desktop,/Aplicar precio/);
  assert.match(desktop,/Mínimo.*Máximo/);
  const mobile=renderToStaticMarkup(createElement(MobileCatalogTools,{
   value,search:'Xbox',onSearch(){},onChange(){},categories:[],cities:[{city:'Bogotá',localities:[]}],
  }));
  assert.match(mobile,/Menor precio.*Mayor precio/);
  assert.match(mobile,/min="0" max="10" step="1"/);
  assert.match(mobile,/value="Xbox"/);
 } finally { await server.close(); }
});
