import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost, onRequest } from '../functions/api/image.js';

const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII=';
const PNG_URL = 'data:image/png;base64,' + PNG_BASE64;
const PNG_BYTES = () => Uint8Array.from(atob(PNG_BASE64), c => c.charCodeAt(0));
const makeRequest = (body) => new Request('https://nova.test/api/image', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body
});
const post = (body, env = {}) => onRequestPost({ request: makeRequest(body), env });

test('returns 503 if Workers AI binding is missing', async () => {
  const res = await post(JSON.stringify({ prompt: 'moonlit castle' }));
  assert.equal(res.status, 503);
  assert.equal((await res.json()).code, 'AI_BINDING_MISSING');
});

test('rejects malformed JSON', async () => {
  const res = await post('{');
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, 'INVALID_JSON');
});

test('rejects a non-object payload', async () => {
  const res = await post(JSON.stringify(['prompt']));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, 'INVALID_REQUEST');
});

test('rejects empty prompts', async () => {
  const res = await post(JSON.stringify({ prompt: '   ' }), { AI: { run: async () => ({ image: 'x' }) } });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, 'PROMPT_REQUIRED');
});

test('rejects oversized requests before invoking AI', async () => {
  let invoked = false;
  const res = await post(JSON.stringify({ prompt: 'x'.repeat(1_500_001) }), { AI: { run: async () => { invoked = true; } } });
  assert.equal(res.status, 413);
  assert.equal((await res.json()).code, 'REQUEST_TOO_LARGE');
  assert.equal(invoked, false);
});

test('rejects prompts over the allowed limit', async () => {
  let invoked = false;
  const res = await post(JSON.stringify({ prompt: 'x'.repeat(1801) }), { AI: { run: async () => { invoked = true; } } });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, 'PROMPT_TOO_LONG');
  assert.equal(invoked, false);
});

test('returns base64 image data from FLUX without sending unsupported seed', async () => {
  const res = await post(JSON.stringify({ prompt: 'moonlit castle', seed: 12345 }), {
    AI: { run: async (model, options) => {
      assert.equal(model, '@cf/black-forest-labs/flux-1-schnell');
      assert.equal(options.steps, 4);
      assert.equal(options.seed, undefined);
      assert.match(options.prompt, /Follow every explicit detail/);
      return { image: PNG_BASE64 };
    } }
  });
  assert.equal(res.status, 200);
  const body=await res.json(); assert.equal(body.image, PNG_URL); assert.equal(body.seed,12345); assert.equal(body.seedApplied,false); assert.equal(body.strictPromptApplied,true);
});

test('adds the selected NOVA Director art direction to image generation', async () => {
  const res = await post(JSON.stringify({ prompt: 'a masked heroine', novaAura: 'cyber', novaFocus: 'world', strictPrompt: false }), {
    AI: { run: async (_model, options) => {
      assert.match(options.prompt, /electric neon cyberpunk aura/);
      assert.match(options.prompt, /expansive environmental composition/);
      return { image: PNG_BASE64 };
    } }
  });
  assert.equal(res.status, 200);
});

test('preserves a requested English human subject without replacing her with a fantasy figure', async () => {
  for (const prompt of ['a woman standing in a castle', 'full-body female character']) {
    const res = await post(JSON.stringify({ prompt }), {
      AI: { run: async (_model, options) => {
        assert.match(options.prompt, /SUBJECT IDENTITY LOCK/);
        assert.match(options.prompt, /normal human face/);
        return { image: PNG_BASE64 };
      } }
    });
    assert.equal(res.status, 200);
  }
});

test('does not add the human-subject instruction to unrelated words', async () => {
  const res = await post(JSON.stringify({ prompt: 'a womanhood symbol on a castle wall' }), {
    AI: { run: async (_model, options) => {
      assert.doesNotMatch(options.prompt, /SUBJECT IDENTITY LOCK/);
      return { image: PNG_BASE64 };
    } }
  });
  assert.equal(res.status, 200);
});

