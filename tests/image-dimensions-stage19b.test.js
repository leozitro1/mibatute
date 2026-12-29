import test from 'node:test';
import assert from 'node:assert/strict';
import {storedImageDimensions} from '../src/imagekit/imageDimensions.js';
test('conserva proporción, orientación decodificada y evita ampliar',()=>{
 for(const [w,h,ew,eh] of [[2400,1600,1200,800],[1600,2400,800,1200],[2400,2400,1200,1200],
   [4000,1000,1200,300],[600,400,600,400],[4032,3024,1200,900],[3024,4032,900,1200]]){
  assert.deepEqual(storedImageDimensions(w,h),{width:ew,height:eh});
 }
 assert.throws(()=>storedImageDimensions(0,100));
});
