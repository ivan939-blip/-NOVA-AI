import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestPost,VISION_MODEL,VISION_FALLBACK,VISION_EXTRA} from '../functions/api/vision.js';
const image='data:image/jpeg;base64,/9j/AA==';
const req=(body)=>new Request('https://nova.test/api/vision',{method:'POST',body:JSON.stringify(body)});
test('vision sends only question and image to multimodal model, not personal memory',async()=>{
 const result=await onRequestPost({request:req({image,question:'Що на фото?',personalMemory:['private']}),env:{AI:{run:async(model,opts)=>{
  assert.equal(model,VISION_MODEL);
  assert.deepEqual(opts.messages[1].content,[{type:'text',text:'Що на фото?'},{type:'image_url',image_url:{url:image}}]);
  assert.doesNotMatch(JSON.stringify(opts),/private/);
  return {choices:[{message:{content:'На фото предмет.'}}]};
 }}}});
 assert.deepEqual(await result.json(),{answer:'На фото предмет.'});
});
test('vision retries unavailable model with supported fallback format',async()=>{
 const calls=[];
 const result=await onRequestPost({request:req({image,question:'Опиши'}),env:{AI:{run:async(model,opts)=>{
  calls.push(model);if(model===VISION_MODEL)return {response:''};
  assert.equal(opts.image,image);return {response:'Опис'};
 }}}});
 assert.deepEqual(calls,[VISION_MODEL,VISION_FALLBACK]);
 assert.deepEqual(await result.json(),{answer:'Опис'});
});
test('rejects external image URLs, missing questions, unsupported formats and oversized payloads',async()=>{
 for(const bad of [{image:'https://example.com/photo.jpg',question:'Опиши'},{image,question:''},{image:'data:image/svg+xml;base64,AAA=',question:'Опиши'}]){
  const result=await onRequestPost({request:req(bad),env:{AI:{run:()=>assert.fail('must not call')}}});
  assert.equal(result.status,400);
 }
 const result=await onRequestPost({request:req({image:'x'.repeat(1500001),question:'Опиши'}),env:{}});
 assert.equal(result.status,413);
});
test('does not bypass provider rate limit or fabricate photo descriptions',async()=>{
 let calls=0;
 const result=await onRequestPost({request:req({image,question:'Опиши'}),env:{AI:{run:async()=>{calls++;throw Object.assign(Error('rate limited'),{status:429});}}}});
 assert.equal(result.status,429);assert.equal(calls,1);
});

test('third vision provider handles documented query payload and answer field',async()=>{
 const calls=[];
 const response=await onRequestPost({request:req({image,question:'Опиши'}),env:{AI:{run:async(model,opts)=>{
  calls.push(model);
  if(model!==VISION_EXTRA)throw Object.assign(Error('Unavailable'),{status:403});
  assert.equal(opts.task,'query');assert.equal(opts.image,image);assert.equal(opts.reasoning,false);
  assert.match(opts.question,/Опиши/);
  return {answer:'Опис зображення.'};
 }}}});
 assert.deepEqual(calls,[VISION_MODEL,VISION_FALLBACK,VISION_EXTRA]);
 assert.deepEqual(await response.json(),{answer:'Опис зображення.'});
});
test('unavailable vision returns per-model diagnostics, never text-only guesses',async()=>{
 const response=await onRequestPost({request:req({image,question:'Опиши'}),env:{AI:{run:async()=>({answer:''})}}});
 assert.equal(response.status,502);
 const data=await response.json();assert.equal(data.code,'VISION_UNAVAILABLE');
 assert.equal(data.failures.length,3);assert.ok(data.failures.every(f=>f.reason==='EMPTY_RESPONSE'));
});