test('does not send unsupported seed to FLUX Schnell', async () => {
  let calls=0;
  const res=await post(JSON.stringify({prompt:'moon',seed:42}),{AI:{run:async (_model,options)=>{
    calls++;
    assert.equal(options.seed,undefined);
    return {image:PNG_BASE64};
  }}});
  const body=await res.json();
  assert.equal(res.status,200);
  assert.equal(calls,1);
  assert.equal(body.seed,42);
  assert.equal(body.seedApplied,false);
});

test('uses FLUX reference model for a valid uploaded image', async () => {
  const res = await post(JSON.stringify({ prompt: 'turn image 0 into a violet portrait', referenceImage: 'data:image/jpeg;base64,YWJj', presentation:'feminine', preserveFace:true }), {
    AI: { run: async (model, options) => { assert.equal(model, '@cf/black-forest-labs/flux-2-klein-4b'); assert.ok(options.multipart.body); assert.match(options.multipart.contentType, /multipart\/form-data/); const form=await new Response(options.multipart.body,{headers:{'content-type':options.multipart.contentType}}).formData(); assert.match(form.get('prompt'),/same person/); assert.match(form.get('prompt'),/feminine presentation/); assert.equal(form.get('guidance'),'5'); assert.match(form.get('seed'),/^\d+$/); return { image: PNG_BASE64 }; } }
  });
  const body = await res.json(); assert.equal(res.status, 200); assert.equal(body.referenceUsed, true); assert.equal(body.presentationApplied,'feminine'); assert.equal(body.preserveFaceApplied,true); assert.equal(body.image, PNG_URL);
});

test('rejects unsafe reference formats before invoking AI', async () => {
  let invoked=false; const res=await post(JSON.stringify({prompt:'moon',referenceImage:'data:image/gif;base64,YWJj'}),{AI:{run:async()=>{invoked=true;}}});
  assert.equal(res.status,400); assert.equal((await res.json()).code,'INVALID_REFERENCE_IMAGE'); assert.equal(invoked,false);
});

test('requires 18+ mode for adult prompts and blocks minor or reference misuse', async () => {
  const env={AI:{run:async()=>({image:PNG_BASE64})}};
  const required=await post(JSON.stringify({prompt:'erotic portrait'}),env);
  assert.equal(required.status,403); assert.equal((await required.json()).code,'ADULT_MODE_REQUIRED');
  const minor=await post(JSON.stringify({prompt:'nude teenager',adultMode:true}),env);
  assert.equal(minor.status,400); assert.equal((await minor.json()).code,'MINORS_NOT_ALLOWED');
  const reference=await post(JSON.stringify({prompt:'erotic portrait',adultMode:true,referenceImage:'data:image/jpeg;base64,YWJj'}),env);
  assert.equal(reference.status,400); assert.equal((await reference.json()).code,'ADULT_REFERENCE_NOT_ALLOWED');
  const ukrainianAdult=await post(JSON.stringify({prompt:'еротичний портрет'}),env);
  assert.equal(ukrainianAdult.status,403); assert.equal((await ukrainianAdult.json()).code,'ADULT_MODE_REQUIRED');
  const ukrainianMinor=await post(JSON.stringify({prompt:'оголений неповнолітній персонаж',adultMode:true}),env);
  assert.equal(ukrainianMinor.status,400); assert.equal((await ukrainianMinor.json()).code,'MINORS_NOT_ALLOWED');
});

test('uses an original photorealistic model instruction for a non-explicit 18+ character', async () => {
  const res = await post(JSON.stringify({ prompt: 'elegant masculine fashion pose', adultMode: true, adultModel: 'masculine', adultStyle: 'cinematic' }), {
    AI: { run: async (_model, options) => {
      assert.match(options.prompt, /original, fictional model character age 25 or older/);
      assert.match(options.prompt, /masculine presentation/);
      assert.match(options.prompt, /photorealistic cinematic editorial photography/);
      return { image: PNG_BASE64 };
    } }
  });
  assert.equal(res.status, 200);
});

