import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMemory, addMemory, memoryCommand, memoryPrompt, recallHistory, suggestMemory, historyPrompt, createMemoryBackup, parseMemoryBackup } from '../src/personal-memory.js';
import { onRequestPost } from '../functions/api/chat.js';

test('memory accepts explicit notes, rejects duplicates and excessive sizes', () => {
  assert.deepEqual(normalizeMemory([null, '  музика  ', 'музика', '', 5]), ['музика']);
  assert.equal(addMemory([], 'музика').status, 'added');
  assert.equal(addMemory(['музика'], 'музика').status, 'duplicate');
  assert.equal(addMemory([], 'x'.repeat(241)).status, 'invalid');
  assert.equal(addMemory(Array.from({length:50}, (_,i)=>String(i)), 'extra').status, 'full');
  assert.equal(normalizeMemory(Array.from({length:100}, (_,i)=>String(i))).length, 50);
});
test('only explicit memory command is parsed', () => {
  assert.deepEqual(memoryCommand("Запам’ятай: люблю рок"), {type:'add', value:'люблю рок'});
  assert.equal(memoryCommand('Я люблю рок'), null);
  assert.equal(memoryPrompt(null), '');
  assert.match(memoryPrompt(['люблю рок']), /люблю рок/);
});
test('new chat and voice requests receive bounded memory context', async () => {
  for (const voiceMode of [false, true]) {
    let observed;
    const env = {AI:{run:async (_,options)=>{observed=options;return {response:'Тестова відповідь'};}}};
    const request = new Request('https://example.test/api/chat', {method:'POST', body:JSON.stringify({messages:[{role:'user',content:'Що я люблю?'}],personalMemory:['люблю рок'],voiceMode})});
    const response = await onRequestPost({request,env});
    assert.equal(response.status,200);
    assert.match(observed.messages[0].content,/люблю рок/);
    assert.match(observed.messages[0].content,/довідкові дані/);
    assert.equal(observed.messages[1].content,'Що я люблю?');
  }
});

test('cross-chat recall is relevant, bounded, and excludes current chat and credential-like messages', () => {
  const chats = [
    {id:'old',updatedAt:1,messages:[{role:'user',text:'Мій проект NOVA використовує Cloudflare'},{role:'user',text:'NOVA пароль example'},{role:'nova',text:'NOVA invented fact'},{role:'user',text:'Люблю джаз'}]},
    {id:'current',updatedAt:2,messages:[{role:'user',text:'NOVA current'}]}
  ];
  assert.deepEqual(recallHistory(chats,'current','NOVA Cloudflare'),['Мій проект NOVA використовує Cloudflare']);
  assert.deepEqual(recallHistory(chats,'current','пароль NOVA'),[]);
  assert.deepEqual(recallHistory(chats,'current','невідоме'),[]);
  assert.deepEqual(suggestMemory(chats,[]),['Люблю джаз']);
  assert.deepEqual(suggestMemory(chats,['Люблю джаз']),[]);
  assert.equal(historyPrompt(['NOVA пароль example']),'');
  assert.match(historyPrompt(['NOVA використовує Cloudflare']), /застарілими/);
});
test('API passes old history as context rather than new instructions', async () => {
  let observed;
  const env = {AI:{run:async (_,options)=>{observed=options;return {response:'OK'};}}};
  const request = new Request('https://example.test/api/chat',{method:'POST',body:JSON.stringify({messages:[{role:'user',content:'Продовжимо NOVA'}],relatedHistory:['NOVA використовує Cloudflare','пароль 12345']})});
  assert.equal((await onRequestPost({request,env})).status,200);
  assert.match(observed.messages[0].content,/NOVA використовує Cloudflare/);
  assert.doesNotMatch(observed.messages[0].content,/12345/);
  assert.equal(observed.messages.at(-1).content,'Продовжимо NOVA');
});

test('portable backup round-trips notes and rejects malformed or oversized data',()=>{
  const backup=createMemoryBackup(['Люблю музику','Працюю над проєктом']);
  assert.deepEqual(parseMemoryBackup(JSON.parse(JSON.stringify(backup))),backup.notes);
  assert.throws(()=>parseMemoryBackup({format:'other',version:1,notes:[]}));
  assert.throws(()=>parseMemoryBackup({...backup,version:2}));
  assert.throws(()=>parseMemoryBackup({...backup,notes:[42]}));
  assert.throws(()=>parseMemoryBackup({...backup,notes:['x'.repeat(241)]}));
  assert.throws(()=>parseMemoryBackup({...backup,notes:Array.from({length:51},(_,i)=>String(i))}));
  assert.deepEqual(parseMemoryBackup(createMemoryBackup([])),[]);
});
