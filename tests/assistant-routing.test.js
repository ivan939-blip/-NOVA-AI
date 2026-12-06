import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseModels, quickGreeting, REASONING_MODEL, GENERAL_MODEL, FAST_MODEL } from '../src/assistant-routing.js';
import { onRequestPost } from '../functions/api/chat.js';
test('routes only clear technical tasks to reasoning with existing model fallback',()=>{
  assert.deepEqual(chooseModels({text:'Проаналізуй цей алгоритм'}),[REASONING_MODEL,GENERAL_MODEL]);
  assert.deepEqual(chooseModels({text:'Напиши код',allowReasoning:false}),[GENERAL_MODEL,FAST_MODEL]);
  assert.deepEqual(chooseModels({voiceMode:true,text:'Напиши код'}),[FAST_MODEL,GENERAL_MODEL]);
  assert.deepEqual(chooseModels({songPackage:true,text:'Створи пісню про Python'}),[GENERAL_MODEL,FAST_MODEL]);
  assert.deepEqual(chooseModels({text:'Привіт'}),[GENERAL_MODEL,FAST_MODEL]);
});
test('only exact greetings are handled directly',()=>{
  assert.match(quickGreeting([{role:'user',content:'Привіт!'}]),/^Привіт/);
  assert.equal(quickGreeting([{role:'user',content:'Привіт! Напиши пісню'}]),null);
  assert.equal(quickGreeting([{role:'user',content:'Привіт, як справи?'}]),null);
});
test('exact greeting does not consume AI inference',async()=>{
  const request=new Request('https://nova.test/api/chat',{method:'POST',body:JSON.stringify({stream:false,messages:[{role:'user',content:'Привіт'}]})});
  const res=await onRequestPost({request,env:{AI:{run:async()=>{throw Error('Must not call inference');}}}});
  assert.equal(res.status,200);assert.match((await res.json()).answer,/^Привіт/);
});
test('real API routing attempts GPT-OSS then falls back when it is unavailable',async()=>{
  const calls=[];
  const request=new Request('https://nova.test/api/chat',{method:'POST',body:JSON.stringify({stream:false,messages:[{role:'user',content:'Проаналізуй алгоритм'}]})});
  const res=await onRequestPost({request,env:{AI:{run:async(model,opts)=>{calls.push(model);if(model===REASONING_MODEL)throw Error('Unavailable');assert.equal(opts.temperature,.45);return {response:'Аналіз алгоритму'};}}}});
  assert.deepEqual(calls,[REASONING_MODEL,GENERAL_MODEL]);assert.deepEqual(await res.json(),{answer:'Аналіз алгоритму'});
});