test('does not mistake non-explicit wording for an explicit adult request', async () => {
  const res = await post(JSON.stringify({ prompt: 'non-explicit fictional fashion model, age 25', adultMode: true }), {
    AI: { run: async (_model, options) => {
      assert.match(options.prompt, /fictional model character age 25 or older/);
      assert.doesNotMatch(options.prompt, /consenting adult/);
      return { image: PNG_BASE64 };
    } }
  });
  assert.equal(res.status, 200);
});

test('reports a clear provider restriction for a rejected explicit adult request', async () => {
  const res = await post(JSON.stringify({ prompt: 'erotic adult portrait', adultMode: true }), {
    AI: { run: async () => { throw new Error('model safety rejection'); } }
  });
  const body = await res.json();
  assert.equal(res.status, 502);
  assert.equal(body.code, 'ADULT_CONTENT_RESTRICTED');
  assert.match(body.error, /Workers AI модель відхилила/);
});

test('converts binary image output to base64', async () => {
  const res = await post(JSON.stringify({ prompt: 'moonlit castle' }), {
    AI: { run: async () => PNG_BYTES() }
  });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).image, PNG_URL);
});

test('converts stream image output to base64', async () => {
  const res = await post(JSON.stringify({ prompt: 'moonlit castle' }), {
    AI: { run: async () => new ReadableStream({ start(controller) { controller.enqueue(PNG_BYTES()); controller.close(); } }) }
  });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).image, PNG_URL);
});

test('returns a safe 502 if model fails or output is unsupported', async () => {
  const res = await post(JSON.stringify({ prompt: 'moonlit castle' }), { AI: { run: async () => { throw new Error('secret diagnostic'); } } });
  assert.equal(res.status, 502);
  const failed = await res.json();
  assert.equal(failed.code, 'IMAGE_GENERATION_FAILED');
  assert.doesNotMatch(JSON.stringify(failed), /secret diagnostic/);
  const unsupported = await post(JSON.stringify({ prompt: 'moonlit castle' }), { AI: { run: async () => ({ other: true }) } });
  assert.equal(unsupported.status, 502);
});

test('handles OPTIONS and rejects other methods', async () => {
  const options = await onRequest({ request: new Request('https://nova.test/api/image', { method: 'OPTIONS' }) });
  assert.equal(options.status, 204);
  const get = await onRequest({ request: new Request('https://nova.test/api/image') });
  assert.equal(get.status, 405);
});


test('Ukrainian cyberpunk lettering request gets poster composition and exact title', async () => {
  const prompt='Зроби картинку в стилі кібер панк та напиши Dark Angel Dark';
  const res=await post(JSON.stringify({prompt}),{AI:{run:async (_model,options)=>{
    assert.match(options.prompt,/Cyberpunk visual language/);
    assert.match(options.prompt,/Designed poster or cover artwork/);
    assert.match(options.prompt,/typeset separately/);
    assert.doesNotMatch(options.prompt,/intimate portrait composition/);
    assert.doesNotMatch(options.prompt,/Dark Angel Dark/);
    return {image:PNG_BASE64};
  }}});
  assert.equal(res.status,200);
  const body=await res.json();
  assert.equal(body.title,'Dark Angel Dark');
  assert.equal(body.poster,true);
  assert.equal(body.focusApplied,'auto');
});

test('quoted title preserves Unicode and case without removing following scene', async () => {
  const res=await post(JSON.stringify({prompt:'Кіберпанк, додай напис «Темний Ангел», місто під дощем'}),{AI:{run:async (_model,options)=>{
    assert.match(options.prompt,/місто під дощем/);
    assert.doesNotMatch(options.prompt,/Темний Ангел/);
    return {image:PNG_BASE64};
  }}});
  assert.equal((await res.json()).title,'Темний Ангел');
});

