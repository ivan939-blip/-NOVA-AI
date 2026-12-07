import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMemory, addMemory, memoryCommand, memoryPrompt, recallHistory, suggestMemory, historyPrompt, memoryQuery, nameSuggestion, knownName, saveConfirmedName, automaticMemory, recoverNameCandidate, MEMORY_LIMIT, memoryCategory, searchMemory, relevantMemory, exportMemory, importMemory } from '../src/personal-memory.js';
import { onRequestPost } from '../functions/api/chat.js';

test('memory accepts explicit notes, rejects duplicates and excessive sizes', () => {
  assert.deepEqual(normalizeMemory([null, '  музика  ', 'музика', '', 5]), ['музика']);
  assert.equal(addMemory([], 'музика').status, 'added');
  assert.equal(addMemory(['музика'], 'музика').status, 'duplicate');
  assert.equal(addMemory([], 'x'.repeat(241)).status, 'invalid');
  assert.equal(addMemory(Array.from({length:MEMORY_LIMIT}, (_,i)=>String(i)), 'extra').status, 'full');
  assert.equal(normalizeMemory(Array.from({length:300}, (_,i)=>String(i))).length, MEMORY_LIMIT);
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
  assert.deepEqual(suggestMemory(chats,[]),['Люблю джаз','Мій проект NOVA використовує Cloudflare']);
  assert.deepEqual(suggestMemory(chats,['Люблю джаз']),['Мій проект NOVA використовує Cloudflare']);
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

test('natural explicit memory commands and credential exclusion',()=>{
  assert.deepEqual(memoryCommand('Запам’ятай, люблю рок'),{type:'add',value:'люблю рок'});
  assert.deepEqual(memoryCommand('Запам’ятай що люблю рок'),{type:'add',value:'люблю рок'});
  assert.equal(addMemory([],'мій пароль 123').status,'private');
  assert.equal(memoryPrompt(['мій пароль 123']),'');
  assert.equal(memoryQuery('Привіт',[{role:'user',text:'Створи пісню'}]),'Привіт');
  assert.match(memoryQuery('Продовжуй',[{role:'user',text:'Проєкт NOVA'}]),/Проєкт NOVA/);
});

test('name proposal recognizes an introduction, not arbitrary messages, and saves only after confirmation',()=>{
  const chat=[{role:'nova',text:'Скажи, як тебе звати?'},{role:'user',text:'Іван'}];
  assert.equal(nameSuggestion(chat),'Іван');
  assert.equal(nameSuggestion([{role:'user',text:'Мене звати Іван'}]),'Іван');
  assert.equal(nameSuggestion([{role:'user',text:'Іван'}]),null);
  assert.equal(nameSuggestion([{role:'nova',text:'Як тебе звати?'},{role:'user',text:'Добре'}]),null);
  assert.equal(knownName([]),null);
  const saved=saveConfirmedName(['Люблю рок','Мене звати Петро'],'Іван');
  assert.equal(saved.status,'added');
  assert.deepEqual(saved.items,['Люблю рок','Мене звати Іван']);
  assert.equal(knownName(saved.items),'Іван');
  assert.equal(saveConfirmedName(saved.items,'Іван').status,'duplicate');
});
test('assistant knows its own name and recalls a confirmed user name even in a new chat',async()=>{
  for(const [question,notes,pattern] of [['Як тебе звати?',[],/Мене звати NOVA/],['Як мене звати?',['Мене звати Іван'],/Тебе звати Іван/]]){
    const request=new Request('https://nova.test/api/chat',{method:'POST',body:JSON.stringify({stream:false,messages:[{role:'user',content:question}],personalMemory:notes})});
    const res=await onRequestPost({request,env:{AI:{run:async()=>{throw Error('Must not use inference for known identity');}}}});
    assert.equal(res.status,200);
    assert.match((await res.json()).answer,pattern);
  }
});

test('automatic memory requires opt-in, accepts new facts and replaces conflicting preferences',()=>{
  const intro=[{role:'nova',text:'Як тебе звати?'},{role:'user',text:'Іван'}];
  assert.equal(automaticMemory([],intro,false).status,'ignored');
  const saved=automaticMemory([],intro,true);
  assert.deepEqual(saved.items,['Мене звати Іван']);
  const learn=automaticMemory(saved.items,[{role:'user',text:'Я люблю рок'}],true);
  assert.equal(learn.status,'added');
  const change=automaticMemory(learn.items,[{role:'user',text:'Я не люблю рок'}],true);
  assert.deepEqual(change.items,['Мене звати Іван','Я не люблю рок']);
  assert.equal(automaticMemory(change.items,[{role:'user',text:'Я не люблю рок'}],true).status,'duplicate');
});
test('automatic memory ignores likely private details, temporary statements and instructions',()=>{
  for(const text of ['Мій пароль 123','Я люблю рок сьогодні','Я люблю рок, напиши пісню','Я люблю «рок»','Я працюю над банківським рахунком','Мене звати Іван?','Напиши пісню','Привіт']){
    assert.equal(automaticMemory([],[{role:'user',text}],true).status,'ignored',text);
  }
});

test('recover a name from an older introduction only on request',()=>{
  const conversations=[{updatedAt:1,messages:[{role:'nova',text:'Скажи, як тебе звати?'},{role:'user',text:'Олег'}]},{updatedAt:2,messages:[{role:'user',text:'Привіт'}]}];
  assert.equal(recoverNameCandidate(conversations),'Олег');
  assert.equal(recoverNameCandidate([{messages:[{role:'user',text:'Олег'}]}]),null);
  assert.equal(recoverNameCandidate([{messages:[{role:'user',text:'Мене звати Олег'},{role:'nova',nameDecision:'dismissed'}]}]),null);
});
test('a saved name personalizes a new conversation including combined greeting and identity question',async()=>{
  for(const question of ['Привіт','Привіт як тебе звати','Привіт, як мене звати?']){
    const request=new Request('https://nova.test/api/chat',{method:'POST',body:JSON.stringify({stream:false,messages:[{role:'user',content:question}],personalMemory:['Мене звати Олег']})});
    const res=await onRequestPost({request,env:{AI:{run:async()=>{throw Error('Must not use inference');}}}});
    assert.equal(res.status,200);
    assert.match((await res.json()).answer,/Олег/);
  }
});

test('categorizes notes and finds case-insensitive matches',()=>{
 const notes=['Мене звати Іван','Люблю рок','Працюю над NOVA','Надалі відповідай стисло','Інша нотатка'];
 assert.deepEqual(notes.map(memoryCategory),['identity','preferences','projects','style','other']);
 assert.deepEqual(searchMemory(notes,'nova','projects'),['Працюю над NOVA']);
 assert.deepEqual(searchMemory(notes,'','identity'),['Мене звати Іван']);
});
test('selects relevant memory while preserving identity and excluding credentials',()=>{
 const notes=['Мене звати Іван','Люблю рок','Працюю над NOVA','Надалі відповідай стисло','Мій пароль 123','Люблю джаз'];
 assert.deepEqual(relevantMemory(notes,'Продовжимо NOVA'),['Мене звати Іван','Працюю над NOVA','Надалі відповідай стисло']);
 assert.ok(relevantMemory(notes,'Що я люблю?').includes('Люблю рок'));
 assert.ok(!relevantMemory(notes,'Що ти знаєш про мене?').some(n=>n.includes('123')));
 assert.ok(relevantMemory(Array.from({length:100},(_,i)=>'Нотатка '+i),'Що ти знаєш про мене?').length<=24);
});
test('backup round trip merges notes without overwriting current identity or opposite preference',()=>{
 const original=['Мене звати Іван','Люблю рок'];
 const backup=exportMemory(['Мене звати Петро','Не люблю рок','Люблю джаз','Мій пароль 123','Люблю рок']);
 const result=importMemory(original,backup);
 assert.deepEqual(result.notes,[...original,'Люблю джаз']);
 assert.equal(result.added,1);
 assert.equal(result.skipped,3);
 assert.doesNotMatch(backup,/123/);
 assert.throws(()=>importMemory(original,'bad JSON'));
 assert.deepEqual(original,['Мене звати Іван','Люблю рок']);
});
