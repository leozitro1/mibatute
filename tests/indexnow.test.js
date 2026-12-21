import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {deliverIndexNow,indexNowEnabled,INDEXNOW_KEY,INDEXNOW_ENDPOINT} from '../server/indexNow.js';

const rows=[
 {path:'/producto/silla-11111111-1111-1111-1111-111111111111',revision:'a'},
 {path:'/ciudad/bogota',revision:'b'},
 {path:'/categoria/hogar/muebles',revision:'c'},
 {path:'/gestion/privado',revision:'d'},
 {path:'//third-party.example/path',revision:'e'}
];
function fixture(data=rows) {
 const calls=[];
 return {calls,client:{rpc:async(name,args)=>{
  calls.push({name,args});
  return {data:name==='indexnow_claim'?data:null};
 }}};
}

test('IndexNow is restricted to the indexed production canonical domain',()=>{
 const env={VERCEL_ENV:'production',VITE_PUBLIC_INDEX_ENABLED:'true',VITE_PUBLIC_SITE_URL:'https://mercaremate.com'};
 assert.equal(indexNowEnabled(env),true);
 assert.equal(indexNowEnabled({...env,VERCEL_ENV:'preview'}),false);
 assert.equal(indexNowEnabled({...env,VITE_PUBLIC_INDEX_ENABLED:'false'}),false);
 assert.equal(indexNowEnabled({...env,VITE_PUBLIC_SITE_URL:'https://other.example'}),false);
});

test('root key file matches the submitted key and batches canonical public paths',async()=>{
 assert.equal(await readFile(new URL('../public/'+INDEXNOW_KEY+'.txt',import.meta.url),'utf8'),INDEXNOW_KEY);
 const {client,calls}=fixture();
 const result=await deliverIndexNow({client,fetcher:async(url,options)=>{
  assert.equal(url,INDEXNOW_ENDPOINT);
  const body=JSON.parse(options.body);
  assert.equal(options.method,'POST');
  assert.equal(body.host,'mercaremate.com');
  assert.equal(body.key,INDEXNOW_KEY);
  assert.equal(body.keyLocation,'https://mercaremate.com/'+INDEXNOW_KEY+'.txt');
  assert.deepEqual(body.urlList,rows.slice(0,3).map(row=>'https://mercaremate.com'+row.path));
  return {status:202};
 }});
 assert.deepEqual(result,{ok:true,submitted:3,status:202});
 assert.equal(calls[1].args.p_accepted,true);
});

test('empty batches skip external calls and errors retain the queue',async()=>{
 const empty=fixture([]);
 assert.deepEqual(await deliverIndexNow({client:empty.client,fetcher:()=>assert.fail()}),{ok:true,submitted:0});
 for(const response of [429,403,500,0]){
  const {client,calls}=fixture();
  const result=await deliverIndexNow({client,fetcher:async()=>{
   if(!response)throw Error('network');
   return {status:response};
  }});
  assert.equal(result.ok,false);
  assert.equal(calls[1].args.p_accepted,false);
  assert.equal(calls[1].args.p_status,response);
 }
});