test('ordinary landscape does not force portrait or add text', async () => {
  const res=await post(JSON.stringify({prompt:'Карпатські гори на світанку'}),{AI:{run:async (_model,options)=>{
    assert.doesNotMatch(options.prompt,/intimate portrait composition|typeset separately/);
    assert.match(options.prompt,/Карпатські гори/);
    return {image:PNG_BASE64};
  }}});
  const body=await res.json();
  assert.equal(body.title,'');assert.equal(body.poster,false);assert.equal(body.focusApplied,'auto');
});

test('explicit portrait and full-body composition remain available', async () => {
  for(const [prompt,novaFocus,expected,pattern] of [
    ['a portrait of a musician','portrait','portrait',/intimate portrait composition/],
    ['людина у повний зріст','portrait','fullbody',/MANDATORY FULL BODY/]
  ]){
    const res=await post(JSON.stringify({prompt,novaFocus}),{AI:{run:async (_model,options)=>{
      assert.match(options.prompt,pattern);return {image:PNG_BASE64};
    }}});
    assert.equal((await res.json()).focusApplied,expected);
  }
});


test('exact Ukrainian music cover request recognizes typo, genre, square ratio and title theme', async () => {
  const prompt='Зроби картинку в стилі кіберпанк готівки та індустріал Денс 3 на 3 додай текст Dark Angel Dark';
  const res=await post(JSON.stringify({prompt}),{AI:{run:async (_model,options)=>{
    assert.match(options.prompt,/Square 1:1 composition/);
    assert.match(options.prompt,/Gothic visual language/);
    assert.match(options.prompt,/Industrial music artwork/);
    assert.match(options.prompt,/Electronic dance music/);
    assert.match(options.prompt,/black feathered wings/);
    assert.match(options.prompt,/No soldiers, tactical armor/);
    return {image:PNG_BASE64};
  }}});
  assert.equal(res.status,200);
  const body=await res.json();assert.equal(body.aspectRatio,'1:1');assert.equal(body.title,'Dark Angel Dark');
});

test('explicit subject is not replaced by a title-derived angel', async () => {
  const res=await post(JSON.stringify({prompt:'Кіберпанк, червоний автомобіль, 3:3, додай текст Dark Angel Dark'}),{AI:{run:async (_model,options)=>{
    assert.match(options.prompt,/червоний автомобіль/);
    assert.doesNotMatch(options.prompt,/Central symbolic motif/);
    return {image:PNG_BASE64};
  }}});
  assert.equal((await res.json()).aspectRatio,'1:1');
});
test('recognizes explicit horizontal ratio and music cover default', async () => {
  for(const [prompt,ratio] of [['замок 16:9','16:9'],['обкладинка індустріал денс','1:1'],['місто 9 на 16','9:16']]){
    const res=await post(JSON.stringify({prompt}),{AI:{run:async()=>({image:PNG_BASE64})}});
    assert.equal((await res.json()).aspectRatio,ratio);
  }
});


test('professional cover uses Lucid Origin native square dimensions and seed', async () => {
  const res=await post(JSON.stringify({prompt:'Готична обкладинка 3 на 3, додай текст Dark Angel Dark',seed:73,cloudMode:'professional'}),{AI:{run:async (model,options)=>{
    assert.equal(model,'@cf/leonardo/lucid-origin');
    assert.equal(options.width,1024);assert.equal(options.height,1024);
    assert.equal(options.seed,73);assert.equal(options.steps,24);
    assert.match(options.prompt,/Premium professionally art-directed cover/);
    return {image:PNG_BASE64};
  }}});
  const data=await res.json();assert.equal(res.status,200);assert.equal(data.imageModel,'Leonardo Lucid Origin');assert.equal(data.titleStyle,'metallic');assert.equal(data.seedApplied,true);
});

