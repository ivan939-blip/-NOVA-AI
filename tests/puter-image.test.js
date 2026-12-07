import test from 'node:test';
import assert from 'node:assert/strict';
import {imageRatio,generatePuter,puterError,PUTER_MODEL} from '../src/puter-image.js';
test('Puter uses original prompt and same model as successful test',async()=>{
 let calls=0;const sdk={auth:{getMonthlyUsage:async()=>({allowanceInfo:{remaining:5000000}})},ai:{txt2img:async(p,o)=>{calls++;assert.equal(p,'Обкладинка 3 на 3 Dark Angel Dark');assert.deepEqual(o,{model:PUTER_MODEL,quality:'medium',ratio:{w:1,h:1},test_mode:false});return {src:'data:image/png;base64,AA=='};}}};
 const r=await generatePuter(sdk,'Обкладинка 3 на 3 Dark Angel Dark');assert.equal(r.ratio,'1:1');assert.equal(calls,1);
});
test('formats inferred from normal Ukrainian requests',()=>{
 for(const [p,ratio] of [['3 на 3 жінка','1:1'],['16:9 постер','16:9'],['9 на 16 обкладинка','9:16'],['музична обкладинка','1:1'],['жінка','9:16']])assert.equal(imageRatio(p),ratio);
});
test('quota blocks generation; no silent retry',async()=>{
 for(const remaining of [undefined,0,-1]){
 let calls=0;const sdk={auth:{getMonthlyUsage:async()=>({allowanceInfo:{remaining}})},ai:{txt2img:async()=>{calls++;}}};
 await assert.rejects(generatePuter(sdk,'cover'),e=>puterError(e).fallback);assert.equal(calls,0);
 }
});
test('moderation rejection is not a fallback trigger',()=>{
 assert.equal(puterError({code:'bad_request',errorCode:'moderation_flagged'}).fallback,false);
 assert.equal(puterError({code:'insufficient_funds'}).fallback,true);
 assert.equal(puterError({message:'network failed'}).fallback,false);
});
