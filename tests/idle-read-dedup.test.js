import test from 'node:test';
import assert from 'node:assert/strict';
import {createFavoriteRefresh} from '../src/components/favoriteRefresh.js';
import {createSellerReputationReader} from '../src/components/sellerReputation.js';

test('favorites coalesce focus reads and refresh a stale response after a mutation',async()=>{
 const responses=[], published=[];
 let time=0;
 const refresh=createFavoriteRefresh(()=>new Promise(resolve=>responses.push(resolve)),value=>published.push(value),()=>time);
 const session=refresh('seller');
 const focus=refresh('seller');
 const mutation=refresh('seller',{force:true});
 assert.equal(responses.length,1);
 responses[0]({data:['before']});
 await Promise.resolve();
 assert.equal(responses.length,2);
 assert.equal(published.length,0);
 responses[1]({data:['after']});
 await Promise.all([session,focus,mutation]);
 await refresh('seller');
 assert.equal(responses.length,2);
 assert.deepEqual(published,[{uid:'seller',items:['after']}]);
 time=30001;
 const stale=refresh('seller');
 await refresh(null);
 responses[2]({data:['logged-out']});
 await stale;
 assert.equal(published.length,1);
});

test('seller reputation shares an in-flight summary and expires or invalidates the cache',async()=>{
 let time=0,queries=0;
 const reader=createSellerReputationReader(async()=>({data:{promedio:'4.5',total:++queries}}),()=>time);
 const [first,second]=await Promise.all([reader.read('seller'),reader.read('seller')]);
 assert.deepEqual(first,second);
 assert.equal(queries,1);
 time=61000;
 assert.equal((await reader.read('seller')).total,2);
 reader.invalidate('seller');
 assert.equal((await reader.read('seller')).total,3);
});
