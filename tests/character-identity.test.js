import test from 'node:test';
import assert from 'node:assert/strict';
import { characterIdentity, characterDescription, messageIdentity, BUILTIN_CHARACTERS } from '../src/character-identity.js';
import { onRequestPost } from '../functions/api/chat.js';

test('built-in characters have distinct identities, voices and descriptions',()=>{
 assert.equal(new Set(BUILTIN_CHARACTERS.map(c=>characterIdentity(c).icon)).size,3);
 assert.equal(new Set(BUILTIN_CHARACTERS.map(c=>characterIdentity(c).pitch)).size,3);
 assert.match(characterDescription({name:'LUNA'}).description,/музики/);
 assert.equal(messageIdentity({speaker:'VEX'}).name,'VEX');
 assert.equal(messageIdentity({role:'nova'}).name,'NOVA');
});
test('character identity and known user name are available without inference',async()=>{
 for(const [question,pattern] of [['Як тебе звати?',/Мене звати LUNA/],['Як мене звати?',/Тебе звати Іван/]]){
  const request=new Request('https://nova.test/api/chat',{method:'POST',body:JSON.stringify({stream:false,messages:[{role:'user',content:question}],persona:{name:'LUNA',description:'Муза'},personalMemory:['Мене звати Іван']})});
  const res=await onRequestPost({request,env:{AI:{run:async()=>{throw Error('Unexpected inference');}}}});
  assert.equal(res.status,200);assert.match((await res.json()).answer,pattern);
 }
});
test('character receives common personal memory and individual personality',async()=>{
 const request=new Request('https://nova.test/api/chat',{method:'POST',body:JSON.stringify({stream:false,messages:[{role:'user',content:'Розкажи щось цікаве'}],persona:{name:'VEX'},personalMemory:['Я люблю рок']})});
 const res=await onRequestPost({request,env:{AI:{run:async(_,opts)=>{assert.match(opts.messages[0].content,/чоловічому роді/);assert.match(opts.messages[0].content,/Я люблю рок/);return {response:'Готово'};}}}});
 assert.equal(res.status,200);
});