test('cover fallback is limited to model availability and is disclosed', async () => {
  const calls=[];
  const res=await post(JSON.stringify({prompt:'cyberpunk poster with text Night',cloudMode:'professional'}),{AI:{run:async (model)=>{
    calls.push(model);if(calls.length===1)throw Error('No such model');
    return {image:PNG_BASE64};
  }}});
  assert.equal(res.status,200);assert.deepEqual(calls,['@cf/leonardo/lucid-origin','@cf/black-forest-labs/flux-1-schnell']);
  const data=await res.json();assert.match(data.imageModel,/резерв/);assert.equal(data.seedApplied,false);
});
test('does not fall back when cover model rejects safety or quota', async () => {
  for(const message of ['model safety rejection','quota exceeded']){
    let calls=0;
    const res=await post(JSON.stringify({prompt:'gothic poster with text Night',cloudMode:'professional'}),{AI:{run:async()=>{calls++;throw Error(message);}}});
    assert.equal(res.status,502);assert.equal(calls,1);
  }
});


test('removes natural language location phrase but preserves title spelling', async () => {
  const prompt='Зроби картинку в стилі кіберпанк готівки та індустріал Денс 3 на 3 додай текст на картинку Fark Angel Dark';
  const res=await post(JSON.stringify({prompt}),{AI:{run:async (_model,options)=>{
    assert.match(options.prompt,/black feathered wings/);
    assert.doesNotMatch(options.prompt,/Fark Angel Dark|на картинку/);
    return {image:PNG_BASE64};
  }}});
  assert.equal(res.status,200);
  const body=await res.json();assert.equal(body.title,'Fark Angel Dark');assert.equal(body.aspectRatio,'1:1');
});
test('art planner expands the actual title and preserves exact overlay separately', async () => {
  const calls=[];
  const res=await post(JSON.stringify({prompt:'Готична обкладинка 3:3 додай текст на картинку «Вовк Одинак»',smartArt:true,cloudMode:'professional'}),{AI:{run:async (model,options)=>{
    calls.push(model);
    if(calls.length===1){
      assert.equal(model,'@cf/zai-org/glm-4.7-flash');
      assert.equal(JSON.parse(options.messages[1].content).title,'Вовк Одинак');
      return {response:'A lone black wolf stands on a rocky ridge beneath a luminous moon, with distant gothic ruins and rich blue light.'};
    }
    assert.match(options.prompt,/A lone black wolf/);
    return {image:PNG_BASE64};
  }}});
  const data=await res.json();assert.equal(res.status,200);assert.equal(data.title,'Вовк Одинак');assert.equal(data.artPlanApplied,true);
  assert.equal(calls.length,2);
});
test('unavailable planner falls back to the local brief, not a fake AI plan', async () => {
  let calls=0;
  const res=await post(JSON.stringify({prompt:'Готична обкладинка, напиши Dark Angel Dark',smartArt:true,cloudMode:'professional'}),{AI:{run:async (_model,options)=>{
    if(++calls===1)throw Error('model unavailable');
    assert.match(options.prompt,/black feathered wings/);return {image:PNG_BASE64};
  }}});
  assert.equal(res.status,200);assert.equal((await res.json()).artPlanApplied,false);
});


test('recognizes the exact screenshot request with з текстом and uses smart cover rendering', async () => {
  const calls=[];
  const prompt='Створи картинку 3 на 3 в стилі кіберпанк готівки та індустріал Денс з текстом Dark Angel Dark';
  const res=await post(JSON.stringify({prompt,smartArt:true,cloudMode:'professional'}),{AI:{run:async (model,options)=>{
    calls.push(model);
    if(calls.length===1){
      assert.equal(model,'@cf/zai-org/glm-4.7-flash');
      const input=JSON.parse(options.messages[1].content);
      assert.equal(input.title,'Dark Angel Dark');
      assert.doesNotMatch(input.description,/з текстом/);
      return {response:'A dramatic winged angel stands in a moonlit gothic cathedral with electric blue and crimson rim lighting.'};
    }
    assert.equal(model,'@cf/leonardo/lucid-origin');
    assert.equal(options.width,1024);assert.equal(options.height,1024);
    assert.match(options.prompt,/black feathered wings/);
    assert.match(options.prompt,/typeset separately/);
    return {image:PNG_BASE64};
  }}});
  assert.equal(res.status,200);
  const data=await res.json();
  assert.equal(data.title,'Dark Angel Dark');
  assert.equal(data.aspectRatio,'1:1');
  assert.equal(data.imageModel,'Leonardo Lucid Origin');
  assert.equal(data.artPlanApplied,true);
  assert.equal(calls.length,2);
});

