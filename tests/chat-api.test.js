import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest, onRequestPost } from '../functions/api/chat.js';

const request = (body, method = 'POST') => new Request('https://nova.test/api/chat', { method, body });

test('returns clear validation errors before calling Workers AI', async () => {
  const missingBinding = await onRequestPost({ request: request(JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] })), env: {} });
  assert.equal(missingBinding.status, 503);
  assert.equal((await missingBinding.json()).code, 'AI_BINDING_MISSING');

  const invalid = await onRequestPost({ request: request('{'), env: { AI: {} } });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).code, 'INVALID_JSON');

  const noUserMessage = await onRequestPost({ request: request(JSON.stringify({ messages: [{ role: 'assistant', content: 'hi' }] })), env: { AI: {} } });
  assert.equal(noUserMessage.status, 400);
  assert.equal((await noUserMessage.json()).code, 'MESSAGE_REQUIRED');
});

test('returns a non-streaming Workers AI response', async () => {
  const res = await onRequestPost({
    request: request(JSON.stringify({ messages: [{ role: 'user', content: 'hello' }] })),
    env: { AI: { run: async (_model, options) => {
      assert.equal(options.stream, true);
      assert.equal(options.messages.at(-1).content, 'hello');
      return { response: 'Привіт' };
    } } }
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { answer: 'Привіт' });
});

test('adds the adult tone instruction only when explicitly enabled', async () => {
  const res = await onRequestPost({
    request: request(JSON.stringify({ messages: [{ role: 'user', content: 'hello' }], adultTone: true })),
    env: { AI: { run: async (_model, options) => { assert.match(options.messages[0].content, /дорослий тон/); return { response: 'ok' }; } } }
  });
  assert.equal(res.status, 200);
});

test('uses personal vocabulary only with an enabled adult tone', async () => {
  const withConsent = await onRequestPost({
    request: request(JSON.stringify({ messages: [{ role: 'user', content: 'hello' }], adultTone: true, styleMemory: ['мій стиль'] })),
    env: { AI: { run: async (_model, options) => { assert.match(options.messages[0].content, /мій стиль/); return { response: 'ok' }; } } }
  });
  assert.equal(withConsent.status, 200);
  const withoutConsent = await onRequestPost({
    request: request(JSON.stringify({ messages: [{ role: 'user', content: 'hello' }], styleMemory: ['не передавати'] })),
    env: { AI: { run: async (_model, options) => { assert.doesNotMatch(options.messages[0].content, /не передавати/); return { response: 'ok' }; } } }
  });
  assert.equal(withoutConsent.status, 200);
});

test('passes through a streaming Workers AI response', async () => {
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('data: test\n\n')); controller.close(); } });
  const res = await onRequestPost({
    request: request(JSON.stringify({ messages: [{ role: 'user', content: 'hello' }] })),
    env: { AI: { run: async () => stream } }
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  assert.equal(await res.text(), 'data: test\n\n');
});

test('handles OPTIONS and rejects unsupported methods', async () => {
  const options = await onRequest({ request: request(null, 'OPTIONS') });
  assert.equal(options.status, 204);
  const get = await onRequest({ request: request(null, 'GET') });
  assert.equal(get.status, 405);
});

test('complete creative requests fall back when the first model returns only reasoning', async () => {
  const models=[];
  const res=await onRequestPost({
    request:request(JSON.stringify({stream:false,messages:[{role:'user',content:'Створи слова пісні та промпт'}]})),
    env:{AI:{run:async(model,opts)=>{
      models.push(model);
      assert.equal(opts.stream,false);
      assert.equal(opts.max_tokens,4096);
      if(models.length===1)return {choices:[{message:{reasoning_content:'Thinking...',content:''}}]};
      return {choices:[{message:{content:JSON.stringify({title:'Нова пісня',lyrics:'[Verse]\nПерший рядок\nДругий рядок\n[Chorus]\nТретій рядок',style:'Melodic indie folk, warm vocals, acoustic guitar'})}}]};
    }}}
  });
  assert.equal(res.status,200);
  assert.equal(models.length,2);
  const data=await res.json();
  assert.match(data.answer,/Промпт для Suno/);
  assert.match(data.answer,/Перший рядок/);
});
test('blank response field does not hide a valid alternative answer',async()=>{
  const res=await onRequestPost({request:request(JSON.stringify({stream:false,messages:[{role:'user',content:'hello'}]})),env:{AI:{run:async()=>({response:' ',choices:[{message:{content:'Привіт'}}]})}}});
  assert.deepEqual(await res.json(),{answer:'Привіт'});
});
test('both models returning blank text produce an explicit failure',async()=>{
  const res=await onRequestPost({request:request(JSON.stringify({stream:false,messages:[{role:'user',content:'hello'}]})),env:{AI:{run:async()=>({response:' '})}}});
  assert.equal(res.status,502);
  const data=await res.json();
  assert.equal(data.code,'AI_RUN_FAILED');
  assert.deepEqual(data.failures.map(f=>f.reason),['EMPTY_RESPONSE','EMPTY_RESPONSE']);
});

test('reports a partial response when the provider reaches its token limit',async()=>{
  const res=await onRequestPost({request:request(JSON.stringify({stream:false,messages:[{role:'user',content:'Створи пісню'}]})),env:{AI:{run:async()=>({choices:[{message:{content:'Куплет'},finish_reason:'length'}]})}}});
  assert.deepEqual(await res.json(),{answer:'Куплет',truncated:true});
});

test('assistant is task-first, does not impose gothic themes, and separates Suno deliverables', async () => {
  const res=await onRequestPost({
    request:request(JSON.stringify({stream:false,messages:[{role:'user',content:'Напиши веселу пісню для Suno'}]})),
    env:{AI:{run:async(_,opts)=>{
      const prompt=opts.messages[0].content;
      assert.match(prompt,/не нав'язуй кіберпанк/);
      assert.match(prompt,/окремий блок коду з повним оригінальним текстом пісні/);
      assert.match(prompt,/окремий блок коду з музичним промптом англійською/);
      assert.match(prompt,/не демонструй роздратування/);
      assert.equal(opts.messages.at(-1).content,'Напиши веселу пісню для Suno');
      return {response:JSON.stringify({title:'Нова пісня',lyrics:'[Verse]\nПерший рядок\nДругий рядок\n[Chorus]\nТретій рядок',style:'Melodic indie folk, warm vocals, acoustic guitar'})};
    }}}
  });
  assert.equal(res.status,200);
});

test('rejects an unstructured song and falls back to a clean package without chatter',async()=>{
  let calls=0;
  const res=await onRequestPost({request:request(JSON.stringify({stream:false,messages:[{role:'user',content:'Створи пісню і промпт'},{role:'assistant',content:'Стара пісня'},{role:'user',content:'Ще одну'}]})),env:{AI:{run:async()=>({response:++calls===1?'Довгий вступ без промпту':JSON.stringify({title:'Нова пісня',lyrics:'[Verse]\nПерший рядок\nДругий рядок\n[Chorus]\nТретій рядок',style:'Melodic indie folk, warm vocals, acoustic guitar'})})}}});
  assert.equal(res.status,200);
  assert.equal(calls,2);
  const data=await res.json();
  assert.match(data.answer,/^### Нова пісня/);
  assert.doesNotMatch(data.answer,/Довгий вступ/);
  assert.match(data.answer,/Melodic indie folk/);
});
