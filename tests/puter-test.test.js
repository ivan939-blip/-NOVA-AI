import test from 'node:test';
import assert from 'node:assert/strict';
import {optionsFor,requestImage,remainingAllowance} from '../public/puter-test-core.mjs';
test('Puter test mode uses no credits and correct native square options',async()=>{
 let calls=0; const sdk={ai:{txt2img:async(p,o)=>{calls++;assert.equal(p,'Dark Angel Dark');assert.equal(o.test_mode,true);assert.deepEqual(o.ratio,{w:1,h:1});return {src:'data:image/png;base64,AA=='};}}};
 await requestImage(sdk,' Dark Angel Dark ','gpt-image-2.6-sunburst',true);assert.equal(calls,1);
});
test('real requests fail closed if usage is unavailable or exhausted',async()=>{
 for(const data of [{},{allowanceInfo:{remaining:0}},{allowanceInfo:{remaining:-1}}]){
  let calls=0;const sdk={auth:{getMonthlyUsage:async()=>data},ai:{txt2img:async()=>{calls++;}}};
  await assert.rejects(requestImage(sdk,'cover','gpt-image-2.6-sunburst',false));assert.equal(calls,0);
 }
});
test('real generation uses chosen model and checks account allowance once',async()=>{
 let calls=0;const sdk={auth:{getMonthlyUsage:async()=>({allowanceInfo:{remaining:100}})},ai:{txt2img:async(p,o)=>{calls++;assert.equal(o.test_mode,false);assert.equal(o.quality,'1K');return {src:'x'};}}};
 await requestImage(sdk,'cover','gemini-3-pro-image',false);assert.equal(calls,1);
 assert.equal(remainingAllowance({allowanceInfo:{remaining:100}}),100);
 assert.throws(()=>optionsFor('unknown',true));
});
