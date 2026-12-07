import test from 'node:test';
import assert from 'node:assert/strict';
import {imageRatio,generatePuter,puterError,PUTER_MODEL,wantsHighResolution} from '../src/puter-image.js';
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

test('reference and high-resolution options are explicit, default prompt remains unchanged',async()=>{
 const reference='data:image/jpeg;base64,AA==';let call;
 const sdk={auth:{getMonthlyUsage:async()=>({allowanceInfo:{remaining:5000000}})},ai:{txt2img:async(p,o)=>{call={p,o};return {src:'data:image/png;base64,AA=='};}}};
 await generatePuter(sdk,'Заміни фон на троянди',{reference,referenceRatio:'1:1',preserveFace:true});
 assert.deepEqual(call.o.input_images,[reference]);assert.equal(call.o.quality,'medium');assert.deepEqual(call.o.ratio,{w:1,h:1});assert.match(call.p,/Preserve key facial features/);
 await generatePuter(sdk,'16:9 режим високої якості',{highResolution:true});
 assert.deepEqual(call.o.ratio,{w:2048,h:1152});assert.equal(call.o.quality,'high');assert.equal(call.o.input_images,undefined);
 assert.equal(wantsHighResolution('детальна готична обкладинка'),false);
 assert.equal(wantsHighResolution('обкладинка 2K'),true);
 assert.equal(wantsHighResolution('режим високої якості'),true);
});
test('invalid reference and zero allowance cannot invoke generation',async()=>{
 let calls=0;const sdk={auth:{getMonthlyUsage:async()=>({allowanceInfo:{remaining:0}})},ai:{txt2img:async()=>{calls++;}}};
 await assert.rejects(generatePuter(sdk,'edit',{reference:'https://example.org/private.jpg'}));
 await assert.rejects(generatePuter(sdk,'edit',{reference:'data:image/jpeg;base64,AA=='}),e=>puterError(e).fallback);
 assert.equal(calls,0);
});

test('manual aspect ratio overrides automatic prompt and reference inference',async()=>{
 const sdk={auth:{getMonthlyUsage:async()=>({allowanceInfo:{remaining:100}})},ai:{txt2img:async(p,o)=>{assert.deepEqual(o.ratio,{w:16,h:9});return {src:'data:image/png;base64,AA=='};}}};
 const result=await generatePuter(sdk,'квадратна обкладинка',{aspectRatio:'16:9',referenceRatio:'1:1'});assert.equal(result.ratio,'16:9');
});

test('selected style is added without replacing original prompt',async()=>{
 const sdk={auth:{getMonthlyUsage:async()=>({allowanceInfo:{remaining:100}})},ai:{txt2img:async(p)=>{assert.match(p,/^red car/);assert.match(p,/Anime illustration/);return {src:'data:image/png;base64,AA=='};}}};
 await generatePuter(sdk,'red car',{artStyle:'anime'});
});

test('Puter low balance wording permits manual fallback',()=>{assert.equal(puterError({message:'Low Balance: Your account does not have enough funding'}).fallback,true);});