test('accepts common Ukrainian title wording and exact case', async () => {
  for(const command of ['з текстом','із текстом','з написом','із заголовком','з назвою','нанеси заголовок','розмісти назву']){
    const res=await post(JSON.stringify({prompt:'Готична обкладинка '+command+' «Dark Angel Dark»'}),{AI:{run:async()=>({image:PNG_BASE64})}});
    assert.equal((await res.json()).title,'Dark Angel Dark',command);
  }
});
test('square industrial dance artwork uses cover model even without title', async () => {
  const res=await post(JSON.stringify({prompt:'Кіберпанк індустріал денс 3 на 3',cloudMode:'professional'}),{AI:{run:async(model)=>{
    assert.equal(model,'@cf/leonardo/lucid-origin');return {image:PNG_BASE64};
  }}});
  const data=await res.json();assert.equal(res.status,200);assert.equal(data.poster,true);assert.equal(data.title,'');
});

test('manual ratio overrides prompt and sets native cover dimensions',async()=>{
 const res=await post(JSON.stringify({prompt:'квадратна обкладинка',aspectRatio:'16:9',cloudMode:'professional'}),{AI:{run:async(model,options)=>{assert.equal(options.width,1152);assert.equal(options.height,648);assert.match(options.prompt,/Horizontal 16:9 composition/);return {image:PNG_BASE64};}}});
 assert.equal(res.status,200);assert.equal((await res.json()).aspectRatio,'16:9');
});

test('manual style reaches Cloudflare without replacing subject',async()=>{
 const res=await post(JSON.stringify({prompt:'red car',artStyle:'gothic'}),{AI:{run:async(_model,options)=>{assert.match(options.prompt,/^red car/);assert.match(options.prompt,/Gothic visual aesthetic/);return {image:PNG_BASE64};}}});assert.equal(res.status,200);
});

test('distinguishes Cloudflare quota, capacity, account and paid model failures without leaking error text',async()=>{for(const [providerCode,code] of [[3036,'IMAGE_DAILY_QUOTA'],[3040,'IMAGE_CAPACITY'],[5018,'IMAGE_ACCOUNT_ACCESS'],[5035,'IMAGE_PAID_MODEL'],[5028,'IMAGE_MODEL_UNAVAILABLE']]){const res=await post(JSON.stringify({prompt:'moonlit garden'}),{AI:{run:async()=>{throw Object.assign(Error('private metadata'),{code:providerCode});}}});assert.equal(res.status,502);const body=await res.json();assert.equal(body.code,code);assert.equal(body.providerCode,providerCode);assert.doesNotMatch(JSON.stringify(body),/private metadata/);}});

test('default economy cover calls only FLUX even when smartArt is requested',async()=>{const calls=[];const res=await post(JSON.stringify({prompt:'Готична обкладинка з текстом Dark Angel Dark',smartArt:true}),{AI:{run:async(model,options)=>{calls.push(model);assert.equal(options.steps,4);return {image:PNG_BASE64};}}});assert.equal(res.status,200);const body=await res.json();assert.deepEqual(calls,['@cf/black-forest-labs/flux-1-schnell']);assert.equal(body.artPlanApplied,false);assert.equal(body.title,'Dark Angel Dark');});
