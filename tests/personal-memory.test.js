import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMemory, addMemory, memoryCommand, memoryPrompt } from '../src/personal-memory.js';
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
